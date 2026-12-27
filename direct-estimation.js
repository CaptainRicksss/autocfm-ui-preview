// A skipped draft is not a verified research run. Keep its input, computation
// and result separate from saved example estimates and policy predictions.
window.DirectEstimation = (() => {
  'use strict';
  const el = id => document.getElementById(id);
  const value = id => el(id).value.trim();
  const fields = el('direct-estimation-fields');
  const result = el('estimation-result');
  let draft = null;

  async function readData(source) {
    if (source.table) {
      const sheet = value('table-sheet') || null, header = Number(value('table-header'));
      if (!Number.isSafeInteger(header) || header < 1) throw Error('请检查表头行号。');
      const data = await readLocalTable(source.table, sheet, header, true);
      if (data.error) throw Error(data.error);
      if (sheet && sheet !== data.sheet) throw Error('请重新选择工作表。');
      return data;
    }
    if (source.npz) return window.readEstimationNPZ(source.npz, source.schema);
    if (source.bundled?.data) {
      const read = async role => {
        const url = window.AutoCFMAPI.url('/api/example-file?id='+encodeURIComponent(source.example)+'&role='+role);
        const response = await fetch(url);
        if (!response.ok) throw Error('示例文件暂时无法读取，请重试。');
        return response.blob();
      };
      const files = await Promise.all([read('data'),read('data_schema')]);
      return window.readEstimationNPZ(...files);
    }
    // Reuse only the input rows when an example question has been edited.
    const report = await api('/api/example-estimation?id=' + encodeURIComponent(source.example));
    if (report.example_id !== source.example || !Array.isArray(report.rows) || !Array.isArray(report.columns)) {
      throw Error('请补充本次估计使用的数据表。');
    }
    return {headers:report.columns, rows:report.rows};
  }

  function groupCodes(data, treatment, on='', off='') {
    const index = data.headers.indexOf(treatment);
    const codes = new Set();
    for (const row of data.rows) {
      const code = String(row[index] ?? '').trim();
      if (code) codes.add(code);
      if (codes.size > 2) break;
    }
    // This contrast requires a binary column. Do not silently drop other groups.
    const options = codes.size === 2 ? [...codes] : [];
    const match = [['1','0'],['是','否'],['启用','未启用'],['true','false'],['yes','no'],['处理组','对照组']]
      .find(pair => pair.every(code => options.some(v => v.toLowerCase() === code)));
    if (!on && !off && codes.size === 2 && match) {
      [on,off] = match.map(code => options.find(v => v.toLowerCase() === code));
    }
    return {on,off,options};
  }

  function initialMapping(source) {
    const {headers} = source.data;
    const layout = source.table ? value('table-layout') : 'INDIVIDUAL';
    if (source.example && !source.table && headers[0] === '对象' && headers[2]?.includes('时的') && headers[3]?.includes('时的')) {
      return {layout:'PAIRED_SUMMARIES', id:headers[0], first:headers[2], second:headers[3], missing:''};
    }
    const paired = layout !== 'INDIVIDUAL';
    const column = (id, aliases) => (source.table && value(id)) ||
      headers.find(h => aliases.includes(h.toLowerCase())) || '';
    const config = {layout,
      id:paired ? column('pair-id',['pair','pair_id','配对编号']) : column('map-id',['id','node_id','门店编号','对象编号']),
      period:!paired && source.table ? value('map-period') : '',
      missing:!paired && source.table ? value('map-missing') : ''};
    if (layout === 'PAIRED_SUMMARIES') {
      return {...config, first:value('pair-first'), second:value('pair-second')};
    }
    config.treatment = column(paired?'pair-arm':'map-treatment',['t','z','treatment','arm','group','处理','分组','是否启用','本店启用']);
    config.outcome = column(paired?'pair-value':'map-outcome',['y','score','outcome','结果','评分','回访评分']);
    return {...config,...groupCodes(source.data, config.treatment,
      source.table ? value(paired?'pair-first-code':'map-on') : '',
      source.table ? value(paired?'pair-second-code':'map-off') : '')};
  }

  function openData() {
    window.IDWorkspace.openDialog('data');
    if (el('data-replacement').hidden) el('replace-data').click();
  }

  function renderFields(source) {
    const c = source.config;
    const paired = c && c.layout !== 'INDIVIDUAL', wide = c?.layout === 'PAIRED_SUMMARIES';
    const select = (key,label,options=source.data.headers,optional=false) =>
      `<label>${label}<select id="direct-${key}" data-field="${key}">${fileOptions(options,c[key],optional)}</select></label>`;
    let controls = '';
    if (source.data?.modelIssue) {
      controls = `<p class="message error direct-network">${esc(source.data.modelIssue)}</p>`;
    } else if (source.data?.modelInput) {
      const input = source.data.modelInput;
      const network = source.edges ? '另选关系表 · '+esc(source.edges.name) : 'NPZ 内置网络 · '+input.edges.length+' 条无向关系';
      controls = `<div class="direct-network">${network} · ${input.x[0].length} 项特征 · ${input.outcomes.filter(x=>x!=null).length} 条观测结果
        <button type="button" class="text-button" id="direct-network-edit">核对关系</button></div>`;
    } else if (c) {
      if (paired) controls += select('id','配对编号');
      if (wide) controls += select('first','第一方案结果') + select('second','第二方案结果');
      else {
        controls += select('treatment',paired?'方案列':'处理列') + select('outcome','结果列') +
          select('on',paired?'第一方案编码':'启用编码',c.options) +
          select('off',paired?'第二方案编码':'未启用编码',c.options);
      }
      if (!paired) controls += `<div class="direct-network">
        <span>${source.edges ? '无向关系表 · '+esc(source.edges.name) : 'iPFN 需要无向关系表'}</span>
        <button type="button" class="text-button" id="direct-network-edit">${source.edges?'核对关系':'上传关系表'}</button>
        ${!source.edges?'<label><input type="checkbox" id="direct-demo-ring">仅体验流程，按行序使用模拟环形网络</label>':''}
        </div><details><summary>编号、特征、时期与缺失值</summary><div class="direct-grid">
        ${select('id','对象编号',source.data.headers,true)}${select('period','时期',source.data.headers,true)}
        <label>缺失标记<input id="direct-missing" data-field="missing" value="${esc(c.missing)}" placeholder="留空或用逗号分隔"></label>
        </div><p>特征列（最多 20 项，未选时仅使用常数项）</p>
        <div class="direct-features">${source.data.headers.map(h=>`<label><input type="checkbox" value="${esc(h)}" ${source.features.includes(h)?'checked':''}>${esc(h)}</label>`).join('')}</div></details>`;
    }
    fields.innerHTML = `<div class="direct-heading"><div><h4>${esc(source.question)}</h4>
      ${source.filename?`<p>${esc(source.filename)}${source.data?' · '+source.data.rows.length+' 行':''}</p>`:''}</div>
      ${source.filename?'<button type="button" class="text-button" id="direct-change">更换数据</button>':''}</div>
      ${controls?`<div class="direct-grid">${controls}</div>`:''}
      <p id="direct-error" class="message error" role="alert" tabindex="-1" hidden></p>`;
    if (el('direct-change')) el('direct-change').onclick = openData;
    if (el('direct-network-edit')) el('direct-network-edit').onclick = () => {
      source.editingNetwork = true;
      window.IDWorkspace.openDialog('network');
      el('id-network-dialog').addEventListener('close',()=>{source.editingNetwork=false;},{once:true});
    };
    if (el('direct-demo-ring')) el('direct-demo-ring').onchange = () => {
      el('direct-error').hidden = true;
      renderEstimationAction(null);
    };
    if (c) {
      function updateCodes() {
        if (wide) return;
        const invalid = c.treatment && !c.options.length;
        const warning = el('direct-error');
        warning.hidden = !invalid;
        if (invalid) warning.textContent = (paired?'方案列':'处理列')+'须恰好包含两种编码，请重新选列或更换数据。';
        for (const name of ['on','off']) {
          const input = el('direct-'+name);
          input.disabled = !c.options.length;
          input.innerHTML = fileOptions(c.options,c[name]);
          c[name] = input.value;
        }
      }
      updateCodes();
      for (const input of fields.querySelectorAll('[data-field]')) {
        const key = input.dataset.field;
        c[key] = input.value;
        input.oninput = () => {
          c[key] = input.value;
          if (key === 'treatment') {
            Object.assign(c, groupCodes(source.data,c.treatment));
            updateCodes();
          } else if (wide || c.options.length) {
            el('direct-error').hidden = true;
          }
          if (input.tagName === 'SELECT') renderEstimationAction(null);
        };
      }
    }
  }

  function renderPairedReport(source) {
    const {first, second, difference, skipped, records} = source.report;
    const c = source.config, paired = c.layout !== 'INDIVIDUAL', wide = c.layout === 'PAIRED_SUMMARIES';
    const labels = paired ? ['第一方案','第二方案'] : ['启用组','未启用组'];
    const groups = wide ? [c.first,c.second] : [c.on,c.off];
    result.innerHTML = `<article class="direct-estimation-report">
      <div class="direct-heading"><div><h3>${paired?'配对均值差':'观测均值差'} <strong>${estimateNumber(difference)}</strong></h3>
        <p>${esc(source.question)}</p></div>
        <button class="text-button" type="button" id="direct-adjust">调整字段并重新估计</button></div>
      <div class="estimate-table-scroll"><table class="estimate-table">
        <thead><tr><th scope="col">${wide?'方案':'分组 · '+esc(c.treatment)}</th><th scope="col">${paired?'有效配对':'有效记录'}</th>
        <th scope="col">${wide?'平均比例':'结果均值 · '+esc(c.outcome)}</th></tr></thead>
        <tbody>${[first,second].map((row,i)=>`<tr><th scope="row">${labels[i]}（${esc(groups[i])}）</th>
          <td class="estimate-number">${row.count}</td><td class="estimate-number">${estimateNumber(row.mean)}</td></tr>`).join('')}</tbody></table></div>
      <p>${esc(source.filename)} · 共 ${records} 行${skipped?'，已排除 '+skipped+' 行缺失结果':''}。${labels[0]}均值减去${labels[1]}均值${paired?'，每个配对权重相同':''}。</p>
      </article>`;
    el('direct-adjust').onclick = () => {
      source.report = null;
      result.replaceChildren();
      renderEstimationAction(null);
      renderPolicyReadiness(null);
      fields.querySelector('select').focus();
    };
  }

  function renderModel(source) {
    renderEstimationTables(source);
    renderBaselineControls(source);
    const context = document.createElement('div');
    context.className = 'direct-heading';
    context.innerHTML = `<div><h4>${esc(source.question)}</h4>
      <p>${esc(source.filename)} · ${source.input.node_ids.length} 个对象 · ${source.demoRing?'模拟环形网络，仅供体验':source.input.edges.length+' 条无向关系'} · ${source.constant?'仅常数项':source.input.x[0].length+' 项特征'}</p></div>
      <button class="text-button" type="button" id="direct-adjust">调整数据并重新估计</button>`;
    result.prepend(context);
    el('direct-adjust').disabled = !!source.baseline_busy;
    el('direct-adjust').onclick = () => {
      source.report = source.estimate = source.input = source.baseline_state = null;
      renderEstimationTables({});
      clearBaselineControls();
      renderEstimationAction(null);
      renderPolicyReadiness(null);
      fields.querySelector('select,button')?.focus();
    };
  }

  async function compare() {
    const source = draft;
    if (!source?.estimate || source.baseline_busy || source.baseline_state === 'COMPLETE') return;
    source.baseline_busy = true;
    el('direct-adjust').disabled = true;
    renderBaselineControls(source);
    try {
      const report = await api('/api/direct-estimation', {input:source.input, compare_digest:source.report.input_digest});
      if (draft !== source) return;
      if (report.input_digest !== source.report.input_digest || !report.comparison?.rows?.length) {
        throw Error('对照数据与本次估计不匹配，请重新计算。');
      }
      // Keep the original point estimates, intervals and timing in both tables.
      report.comparison.rows[0] = source.report.comparison.rows[0];
      source.estimate.estimate = {...source.report,comparison:report.comparison,runtime_comparison:report.runtime_comparison};
      source.baseline_state = 'COMPLETE';
    } catch (error) {
      source.baseline_state = 'FAILED';
      source.baseline_error = error.message;
    } finally {
      source.baseline_busy = false;
      if (draft === source && !window.EstimationExample.active) {
        el('baseline-results').innerHTML = window.baselineComparisonHTML(source.estimate,false);
        el('direct-adjust').disabled = false;
        renderBaselineControls(source);
      }
    }
  }

  async function modelInput(source) {
    if (source.data.modelIssue) throw Error(source.data.modelIssue);
    if (source.data.modelInput) {
      const input = source.data.modelInput;
      if (!source.edges) return input;
      if (value('network-kind') && value('network-kind') !== 'UNDIRECTED') throw Error('iPFN 仅支持无向关系，请核对关系方向。');
      const {edges} = await window.EstimationInput.network(source.edges,input.node_ids,input.node_ids.length);
      return {...input,edges};
    }
    const features = [...fields.querySelectorAll('.direct-features input:checked')].map(item=>item.value);
    source.demoRing = !!el('direct-demo-ring')?.checked;
    source.constant = !features.length;
    return window.EstimationInput.table(source.data,source.config,
      {edges:source.edges,kind:value('network-kind'),features,demoRing:source.demoRing});
  }

  // Check required choices before enabling the action. Reading and validating
  // individual rows and network edges still happens only on submission.
  function missingInput(source) {
    const c = source.config;
    if (!c) return '';
    const wide = c.layout === 'PAIRED_SUMMARIES';
    const columns = wide ? [c.first,c.second] : [c.treatment,c.outcome];
    if (source.paired || c.id) columns.push(c.id);
    if (c.period) columns.push(c.period);
    if (columns.some(name=>!name)) return source.paired?'请补齐配对编号和方案对应的列。':'请选择处理列和结果列。';
    if (new Set(columns).size !== columns.length) return '请为各个字段选择不同的数据列。';
    if (!wide && (!c.on || !c.off || c.on === c.off)) return '请选择两种不同的分组编码。';
    if (!source.paired && !source.edges && !el('direct-demo-ring')?.checked) {
      return '请上传无向关系表。仅体验流程时，可勾选使用模拟环形网络。';
    }
    return '';
  }

  async function start(source) {
    if (source !== draft || source.busy || source.report || !source.data || !value('question') || missingInput(source)) return;
    const c = source.config;
    source.busy = true;
    try {
      if (source.paired) {
        source.report = window.estimateContrast(source.data, {...c, missing:[]});
      } else {
        const input = await modelInput(source);
        if (source !== draft) return;
        if (!serviceFeatures.includes('direct_ipfn')) throw Error('当前预览服务未连接 iPFN。请使用已配置研究环境的新版预览，或载入门店示例。');
        source.input = input;
        renderEstimationAction(null);
        const report = await api('/api/direct-estimation',{input});
        if (source !== draft) return;
        if (JSON.stringify(input.node_ids) !== JSON.stringify(report.estimand?.population) ||
            report.effect_results?.length !== 3 || !report.input_digest) throw Error('估计结果与当前对象名单不匹配，请重试。');
        source.report = report;
        source.estimate = {state:'ESTIMATED',skipped:true,estimate:report};
      }
    } catch (error) {
      if (source !== draft) return;
      source.busy = false;
      renderEstimationAction(null);
      const warning = el('direct-error');
      warning.textContent = error.message;
      warning.hidden = false;
      const empty = fields.querySelector(':scope > .direct-grid > label > select:enabled:has(option[value=""]:checked)');
      const extra = fields.querySelector('details');
      if (extra && /对象编号|时期|缺失标记|特征/.test(error.message)) extra.open = true;
      (empty || warning).focus();
      return;
    }
    source.busy = false;
    renderEstimationAction(null);
    renderPolicyReadiness(null);
  }

  function actions(host, state) {
    const source = draft;
    if (source.report || source.loading) return;
    if (!source.data) {
      const upload = document.createElement('button');
      upload.type = 'button';
      upload.textContent = source.linked?'重新读取数据':'上传数据';
      upload.onclick = source.linked ? () => {
        source.loading = true;
        renderEstimationAction(null);
        load(source);
      } : openData;
      host.append(upload);
      if (!source.linked && !source.issue) {
        return estimationHintButton(host,'请在「因果识别」页上传估计数据，或在此页点击「上传数据」。');
      }
    }
    const button = estimationStartButton(host,state==='ready',source.paired?'计算配对汇总':undefined);
    if (!button.disabled) button.onclick = () => start(source);
  }

  function clear() {
    if (draft?.estimate && result.querySelector('#direct-adjust')) {
      renderEstimationTables({});
      clearBaselineControls();
    }
    draft = null;
    fields.hidden = true;
    fields.replaceChildren();
    result.querySelector('.direct-estimation-report')?.remove();
  }

  async function load(source) {
    try {
      const data = await readData(source);
      if (source !== draft) return;
      if (!data.rows.length) throw Error('表格没有数据记录，请重新上传。');
      source.data = data;
      source.config = data.modelInput || data.modelIssue ? null : initialMapping(source);
      source.paired = !!source.config && source.config.layout !== 'INDIVIDUAL';
    } catch (error) {
      if (source !== draft) return;
      source.data = null;
      source.issue = error.message;
    }
    source.loading = false;
    renderFields(source);
    renderEstimationAction(null);
  }

  function sync(run, example) {
    const project = window.AutoCFMProject;
    const entering = window.WorkbenchRouter.page === 'estimation' && (history.state?.skippedIdentification || !!draft);
    if (draft && !run && example?.standalone) {
      // Standalone example playback temporarily covers the local report.
      fields.hidden = true;
      return null;
    }
    if (run || example || startSubmitting || !project || !value('question') || (!draft && !entering)) {
      if (draft) clear();
      return null;
    }
    const fingerprint = project.fingerprint();
    const {table,npz,schema,bundled} = window.IDData.source();
    const edges = el('network-edges').files[0];
    // Saving just the relationship card must not discard the user's column
    // choices, which live in this review and not in the identification form.
    if (draft?.editingNetwork && draft.data && !draft.report && draft.table === table && draft.npz === npz &&
        draft.schema === schema && draft.bundled === bundled && (draft.edges !== edges || draft.fingerprint !== fingerprint)) {
      draft.edges = edges;
      draft.fingerprint = fingerprint;
      draft.features = [...fields.querySelectorAll('.direct-features input:checked')].map(item=>item.value);
      renderFields(draft);
    }
    if (draft && (draft.fingerprint !== fingerprint || draft.table !== table || draft.npz !== npz ||
        draft.schema !== schema || draft.edges !== edges || draft.bundled !== bundled)) clear();
    if (!draft) {
      if (!entering) return null;
      const {data} = window.IDData.summary();
      draft = {fingerprint, question:value('question'), table, npz, schema, bundled, edges, example:bundled?.id,
        features:table ? [...el('map-features').selectedOptions].map(o=>o.value) : [],
        filename:table?.name || npz?.name || (bundled ? '示例数据 · '+bundled.title : ''),
        linked:data.ready, loading:data.ready, issue:data.status === '未选择' ? '' : data.issue};
      renderFields(draft);
      if (data.ready) load(draft);
    }
    const {busy, loading, data, report, issue} = draft;
    fields.hidden = !!(busy || report);
    if (report && !result.querySelector('#direct-adjust')) {
      if (draft.paired) renderPairedReport(draft);
      else renderModel(draft);
    }
    const info = {skipped:true, linked:draft.linked};
    const missing = data && !busy && !report && missingInput(draft);
    el('id-stage-2').textContent = report?'已完成':busy?'估计中…':loading?'读取中':data?.modelIssue?'需核对':missing?'待补充':data?'可开始估计':'待补充数据';
    if (busy) return {...info,state:'running',title:'正在计算',badge:'处理中'};
    if (loading) return {...info,state:'loading',title:'正在读取估计数据',badge:'已跳过'};
    if (data?.modelIssue) return {...info,state:'missing',title:'请核对模型输入',badge:'需核对',message:'已关联数据，但文件中的网络或特征不满足 iPFN 的要求。'};
    if (!data) return {...info,state:'missing',title:draft.linked?'读取估计数据失败':'补充估计数据',badge:draft.linked?'可重试':'待补充',
      message:issue || '已保留研究问题。请上传 CSV、TSV、Excel 表格或 NPZ 与配套的 JSON 文件。'};
    if (missing) return {...info,state:'missing',title:'补充估计设置',badge:'待补充',message:missing};
    if (draft.paired) return {...info,state:report?'complete':'ready',title:report?'配对汇总已完成':'配对汇总数据已就绪',
      badge:'已跳过',message:'汇总表缺少个体记录。运行 iPFN 需更换为单对象数据和关系表，或载入门店示例。'};
    return {...info, state:report?'complete':'ready', title:report?'效应估计已完成':'估计数据已就绪',
      badge:'已跳过', message:report?(draft.demoRing?'模拟网络仅供体验，结果不能用于真实推断。':'可切换评价节点或运行 Baseline 方法对照。'):
        '使用本机 iPFN 模型，按全部对象等权计算三类效应。跳过识别后，请自行核对数据与估计目标。'};
  }

  return {sync, actions, clear, compare, get complete(){return !!draft?.estimate;}};
})();
