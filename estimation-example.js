// Only the UI preview server enables these saved calculations. Example
// allocations stay in this replay and never enter the research service.
window.EstimationExample = (() => {
  'use strict';
  const el = id => document.getElementById(id);
  const sample = {
    file:'n100-estimation', edges:400, treated:53,
    factual:'4624e2d0e5da4dd1d5f7e9856ed75328f16fb08ecc6b03b01ddfe8c2c8c98ea0',
    digest:'a3188175602e0f68aef7f33b3781bf7e5faa0327556d2c3a691279b91e49c828'
  };
  // The shortcut and the identification handoff use the same factual bundle.
  // Keep separate route identities so a reviewed or skipped draft survives navigation.
  const stores = {...sample};
  const stores60 = {
    file:'n60', digest:'13cd4e7ae28c8c078ffa8f8a087ba1d3468cd116afa25d0077649d038504ad0e',
    factual:'f5728161df5b23cd9d12c05a0513655604b8fabc232c1c8d9d7ce0f151809708',
    title:'60 家门店三效应', study:{nodes:60, edges:120, source:'archive',
      title:'按全部 60 家门店等权计算直接效应、溢出效应和局部总效应。',
      note:'已关联 60 家门店的 20 项特征、120 条合作关系和 30 条回访评分。按示例的固定目标查看 iPFN 估计与方法对照。'}
  };
  let enabled = false, active = null, draft = null;

  let teachingCases = {};
  function sourceFor(example) {
    if (example.id === 'n100' && example.data) return stores;
    if (example.id === 'n60' && example.data) return stores60;
    const study = teachingCases[example.id]?.preview_estimation;
    return study ? {file:example.id, title:example.title, study, teaching:true} : null;
  }
  // Skipping identification is entirely local. Only use the original example
  // while the question, assumptions, files and column mappings still match.
  function rememberDraft(example) {
    const source = enabled && sourceFor(example);
    const question = example.form_question || example.case.business_question;
    if (!source || el('question').value !== question.replace(/\r\n?/g,'\n') ||
        (!source.teaching && !window.IDData.summary().data.ready)) return;
    draft = {id:example.id, source, fingerprint:window.AutoCFMProject.fingerprint(), table:el('table-file').files[0]};
  }
  function originalDraft() {
    return draft && draft.table === el('table-file').files[0] &&
      draft.fingerprint === window.AutoCFMProject.fingerprint();
  }
  // Only a pristine bundled example can be rebuilt on refresh. Never store
  // question text, answers, uploaded files or a claim of approval in history.
  function routeEntry() {
    if (!enabled || !originalDraft() || active?.standalone) return null;
    const run = window.AutoCFMProject.run;
    if (sourceForRun(run)?.file !== draft.source.file) return null;
    return {id:draft.id, runId:run?.id};
  }
  function leaveStandalone() {
    if (active?.source !== sample) return;
    active = null;
    el('estimation-example-review').replaceChildren();
    refresh();
  }
  function clearDraft() {
    draft = null;
    if (active?.source === sample) return leaveStandalone();
    if (!active) return;
    active = null;
    el('estimation-example-review').replaceChildren();
    renderEstimationTables({});
    renderBaselineControls({});
    renderPolicyReadiness(null);
  }
  function sourceForRun(run) {
    if (window.AutoCFMProject.isStale()) return null;
    if (!run) return originalDraft() && el('question').value.trim() ? draft.source : null;
    const example = window.IDPanel.previewExample(run);
    if (!example || run.estimate) return null;
    if (example.id === 'n100' && (run.result || run.attachment_report?.factual_data?.edges !== stores.edges)) return null;
    return sourceFor(example);
  }
  function forRun(run) {
    if (!active) return null;
    if (active.source === sample) return run ? null : active;
    if (run?.id !== active.runId || sourceForRun(run)?.file !== active.source.file) return null;
    return active;
  }
  function prepare(source, runId) {
    const skipped = source !== sample && !runId;
    const standalone = source === sample;
    active = {id:source.file, source, runId, standalone, skipped:skipped || (standalone && !!history.state?.skippedIdentification),
      exampleReplay:true, can_estimate:true};
    el('estimation-data-details').open = false;
    const view = window.AutoCFMReviewView;
    if (source.study || skipped) {
      const info = source.study;
      const data = info ? info.note : '使用 100 家门店的经营评分、20 项特征和 ' + source.edges + ' 条合作关系。';
      const target = info ? info.title : '合作门店过半启用时，比较本店启用与未启用的平均经营评分。';
      const fields = [{item:{item_id:'data'}, title:source.teaching?'原题资料':'估计数据', text:data},
        {item:{item_id:'target'}, title:source.teaching?'原题目标':'本次目标',text:target}];
      if (source.teaching) fields.push({item:{item_id:'model'}, title:'iPFN 演示',
        text:teachingNote(info)+' 模型按全部对象等权计算直接效应、溢出效应和局部总效应。'});
      el('estimation-example-review').innerHTML =
        '<dl class="data-use-summary">' + fields.map(f=>'<div><dt>'+esc(f.title)+'</dt><dd>'+esc(f.text)+'</dd></div>').join('') +
        '</dl>' + view.choiceHTML(fields,'estimation-example-choices');
      return;
    }
    const ids = Array.from({length:100}, (_,i) => String(i));
    const request = {
      kind:'DATA_ALIGNMENT',
      context:{target:{node_order:ids, evaluation_population:ids}},
      items:['network','variables','background','observation','target'].map(item_id => ({item_id})),
      source_catalog:[{details:{label:'合成示例数据', node_ids:ids, edge_count:source.edges,
        treated_count:source.treated, feature_count:20, observed_indices:ids}}]
    };
    el('estimation-example-review').innerHTML =
      '<h3>确认估计所用数据</h3><p>编号和关系已检查；请确认数据的含义与用途。</p>' +
      view.alignmentHTML(request,'estimation-example-choices') + view.sourceHTML(request);
  }
  function teachingNote(study) {
    const network = study.edges ? '沿用原例的 '+study.edges+' 条关系' : '按频数表展开记录，另加模拟环形网络';
    return 'iPFN 使用本例 '+study.nodes+' 个对象的配套模拟数据，'+network+'。'+
      (study.source==='bounds'?'原题仍以识别区间为准。':'模型结果与原题计算分别展示。');
  }
  function sync(run) {
    if (!enabled) return null;
    if (active && !forRun(run)) {
      active = null;
      el('estimation-example-review').replaceChildren();
      if (!run?.estimate) {
        renderEstimationTables({});
        renderBaselineControls({});
      }
    }
    if (!active && (run || (window.WorkbenchRouter.page === 'estimation' && history.state?.skippedIdentification))) {
      const source = sourceForRun(run);
      if (source) prepare(source,run?.id);
    }
    el('estimation-example-tools').hidden = !active || !!active.runId;
    el('estimation-example-close').hidden = active?.source !== sample;
    el('estimation-example-reset').hidden = !active?.estimate;
    el('estimation-example-review').hidden = !active || !!active.estimate;
    el('estimation-example-label').textContent = !active ? '' : active.source.study ? active.source.title :
      '合成示例回放 · ' + (active.source === stores ? '100 家门店' : '100 个节点') +
      ' · ' + active.source.edges + ' 条关系';
    if (active?.runId) el('id-stage-2').textContent = active.estimate ? '已完成' : '可开始估计';
    else if (active) el('id-stage-2').textContent = active.estimate ? '示例完成' : '示例就绪';
    else if (!run) el('id-stage-2').textContent = '待识别';
    return active;
  }
  function refresh() {
    renderEstimationTables(active || {});
    renderBaselineControls(active || {});
    renderEstimationAction(window.AutoCFMProject.run);
    renderPolicyReadiness(window.AutoCFMProject.run);
    const url = new URL(location.href);
    if (active?.source === sample) url.searchParams.set('estimation',active.estimate ? 'example' : 'ready');
    else url.searchParams.delete('estimation');
    history.replaceState(history.state,'',url);
    window.WorkbenchRouter.updateLinks();
  }
  async function allocate(run, budget) {
    // Match the estimation input and the original data before showing a saved PFN allocation.
    const replay = forRun(run);
    if (!replay?.estimate) return;
    if (replay.source.study) {
      const report = replay.report;
      if (replay !== forRun(run)) return;
      const id = report.example_id;
      const path = '/api/example-policy?id=' + encodeURIComponent(id) + '&budget=' + budget;
      const policy = await api(path);
      if (replay !== forRun(run)) return;
      const inputs = report.allocation, ids = new Set(inputs.node_ids);
      const valid = list => Array.isArray(list) && list.length <= budget &&
        new Set(list).size === list.length && list.every(i => ids.has(i));
      if (policy.example_id !== id || policy.state !== 'POLICY_DECIDED' || policy.request?.budget !== budget ||
          policy.network?.node_ids?.length !== ids.size ||
          !policy.network.node_ids.every((node,i) => node === inputs.node_ids[i]) ||
          !valid(policy.decision?.selected_node_ids) || policy.comparison?.rows?.length !== 3 ||
          !policy.comparison.rows.every(row => valid(row.selected_node_ids))) {
        throw Error('分配结果与当前示例或预算不匹配，请重新运行。');
      }
      // The archived store study includes the research service's exact layout.
      // Validate the live allocation against it before pairing them.
      const network = report.network;
      if (network && (network.edge_count !== policy.network.edge_count ||
          network.node_ids.length !== ids.size || network.positions.length !== ids.size ||
          network.node_ids.some((node, i) => node !== inputs.node_ids[i] ||
            network.neighbors[i].length !== policy.network.neighbors[i].length ||
            network.neighbors[i].some(id => !policy.network.neighbors[i].includes(id))))) {
        throw Error('示例网络与分配数据不一致，请重新载入。');
      }
      policy.network = {...(network ?? policy.network), demo:inputs, archivedLayout:!!network};
      policy.download = window.AutoCFMAPI.policyCSV(policy,report);
      replay.policy = policy;
      return;
    }
    if (!replay.allocations) {
      const response = await fetch('assets/estimation/' + replay.source.file + '-policy.json', {cache:'no-cache'});
      if (!response.ok) throw Error('示例分配结果加载失败，请重试。');
      const data = await response.json();
      if (replay !== forRun(window.AutoCFMProject.run)) return;
      const population = replay.report.estimand.population;
      if (data.input_digest !== replay.report.input_digest ||
          data.factual_sha256 !== replay.source.factual ||
          data.network?.edge_count !== replay.source.edges ||
          data.network.node_ids?.length !== population.length ||
          !population.every((id,i) => id === data.network.node_ids[i])) {
        throw Error('示例分配与本次估计数据不匹配。');
      }
      replay.allocations = data;
    }
    const {network, policies} = replay.allocations;
    const policy = policies[budget];
    const validList = ids => Array.isArray(ids) && ids.length <= budget &&
      new Set(ids).size === ids.length && ids.every(id => network.node_ids.includes(id));
    if (policy?.state !== 'POLICY_DECIDED' || policy.request?.budget !== budget || policy.request.method !== 'pfn' ||
        policy.comparison?.factual_digest !== replay.report.input_digest ||
        !validList(policy.decision?.selected_node_ids) ||
        policy.comparison.rows?.length !== 9 || !policy.comparison.rows.every(row => validList(row.selected_node_ids))) {
      throw Error('当前预算没有匹配的示例分配结果。');
    }
    replay.policy = {...policy, network};
  }
  async function checkStudyFile(source) {
    if (!source.factual) return;
    const id = source === stores60 ? 'n60' : 'n100';
    const response = await fetch(window.AutoCFMAPI.url('/api/example-file?id='+id+'&role=data'));
    if (!response.ok) throw Error('示例文件暂时无法读取，请重试。');
    const file = await response.blob();
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
    if (Array.from(hash, byte => byte.toString(16).padStart(2,'0')).join('') !== source.factual) {
      throw Error('示例数据与结果不匹配。');
    }
    return file;
  }
  async function load(source, retry=false) {
    await checkStudyFile(source);
    // A saved report can acquire additional baselines without its input digest changing.
    const id = encodeURIComponent(source.file);
    const [response, study] = await Promise.all([
      fetch('assets/estimation/' + id + '.json?v=20261229-2', {cache:retry ? 'reload' : 'no-cache'}),
      source.teaching ? api('/api/example-estimation?id=' + id) : null
    ]);
    if (!response.ok) throw Error('读取示例结果失败，请重试。');
    const report = await response.json();
    if (!report.input_digest || (source.digest && report.input_digest !== source.digest) ||
        (source.factual && report.comparison?.factual_sha256 !== source.factual) ||
        report.estimand?.population?.length !== (source.study?.nodes ?? 100) ||
        report.comparison?.rows?.[0]?.method_id !== 'current_ipfn') throw Error('示例数据与结果不匹配。');
    if (source.teaching) {
      const ids = report.estimand.population;
      if (study.example_id !== source.file || report.example_id !== source.file || study.source !== source.study.source ||
          !study.results?.length || !study.results.every(r => Number.isFinite(r.value)) ||
          ids.some((node,i) => node !== study.allocation?.node_ids[i] || node !== report.model_input?.node_ids[i]) ||
          report.effect_results?.length !== 3 || report.comparison.rows.length !== 10) {
        throw Error('示例、模型输入与评价对象不一致，请重新载入。');
      }
      // Keep the original study, bounds and policy inputs distinct from the model fit.
      return {...report, original:study, allocation:study.allocation};
    }
    if (source === stores60 && (report.example_id !== source.file ||
        report.estimand.population.some((id,i) => id !== report.allocation?.node_ids[i] || id !== report.rows?.[i]?.[0]))) {
      throw Error('门店编号与评价名单不匹配，请重新读取示例。');
    }
    return report;
  }
  // The case study's original estimand and data are separate from the
  // illustrative model inputs. In particular, bounds remain bounds.
  function caseHTML(report) {
    const label = {archive:'存档估计', bounds:'识别区间', synthetic:'合成演示'}[report.source];
    const difference = report.example_id==='partial_mean_order' ||
      (report.unit==='概率' && report.results.length===1);
    const format = value => report.unit==='分' ? value.toFixed(4)+' 分' :
      (100*value).toFixed(2)+(difference?' 个百分点':'%');
    return `<article class="case-estimate" data-example-id="${esc(report.example_id)}">
      <div class="estimation-report-title"><h3>原题 · ${esc(report.title)}</h3><span>${label} · ${esc(report.method)}</span></div>
      <p>${esc(report.note)}</p>
      <dl>${report.results.map(item=>`<div><dt>${esc(item.label)}</dt>
        <dd><strong>${format(item.value)}</strong><span>${esc(item.detail)}</span></dd></div>`).join('')}</dl>
    </article>`;
  }
  // Manual replays can resolve from memory before the browser draws a frame.
  // Give both actions the same visible wait without delaying errors or restores.
  async function withReplayProgress(result) {
    const [report] = await Promise.all([result, new Promise(resolve => setTimeout(resolve, 1400))]);
    return report;
  }
  async function start(btn, {restore=false}={}) {
    const replay = active;
    if (!replay || replay.busy || replay.estimate) return;
    const choices = el('estimation-example-choices');
    const incomplete = [...choices.querySelectorAll('select')].find(s => (choices.open || s.value) && s.value !== 'ACCEPTED');
    const status = el('estimation-empty');
    if (incomplete) {
      status.className = 'message error';
      status.textContent = replay.runId ? '请先确认本次估计的数据和用途。' : '有数据用途未确认。示例仅支持全部采用后查看原估计结果。';
      el('estimation-data-details').open = choices.open = true;
      incomplete.focus();
      return;
    }
    replay.busy = btn.disabled = true;
    renderEstimationAction(window.AutoCFMProject.run);
    try {
      const request = load(replay.source);
      const report = await (restore ? request : withReplayProgress(request));
      if (replay !== active) return;
      replay.report = report;
      replay.estimate = {state:'ESTIMATED', skipped:replay.skipped, estimate:{...report, completion:null, runtime_comparison:null,
        comparison:{rows:report.comparison.rows.slice(0,1)}}};
      replay.busy = false;
      refresh();
      // A long, expanded review disappears on completion. On small screens
      // its old scroll position can otherwise hide the selected node.
      const results = el('estimation-result');
      const topbar = document.querySelector('#id-app .topbar');
      if (results.getClientRects().length && results.getBoundingClientRect().top < topbar.getBoundingClientRect().bottom) {
        results.scrollIntoView({block:'start'});
      }
    } catch (error) {
      if (replay !== active) return;
      replay.busy = false;
      renderEstimationAction(window.AutoCFMProject.run);
      status.className = 'message error';
      status.textContent = error.message;
    }
  }
  async function compare() {
    const replay = active;
    if (!replay?.estimate?.estimate || replay.baseline_busy) return;
    if (replay.baseline_state === 'COMPLETE' && replay.report.supplement) {
      const {comparison, supplement} = replay.report;
      replay.showSupplement = !replay.showSupplement;
      // Keep the research comparison intact. The table and chart must
      // always render from the same set of rows.
      replay.estimate.estimate = replay.showSupplement ? {...replay.report, comparison:{
        ...comparison, status:supplement.status,
        rows:comparison.rows.map(row => row.method_id === supplement.row.method_id ? supplement.row : row)
      }} : replay.report;
      el('baseline-results').innerHTML = window.baselineComparisonHTML(replay.estimate,false);
      renderBaselineControls(replay);
      return;
    }
    const retry = replay.baseline_retryable;
    replay.baseline_busy = true;
    renderBaselineControls(replay);
    try {
      const report = await withReplayProgress(retry ? load(replay.source,true) : replay.report);
      if (active !== replay) return;
      replay.estimate.estimate = report;
      replay.baseline_state = 'COMPLETE';
      replay.baseline_retryable = !report.supplement && report.comparison.rows.some(r => r.method_id === 'causalpfn' && r.state === 'UNAVAILABLE');
      replay.baseline_pending_methods = replay.baseline_retryable ? ['CausalPFN'] : [];
      el('baseline-results').innerHTML = window.baselineComparisonHTML(replay.estimate,false);
      replay.baseline_busy = false;
      renderBaselineControls(replay);
      if (replay.baseline_retryable) el('baseline-status').textContent =
        (retry ? '已重新读取示例。' : '') + '补算 CausalPFN 需要官方模型权重。';
    } catch (error) {
      if (active !== replay) return;
      replay.baseline_busy = false;
      renderBaselineControls(replay);
      el('baseline-status').textContent = error.message;
    }
  }
  function init(metadata) {
    teachingCases = metadata;
    enabled = true;
    el('estimation-example-reset').onclick = () => { prepare(active.source,active.runId); refresh(); };
    el('estimation-example-close').onclick = leaveStandalone;
    const mode = new URL(location.href).searchParams.get('estimation');
    const page = window.WorkbenchRouter.page;
    const openExample = (page === 'estimation' && ['ready','example'].includes(mode))
      || (page === 'policy' && mode === 'example');
    if (!window.AutoCFMProject.run && openExample) {
      prepare(sample);
      renderEstimationAction(null);
      if (mode === 'example') start(el('estimation-action').querySelector('button'),{restore:true});
    } else renderEstimationAction(window.AutoCFMProject.run);
  }
  return {init, sync, forRun, routeEntry, rememberDraft, clearDraft, leaveStandalone, start, compare, allocate, caseHTML, teachingNote,
    get active(){return active;}};
})();
