/* Dynamic ATE intervals from this run's typed uncertainty; no reference data. */
(() => {
  'use strict';
  const finite = x => typeof x === 'number' && Number.isFinite(x);
  const escape = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const methods = [
    ['current_ipfn','iPFN'], ['causalpfn','CausalPFN'], ['f-z2','Fisher (F-z2)'],
    ['lin-z2','Lin (Lin-z2)'], ['kernel-old','Kernel prior'], ['kernel-new','Calibrated kernel'],
    ['non-interference','无干扰 OLS']
  ];
  const paperEffects = [{id:'direct',label:'直接效应'}, {id:'spillover',label:'溢出效应'}, {id:'total',label:'局部总效应'}];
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
  function result(row, spec) {
    const effect = spec.id;
    const direct = row?.paper_effects?.direct;
    const reuse = !spec.reviewed && effect === 'total' && ['non-interference', 'causalpfn'].includes(row?.method_id) &&
      direct?.state === 'ESTIMATED' && finite(direct.estimate);
    const supported = row?.method_id !== 'causalpfn' || effect === 'direct' || reuse;
    const value = supported ? (reuse ? direct : row?.paper_effects?.[spec.key || effect]) : null;
    const notApplicable = row?.method_id === 'causalpfn' && direct?.state === 'ESTIMATED' &&
      (!supported || value?.state === 'NOT_APPLICABLE');
    const point = value?.state === 'ESTIMATED' && finite(value.estimate) ? value.estimate : null;
    const u = value?.uncertainty;
    const structural = row?.method_id === 'non-interference' && effect === 'spillover' && point === 0;
    const source = point !== null && !structural && u?.state === 'AVAILABLE' ? sources.get(u.kind) : null;
    const variance = source && finite(u.variance) && u.variance >= 0 ? u.variance : null;
    const ci = source && u.interval?.kind === source.intervalKind && u.interval.level === .95 &&
      finite(u.interval.lower) && finite(u.interval.upper) && u.interval.lower <= u.interval.upper ? u.interval : null;
    return {point, variance, ci, reuse, structural, source, notApplicable, reviewed:spec.reviewed};
  }
  function axis(values) {
    let lo = Math.min(0, ...values), hi = Math.max(0, ...values);
    if (lo === hi) { lo -= 1; hi += 1; }
    const padding = (hi-lo)*.07; lo -= padding; hi += padding;
    const unit = 10**Math.floor(Math.log10((hi-lo)/4));
    const step = [1,2,5,10].map(x => x*unit).find(x => x >= (hi-lo)/4);
    const lower = Math.floor(lo/step)*step, upper = Math.ceil(hi/step)*step;
    const ticks = Array.from({length:Math.round((upper-lower)/step)+1}, (_,i) => (Math.round(lower/step)+i)*step);
    return {lower, upper, ticks, label:v => Math.abs(v)<step*1e-8 ? '0' : Number(v.toPrecision(3)).toString()};
  }
  // One linear scale across all rows in each figure. Percentages let the
  // individual tracks resize without stretching the glyphs or their labels.
  function plot(rows) {
    const values = rows.flatMap(r => [r.point, r.ci?.lower, r.ci?.upper]).filter(finite);
    if (!values.length) return null;
    const {lower, upper, ticks, label} = axis(values);
    const x = v => 8 + 84 * (v-lower)/(upper-lower) + '%';
    const grid = ticks.map(t => `<line class="ate-grid${t===0?' ate-zero':''}" x1="${x(t)}" x2="${x(t)}" y1="0" y2="100%"/>`).join('');
    const labels = ticks.map(t =>
      `<text x="${x(t)}" y="18" text-anchor="middle">${escape(label(t))}</text>`
    ).join('');
    const axisHTML = `<svg class="ate-ticks" aria-hidden="true">${labels}</svg>`;
    function mark(r, info) {
      let drawing = '';
      if (!finite(r.point)) drawing = '<text x="50%" y="50%" dy=".35em" text-anchor="middle">'+(r.notApplicable?'不适用':'未估计')+'</text>';
      else if (r.structural) {
        drawing = `<svg x="${x(0)}" y="50%" overflow="visible"><path d="M0 -5 5 0 0 5 -5 0Z" fill="white" stroke="currentColor" stroke-width="1.6"/></svg>`;
      } else {
        if (r.ci) {
          const a = x(r.ci.lower), b = x(r.ci.upper);
          drawing = `<g class="ate-whisker"><line x1="${a}" y1="50%" x2="${b}" y2="50%"/>
            <line x1="${a}" y1="36%" x2="${a}" y2="64%"/><line x1="${b}" y1="36%" x2="${b}" y2="64%"/></g>`;
        }
        drawing += `<circle cx="${x(r.point)}" cy="50%" r="4.6" stroke="${r.reuse?'currentColor':'white'}" stroke-width="${r.reuse?2:1.2}" fill="${r.reuse?'white':'currentColor'}"/>`;
      }
      if (info) drawing = `<g data-ate-method="${info.id}" data-effect="${info.effect}"><title>${escape(info.detail)}</title>${drawing}</g>`;
      return `<svg class="ate-line" aria-hidden="true">${finite(r.point)?grid:''}${drawing}</svg>`;
    }
    return {axis:axisHTML, mark};
  }
  function describe(r,label,effect) {
    if (r.notApplicable) return label+' · '+effect+(r.reviewed
      ? ' · 不适用，CausalPFN 仅估计 S=0 时的直接效应' : ' · 不适用，CausalPFN 不单独估计溢出效应');
    const estimate = typeof window.estimateNumber === 'function' ? window.estimateNumber : number;
    return [
      label, effect, r.point === null ? '未估计' : estimate(r.point),
      r.structural ? '溢出设定为零，不代表估计精确' : (r.source?.variance || '方差')+' '+number(r.variance),
      r.ci ? `95% ${r.source.interval} [${estimate(r.ci.lower)}, ${estimate(r.ci.upper)}]` : '区间未提供',
      r.reuse ? '按无干扰设定沿用直接效应' : ''
    ].filter(Boolean).join(' · ');
  }
  window.ateUncertaintyHTML = (rows, specs=paperEffects) => {
    const byMethod = new Map(rows.map(row => [row.method_id,row]));
    const effects = specs.map(spec=>{
      const short = spec.id === 'direct' ? '直接' : spec.id === 'spillover' ? '溢出' :
        spec.label === '联合对比' ? '联合' : '总效应';
      return [spec.id, spec.target ? short+' '+spec.formula.replaceAll(' ','') : spec.label];
    });
    const panels = specs.map(spec => methods.map(([id]) => result(byMethod.get(id),spec)));
    const scale = plot(panels.flat());
    if (!scale) return '';
    const names = methods.map(([id,label]) => `<span data-series="${id}">${id==='current_ipfn'?'<b class="ipfn-label">iPFN</b>':escape(label)}</span>`).join('');
    const tabs = effects.map(([effect,label],i) => `<button type="button" data-view="${effect}" aria-pressed="${i===0}">${label}</button>`).join('');
    const plots = panels.map((panel,j) => {
      const [effect,name] = effects[j];
      const marks = panel.map((r,i) => {
        const [id,label] = methods[i], spec = specs[j];
        let detail = describe(r,label,spec.target ? spec.label+'（识别目标 '+spec.formula+'）' : name);
        if (spec.reference) {
          const ref = result(byMethod.get(id),spec.reference);
          if (ref.point !== null) detail += '。'+describe(ref,'参考',spec.reference.formula);
        }
        return `<button type="button" class="ate-track" data-series="${id}" aria-label="${escape(detail)}" aria-pressed="false">
          ${scale.mark(r,{id,effect,detail})}</button>`;
      }).join('');
      return `<div class="ate-column" data-effect="${effect}"><strong class="ate-col-heading">${name}</strong>${marks}${scale.axis}</div>`;
    }).join('');
    const variances = panels.map((panel,j) => {
      const cells = panel.map((r,i) => `<span data-series="${methods[i][0]}">${r.notApplicable?'不适用':number(r.variance)}</span>`).join('');
      return `<div class="ate-variance" data-effect="${effects[j][0]}"><strong>${effects[j][1]}</strong>${cells}</div>`;
    }).join('');
    return `<figure class="ate-interval-figure" data-current-figure="ate-uncertainty" data-view="direct" aria-labelledby="ate-intervals-title">
      <div class="ate-interval-heading"><h4 id="ate-intervals-title">ATE 点估计与不确定性</h4></div>
      <div class="ate-tabs" role="group" aria-label="选择查看的效应">${tabs}</div>
      <div class="ate-matrix">
        <div class="ate-names"><strong class="ate-col-heading">估计方法</strong>${names}</div>
        ${plots}
        <div class="ate-variances"><strong>估计方差</strong>${variances}</div>
      </div>
      <figcaption>
        <span class="ate-key-point">点估计</span><span class="ate-key-ci">95% 区间</span><span class="ate-key-zero">零效应（0）</span>
        ${panels.flat().some(r=>r.reuse)?'<span class="ate-key-reuse">同直接效应</span>':''}
        ${panels.flat().some(r=>r.structural)?'<span class="ate-key-fixed">设定为 0</span>':''}
        <span class="ate-axis-name">横轴为 ATE 估计值</span>
      </figcaption>
      <output class="ate-detail" hidden></output>
    </figure>`;
  };

  // The report is rebuilt after baseline retries. Delegate to the stable host.
  const host = window.document?.querySelector('#baseline-results');
  function inspect(figure, track) {
    const detail = figure.querySelector('.ate-detail');
    detail.hidden = !track;
    detail.textContent = track?.getAttribute('aria-label') || '';
    for (const cell of figure.querySelectorAll('[data-series]')) {
      cell.classList.toggle('is-inspected', cell.dataset.series === track?.dataset.series);
    }
  }
  function choose(figure, track) {
    const selected = figure.querySelector('.ate-track[aria-pressed="true"]');
    if (selected) selected.setAttribute('aria-pressed','false');
    if (track) track.setAttribute('aria-pressed','true');
    inspect(figure,track);
  }
  function showEffect(figure, effect) {
    figure.dataset.view = effect;
    for (const tab of figure.querySelectorAll('.ate-tabs button')) {
      tab.setAttribute('aria-pressed',String(tab.dataset.view===effect));
    }
  }
  host?.addEventListener('click',event => {
    const figure = event.target.closest('.ate-interval-figure');
    if (!figure) return;
    const tab = event.target.closest('.ate-tabs button');
    if (tab) {
      showEffect(figure,tab.dataset.view);
      choose(figure,null);
      return;
    }
    const track = event.target.closest('.ate-track');
    // Preserve the selected effect when a wide figure switches to tabs.
    if (track) showEffect(figure,track.closest('.ate-column').dataset.effect);
    choose(figure,track?.getAttribute('aria-pressed')==='false'?track:null);
  });
  for (const name of ['pointerover','focusin','pointerout','focusout']) {
    host?.addEventListener(name,event => {
      const track = event.target.closest('.ate-track');
      if (!track || event.pointerType==='touch') return;
      const figure = track.closest('figure');
      if (!figure.querySelector('.ate-track[aria-pressed="true"]')) {
        inspect(figure,name.endsWith('out') ? null : track);
      }
    });
  }
  host?.addEventListener('keydown',event => {
    const figure = event.target.closest('.ate-interval-figure');
    if (!figure) return;
    if (event.key==='Escape') choose(figure,null);
    const track = event.target.closest('.ate-track');
    if (!track || !['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)) return;
    const column = track.closest('.ate-column');
    const adjacent = event.key==='ArrowLeft' ? column.previousElementSibling : column.nextElementSibling;
    const next = event.key==='ArrowUp' ? track.previousElementSibling :
      event.key==='ArrowDown' ? track.nextElementSibling :
      adjacent?.matches('.ate-column') && adjacent.querySelector('[data-series="'+track.dataset.series+'"]');
    event.preventDefault();
    if (!next || !next.matches('.ate-track')) return;
    choose(figure,null);
    showEffect(figure,next.closest('.ate-column').dataset.effect);
    next.focus({preventScroll:true});
  });
})();
