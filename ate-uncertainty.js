/* Dynamic ATE intervals from this run's typed uncertainty; no reference data. */
(() => {
  'use strict';
  const finite = x => typeof x === 'number' && Number.isFinite(x);
  const escape = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const methods = [
    ['current_ipfn','iPFN','#185985'], ['causalpfn','CausalPFN','#78609a'],
    ['f-z2','Fisher (F-z2)','#ad5739'], ['lin-z2','Lin (Lin-z2)','#996d19'],
    ['kernel-old','Kernel prior','#237972'], ['kernel-new','Calibrated kernel','#527849'],
    ['non-interference','无干扰 OLS','#626d7d']
  ];
  const effects = [['direct','直接效应'], ['spillover','溢出效应'], ['total','局部总效应']];
  const sources = new Map([
    ['MODEL_POSTERIOR_VARIANCE', {variance:'后验方差', interval:'后验可信区间', intervalKind:'MODEL_POSTERIOR_CREDIBLE'}],
    ['MODEL_POSTERIOR_VARIANCE_INDEPENDENT_MARGINALS', {variance:'近似后验方差', interval:'近似后验可信区间', intervalKind:'MODEL_POSTERIOR_CREDIBLE_INDEPENDENT_MARGINALS'}],
    ['SAMPLING_VARIANCE_NETWORK_HAC', {variance:'网络稳健方差', interval:'网络稳健置信区间', intervalKind:'NETWORK_HAC_CONFIDENCE'}]
  ]);
  const number = v => {
    if (!finite(v)) return '—';
    if (v === 0) return '0';
    return Math.abs(v) < .0001 || Math.abs(v) >= 10000 ? v.toExponential(2) : v.toFixed(4);
  };
  function result(row, effect) {
    const direct = row?.paper_effects?.direct;
    const reuse = effect === 'total' && ['non-interference', 'causalpfn'].includes(row?.method_id) &&
      direct?.state === 'ESTIMATED' && finite(direct.estimate);
    const supported = row?.method_id !== 'causalpfn' || effect === 'direct' || reuse;
    const value = supported ? (reuse ? direct : row?.paper_effects?.[effect]) : null;
    const point = value?.state === 'ESTIMATED' && finite(value.estimate) ? value.estimate : null;
    const u = value?.uncertainty;
    const structural = row?.method_id === 'non-interference' && effect === 'spillover' && point === 0;
    const source = point !== null && !structural && u?.state === 'AVAILABLE' ? sources.get(u.kind) : null;
    const variance = source && finite(u.variance) && u.variance >= 0 ? u.variance : null;
    const ci = source && u.interval?.kind === source.intervalKind && u.interval.level === .95 &&
      finite(u.interval.lower) && finite(u.interval.upper) && u.interval.lower <= u.interval.upper ? u.interval : null;
    return {point, variance, ci, reuse, structural, source};
  }
  function axis(values) {
    let lo = Math.min(0, ...values), hi = Math.max(0, ...values);
    if (lo === hi) { lo -= 1; hi += 1; }
    const padding = (hi-lo)*.07; lo -= padding; hi += padding;
    const unit = 10**Math.floor(Math.log10((hi-lo)/4));
    const step = [1,2,5,10].map(x => x*unit).find(x => x >= (hi-lo)/4);
    const lower = Math.floor(lo/step)*step, upper = Math.ceil(hi/step)*step;
    const ticks = Array.from({length:Math.round((upper-lower)/step)+1}, (_,i) => lower+i*step);
    return {lower, upper, ticks, label:v => Math.abs(v)<step*1e-8 ? '0' : Number(v.toPrecision(3)).toString()};
  }
  window.ateUncertaintyHTML = rows => {
    const heading = 'ATE 点估计与不确定性';
    const estimate = typeof window.estimateNumber === 'function' ? window.estimateNumber : number;
    const byMethod = new Map(rows.map(row => [row.method_id,row]));
    const panels = effects.map(([effect]) => methods.map(([id]) => result(byMethod.get(id),effect)));
    const values = panels.flat().flatMap(r => [r.point, r.ci?.lower, r.ci?.upper]).filter(finite);
    if (!values.length) return '';
    const scale = axis(values), top = 105, gap = 39, bottom = 365;
    const text = (x,y,s,size=14,color='#516273',extra='') => `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" ${extra}>${escape(s)}</text>`;
    const line = (x1,y1,x2,y2,color,width=1) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}"/>`;
    let svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 415" role="img" aria-labelledby="ate-intervals-title ate-intervals-description" font-family="Arial, PingFang SC, Microsoft YaHei, sans-serif">' +
      '<title id="ate-intervals-title">ATE 点估计、95% 区间与方差</title><desc id="ate-intervals-description">三幅图使用同一横轴刻度。点表示效应估计，横线表示95%区间，右栏为方差。灰线表示零效应；空心点表示沿用直接效应。</desc>';
    svg += text(0,70,'估计方法',13);
    methods.forEach(([id,label,color],i) => {svg += text(0,top+i*gap+5,label,15,color);});
    panels.forEach((panel,j) => {
      const start = 164+j*344, width = 244, varianceX = start+295;
      const x = v => start+width*(v-scale.lower)/(scale.upper-scale.lower);
      svg += text(start,40,effects[j][1],18,'#203343','font-weight="600"');
      svg += `<rect x="${varianceX-30}" y="85" width="65" height="280" fill="#f3f5f7"/>`;
      svg += text(varianceX+2,70,'方差',13,'#516273','text-anchor="middle"');
      svg += line(x(0),86,x(0),bottom,'#b6c4cf');
      svg += line(start,bottom,start+width,bottom,'#9aabb9');
      scale.ticks.forEach(t => {svg += line(x(t),bottom,x(t),bottom+5,'#9aabb9')+text(x(t),bottom+23,scale.label(t),12,'#516273','text-anchor="middle"');});
      svg += text(start+width/2,411,'ATE 估计值',12,'#516273','text-anchor="middle"');
      panel.forEach((r,i) => {
        const [id,label,color] = methods[i], y=top+i*gap;
        const detail = [
          label, effects[j][1], r.point === null ? '未估计' : estimate(r.point),
          r.structural ? '溢出设定为零，不代表估计精确' : (r.source?.variance || '方差')+' '+number(r.variance),
          r.ci ? `95% ${r.source.interval} [${estimate(r.ci.lower)}, ${estimate(r.ci.upper)}]` : '区间未提供',
          r.reuse ? '按无干扰设定沿用直接效应' : ''
        ].filter(Boolean).join(' · ');
        svg += `<g data-ate-method="${id}" data-effect="${effects[j][0]}"><title>${escape(detail)}</title>`;
        if (r.point === null) svg += text(start+width/2,y+4,'未估计',13,'#718093','text-anchor="middle"');
        else if (r.structural) {
          svg += `<path d="M${x(0)} ${y-5}l5 5-5 5-5-5z" fill="white" stroke="${color}" stroke-width="1.5"/>`+text(x(0)+12,y+4,'设定为 0',11);
        } else {
          if (r.ci) svg += line(x(r.ci.lower),y,x(r.ci.upper),y,color,1.7)+line(x(r.ci.lower),y-4,x(r.ci.lower),y+4,color,1.5)+line(x(r.ci.upper),y-4,x(r.ci.upper),y+4,color,1.5);
          svg += `<circle cx="${x(r.point)}" cy="${y}" r="4.2" fill="${r.reuse?'white':color}" stroke="${color}" stroke-width="1.6"/>`;
          if (r.reuse) svg += text(start+width,y-10,'同直接效应',10.5,'#718093','text-anchor="end"');
          else if (!r.ci) svg += text(start+width,y-10,'区间未提供',10.5,'#718093','text-anchor="end"');
        }
        svg += text(varianceX+2,y+4,number(r.variance),13,'#203343','text-anchor="middle"')+'</g>';
      });
    });
    svg += '</svg>';
    return '<figure class="ate-interval-figure" data-current-figure="ate-uncertainty"><div class="ate-interval-heading"><h4>'+heading+'</h4><span>● 点估计　━ 95% 区间</span></div>'+
      svg+'</figure>';
  };
})();
