/* One research project in memory across the three routes. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const runHash = /^#(?:run|directed-run|paired-run)=[a-zA-Z0-9_-]+$/;
  const projectId = crypto.randomUUID();
  const record = {hash:'', baseline:null, history:[]};
  const clarificationDrafts = new Map();
  let applyingInputs = false, latestRun = null;
  let displayedClarification = null;
  const reviewHome = document.createComment('Shared review home');
  byId('review').before(reviewHome);
  // The card grid can also contain model credentials. Only snapshot study fields.
  const fieldRoots = '#research-input .prompt-card, #id-data-body, #id-network-body, #id-docs-body';
  function controls() {
    return [...document.querySelectorAll(fieldRoots)].flatMap(root=>[...root.querySelectorAll('input[id],textarea[id],select[id]')])
      .filter(el => !el.closest('#api-settings,#directed-study') && el.id !== 'allow-send');
  }
  function inputs() {
    return {example:typeof selected !== 'undefined' ? selected?.id : null,
      fields:Object.fromEntries(controls().map(el => [el.id, el.type === 'file' ? {files:[...el.files]} :
        {value:el.value, checked:el.checked, ...(el.tagName === 'SELECT' ? {options:[...el.options].map(o=>({value:o.value,text:o.text,selected:o.selected}))} : {})}]))};
  }
  function fingerprint(data=inputs()) {
    return JSON.stringify([data.example || null, Object.entries(data.fields).sort(([a],[b])=>a.localeCompare(b)).map(([id,field]) =>
      [id,field.files ? field.files.map(f=>[f.name,f.size,f.lastModified]) : field.options ? field.options.filter(o=>o.selected).map(o=>o.value) : [field.value,field.checked]])]);
  }
  // Preview runs retain their inputs in this tab only. Read the submitted
  // revision, never the possibly modified fields currently in the editor.
  function previewInput(id) {
    const input = record.history.find(item=>item.hash==='#run='+id)?.inputs;
    if (!input) return null;
    const f=input.fields;
    const example=examples.find(x=>x.id===input.example);
    const bundled=f['use-example-data']?.checked ?
      [example?.data,example?.data_schema,example?.preview_table].filter(Boolean).map(path=>path.split('/').pop()) : [];
    if(f['use-example-network']?.checked)bundled.push(...(example?.network_files?.files||[]).map(file=>file.name));
    return {
      question:f.question.value,
      study_fields:Object.fromEntries(['design','data','conditions'].map(key=>[key,f['study-'+key]?.value||''])),
      common_assumptions:['consistency','finite-means'].filter(key=>f['assume-'+key]?.checked).map(key=>key.replace('-','_')),
      network:f['network-description']?.value,
      files:bundled.concat(Object.values(f).flatMap(field=>field.files?.map(file=>file.name)||[]))
    };
  }
  function isStale() {return !!record.baseline && fingerprint() !== record.baseline;}
  function projectMessage(text) {
    const message=byId('project-message');
    message.textContent=text;
    message.hidden=!text;
    if(text && !byId('id-app').hidden)window.IDWorkspace?.toast(text);
  }
  function setRunHistory({push=false}={}) {
    const url=new URL(location.href);
    url.searchParams.delete('project');
    if(runHash.test(url.hash))url.hash='';
    // Browser back/forward can switch runs opened from the local history list.
    const state={...history.state,workbenchRun:{projectId,hash:record.hash}};
    history[push?'pushState':'replaceState'](state,'',url);
    window.WorkbenchRouter.updateLinks();
  }
  function changed() {
    if (applyingInputs) return;
    if(current){renderEstimationAction(current);renderPolicy(current);}
    update();
  }
  // A draft belongs to the current page, run and exact question it answers.
  function clarificationIdentity(run) {
    if (!run || run.busy || record.hash !== '#run='+run.id) return null;
    const request=run.public_request;
    if (request?.kind==='CLARIFICATION') return JSON.stringify([
      AutoCFMReview.identity(request), request.items.map(item=>[item.item_id,item.label,item.details])]);
    if (!request && !byId('clarification').hidden) return JSON.stringify([
      run.id,run.query_id,run.user_question,run.result?.clarification_questions,
      run.result?.direct_verification?.input_sha256]);
    return null;
  }
  function clarificationControls(run) {
    if (run.public_request?.kind==='CLARIFICATION') return [...byId('review').querySelectorAll(
      '[data-item-id] textarea[data-field="text"]')].map(el=>[el.closest('[data-item-id]').dataset.itemId,el]);
    return [['text',byId('clarification-answer')]];
  }
  function captureClarification() {
    const key=clarificationIdentity(latestRun);
    if (!key || key!==displayedClarification) return;
    clarificationDrafts.set(latestRun.id,{key,answers:Object.fromEntries(
      clarificationControls(latestRun).map(([id,el])=>[id,el.value]))});
  }
  function restoreClarification(run) {
    if (run.busy) return;
    const key=clarificationIdentity(run);
    if (!key) {
      clarificationDrafts.delete(run.id);
      displayedClarification=null;
      byId('clarification-answer').value='';
      return;
    }
    if (key===displayedClarification) return;
    const draft=clarificationDrafts.get(run.id);
    const answers=draft?.key===key ? draft.answers : {};
    for (const [id,el] of clarificationControls(run)) el.value=answers[id]||'';
    displayedClarification=key;
  }
  function applyInputs(data, catalog) {
    if (!data) return;
    showAnalysisStop(null);
    window.IDWorkspace?.resetStudyCard();
    // A pending quick example must not overwrite files from this history entry.
    invalidateExampleLoad();
    byId('allow-send').checked=false;
    byId('allow-send').removeAttribute('aria-invalid');
    byId('question').removeAttribute('aria-invalid');
    resetTableInputs();resetStudyInput();
    selected=catalog.find(item=>item.id===data.example)||(data.example==='n100'?window.IDFeatured:null);
    if(selected) fillStudyInput(selected);
    for(const [id,field] of Object.entries(data.fields)) {
      const el=byId(id);if(!el || !el.closest(fieldRoots) || el.closest('#api-settings,#directed-study') || id==='allow-send')continue;
      if(field.files) {const transfer=new DataTransfer();field.files.forEach(file=>transfer.items.add(file));el.files=transfer.files;}
      else {
        if(field.options && el.tagName==='SELECT') el.replaceChildren(...field.options.map(o=>new Option(o.text,o.value,false,o.selected)));
        else el.value=field.value;
        if(el.type==='checkbox'||el.type==='radio')el.checked=field.checked;
      }
    }
    inputTouched=true;
    syncAnalysisStart();
    byId('selected-example').hidden=!selected;
    byId('selected-example').innerHTML=selected?exampleNotice(selected):'';
    byId('example-practice').hidden=!selected?.clarification_practice;
    byId('example-practice').innerHTML=selected?clarificationPracticeHTML(selected):'';
    byId('documents').onchange();setTableLayout();updateFileStatus();
    dataDictionaryOpen=!!byId('dictionary-file').files.length;updateDataFiles();
    window.IDPanel?.syncSelection();
    window.IDWorkspace?.refresh();
  }
  function selectRun(item) {
    byId('allow-send').checked=false;
    applyingInputs=true;
    try {
      applyInputs(item.inputs,examples);
      record.baseline=item.baseline;
      record.hash=item.hash;
    } finally {applyingInputs=false;}
  }
  function started(hash, submitted) {
    record.hash=hash;clearResults();record.baseline=fingerprint(submitted);
    byId('allow-send').checked=false;
    setRunHistory();
    record.history=record.history.filter(item=>item.hash!==hash);
    record.history.unshift({hash,baseline:record.baseline,inputs:submitted,title:submitted.fields.question?.value||'未命名研究',time:Date.now()});
    latestRun=null;projectMessage('');update();
  }
  // A new draft leaves the previous run accessible from the project history.
  function newDraft({keepExample=false,cancelled=false}={}) {
    showAnalysisStop(null);
    if(cancelled){
      const item=record.history.find(row=>row.hash===record.hash);
      if(item)item.title='已中止的分析';
    }
    window.IDWorkspace?.resetStudyCard();
    reviewSubmitting=querySubmitting=false;
    window.DirectEstimation?.clear();
    if (!keepExample) window.EstimationExample?.clearDraft();
    captureClarification();
    byId('allow-send').checked=false;
    window.IDPanel?.reset();
    if (!record.hash) return;
    clearTimeout(timer);
    current=null;runId=null;latestRun=null;reviewSignature='';
    record.hash='';record.baseline=null;
    window.AutoCFMDirected?.hide();
    window.AutoCFMPaired?.hide();
    clearResults();setRunHistory();
  }
  function update(run) {
    if(run)latestRun=run;
    const r=latestRun, stale=isStale();
    syncAnalysisStop(r);
    if(r?._route){byId('estimation-action').replaceChildren();clearBaselineControls();byId('policy-controls').hidden=true;byId('estimation-empty').hidden=!!(r.estimates||r.result?.estimate_exact!=null||r.result?.sample_bounds);}
    byId('project-stale').hidden=!stale;
    const alternative = r?._route;
    const identified=alternative ? !!(r.replay || r.result?.state==='POINT' || r.result?.state==='PARTIAL') : DirectIDView.isVerified(r?.result);
    const estimated=alternative ? !!(r.estimates || r.result?.estimate_exact!=null || r.result?.sample_bounds) : r?.estimate?.state==='ESTIMATED';
    const policy=r?.policy?.state==='POLICY_DECIDED';
    const estimationStage=alternative?'waiting':estimationState(r).state;
    const states=[stale?'有修改，待重算':identified?'已完成':r?.busy?'分析中':'待分析',
      stale?'需重新估计':estimated?'已完成':estimationStage==='ready'?'可开始估计':estimationStage==='unsupported'?'暂不支持':estimationStage==='missing'?'待补充数据':identified?'尚未就绪':'待识别',
      stale?'需重新分析':policy?'已完成':alternative?'暂不支持':policyReady(r)?'可开始决策':'待估计'];
    window.IDWorkspace?.progress(r,stale,states);
    if(run)window.IDPanel?.update(run);
    const review=byId('review'),kind=r?.public_request?.kind;
    const slot=kind==='DATA_ALIGNMENT'?byId('estimation-review-slot'):kind==='POLICY_PURPOSE'?byId('policy-review-slot'):null;
    if(slot && review.parentElement!==slot)slot.append(review);
    else if(!slot && review.parentElement?.id.endsWith('-review-slot'))reviewHome.after(review);
    byId('project-runs').replaceChildren(...record.history.map(item=>{
      const button=document.createElement('button');button.type='button';button.className='text-button';
      button.textContent=new Date(item.time).toLocaleString()+' · '+item.title;
      button.addEventListener('click',async()=>{
        if(current?.busy||directedBusy){projectMessage('当前分析仍在运行，请完成后打开历史记录。');return;}
        window.IDWorkspace?.closeDialog();
        selectRun(item);
        projectMessage('');setRunHistory({push:true});
        window.WorkbenchRouter.navigate('identification',{replace:true});
        await resumeRun();
      });return button;
    }));
    if(!record.history.length)byId('project-runs').textContent='尚无运行记录';
    renderEstimationAction(r);renderPolicyReadiness(r);
    if(stale) {
      byId('estimation-action').querySelectorAll('button').forEach(button=>button.disabled=true);
      byId('calculate-baselines').disabled=true;byId('prepare-policy').disabled=true;
    }
  }
  function clearResults() {
    displayedClarification=null;
    for(const id of ['estimation-result','estimation-action','baseline-results','policy-result','alternative-estimation'])byId(id).replaceChildren();
    clearBaselineControls();byId('policy-controls').hidden=true;
    renderEstimationAction(null);renderPolicyReadiness(null);
    byId('review').hidden=true;policyResultMarkup='';policyInputRun='';
  }
  async function resumeRun() {
    const hash=record.hash;
    if(!runHash.test(hash))return false;
    window.IDPanel?.pending();
    clearTimeout(timer);current=null;runId=null;latestRun=null;
    byId('workspace').hidden=true;clearResults();
    window.AutoCFMDirected?.hide();window.AutoCFMPaired?.hide();
    if(hash.startsWith('#run=')){runId=hash.slice(5);byId('workspace').hidden=false;await poll();}
    else if(hash.startsWith('#directed-run='))await window.AutoCFMDirected?.show(hash.slice(14));
    else if(hash.startsWith('#paired-run='))await window.AutoCFMPaired?.show(hash.slice(12));
    return true;
  }
  function rendered(run) {
    update(run);
    restoreClarification(run);
  }
  document.addEventListener('input',event=>{
    if (event.target.matches('#clarification-answer, #review textarea[data-field="text"]')) captureClarification();
  });
  for (const type of ['input','change']) {
    document.addEventListener(type,event=>{
      if(event.target.closest('#research-input .prompt-card')&&event.target.id!=='allow-send')changed();
    });
  }
  document.addEventListener('click',event=>{
    if(isStale() && event.target.closest('#estimation-action button,#calculate-baselines,#prepare-policy,#estimation-review-slot button,#policy-review-slot button')) {
      event.preventDefault();event.stopImmediatePropagation();window.WorkbenchRouter.navigate('identification');
    }
  },true);

  window.addEventListener('popstate',async(event)=>{
    const entry=event.state?.workbenchRun;
    if(entry?.projectId!==projectId){
      if(runHash.test(location.hash))setRunHistory();
      return;
    }
    const hash=entry.hash;
    if(!runHash.test(hash)||hash===record.hash)return;
    const saved=record.history.find(item=>item.hash===hash);
    if(!saved)return;
    selectRun(saved);
    await resumeRun();
  });
  setRunHistory();
  window.AutoCFMProject={resumeRun,changed,started,newDraft,rendered,isStale,inputs,previewInput,fingerprint,
    get run(){return latestRun;},
    isCurrent(hash){return record.hash===hash;},
    beginAlternative(hash){clearTimeout(timer);current=null;runId=null;byId('workspace').hidden=true;window.AutoCFMPaired?.hide();started(hash,inputs());},
    unavailable(){clearResults();latestRun=null;update();window.IDPanel?.failed('此分析已不可用，请检查输入内容并重新分析。');},
    alternative(run,route){update({...run,_route:route});}};
})();
