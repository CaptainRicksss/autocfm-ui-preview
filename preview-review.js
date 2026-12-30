/* Session-local counterpart of preview_identification.py. Only a public fixture
   is fetched. Files, question text, user explanations and credentials stay out
   of the stored progress records. */
(() => {
  'use strict';
  const storageKey = 'autocfm.review.v2:' + new URL('.', document.baseURI).pathname;
  const status = {READING:'RUNNING', CLARIFICATION:'NEEDS_INPUT', REVIEW_REQUIRED:'NEEDS_CONFIRMATION', RESULT:'COMPLETED', CANCELLED:'CANCELLED'};
  const token = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join('');
  const now = () => Date.now() / 1000;
  const text = value => typeof value === 'string' ? value.trim() : '';
  let fixtures;
  let runs = new Map();
  try { runs = new Map(JSON.parse(sessionStorage.getItem(storageKey) || '[]')); }
  catch { /* In-memory preview is still available when storage is disabled. */ }

  function remember(run) {
    runs.set(run.id,run);
    while (runs.size > 64) runs.delete(runs.keys().next().value);
    try { sessionStorage.setItem(storageKey, JSON.stringify([...runs])); }
    catch { /* Memory-only fallback. */ }
  }
  function find(id) {
    const run = runs.get(id);
    if (!run) throw Object.assign(Error('RUN_NOT_FOUND'), {code:'RUN_NOT_FOUND', status:404});
    return run;
  }
  function catalogue() {
    if (!fixtures) fixtures = fetch(new URL('preview-review.json?v=20261230-1', document.baseURI), {mode:'same-origin'})
      .then(response => {
        if (!response.ok) throw Error('未能读取示例条件，请刷新后重试。');
        return response.json();
      }).catch(error => { fixtures = null; throw error; });
    return fixtures;
  }
  function same(a,b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b,key) && same(a[key],b[key]));
  }
  function matches(body,expected) {
    if (!expected || body.synthetic !== true || body.common_assumptions?.length ||
        body.question !== expected.question || !same(body.study_fields,expected.study_fields) ||
        !!body.use_example_data !== expected.use_example_data || !!body.use_example_network !== expected.use_example_network ||
        !same(body.network ?? null,expected.network)) return false;
    if (!expected.files) return !body.files?.length && !body.table_mapping;
    return Array.isArray(body.files) && body.files.length === expected.files.length &&
      expected.files.every(file => body.files.some(item => same(item,file))) && same(body.table_mapping,expected.table_mapping);
  }
  function move(run,stage,message) {
    run.stage = stage;
    run.events.push({time:now(),stage,message});
    run.events = run.events.slice(-64);
  }
  function review(run) {
    run.revision++;
    run.binding = token();
    move(run,'REVIEW_REQUIRED','需要你确认或补充');
  }
  function identity(run) {
    return {kind:'SCIENCE_REVIEW',run_id:run.id,run_revision:run.revision,
      request_id:'review-' + run.revision,binding_digest:run.binding};
  }
  function requestFor(run,data) {
    const payload = structuredClone(data.cases[run.example]?.review ?? data.custom);
    if (!run.example) payload.items = payload.items.filter(item => run.keys.includes(item.item_id));
    if (!run.matched) payload.source_catalog = payload.source_catalog.filter(s => s.ref !== 'clarification');
    return {...identity(run),...payload};
  }
  function start(body,data) {
    if (body?.allow_send !== true) throw Error('请先确认本次材料的发送许可。');
    if (!text(body.question)) throw Error('请先填写想回答的问题。');
    const example = matches(body,data.cases[body.example_id]?.expected) ? body.example_id : null;
    const keys = ['targets'];
    if (text(body.study_fields?.conditions)) keys.push('conditions');
    const common = Array.isArray(body.common_assumptions) ? body.common_assumptions : [];
    if (common.includes('consistency')) keys.push('consistency');
    if (common.includes('finite_means') || common.includes('finite_conditional_first_moments')) keys.push('finite_conditional_first_moments');
    const run = {id:token(),created:now(),example,keys,synthetic:body.synthetic === true,
      revision:0,answered:false,matched:false,events:[]};
    move(run,'READING','正在读取研究材料。');
    remember(run);
    return {id:run.id,preview:true};
  }
  function result(run,data,response) {
    const item = data.cases[run.example];
    const declined = Object.values(run.decisions).includes('REJECTED');
    response.preview_accepted = !declined;
    if (declined) {
      const labels = {targets:'评价对象与比较方式',information:'资料范围'};
      response.status = 'BLOCKED';
      response.result = {state:'BLOCKED', reason_code:'SCIENTIFIC_CONDITION_DECLINED', independent_replay:false,
        preview_decisions:{...run.decisions},preview_declined:requestFor(run,data).items
          .filter(i => run.decisions[i.item_id] === 'REJECTED')
          .map(i => labels[i.label] || data.terms[i.label]?.label || i.details.display_label || i.label)};
    } else if (item?.archive && (!item.questions || run.matched)) {
      response.result = structuredClone(item.archive.result);
      response.preview_message = '历史回放 · ' + item.archive.title + '。以下是示例原有的保存结果，本次没有调用模型或重新计算。';
    } else if (item?.verified_note && (!item.questions || run.matched)) {
      response.preview_message = '以下为示例原有的历史运行说明，本次没有调用模型或重新计算。';
    } else {
      response.preview_message = '审阅演示已完成。预览未执行因果识别，未生成科学结论。';
      if (item?.conditions) response.preview_conditions = structuredClone(item.conditions);
    }
  }
  function get(run,data) {
    const item = data.cases[run.example];
    if (run.stage === 'READING' && now() - run.events.at(-1).time >= .6) {
      if (item?.questions && !run.answered) move(run,'CLARIFICATION','请补充下面的研究信息。');
      else review(run);
      remember(run);
    }
    const response = {
      id:run.id,created:run.created,stage:run.stage,status:status[run.stage],busy:run.stage==='READING',
      events:structuredClone(run.events),provider:'本地预览',synthetic:run.synthetic,
      synthetic_data:!!(item?.data || item?.expected.use_example_data),
      preview:true,preview_example_id:run.example,preview_answer_matched:run.matched,can_retry_reading:false,
      preview_message:'本地预览 · 仅演示审阅流程，不调用在线模型。'
    };
    if (item?.data) response.attachment_report = {factual_data:structuredClone(item.data)};
    if (run.stage === 'REVIEW_REQUIRED') {
      response.public_request = requestFor(run,data);
      response.review_kind = 'science';
      if (run.decisions) response.preview_decisions = {...run.decisions};
    } else if (run.stage === 'CLARIFICATION') {
      response.user_question = {items:item.questions.map(question=>({question}))};
    } else if (run.stage === 'RESULT') result(run,data,response);
    return response;
  }
  function decisions(run,data,payload) {
    if (!same(payload.request_identity,identity(run))) throw Error('审核请求已更新，请重新核对条目。');
    const {items,source_catalog} = requestFor(run,data);
    if (!Array.isArray(payload.answers) || payload.answers.length !== items.length)
      throw Error('请逐项选择本次采用、不采用或尚未决定。');
    if (text(payload.reviewer).length < 3 || text(payload.evidence).length < 12)
      throw Error('请填写自己的审核标识（至少 3 个字符）和本阶段依据（至少 12 个字符）。');
    const remaining = new Set(items.map(i => i.item_id));
    const refs = source_catalog.map(s => s.ref);
    const choices = {};
    for (const answer of payload.answers) {
      if (!remaining.delete(answer?.item_id)) throw Error('答案必须对应当前请求中互不重复的条目。');
      if (!['ACCEPTED','REJECTED','PENDING'].includes(answer.disposition) || !same(answer.source_refs,refs))
        throw Error('请核对本项判断及材料引用。');
      if (answer.disposition !== 'PENDING' && !text(answer.reason)) throw Error('请保留实际来源引用并填写逐项判断依据。');
      choices[answer.item_id] = answer.disposition;
    }
    return choices;
  }
  function action(body,data) {
    if (!body?.payload || typeof body.payload !== 'object') throw Error('请核对提交内容。');
    const run = find(body.id), cmd = body.action, payload = body.payload;
    const item = data.cases[run.example];
    if (run.stage === 'REVIEW_REQUIRED' && ['recheck','retry_review'].includes(cmd)) {
      move(run,'READING','正在重新准备审阅演示，未向模型发送请求。');
    } else if (run.stage === 'CLARIFICATION' && cmd === 'clarify') {
      const answer = text(payload.text).replace(/\r\n?/g,'\n');
      if (answer.length < 3) throw Error('请先填写补充说明。');
      run.matched = answer === text(item.answer);
      run.answered = true;
      move(run,'CLARIFICATION','已接收补充说明（仅本地演示）。');
      review(run);
    } else if (run.stage === 'REVIEW_REQUIRED' && cmd === 'review') {
      run.decisions = decisions(run,data,payload);
      const choices = Object.values(run.decisions);
      if (choices.includes('REJECTED')) move(run,'RESULT','当前方法无法在这些条件下继续。');
      else if (choices.includes('PENDING')) review(run);
      else move(run,'RESULT','已提交本次决定。' + (item?.archive ? '正在展示原有历史结果。' : ''));
    } else throw Error('此操作与当前演示阶段不匹配，请检查最新进度。');
    remember(run);
    return {ok:true};
  }
  async function request(rawPath,body) {
    const url = new URL(rawPath,document.baseURI);
    const path = url.pathname.slice(url.pathname.lastIndexOf('/api/'));
    if (path === '/api/input-preview') {
      const files = (body.files || []).map(f=>({name:f.name || '',notes:['仅预览文件列表']}));
      return {receipt:{ready:true,issues:[],files,message:'仅检查文件列表与表格预览，不执行正式的研究数据校验。'},
        warnings:[],sources:[]};
    }
    if (path === '/api/table-preview') {
      const bytes = Uint8Array.from(atob(body.content), c=>c.charCodeAt(0));
      return window.readLocalTable(new File([bytes],body.name),body.sheet,body.header_row);
    }
    const data = await catalogue();
    if (path === '/api/start') return start(body,data);
    if (path === '/api/stop') {
      const run=find(body.id);
      if (run.stage==='RESULT') return {id:run.id,stopped:false};
      if (run.stage!=='CANCELLED') {
        move(run,'CANCELLED','演示已中止。');
        remember(run);
      }
      return {id:run.id,stopped:true};
    }
    if (path === '/api/action') return action(body,data);
    if (path === '/api/run') return get(find(url.searchParams.get('id')),data);
    throw Error('未知审阅操作。');
  }
  window.PreviewReview = {request};
})();
