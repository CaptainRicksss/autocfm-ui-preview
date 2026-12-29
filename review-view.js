/* Typed public requests reuse the existing review panel and visual language. */
(function (root, factory) {
  const view = factory(root.AutoCFMReview || (typeof require === 'function' ? require('./review-model.js') : null));
  if (typeof module === 'object' && module.exports) module.exports = view;
  else root.AutoCFMReviewView = view;
})(typeof window === 'object' ? window : globalThis, function (model) {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
  const json = value => esc(JSON.stringify(value, null, 2));
  const titles = {
    FIELD_REVIEW:'业务字段核对', METHOD_READING_REVIEW:'方法读取核对', PLAN_REVIEW:'目标与方法计划', SCIENCE_REVIEW:'研究假设：请明确作出决定', DATA_ALIGNMENT:'估计数据与研究口径对应', POLICY_PURPOSE:'策略用途与评价范围', MATERIAL_REVIEW:'材料完整性核对', NOTE_REVIEW:'备注与缺项核对', INFORMATION_REVIEW:'总体信息与来源', READING_RECHECK:'选择需要重新读取的内容', READING_CHANGE_REVIEW:'读取变更核对', CONFLICT_REVIEW:'原材料冲突定位', QUERY_SELECTION:'选择本次研究问题', CLARIFICATION:'需要你补充的信息', RESEARCH_USE:'确认本次研究用途', EXTERNAL_DISCLOSURE:'确认本次材料发送范围', INTAKE_STOP_REVIEW:'读取停止原因核对', PROVIDER_INPUT:'恢复模型连接', DATA_INPUT:'补充估计数据'
  };
  const labels = {PENDING:'待核对', ACCEPTED:'确认采用', REJECTED:'不采用／拒绝', REPRESENTED:'已在事实中保留', OMITTED_ESTIMATION_NOTE:'遗漏的纯记录说明', SOURCE_STATES_MISSING:'原文明示缺失', MATERIAL_GAP:'材料确实缺项', READING_ERROR:'读取有误', NONBLOCKING_COMMENT:'不阻断的说明', DEFER_TO_MATHEMATICS:'交由数学检查', OMITTED_OR_MISREAD:'遗漏或误读', POSSIBLE_DUPLICATION:'可能重复', UNSUPPORTED_ADDITION:'无材料支持的增补', WIRE_FORMAT_ERROR:'结构格式错误', field_role:'字段归属', value_state:'取值与确定程度', source_coverage:'引用完整性', disposition:'本项判断', issue_kind:'复核原因'};
  function select(field, choices, value) {
    return `<label>${esc(labels[field] || field)}<select data-field="${esc(field)}">${choices.map(choice => `<option value="${esc(choice)}"${choice === value ? ' selected' : ''}>${esc(labels[choice] || choice)}</option>`).join('')}</select></label>`;
  }
  function refsHTML(request, field, refs, heading) {
    return `<fieldset class="typed-reference-list" data-ref-field="${esc(field)}"><legend>${esc(heading)}</legend>${(request.source_catalog || []).map(source => `<label><input type="checkbox" data-ref="${esc(source.ref)}"${refs.includes(source.ref) ? ' checked' : ''}> ${esc(source.ref)}</label>`).join('') || '<p class="muted">本次请求没有材料引用。</p>'}</fieldset>`;
  }
  function itemHTML(request, item, row) {
    const type = item.answer_type;
    if(type==='ClarificationReply')return `<article class="typed-review-item source-doc" data-item-id="${esc(item.item_id)}"><input type="checkbox" data-include checked hidden><label>${esc(item.details?.display_label||item.label)}<textarea data-field="text" rows="3" placeholder="请按已有材料回答；不清楚的内容可以注明尚不确定。">${esc(row.text||'')}</textarea></label></article>`;
    let fields = '';
    for (const [field, choices] of Object.entries(model.enums[type] || {})) fields += select(field, type === 'StopJudgment' && item.details?.allowed_dispositions ? item.details.allowed_dispositions : choices, row[field]);
    if (type === 'QuerySelection') fields += `<label>研究问题 ID<input data-field="query_id" value="${esc(row.query_id)}" readonly></label>`;
    else if (type === 'ClarificationReply') fields += `<label>补充说明<textarea data-field="text" rows="3">${esc(row.text)}</textarea></label>`;
    else fields += `<label>逐项判断依据<textarea data-field="reason" rows="2" placeholder="请引用支持本项判断的材料；未说明的内容请注明。">${esc(row.reason)}</textarea></label>`;
    if (row.source_refs) fields += refsHTML(request, 'source_refs', row.source_refs, '本项引用的实际来源');
    if (type === 'InformationJudgment') fields += refsHTML(request, 'table_source_refs', row.table_source_refs, '原始表格引用') + refsHTML(request, 'supporting_source_refs', row.supporting_source_refs, '支持材料引用（与原始表格不重叠）');
    if (type === 'MaterialJudgment') {
      fields += `<fieldset data-fact-items><legend>已经保留在哪些事实字段中</legend>${(request.items || []).filter(field => field.answer_type === 'FieldJudgment').map(field => `<label><input type="checkbox" data-fact="${esc(field.item_id)}"${row.fact_items.includes(field.item_id) ? ' checked' : ''}> ${esc(field.label)}</label>`).join('') || '<p class="muted">当前请求未提供可对应的字段。</p>'}</fieldset>`;
      fields += '<label><input type="checkbox" data-field="pure_record_description"> 此项仅为记录描述</label><label><input type="checkbox" data-field="no_values_definitions_or_scientific_content"> 此项不含数值、定义或科学内容</label>';
    }
    if (type === 'ConflictJudgment') {
      const statements = [...row.statements];
      while (statements.length < 2) statements.push({source_ref:'', quote:''});
      fields += '<div class="typed-statements">' + statements.map(statement => statementHTML(request, statement)).join('') + '</div><button type="button" class="secondary" data-add-statement>增加一条冲突原文</button>';
    }
    const choice = request.kind === 'QUERY_SELECTION' ? 'radio' : 'checkbox';
    return `<article class="typed-review-item source-doc" data-item-id="${esc(item.item_id)}"><label class="typed-item-selection"><input type="${choice}" name="typed-review-selection" data-include> 提交此项：${esc(item.label || item.item_id)}</label><p class="muted">${esc(type)} · ${esc(item.item_id)}</p><details class="optional"><summary>查看对应材料和字段说明</summary><pre>${json(item.details)}</pre></details><div class="typed-answer-fields">${fields}</div></article>`;
  }
  function statementHTML(request, statement) {
    return `<div class="typed-statement"><label>冲突原文的来源<select data-statement-ref><option value="">请选择来源</option>${(request.source_catalog || []).map(source => `<option value="${esc(source.ref)}"${source.ref === statement.source_ref ? ' selected' : ''}>${esc(source.ref)}</option>`).join('')}</select></label><label>逐字引用原文<textarea data-statement-quote rows="2">${esc(statement.quote)}</textarea></label><button type="button" class="text-button" data-remove-statement>移除此条</button></div>`;
  }
  function sourceHTML(request, explanation='') {
    const sources = request.source_catalog || [];
    return `<details class="optional typed-review-sources"><summary>${explanation?'条件说明、资料范围与原文':'查看原文与审核记录'}</summary>${explanation}${sources.map((source,i) => `<article class="source-doc"><h4>${esc(source.details?.label||'材料 '+(i+1))}</h4><pre>${source.details?.text?esc(source.details.text):json(source.details)}</pre></article>`).join('') || '<p>当前请求未附引用材料。</p>'}<details><summary>技术记录</summary><pre>${json(request)}</pre></details></details>`;
  }
  function consentHTML(request, research) {
    if (request.kind === 'RESEARCH_USE') return `<label>研究用途<select id="typed-research-mode" disabled><option value="synthetic_research"${research.mode === 'synthetic_research' ? ' selected' : ''}>合成／半合成研究与教学</option><option value="external_research"${research.mode !== 'synthetic_research' ? ' selected' : ''}>外部研究</option></select></label><label>材料来源与模拟部分的声明<textarea id="typed-source-statement" rows="3" readonly>${esc(research.source_statement || '')}</textarea></label><label class="typed-explicit-consent"><input id="typed-consent" type="checkbox"> 我已核对上述研究用途和来源声明，明确确认本次用途。</label>`;
    return `<div class="review-highlights"><article><h4>将发送的材料</h4><p>模型服务：${esc(request.descriptor?.label || request.descriptor?.name || request.descriptor?.provider || '见完整目标')}</p><p>地址：${esc(request.descriptor?.endpoint || request.scope?.endpoint || '见完整请求')}</p><p>数据类别：${esc((request.data_categories || []).join('、'))}</p><pre>${json(request.scope || {})}</pre></article></div><label class="typed-explicit-consent"><input id="typed-consent" type="checkbox"> 我已核对本次服务地址、材料范围和数据类别，同意将这些材料发送给该服务。</label>`;
  }
  function scienceHTML(request, terms={}, run={}) {
    const scopeKeys=new Set(['targets','information','outcome_domain','known_assignment_law','a4_operator_scope_and_provenance']);
    const additional={information:'资料范围',outcome_domain:'结果的取值范围',known_assignment_law:'完整原分配律及其参数',
      a4_operator_scope_and_provenance:'局部臂总体算子、来源与覆盖范围',bounds:'结果界限及适用范围',
      complete_model:'本次采用的模型与限制是否完整',orders:'结果的次序限制'};
    const plainLabels={full_vector_randomization:'随机分配',consistency:'结果与实际安排一致',
      fixed_pretreatment_network:'关系在处理前确定',finite_conditional_first_moments:'所需平均结果存在且有限'};
    const brief={full_vector_randomization:'整份处理安排与各对象在各种安排下可能出现的结果独立。',
      consistency:'记录的结果对应当次实际执行的完整处理安排。',
      fixed_pretreatment_network:'关系在处理前确定，且不因处理安排而改变。',
      finite_conditional_first_moments:'本题涉及的平均结果存在，且为有限数值。'};
    const entries = request.items.map(item => {
      const canonical={randomization:'full_vector_randomization',fixed_network:'fixed_pretreatment_network',finite_means:'finite_conditional_first_moments'}[item.label]||item.label;
      const term = terms[canonical] || terms[item.label] || {};
      const detail = item.details || {};
      const title = ({targets:'评价对象与比较方式',information:'资料范围'}[item.label]) || plainLabels[canonical] ||
        detail.display_label || detail.label || term.label || additional[item.label] || item.label;
      const source = detail.quote || detail.statement;
      const meaning = source || detail.explanation || term.explanation?.meaning || term.text || '';
      return {item,title,meaning,brief:source||brief[canonical]||meaning};
    });
    const pending=entries.filter(e=>e.item.details?.requires_choice===true);
    const known=entries.filter(e=>e.item.details?.requires_choice!==true);
    const scope=[], study=[], exposure=[];
    for(const entry of known){
      const key=entry.item.label;
      if(scopeKeys.has(key))scope.push(entry);
      else if(key==='sufficiency')exposure.push(entry);
      else study.push(entry);
    }
    const needsChoice=pending.length ? '<h4 class="science-conditions-heading">需要你决定的假设</h4>'+
      pending.map(({item,title,meaning})=>{
        const detail=item.details;
        const targets=[...new Set((detail.required_scopes||[]).flatMap(s=>s.target_indices||[]))];
        const scopeText=targets.length?'（第 '+targets.map(i=>Number(i)+1).join('、')+' 问）':'';
        return '<label class="decision-choice" data-explicit-decision data-science-id="'+esc(item.item_id)+'"><span><b>'+
          esc(title+scopeText)+'</b><br>'+[...new Set([detail.explanation,meaning].filter(Boolean))].map(esc).join('<br>')+'</span>'+decisionSelect()+'</label>';
      }).join('') : '';
    const data=run.attachment_report?.factual_data;
    const counts=data ? [[data.nodes??data.node_count,'个对象'],[data.observed??data.observed_outcome_count,'条结果记录'],[data.features??data.feature_count,'项特征']]
      .filter(([n])=>Number.isInteger(n)&&n>=0).map(([n,unit])=>n+' '+unit).join('、') : '';
    const scopeLabels=scope.map(e=>'<span data-scope-label="'+esc(e.item.item_id)+'">'+esc(e.title)+'</span>').join(' · ');
    const scopeHTML=scope.length?'<details class="science-study-scope"><summary><span>'+scopeLabels+
      '</span><span class="science-scope-toggle" aria-hidden="true"></span></summary>'+scope.map(e=>{
      const records=counts && ['information','a4_operator_scope_and_provenance'].includes(e.item.label) ? '文件记录：'+counts+'。\n' : '';
      return '<div class="science-scope-item"><b>'+esc(e.title)+'</b><p data-science-summary="'+esc(e.item.item_id)+'">'+esc(records+e.meaning)+'</p></div>';
    }).join('')+'</details>':'';
    function card(title,rows){
      if(!rows.length)return '';
      const body=rows.map(e=>{
        const label=rows.length>1 || !e.brief || additional[e.item.label] ? '<b>'+esc(e.title)+'</b> ' : '';
        return '<p data-science-summary="'+esc(e.item.item_id)+'">'+label+esc(e.brief)+'</p>';
      }).join('');
      return '<article class="science-card" role="listitem"><h4>'+title+'</h4>'+body+'</article>';
    }
    const cards=card('研究拟采用的条件',study)+card('暴露充分性',exposure);
    const assumptions=cards?'<div class="science-grid" role="list">'+cards+'</div>':'';
    const extra=entries.some(e=>additional[e.item.label]);
    const decisions=choiceHTML(known,'decision-options',extra?sourceHTML(request):'');
    return scopeHTML+needsChoice+assumptions+'<div class="review-decision-row"><div id="primary-decision"></div>'+decisions+'</div>';
  }
  function decisionSelect() {
    return '<select data-science-choice><option value="">请选择</option><option value="ACCEPTED">本次采用</option><option value="REJECTED">本次不采用</option><option value="PENDING">尚未决定</option></select>';
  }
  function hasVisibleSummary(row) {
    if (!row.textContent.trim() || row.closest('[hidden]')) return false;
    const panel=row.closest('details');
    // Only read-only scope notes have a compact, always-visible item label.
    // Required decisions and assumptions must still be visible in full.
    if (panel && !panel.matches('.science-study-scope')) return false;
    const visible=panel && !panel.open
      ? [...panel.querySelectorAll(':scope > summary [data-scope-label]')].find(label=>label.dataset.scopeLabel===row.dataset.scienceSummary)
      : row;
    return !!visible?.textContent.trim() && !visible.closest('[hidden]') && visible.checkVisibility?.({visibilityProperty:true})!==false;
  }
  function scienceChoices(request,rows,expanded,shown) {
    const decisions={};
    for (const item of request.items) {
      const value=rows[item.item_id];
      // Require a choice for unresolved premises. Preserve prior edits even
      // when the user closes the adjustment panel.
      if (item.details?.requires_choice===true && !value)
        throw Error('请先选择是否采用「'+(item.details.label||item.label)+'」。');
      if (!value && !expanded && shown && (!shown.has(item.item_id) || !Object.hasOwn(rows,item.item_id)))
        throw Error('有审核内容未完整展示，请重新核对或展开逐项选择。');
      decisions[item.item_id]=value || (expanded ? '' : 'ACCEPTED');
    }
    return decisions;
  }
  function choiceHTML(entries,id='decision-options',sources='') {
    const fields=entries.map(({item,title})=>`<label class="decision-choice" data-science-id="${esc(item.item_id)}">${esc(title)}${decisionSelect()}</label>`).join('');
    return `<details id="${esc(id)}"><summary>有条件不采用或尚未决定${sources?'（共 '+entries.length+' 项）':''}</summary><p>请分别选择，再提交本次决定。</p><div class="decision-list">${fields}</div>${sources}</details>`;
  }
  const alignmentLabels={network:'对象和关系',variables:'处理与结果',background:'观察时期和背景',observation:'结果记录的用途',target:'本次比较'};
  function alignmentHTML(request, choiceId='decision-options') {
    const c=request.context||{}, t=c.target||{}, s=c.reviewed_study||{};
    const descriptions={
      network:`使用上传数据中的 ${t.node_order?.length||0} 个对象及其关系，编号、顺序和关系已由程序与识别记录核对。请确认这些关系对应干预前的研究对象。`,
      variables:`数据中的 0/1 表示本次研究的未处理/处理；结果列、单位和评分尺度与研究问题一致。${s.outcome_definition ? ' 结果：'+s.outcome_definition : ''}`,
      background:'数据与识别问题对应同一观察时期和背景，两种安排的结果含义相同。',
      observation:'本次允许用已记录结果的对象来预测本题所需的结果；是否适合这样使用，由研究方案判断。',
      target:`按本次识别的两种安排顺序相减，评价 ${t.evaluation_population?.length||0} 个对象，保留原来的权重。`
    };
    return '<p>使用这份数据估计刚才的问题：</p><dl class="data-use-summary">'+request.items.map(item=>`<div><dt>${alignmentLabels[item.item_id]}</dt><dd>${esc(descriptions[item.item_id])}</dd></div>`).join('')+'</dl>'+choiceHTML(request.items.map(item=>({item,title:alignmentLabels[item.item_id]})),choiceId);
  }
  function scienceAnswers(request, decisions) {
    if (!['SCIENCE_REVIEW','DATA_ALIGNMENT'].includes(request.kind)) throw Error('此确认仅适用于研究条件和数据用途。');
    return request.items.map(item => {
      const disposition = decisions[item.item_id];
      if (!['ACCEPTED', 'REJECTED', 'PENDING'].includes(disposition)) throw Error('请逐项选择本次采用、不采用或尚未决定。');
      const choice = {ACCEPTED:'采用', REJECTED:'不采用', PENDING:'尚未决定是否采用'}[disposition];
      return {item_id:item.item_id, disposition, source_refs:(request.source_catalog || []).map(s=>s.ref),
        reason:`研究者在当前页面明确选择${choice}这一条件：${item.label}。仅适用于本次研究与当前请求。`};
    });
  }
  function mount(document, run, onSubmit, onError) {
    const request = run.public_request;
    const get = selector => document.querySelector(selector);
    const section = get('#review');
    const background = request && ['FIELD_REVIEW','METHOD_READING_REVIEW','PLAN_REVIEW','MATERIAL_REVIEW','NOTE_REVIEW','INFORMATION_REVIEW','READING_RECHECK','READING_CHANGE_REVIEW','INTAKE_STOP_REVIEW'].includes(request.kind);
    section.hidden = !request || !!(background && run.automatic_review && run.busy);
    if (!request) return null;
    function showBackgroundState(){
      get('#review-title').textContent = run.busy ? '正在核对材料' : '读取未完成';
      get('#review .review-heading p').textContent = run.busy ? '后台处理中，无需操作。' : '后台核对已暂停，原问题和文件已保留。';
      get('#compact-review').innerHTML = (run.busy ? '' : '<p>模型对已提供材料的读取仍有分歧。此时不需要补写研究条件；可以按原材料重试。</p>') + sourceHTML(request);
    }
    const signature = model.key(request);
    if (section.dataset.publicRequest === signature) { get('#submit-review').disabled = !!run.busy; if(background && run.automatic_review)showBackgroundState(); return request; }
    get('#review-details').append(get('#submit-review'));
    section.dataset.publicRequest = signature;
    section.dataset.reviewKind = request.kind;
    get('#review-title').textContent = titles[request.kind] || request.kind;
    get('#review .review-heading p').textContent = request.kind === 'SCIENCE_REVIEW' ? '请选择本次研究采用的条件。' : background && run.automatic_review ? '原问题和材料已保留；后台复核记录可按需展开。' : '请核对本次请求后继续。';
    get('#review-message').textContent = '';
    get('#review-issues').hidden = true;
    get('#confirm-summary').hidden = true;
    get('#review-details').open = true;
    get('#review-details').hidden = false;
    get('#review-details').dataset.compact = '';
    get('#use-review-json').checked = false;
    get('#reviewer').value = '';
    get('#review-evidence').value = '';
    const inputRequest = ['PROVIDER_INPUT','DATA_INPUT'].includes(request.kind);
    const signed = !model.unsigned(request.kind) && !model.consent(request.kind) && !inputRequest;
    get('#submit-review').hidden = inputRequest;
    get('#reviewer').closest('.paired').hidden = !signed;
    const rows = model.template(request, run.response_template);
    const research = run.research_context || request.context?.research || request.context?.research_context || request.context || {};
    get('#compact-review').innerHTML = `<p>${['SCIENCE_REVIEW','DATA_ALIGNMENT','POLICY_PURPOSE'].includes(request.kind) ? '此阶段需要研究者本人逐项作出决定并签署。' : '请按当前请求逐项核对，未勾选的条目不会提交。'} 默认“待核对”不表示同意。</p>` + sourceHTML(request);
    get('#review-fields').innerHTML = model.consent(request.kind) ? consentHTML(request, research) : rows.length ? request.items.map((item, index) => itemHTML(request, item, rows[index])).join('') : '<p>请补充所需内容，再重试读取。完整请求已保留。</p>';
    get('#review-json').closest('details').hidden = model.consent(request.kind) || inputRequest;
    const science = request.kind === 'SCIENCE_REVIEW' && request.items.every(item => item.answer_type === 'NativeDecisionJudgment');
    const alignment = request.kind === 'DATA_ALIGNMENT' && !!request.context?.factual_digest && request.items.length === 5 && request.items.every(item=>item.answer_type==='NativeDecisionJudgment' && alignmentLabels[item.item_id]);
    const compactDecision = science || alignment;
    if (background && run.automatic_review) {
      get('#review-details').open = false;
      showBackgroundState();
      get('#review-details').hidden = true;
    }
    if (compactDecision) {
      get('#compact-review').innerHTML = science ? scienceHTML(request, run.condition_terms, run) : alignmentHTML(request) + sourceHTML(request);
      get('#review-title').textContent = science ? '确认本次研究' : '确认估计所用数据';
      get('#review .review-heading p').textContent = science ? '请核对本次比较，并决定是否采用研究假设。' : '编号和关系已检查；请确认数据的含义与用途。';
      get('#review-details').open = false;
      get('#review-details').hidden = true;
      get('#reviewer').closest('.paired').hidden = true;
      get('#review-fields').innerHTML = '<p>本次决定以上方确认为准。</p>';
      get('#review-json').closest('details').hidden = true;
      get('#submit-review').textContent = science ? '确认以上内容并继续' : '确认数据用途并计算';
      get(science?'#primary-decision':'#compact-review').append(get('#submit-review'));
      get('#decision-options').ontoggle = () => {get('#submit-review').textContent = get('#decision-options').open ? '提交以上选择' : science ? '确认以上内容并继续' : '确认数据用途并计算';};
    } else get('#submit-review').textContent = '提交本次核对';
    if(request.kind === 'CLARIFICATION'){
      get('#review .review-heading p').textContent='回答下面的问题后会继续分析。不清楚时可以直接注明。';
      get('#compact-review').innerHTML=sourceHTML(request);
      get('#review-details').dataset.compact='clarification';
      get('#review-json').closest('details').hidden=true;
      get('#submit-review').textContent='补充后继续';
    }
    function selectedIds() { return new Set([...get('#review-fields').querySelectorAll('[data-item-id]')].filter(item => item.querySelector('[data-include]').checked).map(item => item.dataset.itemId)); }
    function readRows() {
      return [...get('#review-fields').querySelectorAll('[data-item-id]')].filter(item => item.querySelector('[data-include]').checked).map(item => {
        const row = JSON.parse(JSON.stringify(rows.find(row => row.item_id === item.dataset.itemId)));
        item.querySelectorAll('[data-field]').forEach(control => { row[control.dataset.field] = control.type === 'checkbox' ? control.checked : control.value; });
        item.querySelectorAll('[data-ref-field]').forEach(field => { row[field.dataset.refField] = [...field.querySelectorAll('[data-ref]:checked')].map(control => control.dataset.ref); });
        if ('fact_items' in row) row.fact_items = [...item.querySelectorAll('[data-fact]:checked')].map(control => control.dataset.fact);
        if ('statements' in row) row.statements = [...item.querySelectorAll('.typed-statement')].map(statement => ({source_ref: statement.querySelector('[data-statement-ref]').value, quote: statement.querySelector('[data-statement-quote]').value}));
        return row;
      });
    }
    function refreshJSON() { if (!get('#use-review-json').checked) get('#review-json').value = JSON.stringify(readRows(), null, 2); }
    get('#review-fields').oninput = refreshJSON;
    get('#review-fields').onchange = refreshJSON;
    get('#use-review-json').onchange = () => { if (!get('#use-review-json').checked) refreshJSON(); };
    get('#review-fields').onclick = event => {
      const add = event.target.closest('[data-add-statement]');
      if (add) {
        const list = add.previousElementSibling;
        if (list.children.length < 8) list.insertAdjacentHTML('beforeend', statementHTML(request, {source_ref:'', quote:''}));
      }
      const remove = event.target.closest('[data-remove-statement]');
      if (remove) remove.closest('.typed-statement').remove();
      refreshJSON();
    };
    refreshJSON();
    get('#submit-review').disabled = !!run.busy;
    get('#submit-review').onclick = async () => {
      try {
        if (get('#submit-review').disabled || section.dataset.publicRequest !== signature) return;
        let answers;
        if (compactDecision) {
          const expanded=get('#decision-options').open;
          const rows=Object.fromEntries([...get('#compact-review').querySelectorAll('[data-science-id]')]
            .map(item=>[item.dataset.scienceId,item.querySelector('[data-science-choice]').value]));
          // Only a visible summary can authorize the collapsed confirmation.
          const shown=science && new Set([...get('#compact-review').querySelectorAll('[data-science-summary]')]
            .filter(hasVisibleSummary)
            .map(row=>row.dataset.scienceSummary));
          const decisions=science ? scienceChoices(request,rows,expanded,shown)
            : expanded ? rows : Object.fromEntries(request.items.map(item=>[item.item_id,'ACCEPTED']));
          answers=scienceAnswers(request,decisions);
        } else answers=readRows();
        if (get('#use-review-json').checked) {
          if (compactDecision) throw Error('请使用上方确认按钮或修改选择，不能由高级 JSON 代替。');
          answers = JSON.parse(get('#review-json').value);
          const selected = selectedIds();
          if (!Array.isArray(answers) || answers.some(row => !selected.has(row.item_id))) throw Error('高级 JSON 只能提交在本页明确勾选的当前条目。');
        }
        const payload = model.payload(request, {answers, reviewer: compactDecision ? '当前网页研究者' : get('#reviewer').value, evidence: alignment ? '研究者点击按钮启动本次估计，采用已关联数据用于当前研究，或展开并提交本次逐项数据用途选择。' : compactDecision ? '研究者查看当前问题、条件和适用范围后，在网页点击确认全部所列条件，或展开并提交本次逐项决定。' : get('#review-evidence').value, confirmed: get('#typed-consent')?.checked === true, research: {mode: get('#typed-research-mode')?.value, source_statement: get('#typed-source-statement')?.value.trim() || null}});
        get('#submit-review').disabled = true;
        get('#review-message').textContent = '';
        await onSubmit(payload);
      } catch (error) { onError(error); }
    };
    return request;
  }
  return {mount, itemHTML, sourceHTML, consentHTML, scienceHTML, scienceAnswers, scienceChoices, alignmentHTML, choiceHTML, titles};
});
