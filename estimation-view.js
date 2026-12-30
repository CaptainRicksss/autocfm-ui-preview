/* ITE/ATE tables and optional baseline receipts. */
(() => {
  'use strict';
  const legacyEstimationHTML = window.estimationHTML;
  const paperEffects = [
    {id:'direct', label:'直接效应', subtitle:'邻居参与比例不超过一半时，本人从未参与到参与的变化'},
    {id:'spillover', label:'溢出效应', subtitle:'本人已参与时，邻居参与比例从不超过一半到超过一半的变化'},
    {id:'total', label:'局部总效应', subtitle:'本人从未参与到参与，邻居参与比例同时从不超过一半到超过一半的变化'}
  ];
  const iteMethods = ['kernel-old','kernel-new','hinet','hypersci','tnet'];
  const ateMethods = ['f-z2','lin-z2','causalpfn','non-interference','kernel-old','kernel-new'];
  const labels = {'current_ipfn':'iPFN',causalpfn:'CausalPFN','non-interference':'Non-interference OLS','kernel-old':'Kernel prior','kernel-new':'Calibrated kernel',
    'f-z2':'F-z2','lin-z2':'Lin-z2',hinet:'HINet',hypersci:'HyperSCI*',tnet:'Stabilized TNet'};
  const referenceNumbers = {hinet:[1],hypersci:[2],tnet:[3],
    'f-z2':[4],'lin-z2':[4],causalpfn:[5],'non-interference':[6],
    'kernel-old':[7],'kernel-new':[7]};
  const references = {
    1: {author:'D. Caljon, J. Van Belle, and W. Verbeke', title:'Estimating Treatment Effects in Networks under Unknown Exposure Mappings',
      href:'https://arxiv.org/abs/2510.21457v2', publication:'arXiv:2510.21457v2, 2026.'},
    2: {author:'J. Ma et al.', title:'Learning Causal Effects on Hypergraphs',
      href:'https://doi.org/10.1145/3534678.3539299', publication:'KDD, 2022.'},
    3: {author:'W. Chen et al.', title:'Doubly Robust Causal Effect Estimation under Networked Interference via Targeted Learning',
      href:'https://proceedings.mlr.press/v235/chen24c.html', publication:'ICML, 2024.'},
    4: {author:'M. Gao and P. Ding', title:'Causal inference in network experiments: Regression-based analysis and design-based properties',
      href:'https://doi.org/10.1016/j.jeconom.2025.106119', publication:'Journal of Econometrics, 2025.'},
    5: {author:'V. Balazadeh Meresht et al.', title:'CausalPFN: Amortized Causal Effect Estimation via In-Context Learning',
      href:'https://proceedings.neurips.cc/paper_files/paper/2025/hash/e3d3db07c1bfb63e1d0b998996de1d12-Abstract-Conference.html',
      publication:'NeurIPS, 2025.'},
    6: {author:'D. A. Freedman', title:'On Regression Adjustments in Experiments with Several Treatments',
      href:'https://doi.org/10.1214/07-AOAS143', publication:'The Annals of Applied Statistics, 2008.'},
    7: {author:'H. Zhu et al.', title:'Integrating Active Learning in Causal Inference with Interference: A Novel Approach in Online Experiments',
      href:'https://arxiv.org/abs/2402.12710', publication:'arXiv:2402.12710, 2024.', related:true}
  };
  const finite = x => typeof x === 'number' && Number.isFinite(x);
  const value = row => row?.state === 'ESTIMATED' && finite(row.estimate) ? row.estimate : null;
  const seconds = x => finite(x) && x > 0 ?
    (x < 1 ? (x * 1000).toPrecision(3) + ' ms' : x.toFixed(3) + ' s') : '—';
  const pending = e => ['BASELINES_RUNNING','RUNTIME_RUNNING'].includes(e.completion);
  const formula = pair => Array.isArray(pair?.first) && Array.isArray(pair.second)
    ? pair.first.join('') + ' − ' + pair.second.join('') : '';
  // The bundled checkpoint uses the same three contrasts for the primary
  // tables, comparisons and plot, with or without prior identification.
  // Keep the verified question separate, including its own node and interval.
  function checkpointTarget(e) {
    const t = e.estimand;
    if (!t?.identified_effect || !window.EstimationExample?.matchesBundle?.(e)) return null;
    const pair = formula(t);
    const selected = e.effect_results.find(r => r.effect_id === t.identified_effect && pair && formula(r) === pair);
    return {pair, selected};
  }
  function effectsFor(e) {
    const target = e.estimand, key = target?.identified_effect;
    if (!key || checkpointTarget(e)) return paperEffects;
    const [t,s] = target.first, [u,v] = target.second;
    const id = s === v ? 'direct' : t === u ? 'spillover' : 'total';
    const r = e.effect_results.find(item => item.effect_id === key);
    const label = id === 'direct' ? (s ? '高暴露' : '低暴露')+'直接效应' :
      id === 'spillover' ? (t ? '参与时' : '未参与时')+'溢出效应' :
      t === s && u === v ? '局部总效应' : '联合对比';
    const subtitle = '本人参与状态从 '+u+' 到 '+t+'，邻居参与过半状态从 '+v+' 到 '+s;
    return paperEffects.map(spec => {
      // Only the identified contrast is subject to the reviewed target's
      // support rules. Standard references retain the 8770 paper convention.
      if (spec.id !== id) return spec;
      const saved = e.effect_results.find(item => item.effect_id === id);
      return {...spec, reviewed:true, target:true, label, subtitle, formula:formula(target),
        key:r && formula(r) === formula(target) ? key : 'unavailable',
        reference:key === 'selected' ? {...spec, formula:formula(saved)} : null};
    });
  }
  function targetNote(e, effects = effectsFor(e)) {
    const checkpoint = checkpointTarget(e);
    if (checkpoint) {
      const {pair, selected} = checkpoint;
      const point = selected?.estimate;
      if (!finite(point)) return '原题的平均效应未估计。下表按标准三项效应展示。';
      const interval = e.branch !== 'regional_ensemble' && intervalText(selected.credible_interval);
      return '原题（'+esc(pair)+'）的平均效应为 '+estimateNumber(point)+
        (interval ? '，95% 后验可信区间 '+interval : '')+'。下表按标准三项效应展示。';
    }
    const target = effects.find(s=>s.target);
    return target ? '本次识别目标为'+esc(target.label)+'（'+esc(target.formula)+'）。其余结果仅供参考。' : '';
  }
  const effectResult = (row,spec) => {
    if (!spec.reviewed && row?.method_id === 'causalpfn') return spec.id === 'spillover' ? null : row.paper_effects?.direct;
    return row?.paper_effects?.[spec.key || spec.id];
  };
  const effectValue = (row,spec) => value(effectResult(row,spec));
  const limitation = {
    OBSERVED_TREATMENT_GROUP_MISSING:'有结局记录的节点中，需同时包含处理组和对照组',
    NETWORK_TREATMENT_GROUP_MISSING:'全网需同时包含处理组和对照组',
    SECOND_OUTCOME_REQUIRED:'至少需要两个有结局记录的节点',
    empty_target_arm:'评价人群缺少该效应所需的处理与邻居暴露组合',
    contrast_not_estimable:'当前协变量与分组无法分离该效应',
    own_treatment_contrast_not_estimable:'当前观测无法单独估计自身处理效应',
    'Original official CausalPFN checkpoint is missing':'缺少 CausalPFN 官方权重',
    'Classical baseline requires the full equal-weight population':'旧版未计算该人群，点击补算即可重新估计',
    'Paper contrast is not estimable on these observations':'当前观测不足以估计该效应'
  };
  const effectReason = (row,spec) => {
    const r = effectResult(row,spec);
    if (row?.method_id === 'causalpfn' && r?.state === 'NOT_APPLICABLE') return 'CausalPFN 仅支持 S=0 时的直接效应';
    if(row?.method_id==='causalpfn'&&spec.id==='spillover')return 'CausalPFN 不单独估计溢出效应';
    const reason = r?.reason || row?.reason;
    if (Object.hasOwn(limitation,reason)) return limitation[reason];
    if (r?.state === 'NOT_APPLICABLE' || row?.state === 'NOT_APPLICABLE') return '不适用';
    return reason || '未返回有效结果';
  };
  function primaryRow(e) {
    const row = (e.comparison?.rows || []).find(r => r.method_id === 'current_ipfn') || {};
    const paper_effects = {...row.paper_effects};
    for (const r of e.effect_results) {
      const saved = paper_effects[r.effect_id];
      const effect = {...saved, state:finite(r.estimate) ? 'ESTIMATED' : 'UNAVAILABLE', estimate:r.estimate,
        per_node_effects:r.node_effects ?? saved?.per_node_effects};
      const previous = saved && saved.estimate === r.estimate && saved.uncertainty?.kind === 'MODEL_POSTERIOR_VARIANCE'
        && saved.uncertainty.state === 'AVAILABLE' ? saved.uncertainty : null;
      const variance = r.posterior_variance ?? previous?.variance;
      const interval = r.credible_interval ?? previous?.interval;
      const hasVariance = finite(variance) && variance >= 0;
      delete effect.uncertainty;
      if (e.branch !== 'regional_ensemble' && (hasVariance || intervalText(interval))) {
        effect.uncertainty = {state:'AVAILABLE',kind:'MODEL_POSTERIOR_VARIANCE',
          variance:hasVariance ? variance : undefined, interval};
      }
      paper_effects[r.effect_id] = effect;
    }
    return {...row, method_id:'current_ipfn', label:row.label || 'iPFN',
      state:finite(e.estimate) ? 'ESTIMATED' : 'UNAVAILABLE', estimate:e.estimate,
      per_node_effects:e.node_effects,
      seconds:row.seconds ?? e.primary_seconds,
      seconds_scope:row.seconds_scope || (finite(e.primary_seconds) ? 'SINGLE_ONLINE_PREDICTION_EXCLUDES_LOADING_NOT_REPEATED_BENCHMARK' : null),
      paper_effects};
  }
  const methodLabel = row => labels[row.method_id] || row.label || row.method_id;
  function nodeValues(row, effect, ids) {
    const result = effectResult(row,effect), nodes = result?.per_node_effects;
    if (result?.state !== 'ESTIMATED' || !Array.isArray(nodes?.node_ids) ||
        !Array.isArray(nodes.values) || nodes.values.length !== nodes.node_ids.length ||
        !ids.length || new Set(ids).size !== ids.length || !nodes.values.every(finite)) return null;
    const map = new Map(nodes.node_ids.map((id,i) => [id,nodes.values[i]]));
    if (row.method_id !== 'current_ipfn' && map.size !== ids.length) return null;
    return map.size === nodes.node_ids.length && ids.every(id => map.has(id)) ? map : null;
  }
  function paperRows(e, methods) {
    const byMethod = new Map((e.comparison?.rows || []).map(row => [row.method_id, row]));
    return [primaryRow(e), ...methods.map(method_id => byMethod.get(method_id) || {method_id,state:'NOT_RUN'})];
  }
  // The primary result and method comparison can inspect different objects.
  // Each selector keeps the report and rows that rendered its own table.
  const itePanels = new Map();
  // One server record per user and method, shared across reports and tables.
  const comparedMethods = [...new Set(['current_ipfn', ...iteMethods, ...ateMethods])];
  let votes = null, likeError = '', refreshTimer, readingLikes = false, voteVersion = 0;
  const savingLikes = new Set();
  const likeHeading = '<th scope="col" class="baseline-like-cell">点赞</th>';
  const thumb = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M7 10H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2zM7 10l4.5-6.5a1.5 1.5 0 0 1 2.7 1.2L13 9h6a2 2 0 0 1 2 2.4l-1.4 7a2 2 0 0 1-2 1.6H7"/></svg>';
  function voteLabel(id) {
    const vote = votes?.[id];
    if (!vote) return labels[id] + ' 的赞数暂未加载';
    return (vote.liked ? '取消点赞 ' : '点赞 ') + labels[id] + '，共 ' + vote.count + ' 赞';
  }
  function likeCellHTML(row, available) {
    if (!available) return '<td class="baseline-like-cell">—</td>';
    const id = row.method_id, vote = votes?.[id], busy = savingLikes.has(id);
    const label = esc(voteLabel(id));
    return '<td class="baseline-like-cell"><button type="button" class="baseline-like" data-baseline-like="' +
      esc(id) + '" aria-pressed="' + !!vote?.liked + '" aria-label="' + label + '" title="' + label +
      '" aria-busy="' + busy + '"' + (!vote || busy ? ' disabled' : '') + '>' + thumb +
      '<span class="baseline-like-count">' + (vote?.count ?? '—') + '</span></button></td>';
  }
  function likeNoteHTML() {
    if (likeError) return esc(likeError) + ' <button type="button" class="text-button" data-like-refresh>重新获取</button>';
    if (!votes) return '正在获取各方法的累计赞数…';
    const total = comparedMethods.filter(id => votes[id].liked).length;
    return '你已赞 <span class="baseline-like-total">' + total +
      '</span> 个方法。同一方法在 ITE 和 ATE 中只计一次，再次点击可取消。';
  }
  function updateLikes() {
    const note = baselineResults.querySelector('.baseline-like-note');
    if (!note) return;
    const message = likeNoteHTML();
    if (note.innerHTML !== message) note.innerHTML = message;
    for (const button of baselineResults.querySelectorAll('[data-baseline-like]')) {
      const id = button.dataset.baselineLike, vote = votes?.[id], busy = savingLikes.has(id);
      button.disabled = !vote || busy;
      button.setAttribute('aria-busy', String(busy));
      button.setAttribute('aria-pressed', String(!!vote?.liked));
      const label = voteLabel(id);
      button.setAttribute('aria-label', label);
      button.title = label;
      const count = button.querySelector('.baseline-like-count');
      const value = String(vote?.count ?? '—');
      if (count.textContent !== value) count.textContent = value;
    }
  }
  async function fetchLikes(body) {
    const {methods} = await window.AutoCFMAPI.request('/api/method-likes', body, {signal:AbortSignal.timeout(10000)});
    if (!comparedMethods.every(id => {
      const vote = methods?.[id];
      return typeof vote?.liked === 'boolean' && Number.isSafeInteger(vote.count) && vote.count >= Number(vote.liked);
    })) throw Error('Invalid method counts');
    return methods;
  }
  function likesVisible() {
    return !document.hidden && baselineResults.querySelector('.baseline-like-note')?.getClientRects().length;
  }
  function scheduleRefresh() {
    clearTimeout(refreshTimer);
    if (likesVisible()) refreshTimer = setTimeout(refreshLikes, 5000);
  }
  async function refreshLikes() {
    clearTimeout(refreshTimer);
    if (!likesVisible() || readingLikes || savingLikes.size) return;
    readingLikes = true;
    const version = voteVersion;
    try {
      const methods = await fetchLikes();
      // Never let a read started before a button press undo that press.
      if (version !== voteVersion) return;
      votes = methods;
      likeError = '';
    } catch (error) {
      if (version !== voteVersion) return;
      likeError = error.status === 404 ? '当前服务尚未接入累计点赞。' :
        votes ? '赞数暂未更新，显示上次获取的结果。' : '暂时无法获取赞数。';
    } finally {
      readingLikes = false;
      updateLikes();
      if (!likeError) scheduleRefresh();
    }
  }
  async function likeMethod(event) {
    if (event.target.closest('[data-like-refresh]')) return refreshLikes();
    const button = event.target.closest('[data-baseline-like]');
    if (!button || button.disabled || !votes) return;
    const id = button.dataset.baselineLike;
    if (savingLikes.has(id)) return;
    savingLikes.add(id);
    voteVersion++;
    updateLikes();
    try {
      const methods = await fetchLikes({method_id:id, liked:!votes[id].liked});
      // Other methods may have their own writes in flight.
      votes[id] = methods[id];
      likeError = '';
    } catch (error) {
      likeError = error.status === 401 ? '请允许本站使用 Cookie 后重新获取赞数。' : '点赞状态未确认，请重新获取赞数。';
      if (likesVisible()) window.IDWorkspace?.toast(likeError);
    } finally {
      savingLikes.delete(id);
      updateLikes();
      if (!event.detail && document.activeElement === document.body) button.focus({preventScroll:true});
      scheduleRefresh();
    }
  }
  const warmedReceipt = row => row.receipt?.call_count===1 && row.receipt.warmup_calls===1 &&
    row.receipt.seconds_scope==='SINGLE_PAPER_DISPATCH_AFTER_WARMUP_EXCLUDES_LOADING';
  const warmedRuntime = e => e.runtime_comparison?.version==='ipfn-warmed-single-call-runtime-1';
  const singleRuntime = e => warmedRuntime(e) || e.runtime_comparison?.version==='ipfn-single-call-runtime-1';
  function threadWarning(row) {
    const env=row.receipt?.environment;
    if(env?.threads_verified!==false)return null;
    const multi=env.verification_status==='MULTITHREADED'||
      (env.threadpools||[]).some(p=>p.num_threads>1)||env.torch_threads>1||env.torch_interop_threads>1;
    return multi?'多线程计时':'线程状态未验证';
  }
  function singleTiming(e,row,allowUnverified=false) {
    if(threadWarning(row) && !allowUnverified) return null;
    const runtime=e.runtime_comparison;
    if(singleRuntime(e)) {
      const t=(runtime.rows || []).find(x=>x.method_id===row.method_id);
      if(warmedRuntime(e)&&(!warmedReceipt(row)||runtime.warmup_calls!==1||runtime.repetitions!==1||t?.seconds!==row.receipt.seconds))return null;
      const reference=allowUnverified&&threadWarning(row)&&t?.reason==='SINGLE_THREAD_ENVIRONMENT_UNVERIFIED';
      return finite(t?.seconds)&&t.seconds>0&&(t.state!=='UNAVAILABLE'||reference)?t.seconds:null;
    }
    if(runtime?.version==='ipfn-online-runtime-1'&&runtime.status!=='NOT_REQUESTED')return null;
    const receipt=row.receipt;
    if(warmedReceipt(row)&&finite(receipt.seconds)&&receipt.seconds>0)return receipt.seconds;
    if(receipt?.call_count===1&&receipt.warmup_calls===0&&
       receipt.seconds_scope==='SINGLE_PAPER_DISPATCH_FRESH_PROCESS_EXCLUDES_LOADING'&&finite(receipt.seconds)&&receipt.seconds>0)return receipt.seconds;
    return row.method_id==='current_ipfn'&&row.seconds_scope==='SINGLE_ONLINE_PREDICTION_EXCLUDES_LOADING_NOT_REPEATED_BENCHMARK'&&finite(row.seconds)&&row.seconds>0?row.seconds:null;
  }
  function timingHTML(e,row) {
    const warning=threadWarning(row);
    if(warning){
      const duration=singleTiming(e,row,true),env=row.receipt.environment;
      const reason=(env.reasons||[]).includes('ACCELERATE_UNVERIFIED')?'此 macOS 未能确认 Accelerate 的单线程状态。':
        warning==='多线程计时'?'检测到计算库或 Torch 配置使用多个线程。':'当前数学库的单线程状态无法验证。';
      return '<span title="'+esc(reason+' 耗时仅供本机参考，不用于单线程速度对照；更新后需重新计算才能取得新的计时记录。')+'">'+
        (duration===null?'—':seconds(duration))+'<small>'+warning+'</small></span>';
    }
    if(singleRuntime(e)) {
      const duration=singleTiming(e,row);
      if (duration === null && row.timing_reason) {
        const reason = row.timing_reason === 'PRIMARY_TIMING_PREDICTION_MISMATCH'
          ? '预热后的预测与本次 iPFN 结果未对齐'
          : 'iPFN 预热计时未完成';
        return '<span title="' + reason + '">未计时</span>';
      }
      const note=warmedReceipt(row)?'预热 1 次后清空查询缓存，正式计算 1 次，覆盖全部节点；不含模型加载、预热、区间计算和绘图':'本次新进程首次调用，计算全部节点；不含模型加载，无预热、无重复计时';
      return duration!==null ? '<span title="'+note+'">'+seconds(duration)+'</span>' : '—';
    }
    const timings = e.runtime_comparison?.version === 'ipfn-online-runtime-1' ? e.runtime_comparison.rows || [] : [];
    const timed = timings.find(t => t.method_id === row.method_id);
    if (timed?.state === 'MEASURED' && finite(timed.median_seconds) && timed.median_seconds > 0) {
      const scope = {direct_at_S0_only:'仅直接效应',
        four_armmeans_under_noninterference:'四种状态预测（无干扰假设）',
        all_units_four_armmeans:'全部节点四种状态预测'}[timed.query_scope] || '';
      const availability = timed.result_status === 'UNAVAILABLE' ? '不可估计；仅记录计算耗时' :
        timed.result_status === 'PARTIAL' ? '部分效应可用' : '';
      return '<span title="' + esc([scope,availability,
        '权重预加载后的重复计算中位数；不含模型加载、区间计算和绘图'].filter(Boolean).join('；')) +
        '">' + seconds(timed.median_seconds) + '</span>';
    }
    if (timed?.state === 'UNAVAILABLE') return '<span title="' + esc(timed.reason || '未取得有效计时') + '">计时失败</span>';
    if (e.runtime_comparison?.status === 'UNAVAILABLE') return '<span title="' +
      esc(e.runtime_comparison.reason || '计时未完成') + '">计时失败</span>';
    const receipt = row.receipt;
    if(warmedReceipt(row)&&finite(receipt.seconds))return '<span title="预热 1 次后清空查询缓存，正式计算 1 次；不含模型加载、预热、区间计算和绘图">'+seconds(receipt.seconds)+'</span>';
    if (receipt?.call_count === 1 && receipt.warmup_calls === 0 &&
        receipt.seconds_scope === 'SINGLE_PAPER_DISPATCH_FRESH_PROCESS_EXCLUDES_LOADING' && finite(receipt.seconds)) {
      return '<span title="本次一次计算全部节点；不含模型加载，无预热、无重复计时">' + seconds(receipt.seconds) + '</span>';
    }
    if (row.method_id === 'current_ipfn' && row.seconds_scope === 'SINGLE_ONLINE_PREDICTION_EXCLUDES_LOADING_NOT_REPEATED_BENCHMARK' && finite(row.seconds)) {
      return '<span title="本次一次预测全部节点；不含模型加载、区间计算和绘图">' + seconds(row.seconds) + '</span>';
    }
    return pending(e) ? '待计时' : '<span title="此记录没有该方法的计时">未计时</span>';
  }
  function iteEffectGuideHTML(e) {
    if (e.estimand?.exposure !== 'STRICT_MAJORITY_TIES_LOW') return '';
    const effects = effectsFor(e);
    const key = '第一位表示本人是否参与，第二位表示邻居参与比例是否超过一半。';
    return '<details class="ite-effect-guide"><summary>查看效应计算方式</summary><p>' + key +
      '1 表示是，0 表示否。恰好一半归入 0。每个两位数代表该情形下的预测结果。</p><dl>' + effects.map(s => {
        const pair = e.effect_results.find(r => r.effect_id === s.id);
        return '<dt>' + esc(s.label) + '</dt><dd>' + esc(s.formula || formula(pair)) + '　' + esc(s.subtitle) +
          (s.reference ? '<br>参考 '+esc(s.reference.formula)+'　'+esc(s.reference.subtitle) : '') + '</dd>';
      }).join('') + '</dl><p>'+(effects.some(s=>s.reference)?'参考口径下，':'')+
        '局部总效应 = 直接效应（10 − 00）+ 溢出效应（11 − 10）。</p></details>';
  }
  function citedMethodHTML(row, scope) {
    const name = row.diagnostics?.target_weighted
      ? '<span title="按评价人群权重拟合，邻居暴露按全网计算">' + esc(methodLabel(row)) + '</span>'
      : esc(methodLabel(row));
    const numbers = referenceNumbers[row.method_id];
    if (row.method_id === 'current_ipfn') return '<span class="ipfn-label">'+name+'</span>';
    if (!scope || !numbers) return name;
    const links = numbers.map(ref => '<a href="#' + scope + '-ref-' + ref +
      '" aria-label="参考文献 ' + ref + '">' + ref + '</a>');
    return name + '<sup class="estimation-citation">[' + links.join(', ') + ']</sup>';
  }
  function methodReferencesHTML(rows, scope) {
    const numbers = [...new Set(rows.flatMap(row => referenceNumbers[row.method_id] || []))].sort((a,b)=>a-b);
    if (!numbers.length) return '';
    return '<div class="estimation-references"><h5>参考文献</h5><ol>' +
      numbers.map(number => {
        const {author, title, href, publication, related} = references[number];
        return '<li id="' + scope + '-ref-' + number + '"><span>[' + number + ']</span> <div>' +
          (related ? '相关文献 · ' : '') +
          esc(author) + '. <a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' +
          esc(title) + '</a>. ' + esc(publication) + '</div></li>';
      }).join('') + '</ol></div>';
  }
  function effectHeadings(effects) {
    return effects.map(s => '<th scope="col" title="' + esc(s.subtitle) + '">' + esc(s.label) +
      (s.target ? '<small>识别目标 '+esc(s.formula)+'</small>' : '') + '</th>').join('');
  }
  function referenceHTML(spec, number, uncertainty) {
    if (!spec.reference || !finite(number)) return '';
    const interval = uncertainty?.interval;
    const detail = uncertainty?.state === 'AVAILABLE' && finite(uncertainty.variance)
      ? '方差 '+estimateNumber(uncertainty.variance) +
        (interval?.level === .95 && finite(interval.lower) && finite(interval.upper)
          ? '，95% 区间 ['+estimateNumber(interval.lower)+', '+estimateNumber(interval.upper)+']' : '') : '';
    return '<small'+(detail ? ' title="'+esc(detail)+'"' : '')+'>参考 '+esc(spec.reference.formula)+'　'+estimateNumber(number)+'</small>';
  }
  function nodeControlHTML(ids, id, selectedNode) {
    const index = ids.indexOf(selectedNode);
    const step = (n,label,disabled) => '<button type="button" data-node-step="'+n+'" aria-controls="'+id+
      '" aria-label="'+label+'" title="'+label+'"'+(disabled?' disabled':'')+'><span>'+label+'</span></button>';
    return '<div class="ite-node-control">' + step(-1,'上一个节点',index===0) +
      '<label for="'+id+'">评价节点</label><select id="'+id+'">' +
      ids.map(node => '<option value="'+esc(node)+'"'+(node===selectedNode?' selected':'')+'>'+esc(node)+'</option>').join('') +
      '</select>' + step(1,'下一个节点',index===ids.length-1) + '<span>共 '+ids.length+' 个节点</span></div>';
  }
  function individualComparisonHTML(e, primary=false) {
    const ids = e.estimand?.population || [];
    const rows = primary ? [primaryRow(e)] : paperRows(e, iteMethods);
    const id = primary ? 'ipfn-ite-node' : 'ite-node';
    const key = JSON.stringify([e.input_digest,e.data_sha256,e.identification_binding_sha256,e.estimand]);
    const previous = itePanels.get(id);
    const node = previous?.key === key && ids.includes(previous.node) ? previous.node : ids[0];
    itePanels.set(id, {key, node, report:e, primary, rows});
    const warmed = warmedRuntime(e) || (!singleRuntime(e) && warmedReceipt(rows[0]));
    const timing = warmed ? '预热 1 次后，记录全部节点计算 1 次的耗时。' : '时间对应本次全部节点的计算。';
    let html = '<section id="' + (primary ? 'ipfn-ite' : 'ite-baselines') + '" class="effect-baseline-panel"><h4>A. 个体效应（ITE）</h4>' +
      '<p class="muted">' + (primary ? '选择评价节点查看个体效应。' : '各方法比较同一个节点的效应，可切换评价节点。') + timing + '</p>';
    if (!ids.length || new Set(ids).size !== ids.length) return html + '<p>本次评价节点尚未完整提供。</p></section>';
    html += nodeControlHTML(ids, id, node);
    html += '<div class="estimate-table-scroll" tabindex="0" role="region" aria-label="ITE 个体效应方法对比">' +
      individualTableHTML(e, primary, rows, node) + '</div>';
    return html + (primary ? iteEffectGuideHTML(e) :
      methodReferencesHTML(rows, 'ite')) + '</section>';
  }
  function individualTableHTML(e, primary, rows, selectedNode) {
    const effects = effectsFor(e);
    const ids = e.estimand.population;
    const showLikes = !primary;
    const target = primary && checkpointTarget(e);
    const node = target?.selected && nodeValues(rows[0], {id:target.selected.effect_id}, ids)?.get(selectedNode);
    const answer = finite(node) ? ' · 原题（'+esc(target.pair)+'） '+estimateNumber(node) : '';
    return (
      '<table class="estimate-table"><caption><span>本次运行 · 节点 ' + esc(selectedNode) + ' 的 ITE'+answer+'</span></caption>' +
      '<thead><tr><th scope="col">方法</th>' +
      effectHeadings(effects) +
      '<th scope="col">时间</th>' + (showLikes ? likeHeading : '') + '</tr></thead><tbody>' + rows.map(row =>
        '<tr><th scope="row">' + citedMethodHTML(row, primary ? null : 'ite') + '</th>' +
        (row.state === 'NOT_RUN' ? '<td colspan="'+(effects.length+1)+'">未计算</td>' :
        !row.paper_effects && Object.hasOwn(limitation,row.reason) ? '<td colspan="'+(effects.length+1)+'">'+esc(limitation[row.reason])+'</td>' : effects.map(s => {
          const map = nodeValues(row,s,ids);
          const reference = s.reference && nodeValues(row,s.reference,ids)?.get(selectedNode);
          const reason = effectResult(row,s)?.state === 'ESTIMATED'
            ? '逐节点结果未提供或节点对应不完整' : effectReason(row,s);
          return '<td class="estimate-number"' + (map ? '' : ' title="' + esc(reason) + '"') +
            '>' + (map ? estimateNumber(map.get(selectedNode)) : '—') + referenceHTML(s,reference) + '</td>';
        }).join('') + '<td class="estimate-number">' + timingHTML(e,row) + '</td>') +
        (showLikes ? likeCellHTML(row, effects.some(s => nodeValues(row,s,ids))) : '') + '</tr>'
      ).join('') + '</tbody></table>');
  }
  function changeNode(event) {
    const control = event.target;
    const state = itePanels.get(control.id);
    if (!state) return;
    const node = state.report.estimand.population[control.selectedIndex];
    if (node === undefined || String(node) !== control.value) return;
    state.node = node;
    const panel = control.closest('.effect-baseline-panel');
    panel.querySelector('[data-node-step="-1"]').disabled = control.selectedIndex === 0;
    panel.querySelector('[data-node-step="1"]').disabled = control.selectedIndex === control.length-1;
    panel.querySelector('.estimate-table-scroll').innerHTML =
      individualTableHTML(state.report, state.primary, state.rows, node);
  }
  function stepNode(event) {
    const button = event.target.closest('[data-node-step]');
    if (!button || button.disabled) return;
    const select = button.parentElement.querySelector('select');
    const next = select.selectedIndex + Number(button.dataset.nodeStep);
    if (next < 0 || next >= select.length) return;
    select.selectedIndex = next;
    select.dispatchEvent(new Event('change',{bubbles:true}));
    if (button.disabled) select.focus({preventScroll:true});
  }
  const primaryResults = document.querySelector('#estimation-result');
  primaryResults.onchange = changeNode;
  primaryResults.addEventListener('click',stepNode);
  const baselineResults = document.querySelector('#baseline-results');
  if (baselineResults) {
    baselineResults.onchange = changeNode;
    baselineResults.addEventListener('click',stepNode);
    baselineResults.onclick = likeMethod;
    new MutationObserver(refreshLikes).observe(baselineResults, {childList:true});
    document.addEventListener('visibilitychange', refreshLikes);
    document.addEventListener('workbench-pagechange', refreshLikes);
    window.addEventListener('focus', refreshLikes);
    window.addEventListener('online', refreshLikes);
    document.getElementById('estimation-real-button')?.addEventListener('click', refreshLikes);
  }
  const posteriorLabel = '95%后验可信区间';
  const posteriorDescription = 'iPFN 后验可信区间，取模型后验分布的 2.5% 至 97.5% 分位数';
  function primaryATEHTML(e) {
    const regional = e.branch === 'regional_ensemble';
    const rows = effectsFor(e).map(spec => {
      const result = e.effect_results.find(r => r.effect_id === (spec.key || spec.id));
      const reference = spec.reference && e.effect_results.find(r => r.effect_id === spec.id);
      const interval = !regional && finite(result?.estimate) ? intervalText(result.credible_interval) : '';
      return {...spec, referenceValue:reference?.estimate, estimate:estimateNumber(result?.estimate), interval,
        referenceInterval:intervalText(reference?.credible_interval)};
    });
    return (regional ? '<p class="muted">本次使用 iPFN 小网络集成模型，仅提供点估计。</p>' : '') +
      '<div class="estimate-table-scroll" tabindex="0" role="region" aria-label="iPFN 平均效应">' +
      '<table class="estimate-table"><caption><span>iPFN · 评价对象的平均效应</span></caption>' +
      '<thead><tr><th scope="col">效应</th><th scope="col">平均效应估计</th>' +
      (regional ? '' : '<th scope="col" title="'+posteriorDescription+'">'+posteriorLabel+'</th>') +
      '</tr></thead><tbody>' + rows.map(row => '<tr data-effect="'+row.id+'"><th scope="row">'+esc(row.label)+
        (row.target ? '<small>识别目标 '+esc(row.formula)+'</small>' : '')+'</th>' +
        '<td class="estimate-number">'+(row.estimate ?? '—')+referenceHTML(row,row.referenceValue)+'</td>' +
        (regional ? '' : '<td class="estimate-number"'+(row.interval ? '' : ' title="本次后验区间不可用"')+'>'+(row.interval || '—')+
          (row.referenceInterval ? '<small>参考 '+row.referenceInterval+'</small>' : '')+'</td>') +
        '</tr>').join('') + '</tbody></table></div>';
  }
  function comparisonHTML(e) {
    const rows = paperRows(e, ateMethods);
    const effects = effectsFor(e);
    return '<div class="estimate-table-scroll" tabindex="0" role="region" aria-label="ATE 平均效应方法对比">' +
      '<table class="estimate-table"><caption><span>本次运行 · ATE 平均效应</span></caption>' +
      '<thead><tr><th scope="col">方法</th>' + effectHeadings(effects) +
      likeHeading + '</tr></thead><tbody>' + rows.map(row =>
        '<tr><th scope="row">' + citedMethodHTML(row, 'ate') + '</th>' +
        (row.state === 'NOT_RUN' ? '<td colspan="'+effects.length+'">未计算</td>' :
        !row.paper_effects && Object.hasOwn(limitation,row.reason) ? '<td colspan="'+effects.length+'">'+esc(limitation[row.reason])+'</td>' : effects.map(s => {
          const reference = s.reference && effectResult(row,s.reference);
          const extra = referenceHTML(s,value(reference),reference?.uncertainty);
          if (row.method_id === 'causalpfn' && (s.id === 'spillover' || effectResult(row,s)?.state === 'NOT_APPLICABLE')) {
            return '<td class="estimate-number estimate-na" title="'+esc(effectReason(row,s))+'">不适用'+extra+'</td>';
          }
          const v = effectValue(row,s);
          const note = v === null ? effectReason(row,s) :
            row.method_id === 'causalpfn' && s.id === 'total' ? '按无干扰假设沿用直接效应' : '';
          return '<td class="estimate-number"' + (note ? ' title="' + esc(note) + '"' : '') +
            '>' + (v === null ? '—' : estimateNumber(v)) + extra + '</td>';
        }).join('')) + likeCellHTML(row, effects.some(s => effectValue(row,s) !== null ||
          (s.reference && effectValue(row,s.reference) !== null))) + '</tr>'
      ).join('') + '</tbody></table></div>';
  }
  function intervalText(interval) {
    if (interval?.kind !== 'MODEL_POSTERIOR_CREDIBLE' || interval.level !== .95 ||
        !finite(interval.lower) || !finite(interval.upper) || interval.lower > interval.upper) return '';
    return '[' + estimateNumber(interval.lower) + ', ' + estimateNumber(interval.upper) + ']';
  }
  function modelInputHTML(e) {
    const input = e.model_input;
    if (!input) return '';
    const ids = input.node_ids, neighbors = ids.map(()=>[]);
    for (const [a,b] of input.edges) {
      neighbors[a].push(ids[b]);
      neighbors[b].push(ids[a]);
    }
    const rows = ids.map((id,i)=>`<tr><th scope="row">${esc(id)}</th>
      <td>${esc(input.treatment[i])}</td><td>${esc(input.outcomes[i])}</td>
      <td>${esc(input.x[i].join('、'))}</td><td>${esc(neighbors[i].join('、'))}</td></tr>`).join('');
    return `<details class="example-model-input"><summary>查看本例模拟输入（${ids.length} 个对象 · ${input.edges.length} 条关系）</summary>
      <p class="muted">${esc(e.model_note)}</p>
      <div class="estimate-table-scroll" tabindex="0" role="region" aria-label="iPFN 模拟输入">
        <table class="estimate-table"><thead><tr><th scope="col">评价节点</th><th scope="col">处理</th>
        <th scope="col">模拟结果</th><th scope="col">${esc(e.model_feature)}</th><th scope="col">关联节点</th></tr></thead>
        <tbody>${rows}</tbody></table></div></details>`;
  }
  window.estimationHTML = function(estimate) {
    const e = estimate?.estimate;
    if (!Array.isArray(e?.effect_results)) return legacyEstimationHTML(estimate);
    return '<article class="result-card progressive-estimation">' +
      '<div class="estimation-report-title"><h3>Estimation · iPFN 已完成</h3>' +
      (e.model_input ? '<span>iPFN · 模拟数据</span>' : '') + '</div>' +
      '<h4 class="additional-effects-heading">模型效应估计</h4><p class="muted">' +
      (e.model_input ? '模型按本例的模拟输入比较自身参与和邻居参与过半的影响。原题结果保留在下方。' :
        'ITE 看单个对象，ATE 按本次指定的权重对所有评价对象求平均。') +
      (estimate.skipped ? '本次跳过了因果识别，模型估计未经识别校验。' : '识别结论仅适用于本次已审核的问题。') +
      targetNote(e) + '</p>' +
      modelInputHTML(e) +
      individualComparisonHTML(e, true) +
      '<section id="ipfn-ate" class="effect-baseline-panel"><h4>B. 平均效应（ATE）</h4>' +
      primaryATEHTML(e) +
      '</section></article>';
  };
  window.baselineComparisonHTML = function(estimate, baselineBusy) {
    const e = estimate?.estimate;
    if (!Array.isArray(e?.effect_results)) return '';
    const rows = e.comparison?.rows || [];
    const completed = rows.filter(r => r.method_id !== 'current_ipfn').length;
    const running = baselineBusy || pending(e), stopped = e.completion === 'BASELINES_STOPPED';
    if (!completed && !running && !stopped) return '';
    const retrying = running && completed && ['PARTIAL','COMPLETE'].includes(e.comparison?.status);
    // Live progress is announced by the card header. Older saved runs may
    // only have a completion code and still need the inline status.
    if (running && !retrying) return baselineBusy ? '' : '<p role="status">正在计算 baseline，全部方法完成后显示对比。</p>';
    if (stopped) return '<p role="status">对照计算已停止。'+esc(estimate.reason_code || '')+'</p>';
    const ids=e.estimand?.population || [];
    const effects = effectsFor(e);
    const hasTargetColumn = effects.some(spec=>spec.target);
    const missing=[], unsupported=[];
    const sparse = rows.filter(row=>effects.some(s=>
      effectResult(row,s)?.uncertainty?.reason==='SPARSE_OBSERVATION_DESIGN_UNSUPPORTED'));
    for (const method of new Set([...iteMethods,...ateMethods])) {
      const row=rows.find(item=>item.method_id===method);
      const required=method==='causalpfn'?[paperEffects[0]]:effects;
      const absent=required.filter(spec=>effectValue(row,spec)===null ||
        (iteMethods.includes(method) && !nodeValues(row,spec,ids)));
      if (absent.length && ateMethods.includes(method) &&
          absent.every(spec=>effectResult(row,spec)?.reason==='empty_target_arm')) {
        unsupported.push(labels[method]);
      } else if (absent.length) missing.push(labels[method]);
    }
    let html = '<div class="progressive-estimation estimation-comparison">';
    if (e.model_input) html += '<p class="muted">所有方法均使用本例的同一份模拟输入与评价名单。</p>';
    if (retrying && !baselineBusy) html += '<p role="status">正在补算，下方保留上次的结果。</p>';
    if (!retrying && missing.length && !(e.supplement && missing.length === 1 && missing[0] === labels.causalpfn)) {
      html += '<p role="status">'+esc(missing.join('、'))+' 有缺项，已保留其他结果。</p>';
    }
    html += '<p class="muted baseline-like-note" aria-live="polite" aria-atomic="true">' + likeNoteHTML() + '</p>';
    html += individualComparisonHTML(e, false);
    html += '<section id="ate-baselines" class="effect-baseline-panel"><h4>B. 平均效应（ATE）</h4>' +
      '<p class="muted">各方法使用同一份评价名单。'+(hasTargetColumn ? targetNote(e,effects) : '')+
      (hasTargetColumn ? 'CausalPFN 仅估计 S=0 时的直接效应（10 − 00 或反向）。作为参考的局部总效应在无干扰假设下沿用 10 − 00 的估计值。' :
        'CausalPFN 仅估计 S=0 时的直接效应，不单独估计溢出效应，其局部总效应按无干扰假设沿用直接效应。')+'</p>' +
      (unsupported.length ? '<p class="muted ate-unsupported">'+esc(unsupported.join('、'))+
        ' 标为「—」的效应缺少相应的自身处理与邻居暴露组合，当前数据无法估计。</p>' : '') +
      comparisonHTML(e) + methodReferencesHTML(paperRows(e, ateMethods), 'ate') +
      (sparse.length ? '<p class="muted">仅部分对象有观测结果，'+esc(sparse.map(methodLabel).join('、'))+' 不支持该情形下的方差估计，图中仅显示点估计。</p>' : '') +
      window.ateUncertaintyHTML(paperRows(e, ateMethods), effects) + '</section>';
    return html + '</div>';
  };
})();
