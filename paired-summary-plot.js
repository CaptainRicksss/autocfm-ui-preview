/* Views of server-computed certified pieces; no statistical or causal solver. */
(function () {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num = s => { const p=String(s).split('/'); return Number(p[0])/(p.length===2?Number(p[1]):1); };
  const pp = s => (100*num(s)).toFixed(2);
  const interval = a => `[${pp(a[0])}, ${pp(a[1])}] 个百分点`;
  function uncertainty(u, state) {
    if (!u) return '';
    const available=u.state==='AVAILABLE';
    return `<section class="paired-uncertainty"><h3>样本有多大波动？</h3>
      <p>以 ${u.pairs} 组配对实验为单位，保留每组两张网络的对应关系。</p>
      ${available && state==='POINT'?`<div class="paired-stat"><span>95% 保守置信区间</span><strong>${interval(u.mean_difference_interval)}</strong></div>
      <p>${num(u.mean_difference_interval[0])<=0 && num(u.mean_difference_interval[1])>=0?'这个区间跨过零，单凭这项保守评估不能确定效果方向。':'在所采用的统计条件下，这个区间没有跨过零。'}</p>`:''}
      ${available && state==='PARTIAL'?'<p>当前是部分识别，请在条件对照图中查看计入抽样误差后的范围；两组的观测均值差不是已识别的因果效果。</p>':''}
      ${available?`<p class="muted">不同试验可以有不同分布；不要求正态。样本少时这个方法会很保守。每个比例按最多 ${esc(u.recording_error_bound)} 的记录误差处理。</p>`:`<p class="muted">${esc(u.reason)}</p>`}
      <details><summary>查看各组差值与计算依据</summary><p>以下是描述统计，不是置信区间。逐次去掉一组后的均值差范围：${interval(u.leave_one_pair_out)}。</p>
      <table><thead><tr><th>配对编号</th><th>第一方案减第二方案</th></tr></thead><tbody>${u.pair_differences.map(p=>`<tr><td>${esc(p.pair)}</td><td>${pp(p.difference)} 个百分点</td></tr>`).join('')}</tbody></table>
      ${available?`<p>各组差值 Dⱼ 在 −1 到 1 之间。区间由 Hoeffding 不等式计算，误差半径为 √(2 log(2/0.05)/n)，再加入两项比例的记录误差，最终与 [−1,1] 相交。覆盖的是原实验范围内的平均期望差，不外推到新的人群。</p><p><a href="https://doi.org/10.1080/01621459.1963.10500830" target="_blank" rel="noopener">统计方法依据：Hoeffding (1963), Theorem 2</a>。这部分统计覆盖保证独立于因果识别证书；不是论文原本的秩和检验，也没有用 Lean 证明统计覆盖。</p>`:''}</details></section>`;
  }
  function curve(c,index) {
    if (!c) return '';
    // Saved research records may contain inference; the ID view shows plug-in only.
    c={...c,confidence_band:false};
    const x=v=>58+num(v)*610, y=v=>218-num(v)*170;
    const points=(key, reverse=false)=>(reverse?[...c.rows].reverse():c.rows).map(r=>`${x(r.delta).toFixed(3)},${y(r[key]).toFixed(3)}`).join(' ');
    return `<section class="paired-curve" data-curve-index="${index}"><h4>条件放宽后，界限怎样变化？</h4>
      <p>横轴 δ 是允许的组间潜在均值差。0 要求均值可比，1 不要求这项限制；原分析是否采用见上方说明。</p>
      <div class="paired-plot-legend"><span class="paired-sample-key">端点的样本估计</span>${c.confidence_band?'<label><input type="checkbox" class="paired-band-toggle" checked> 95% 保守置信范围（计入抽样误差）</label>':''}</div>
      <svg viewBox="0 0 720 445" role="img" aria-label="条件偏差与端点估计；不是置信区间">
      ${[-1,-.5,0,.5,1].map(v=>`<line x1="58" y1="${y(v)}" x2="668" y2="${y(v)}" stroke="${v===0?'#697580':'#e6eaf0'}" ${v===0?'stroke-dasharray="5 4"':''}/><text x="48" y="${y(v)+5}" text-anchor="end">${v*100}</text>`).join('')}
      ${c.confidence_band?`<polygon class="paired-band" points="${points('confidence_lower')} ${points('confidence_upper',true)}" fill="#8491a5" opacity=".21"/>`:''}
      <polygon points="${points('lower')} ${points('upper',true)}" fill="#1569ba" opacity=".12"/>
      <polyline points="${points('lower')}" fill="none" stroke="#1569ba" stroke-width="3"/><polyline points="${points('upper')}" fill="none" stroke="#1569ba" stroke-width="3"/>
      ${[0,.2,.4,.6,.8,1].map(v=>`<text x="${x(v)}" y="412" text-anchor="middle">${v}</text>`).join('')}
      <text x="58" y="20">效果差（百分点）</text><text x="668" y="436" text-anchor="end">允许偏离 δ</text>
      <line class="paired-cursor" x1="58" x2="58" y1="48" y2="388" stroke="#c3771d" stroke-width="2"/>
      </svg><label class="paired-slider-label">查看 δ = <output class="paired-delta-value">0.00</output><input class="paired-curve-slider" type="range" min="0" max="1" step="0.01" value="0" aria-label="选择条件偏差上限"></label>
      <p class="paired-curve-readout" aria-live="polite"></p>
      <p>${c.sample_sign==='NONE'?'原样本代入结果已经包含零。':c.sample_zero_threshold!==null?`样本代入界限在 δ = ${num(c.sample_zero_threshold).toFixed(5)} 时开始包含零。这是样本曲线的交点，不是总体稳健性保证。`:'当前样本代入界限没有过零。'}</p>
      ${c.confidence_band?'<p class="muted">灰色范围在所采用的试验独立性和记录精度下，同时覆盖整个 δ 轴上的总体识别区间。它使用两组总体均值的联合置信范围，因此在 δ=0 时可能比上面的单一均值差区间更宽；两种显示不声称联合达到95%覆盖。滑动不会重新调用模型。</p>':'<p class="muted">这条曲线使用原样本均值，未计入抽样误差；总体界限仍由上面的公式表示。滑动不会重新调用模型。</p>'}</section>`;
  }
  function attach(root,comparisons) {
    root.querySelectorAll('.paired-curve').forEach(el=>{
      const c={...comparisons[Number(el.dataset.curveIndex)].curve,confidence_band:false};
      function update() {
        const d=Number(el.querySelector('.paired-curve-slider').value);
        const high=c.rows.findIndex(r=>num(r.delta)>=d);
        const b=c.rows[Math.max(high,0)],a=c.rows[Math.max(high-1,0)];
        const t=num(b.delta)===num(a.delta)?0:(d-num(a.delta))/(num(b.delta)-num(a.delta));
        const at=k=>num(a[k])+t*(num(b[k])-num(a[k]));
        el.querySelector('.paired-delta-value').textContent=d.toFixed(2);
        el.querySelector('.paired-curve-readout').textContent=`样本代入界限：${interval([at('lower'),at('upper')])}`+(c.confidence_band?`；95% 保守范围：${interval([at('confidence_lower'),at('confidence_upper')])}`:'');
        const line=el.querySelector('.paired-cursor');line.setAttribute('x1',58+610*d);line.setAttribute('x2',58+610*d);
      }
      el.querySelector('.paired-curve-slider').addEventListener('input',update);update();
      el.querySelector('.paired-band-toggle')?.addEventListener('change',e=>{el.querySelector('.paired-band').style.display=e.target.checked?'':'none';});
    });
  }
  window.PairedSummaryPlot={uncertainty,curve,attach};
})();
