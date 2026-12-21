/* The public worksheet is the only authority for a review's identity and items. */
(function (root, factory) {
  const model = factory();
  if (typeof module === 'object' && module.exports) module.exports = model;
  else root.AutoCFMReview = model;
})(typeof window === 'object' ? window : globalThis, function () {
  'use strict';
  const identityFields = ['kind', 'run_id', 'run_revision', 'request_id', 'binding_digest'];
  const dispositions = ['PENDING', 'ACCEPTED', 'REJECTED'];
  const enums = {
    FieldJudgment: {field_role: dispositions, value_state: dispositions, source_coverage: dispositions},
    MaterialJudgment: {disposition: ['PENDING', 'REPRESENTED', 'OMITTED_ESTIMATION_NOTE', 'SOURCE_STATES_MISSING', 'REJECTED']},
    InformationJudgment: {disposition: dispositions},
    NoteJudgment: {disposition: ['PENDING', 'MATERIAL_GAP', 'READING_ERROR', 'NONBLOCKING_COMMENT', 'DEFER_TO_MATHEMATICS']},
    NativeDecisionJudgment: {disposition: dispositions},
    StopJudgment: {disposition: ['PENDING', 'MATERIAL_GAP', 'READING_ERROR']},
    RecheckJudgment: {issue_kind: ['OMITTED_OR_MISREAD', 'POSSIBLE_DUPLICATION', 'UNSUPPORTED_ADDITION', 'WIRE_FORMAT_ERROR']},
    ChangeJudgment: {disposition: dispositions}
  };
  const unsigned = kind => ['QUERY_SELECTION', 'CLARIFICATION'].includes(kind);
  const consent = kind => ['RESEARCH_USE', 'EXTERNAL_DISCLOSURE'].includes(kind);
  const identity = request => Object.fromEntries(identityFields.map(key => [key, request[key]]));
  const key = request => JSON.stringify(identity(request));
  const clone = value => JSON.parse(JSON.stringify(value));
  function template(request, supplied) {
    const rows = Array.isArray(supplied) ? supplied : supplied?.answers || [];
    const refs = (request.source_catalog || []).map(source => source.ref);
    return (request.items || []).map(item => {
      const old = clone(rows.find(row => row.item_id === item.item_id) || {});
      const type = item.answer_type;
      const row = {item_id: item.item_id};
      if (type === 'QuerySelection') return {...row, query_id: old.query_id || item.details?.query_id || item.label};
      if (type === 'ClarificationReply') return {...row, text: old.text || ''};
      if (type === 'ConflictJudgment') return {...row, reason: old.reason || '', statements: old.statements || []};
      row.reason = old.reason || '';
      if (type === 'InformationJudgment') {
        row.table_source_refs = old.table_source_refs || [];
        row.supporting_source_refs = old.supporting_source_refs || refs.slice();
      } else row.source_refs = old.source_refs || refs.slice();
      for (const [field, choices] of Object.entries(enums[type] || {})) {
        // Every newly displayed decision starts pending, regardless of prior drafts.
        row[field] = field === 'issue_kind' ? (old[field] || choices[0]) : 'PENDING';
      }
      if (type === 'MaterialJudgment') Object.assign(row, {
        fact_items: old.fact_items || [], pure_record_description: false,
        no_values_definitions_or_scientific_content: false
      });
      return row;
    });
  }
  function validate(request, answers) {
    if (!Array.isArray(answers) || !answers.length) throw Error('请逐项勾选本次要提交的条目，再填写判断。');
    const ids = new Set();
    const catalog = new Map((request.source_catalog || []).map(source => [source.ref, source.details]));
    const fieldIds = new Set((request.items || []).filter(item => item.answer_type === 'FieldJudgment').map(item => item.item_id));
    for (const row of answers) {
      const item = (request.items || []).find(item => item.item_id === row.item_id);
      if (!item || ids.has(row.item_id)) throw Error('答案必须对应当前请求中互不重复的条目。');
      ids.add(row.item_id);
      const type = item.answer_type;
      for (const [field, choices] of Object.entries(enums[type] || {})) {
        const allowed = type === 'StopJudgment' && item.details?.allowed_dispositions ? item.details.allowed_dispositions : choices;
        if (!allowed.includes(row[field])) throw Error(`${item.label}：请选择有效的 ${field}。`);
      }
      const checkRefs = refs => {
        if (!Array.isArray(refs) || new Set(refs).size !== refs.length || refs.some(ref => !catalog.has(ref))) throw Error(`${item.label}：引用须来自本次材料且不能重复。`);
      };
      if ('source_refs' in row) checkRefs(row.source_refs);
      if (type === 'InformationJudgment') {
        checkRefs(row.table_source_refs); checkRefs(row.supporting_source_refs);
        const refs = [...row.table_source_refs, ...row.supporting_source_refs];
        if (!row.table_source_refs.length || new Set(refs).size !== refs.length || refs.length !== catalog.size) throw Error(`${item.label}：请把每个引用明确分为原始表格或支持材料，两类不得重叠。`);
      }
      if (type === 'ConflictJudgment') {
        if (!Array.isArray(row.statements) || row.statements.length < 2 || row.statements.length > 8) throw Error('冲突审核须填写 2 至 8 条原文及引用。');
        checkRefs(row.statements.map(statement => statement.source_ref));
        if (row.statements.some(statement => !statement.quote || !String(catalog.get(statement.source_ref)?.text || '').includes(statement.quote))) throw Error('冲突引文须原样出现在对应材料中。');
      }
      if (type === 'QuerySelection' && !String(row.query_id || '').trim()) throw Error('请选择当前问题。');
      if (type === 'ClarificationReply' && !String(row.text || '').trim()) throw Error('请填写补充说明。');
      const pending = row.disposition === 'PENDING' || type === 'FieldJudgment' && ['field_role', 'value_state', 'source_coverage'].every(field => row[field] === 'PENDING');
      if (!['QuerySelection', 'ClarificationReply'].includes(type) && !pending && !String(row.reason || '').trim()) throw Error(`${item.label}：请填写逐项判断依据。`);
      if (['FieldJudgment', 'MaterialJudgment'].includes(type) && !pending && String(row.reason || '').trim().length < 12) throw Error(`${item.label}：判断依据至少需要 12 个字符。`);
      if ('source_refs' in row && !pending && !row.source_refs.length) throw Error(`${item.label}：已作出的判断必须保留实际来源引用。`);
      if (type === 'MaterialJudgment') {
        if (!Array.isArray(row.fact_items) || row.fact_items.some(id => !fieldIds.has(id))) throw Error('事实对应条目须来自当前请求中的字段条目。');
        for (const field of ['pure_record_description', 'no_values_definitions_or_scientific_content']) if (typeof row[field] !== 'boolean') throw Error('材料声明必须为明确的布尔值。');
      }
    }
    if (request.kind === 'QUERY_SELECTION' && answers.length !== 1) throw Error('每次只能选择一个研究问题。');
    return clone(answers);
  }
  function payload(request, options) {
    for (const field of identityFields) if (request[field] === undefined || request[field] === null || request[field] === '') throw Error('当前请求缺少完整身份，请重新获取任务状态。');
    const result = {request_identity: identity(request), answers: []};
    if (consent(request.kind)) {
      if (options.confirmed !== true) throw Error('请先明确勾选本次研究用途或材料发送范围。');
      result.confirmed = true;
      if (request.kind === 'RESEARCH_USE') {
        result.research = clone(options.research || {});
        if (!['synthetic_research', 'external_research'].includes(result.research.mode)) throw Error('请选择本次研究用途。');
        if (result.research.mode === 'synthetic_research' && !String(result.research.source_statement || '').trim()) throw Error('合成研究用途须说明真实基线及模拟部分的来源。');
      }
      return result;
    }
    result.answers = validate(request, options.answers);
    if (!unsigned(request.kind)) {
      result.reviewer = String(options.reviewer || '').trim();
      result.evidence = String(options.evidence || '').trim();
      if (result.reviewer.length < 3 || result.evidence.length < 12) throw Error('请填写自己的审核标识（至少 3 个字符）和本阶段依据（至少 12 个字符）。');
    }
    return result;
  }
  return {enums, identity, key, template, validate, payload, unsigned, consent};
});
