/* Sample plug-in curves from certified endpoint pieces; no inference or solver. */
(function () {
  'use strict';
  const num=s=>{const p=String(s).split('/');return Number(p[0])/(p.length===2?Number(p[1]):1);};
  const fmt=s=>num(s).toLocaleString(undefined,{maximumFractionDigits:5});
  function render(r,targets,index) {
    if(!r.curves)return '';
    return targets.map((t,j)=>{
      const c=r.curves[t.id];if(!c)return '';
      const w=num(c.delta_max),x=v=>54+num(v)/w*610,y=v=>210-num(v)/w*160;
      const points=k=>c.rows.map(v=>`${x(v.delta)},${y(v[k])}`).join(' ');
      return `<section class="directed-mean-curve" data-comparison="${index}" data-target="${j}">
        <h4>${t.kind==='OWN_INVITATION'?'本人受邀':'同伴受邀'} · 端点估计随条件变化</h4>
        <p>蓝线使用原样本均值代入上面的公式，未计入抽样误差。横轴是允许的均值偏差 δ。</p>
        <svg viewBox="0 0 720 425" role="img" aria-label="条件偏差与端点估计；不是置信区间">
        ${[-1,-.5,0,.5,1].map(f=>`<line x1="54" x2="664" y1="${y(f*w)}" y2="${y(f*w)}" stroke="#e1e6ec"/><text x="46" y="${y(f*w)+4}" text-anchor="end">${fmt(f*w)}</text>`).join('')}
        <polyline points="${points('lower')}" fill="none" stroke="#1767b3" stroke-width="3"/><polyline points="${points('upper')}" fill="none" stroke="#1767b3" stroke-width="3"/>
        ${[0,.25,.5,.75,1].map(f=>`<text x="${x(f*w)}" y="395" text-anchor="middle">${fmt(f*w)}</text>`).join('')}
        <text x="54" y="25">端点估计（原单位）</text><text x="664" y="419" text-anchor="end">允许偏差 δ</text>
        <line class="directed-curve-cursor" x1="54" x2="54" y1="50" y2="370" stroke="#ba731d" stroke-width="2"/></svg>
        <label>查看 δ = <output>0</output><input type="range" min="0" max="${w}" step="${w/1000}" value="0" aria-label="查看允许的均值偏差"></label>
        <p class="directed-mean-readout" aria-live="polite"></p></section>`;
    }).join('');
  }
  function attach(root,rows,targets) {
    root.querySelectorAll('.directed-mean-curve').forEach(el=>{
      const c=rows[Number(el.dataset.comparison)].curves[targets[Number(el.dataset.target)].id],w=num(c.delta_max);
      const slider=el.querySelector('input[type=range]');
      function update(){const d=Number(slider.value);let i=c.rows.findIndex(r=>num(r.delta)>=d);if(i<0)i=c.rows.length-1;
        const b=c.rows[i],a=c.rows[Math.max(0,i-1)],t=num(b.delta)===num(a.delta)?0:(d-num(a.delta))/(num(b.delta)-num(a.delta));
        const at=k=>num(a[k])+t*(num(b[k])-num(a[k]));el.querySelector('output').textContent=fmt(d);
        el.querySelector('.directed-mean-readout').textContent=`端点的样本估计：[${fmt(at('lower'))}, ${fmt(at('upper'))}]`;
        const line=el.querySelector('.directed-curve-cursor');line.setAttribute('x1',54+d/w*610);line.setAttribute('x2',54+d/w*610);}
      slider.addEventListener('input',update);update();
    });
  }
  window.DirectedMeanPlot={render,attach};
})();
