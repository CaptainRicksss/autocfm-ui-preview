/* Plot server-evaluated certificate pieces; no solver or model calls. */
(function () {
  'use strict';
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num=s=>{const p=String(s).split('/');return Number(p[0])/(p.length===2?Number(p[1]):1);};
  const fmt=x=>num(x).toLocaleString(undefined,{maximumFractionDigits:5});
  const range=a=>`[${fmt(a[0])}, ${fmt(a[1])}]`;
  function render(r,targets,index) {
    if(!r.uncertainty||!r.curves)return '';
    const u=r.uncertainty;
    return `<section class="directed-confidence"><h4>计入抽签波动后的范围</h4>
      <p>以下 95% 保守范围以你填写的结果范围在所有处理安排下成立为前提。它不要求学生相互独立，也不把学校当作独立样本。</p>
      <p>当前方法只利用结果范围和原抽签概率，区间通常很宽，可能无法判断效果方向。它不是论文的显著性检验，也不处理缺失或测量偏差。</p>
      ${targets.map((t,j)=>{
        const c=r.curves[t.id], width=num(c.delta_max), a=u.targets[t.id];
        const x=v=>54+num(v)/width*610,y=v=>210-num(v)/width*160;
        const points=(key,rev=false)=>(rev?[...c.rows].reverse():c.rows).map(v=>`${x(v.delta)},${y(v[key])}`).join(' ');
        return `<div class="directed-confidence-curve" data-comparison="${index}" data-target="${j}">
          <h4>${t.kind==='OWN_INVITATION'?'本人受邀':'同伴受邀'} · ${t.population} 人</h4>
          <p>δ=0，保留原均值对应关系：<strong>95% 保守区间 ${range(a.mean_difference_interval)}</strong>（原结果单位）。</p>
          <p class="directed-legend"><span>蓝线：样本代入界限</span><label><input class="directed-band-toggle" type="checkbox" checked> 灰色：95% 保守范围</label></p>
          <svg viewBox="0 0 720 425" role="img" aria-label="允许均值偏差与效果界限，蓝线是样本代入，灰色计入抽签波动">
          ${[-1,-.5,0,.5,1].map(f=>`<line x1="54" x2="664" y1="${y(f*width)}" y2="${y(f*width)}" stroke="${f===0?'#738190':'#e1e6ec'}"/><text x="46" y="${y(f*width)+4}" text-anchor="end">${fmt(f*width)}</text>`).join('')}
          <polygon class="directed-confidence-band" points="${points('confidence_lower')} ${points('confidence_upper',true)}" fill="#7f8b9b" opacity=".22"/>
          <polygon points="${points('lower')} ${points('upper',true)}" fill="#1767b3" opacity=".1"/>
          <polyline points="${points('lower')}" fill="none" stroke="#1767b3" stroke-width="3"/><polyline points="${points('upper')}" fill="none" stroke="#1767b3" stroke-width="3"/>
          ${[0,.25,.5,.75,1].map(f=>`<text x="${x(f*width)}" y="395" text-anchor="middle">${fmt(f*width)}</text>`).join('')}
          <text x="54" y="25">效果差（原单位）</text><text x="664" y="419" text-anchor="end">允许偏差 δ</text>
          <line class="directed-curve-cursor" x1="54" x2="54" y1="50" y2="370" stroke="#ba731d" stroke-width="2"/></svg>
          <label>查看 δ = <output>0</output><input class="directed-confidence-slider" type="range" min="0" max="${width}" step="${width/1000}" value="0" aria-label="查看允许的均值偏差"></label>
          <p class="directed-confidence-readout" aria-live="polite"></p></div>`;
      }).join('')}
      <details><summary>为什么区间这么宽？</summary><p>将结果和“结果范围上限减去结果”分别作非负 HT 估计，再用 Markov 不等式和联合概率界。没有额外的干扰范围或独立性依据时，不能直接套用独立样本或正态近似来缩窄区间。</p>
      <p>同一联合置信范围覆盖本次 ${targets.length} 个原目标及整条 δ 轴；δ=0 的区间也由它得到。假设情境没有自动变成本次研究采用的科学条件。统计覆盖依据与因果证书分开记录，滑动不调用模型。</p>
      ${u.empty_region_enlarged?'<p>本次反演区域为空，已保守扩大为整个结果范围；没有交换端点或隐藏异常。</p>':''}
      <a href="${esc(u.reference)}" target="_blank" rel="noopener">查看 Markov 不等式依据</a></details></section>`;
  }
  function attach(root,rows,targets) {
    root.querySelectorAll('.directed-confidence-curve').forEach(el=>{
      const c=rows[Number(el.dataset.comparison)].curves[targets[Number(el.dataset.target)].id],w=num(c.delta_max);
      const slider=el.querySelector('input[type=range]');
      function update(){const d=Number(slider.value);let i=c.rows.findIndex(r=>num(r.delta)>=d);if(i<0)i=c.rows.length-1;
        const b=c.rows[i],a=c.rows[Math.max(0,i-1)],t=num(b.delta)===num(a.delta)?0:(d-num(a.delta))/(num(b.delta)-num(a.delta));
        const at=k=>num(a[k])+t*(num(b[k])-num(a[k]));el.querySelector('output').textContent=fmt(d);
        el.querySelector('.directed-confidence-readout').textContent=`样本代入：${range([at('lower'),at('upper')])}；95% 保守范围：${range([at('confidence_lower'),at('confidence_upper')])}`;
        const line=el.querySelector('.directed-curve-cursor');line.setAttribute('x1',54+d/w*610);line.setAttribute('x2',54+d/w*610);}
      slider.addEventListener('input',update);update();
      el.querySelector('.directed-band-toggle').addEventListener('change',e=>{el.querySelector('.directed-confidence-band').style.display=e.target.checked?'':'none';});
    });
  }
  window.DirectedConfidence={render,attach};
})();
