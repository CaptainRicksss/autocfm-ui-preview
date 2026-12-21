/* The selected contrast belongs to the verified question. The three
   standard effects are additional comparisons, never a fallback answer. */
(function (root) {
  'use strict';
  const text = x => typeof x === 'string' ? x.trim() : '';
  const arm = a => Array.isArray(a) && a.length === 2 && a.every(n => n === 0 || n === 1);
  const sameArm = (a,b) => a[0] === b[0] && a[1] === b[1];
  const pair = t => arm(t?.first) && arm(t?.second) && !sameArm(t.first,t.second);
  const samePair = (a,b) => sameArm(a.first,b.first) && sameArm(a.second,b.second);

  // The first bit is own treatment. The second bit is neighbor exposure.
  function describe(t, en=false, stores=false) {
    const tr = (zh,english) => en ? english : zh;
    const difference = tr('平均结果差','Mean difference');
    if (!pair(t) || t.exposure !== 'STRICT_MAJORITY_TIES_LOW') return {title:difference, condition:''};
    const [ownA,exposureA] = t.first, [ownB,exposureB] = t.second;
    const share = high => (stores ? '合作门店启用率' : tr('邻居参与比例','Neighbors treated')) + (high ? ' > 50%' : ' ≤ 50%');
    const own = treated => stores ? (treated ? '本店启用' : '本店未启用') :
      (treated ? tr('本人参与','Treated') : tr('本人未参与','Untreated'));
    const effect = (label, english, condition) => ({effectLabel:label,title:tr('平均'+label,english),condition});
    if (exposureA === exposureB && ownA > ownB)
      return effect('直接效应','Average direct effect',share(exposureA));
    if (ownA === ownB && exposureA > exposureB)
      return effect('溢出效应','Average spillover effect',own(ownA));
    if (ownA > ownB && exposureA > exposureB)
      return effect('局部总效应','Average local total effect',stores ? '本店启用，合作门店从 ≤ 50% 升至 > 50%' : tr('本人参与，邻居从 ≤ 50% 升至 > 50%','Both treatment and exposure increase'));
    const state = (treatment,high) => own(treatment) + tr('，',', ') + share(high);
    return {title:difference,condition:'(' + state(ownA,exposureA) + ') − (' + state(ownB,exposureB) + ')'};
  }

  function question(run) {
    const rows = run.queries || [];
    const selected = rows.find(row => row.query_id === run.query_id);
    const goal = selected?.business_goal;
    const part = run.result.parts?.[0];
    return text(goal) || text(goal?.value) || text(part?.question) || text(part?.target?.question)
      || (rows.length <= 1 ? text(run.case?.question) : '');
  }

  // Show the two predictions behind the signed difference, using exactly
  // the saved population weights and [00, 01, 10, 11] column order.
  function scorePair(estimate, target, value) {
    const {arm_means:means, node_ids:ids} = estimate;
    const weights = target.unit_weights;
    if (!Array.isArray(means) || !Array.isArray(weights) || !Array.isArray(ids) ||
        !means.length || means.length !== ids.length || ids.length !== weights.length ||
        !ids.every((id,i) => id === target.node_ids?.[i]) ||
        !weights.every(w => Number.isFinite(w) && w >= 0) ||
        Math.abs(weights.reduce((a,b)=>a+b,0)-1) > 1e-9) return null;
    const mean = ([own,exposure]) => means.reduce((sum,row,i) => {
      const v = row?.[2*own+exposure];
      return !weights[i] ? sum : Number.isFinite(v) ? sum + weights[i]*v : NaN;
    },0);
    const first = mean(target.first), second = mean(target.second);
    return Math.abs(first-second-value) < 1e-9 ? [first,second] : null;
  }

  function summary(run, state) {
    const id = run?.result;
    if (run?._route || id?.independent_replay !== true || !id.query_id || id.query_id !== run.query_id ||
        !['ready','complete'].includes(state)) return null;
    if (id.state === 'BUNDLE_COMPLETE') {
      if (id.parts?.length !== 1 || id.parts[0]?.state !== 'POINT' || id.parts[0].independent_replay !== true) return null;
    } else if (id.state !== 'POINT') return null;

    const label = question(run);
    const en = run.case?.response_language === 'en';
    const base = {label, en, synthetic:run.synthetic_data === true};
    if (state === 'ready') {
      const req = run.public_request;
      const target = req?.context?.target;
      if (req?.kind !== 'DATA_ALIGNMENT' || req.context?.query !== id.query_id ||
          !label || !target?.evaluation_population?.length) return null;
      return {...base, count:target.evaluation_population.length};
    }

    const link = run.identified_contrast;
    const report = run.estimate?.estimate;
    const t = report?.estimand;
    if (!link || link.query_id !== id.query_id || run.estimate?.state !== 'ESTIMATED' ||
        !pair(t) || !pair(link) || !samePair(t,link) || !link.population_size || link.population_size !== t.population?.length ||
        !Number.isFinite(report.estimate)) return {en,unlinked:true};
    const ci = report.credible_interval;
    const interval = ci?.kind === 'MODEL_POSTERIOR_CREDIBLE' && ci.level === .95 &&
      Number.isFinite(ci.lower) && Number.isFinite(ci.upper) && ci.lower <= ci.upper ? ci : null;
    const match = Array.isArray(report.effect_results) && report.effect_results.find(row => pair(row) && samePair(row,t));
    // A single arm pair cannot have two answers for the same population.
    if (match && (!Number.isFinite(match.estimate) ||
        Math.abs(match.estimate-report.estimate) > 1e-10*Math.max(1,Math.abs(report.estimate)))) {
      return {en,unlinked:true};
    }
    const stores = base.synthetic && !en && t.exposure === 'STRICT_MAJORITY_TIES_LOW' &&
      ['合作门店','启用','助手','经营表现评分'].every(term => label.includes(term));
    const description = describe(t,en,stores);
    const shortQuestion = stores && description.effectLabel === '直接效应'
      ? '当启用助手的合作门店'+(t.first[1] ? '超过一半' : '不超过一半')+'时，本店启用助手与不启用相比，经营表现评分平均相差多少分？' : '';
    return {...base, ...description, stores, shortQuestion, matchedEffect:match?.effect_id,
      scores:shortQuestion ? scorePair(run.estimate,t,report.estimate) : null,
      count:link.population_size, equal:link.weighting === 'uniform',
      value:report.estimate, interval};
  }

  function element(tag, cls, value) {
    const el = document.createElement(tag);
    el.className = cls;
    if (value) el.textContent = value;
    return el;
  }

  function render(run, state, format) {
    const card = document.getElementById('id-handoff');
    const back = document.getElementById('id-estimate-return');
    const item = summary(run,state);
    for (const el of [card,back]) { el.hidden = true; el.replaceChildren(); }
    if (!item) return;
    const tr = (zh,en) => item.en ? en : zh;
    if (item.unlinked) {
      card.hidden = false;
      card.append(element('p','id-handoff-note',tr('无法核对估计值与原问题的对应关系。下表仅供参考。',
        'The estimate could not be matched to the original question. The table shows reference comparisons.')));
      return;
    }
    // The reviewed contrast is returned to Identification only.
    if (!Number.isFinite(item.value)) return;
    const value = (item.value > 0 ? '+' : '') + (item.value === 0 ? '0' : format(item.value));
    const anchor = element('a','id-handoff-link',tr('查看估计详情 →','View estimate →'));
    anchor.href = root.WorkbenchRouter?.urlFor('estimation','estimation-readiness') || '/estimation#estimation-readiness';
    Object.assign(anchor.dataset,{siteView:'workbench',workbenchRoute:'estimation',siteAnchor:'estimation-readiness'});
    back.append(element('span','',[item.title,item.condition].filter(Boolean).join(' · ')),
      element('strong','',value),anchor);
    back.hidden = false;
  }

  root.IdentificationHandoff = {summary,render,describe};
})(typeof window === 'undefined' ? module.exports : window);
