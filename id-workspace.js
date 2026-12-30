/* One set of research controls shared by the cards, API and history. */
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const app = el('id-app'), pane = el('id-right'), nav = el('id-sidebar');
  const toggle = el('id-toggle');
  const hasExampleRail = () => window.WorkbenchRouter.page==='identification';
  const compact = matchMedia('(max-width:959px)');
  const floatingRail = matchMedia('(max-width:768px)');
  const state = {collapsed:false, left:false, right:!floatingRail.matches, readingReport:false, dialog:null, pending:false};
  const glyphs = {
    logo:'<path d="M12 4 4 18h16Z"/><g fill="currentColor"><circle cx="12" cy="4" r="2"/><circle cx="4" cy="18" r="2"/><circle cx="20" cy="18" r="2"/></g>',
    collapse:'<path d="m12 6-6 6 6 6m6-12-6 6 6 6"/>',
    stack:'<path d="m2 7 10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5"/>',
    history:'<path d="M3 5v5h5M3.5 10a9 9 0 1 1 2 8M12 7v5l3 2"/>',
    model:'<path d="M8 3v6m8-6v6m-4 9v4M5 9h14v3a7 6 0 0 1-14 0Z"/>',
    laptop:'<rect x="4" y="4" width="16" height="13" rx="2"/><path d="M4 17l-2 3h20l-2-3"/>',
    menu:'<path d="M3 6h18M3 12h18M3 18h18"/>', split:'<rect x="2.5" y="4" width="19" height="16" rx="2"/><path d="M15 4v16"/>',
    help:'<circle cx="12" cy="12" r="10"/><path d="M9.2 9a2.9 2.9 0 0 1 5.7.7c0 2.1-2.9 2.4-2.9 4.3M12 17.5h.01"/>',
    flask:'<path d="M8 3h8m-6 0v6L3.8 18a2 2 0 0 0 1.7 3h13a2 2 0 0 0 1.7-3L14 9V3M7 14h10"/>',
    database:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14a8 3 0 0 0 16 0V5M4 12a8 3 0 0 0 16 0"/>',
    chart:'<path d="M4 4v16h16M8 15v-4m5 4V5m5 10V8"/>',
    search:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
    external:'<path d="M6 18 18 6M7 6h11v11"/>',
    plus:'<path d="M4 12h16M12 4v16"/>',
    refresh:'<path d="M20 10a8 8 0 0 0-14-4L3 9m0-5v5h5m-4 5a8 8 0 0 0 14 4l3-3m0 5v-5h-5"/>',
    close:'<path d="m6 6 12 12M6 18 18 6"/>'
  };
  const icon = name => '<svg class="id-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+glyphs[name]+'</svg>';
  for (const i of app.querySelectorAll('i[data-icon]')) i.innerHTML=icon(i.dataset.icon);
  const reportToggle = toggle.cloneNode(true);
  reportToggle.id = 'id-result-toggle';
  reportToggle.hidden = true;
  el('workspace').querySelector('.section-head').append(reportToggle);
  let toastTimer;
  function toast(text, validation=false) {
    const target = el('id-toast');
    clearTimeout(toastTimer);
    target.toggleAttribute('data-validation',validation);
    (document.querySelector('.id-dialog:modal') || document.body).append(target);
    target.textContent=text;
    target.hidden=!text;
    toastTimer=setTimeout(()=>target.hidden=true,3000);
  }
  const titles={
    data:'上传数据', network:'对象与关系', docs:'研究说明与附件', model:'模型连接',
    history:'分析记录', gallery:'示例与历史结果', guide:el('id-guide-modal-title').textContent,
    'policy-guide':el('policy-help-link').title
  };
  const dialogs = {};
  const grid=app.querySelector('.config-cards-grid');
  const editorPage=el('identification-page');
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const scrollBehavior=()=>reducedMotion.matches?'instant':'smooth';
  const collapseTiming={duration:320,easing:'cubic-bezier(.35,0,.25,1)'};
  let collapseAnimation;
  const cards=Object.fromEntries([...grid.querySelectorAll('.id-config')].map(button=>[button.dataset.open,button]));
  function makeDialogs() {
    for (const [key,title] of Object.entries(titles)) {
      const material=['data','network','docs'].includes(key);
      const dialog=document.createElement('dialog');
      dialog.id='id-'+key+'-dialog';
      dialog.className='id-dialog id-modal';
      if(cards[key]){
        cards[key].setAttribute('aria-controls',dialog.id);
        cards[key].setAttribute('aria-expanded','false');
      }
      dialog.setAttribute('aria-labelledby','id-'+key+'-title');
      dialog.innerHTML='<div class="id-dialog-head"><div>'+
        '<h2 id="id-'+key+'-title">'+title+'</h2>'+(material?'<span class="id-dialog-status"></span>':'')+
        '</div><button class="id-icon-btn" aria-label="关闭'+title+'">'+icon('close')+'</button></div>'+
        '<div class="id-dialog-body" id="id-'+key+'-body"></div>'+
        '<div class="id-dialog-footer" id="id-'+key+'-footer">'+(material?
          '<button class="id-btn id-cancel">取消</button><button class="id-btn id-primary">确认并保存配置</button>':'')+'</div>';
      document.body.append(dialog);
      dialogs[key]=dialog;
      if(key==='history'){
        el('id-history-body').append(el('project-runs'));
        el('id-history-footer').remove();
      }
      if(key==='gallery')el('id-gallery-footer').remove();
      dialog.querySelector('.id-icon-btn').onclick=()=>isInline()?closeDialog('fold','card'):closeDialog();
      dialog.addEventListener('cancel',event=>{event.preventDefault();closeDialog();});
      dialog.addEventListener('click',event=>{
        if(event.target!==dialog)return;
        const box=dialog.getBoundingClientRect();
        if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)closeDialog();
      });
      if(material){
        dialog.querySelector('.id-cancel').onclick=()=>closeDialog('cancel','question');
        dialog.querySelector('.id-primary').onclick=()=>closeDialog('save','question');
      }
    }
  }
  function isInline(){
    return !!state.dialog && dialogs[state.dialog].parentElement===grid;
  }
  // Folding keeps local edits. A provider change still requires an explicit save.
  function foldCard(){
    if(isInline())closeDialog('fold');
  }
  function resetStudyCard(){
    // Replacing the study must not schedule a preview of the previous files.
    if(isInline())closeDialog(state.dialog==='model'?'fold':'cancel');
  }
  function revealQuestion(){
    if(!hasExampleRail())return;
    el('question').focus({preventScroll:true});
    editorPage.scrollTo({top:0,behavior:scrollBehavior()});
  }
  // Scroll up through the existing content first. Removing a long report
  // while the reader is near its end would otherwise jump to the new bottom.
  function beforeReplace(section){
    if(!hasExampleRail() || !editorPage.scrollTop || reducedMotion.matches)return true;
    if(section && (section.hidden || section.getBoundingClientRect().top>=editorPage.getBoundingClientRect().top))return true;
    return new Promise(resolve=>{
      const controller=new AbortController();
      const options={signal:controller.signal,once:true};
      const finish=proceed=>{
        clearTimeout(fallback);
        controller.abort();
        resolve(proceed);
      };
      // Fall back to the end of the scroll stream on browsers without scrollend.
      let fallback=setTimeout(()=>finish(true),1200);
      editorPage.addEventListener('scroll',()=>{
        clearTimeout(fallback);
        fallback=setTimeout(()=>finish(true),100);
      },{signal:controller.signal});
      for(const name of ['pointerdown','keydown','workbench-pagechange']){
        document.addEventListener(name,()=>finish(false),options);
      }
      editorPage.addEventListener('scrollend',()=>finish(true),options);
      if(section)section.scrollIntoView({block:'start',behavior:scrollBehavior()});
      else editorPage.scrollTo({top:0,behavior:scrollBehavior()});
    });
  }
  function revealCard(previousTop){
    if(!isInline())return;
    if(previousTop>0 && !reducedMotion.matches){
      // Restore the current frame, then ease away only the height the
      // shorter form lacks when switching between cards.
      const overflow=previousTop-(editorPage.scrollHeight-editorPage.clientHeight);
      if(overflow>0){
        collapseAnimation=grid.parentElement.animate(
          {paddingBottom:[overflow+'px','0px']},collapseTiming);
      }
      editorPage.scrollTop=previousTop;
    }
    grid.scrollIntoView({block:'start',behavior:scrollBehavior()});
  }
  function openDialog(key) {
    if (!dialogs[key])return;
    if (key===state.dialog)return revealCard();
    const previousTop=editorPage.scrollTop;
    collapseAnimation?.cancel();
    if(state.dialog)closeDialog(isInline()?'fold':'cancel');
    el('id-toast').hidden=true;
    if (compact.matches) closeOverlays();
    state.dialog=key;
    const dialog=dialogs[key];
    const inline=!!cards[key] && hasExampleRail();
    const host=inline?grid:document.body;
    if(dialog.parentElement!==host)host.append(dialog);
    dialog.inert=false;
    dialog.classList.toggle('id-modal',!inline);
    dialog.querySelector('.id-icon-btn').setAttribute('aria-label',(inline?'收起':'关闭')+titles[key]);
    if (key==='gallery') {
      // Reuse the searchable gallery and its live filters from the policy workspace.
      el('id-gallery-body').append(el('subview-examples'));
      el('subview-examples').hidden=false;
    } else if (['data','network'].includes(key)) window.IDData.begin(key);
    else window.IDSettings.begin(key);
    if(inline){
      cards[key].setAttribute('aria-expanded','true');
      // Native show() scrolls the first control into view before the card animation.
      dialog.open=true;
      dialog.querySelector('.id-icon-btn').focus({preventScroll:true});
      revealCard(previousTop);
    } else {
      dialog.showModal();
      document.body.classList.add('id-dialog-visible');
    }
    // Reset after opening, when the scroll container has a layout box.
    dialog.querySelector('.id-dialog-body').scrollTop=0;
  }
  // Only explicit user controls animate the return. Navigation, analysis and
  // switching cards manage their own scroll positions.
  function closeDialog(action='cancel',focusTarget) {
    const key=state.dialog;
    if(!key)return;
    const inline=isInline(), apply=key!=='model' && (action==='save' || action==='fold');
    const height=inline && focusTarget && !reducedMotion.matches ? dialogs[key].offsetHeight : 0;
    const restoreFocus=inline && (focusTarget==='card' || dialogs[key].contains(document.activeElement));
    if(key==='gallery'){
      el('subview-examples').hidden=true;
      el('subview-connections').before(el('subview-examples'));
    } else if(['data','network'].includes(key)){
      if(apply) window.IDData.save(key);
      else window.IDData.cancel(key);
    } else if(action==='fold' && key==='model'){
      window.IDSettings.maskKey();
    } else if(apply){
      if(!window.IDSettings.commit(key))return;
    } else if(action==='cancel') window.IDSettings.cancel(key);
    const dialog=dialogs[key];
    if(height){
      // Keep the outgoing form in flow briefly. Otherwise removing a tall form
      // clamps scrollTop to the new page height before the return scroll starts.
      dialog.inert=true;
      collapseAnimation=dialog.animate([
        {display:'flex',visibility:'visible',height:height+'px',opacity:1},
        {display:'flex',visibility:'visible',height:'0px',opacity:0}
      ],collapseTiming);
    }
    dialog.close();
    if(inline)cards[key].setAttribute('aria-expanded','false');
    document.body.classList.remove('id-dialog-visible');
    state.dialog=null;
    if(apply)window.AutoCFMProject.changed();
    if(action==='save' && apply)toast(titles[key]+'配置已保存');
    refresh();
    if(inline && focusTarget==='question')revealQuestion();
    else if(restoreFocus)cards[key].focus({preventScroll:true});
  }
  function layout() {
    const mobile=compact.matches, collapsed=!mobile&&state.collapsed;
    nav.classList.toggle('is-collapsed',collapsed);
    nav.classList.toggle('is-open',mobile&&state.left);
    nav.inert=mobile&&!state.left;
    const collapse=el('id-collapse');
    collapse.setAttribute('aria-expanded',String(!collapsed));
    collapse.title=collapsed?'展开侧栏':'收起侧栏';
    collapse.setAttribute('aria-label',collapse.title);
    el('id-menu').setAttribute('aria-expanded',String(state.left));
    const showExamples=hasExampleRail() && state.right && !state.readingReport;
    el('id-connected').parentElement.hidden=!hasExampleRail();
    el('id-examples').setAttribute('aria-haspopup',hasExampleRail()?'false':'dialog');
    pane.classList.toggle('is-hidden',!showExamples);
    pane.inert=!showExamples||state.left;
    const overlay=!app.hidden&&(state.left||(floatingRail.matches&&showExamples));
    el('id-shade').classList.toggle('is-open',overlay);
    document.body.classList.toggle('id-mobile-overlay',overlay);
    for(const main of app.querySelectorAll('.main-pane'))main.inert=overlay;
    app.querySelector('.topbar').inert=overlay;
    for(const button of [toggle,reportToggle]){
      button.querySelector('span').textContent=showExamples?'收起示例栏':'展开示例栏';
      button.setAttribute('aria-expanded',String(showExamples));
    }
  }
  function openPanel(){
    if(!hasExampleRail())return openDialog('gallery');
    state.left=false; state.right=true; state.readingReport=false;
    layout();
    if(floatingRail.matches) el('idp-close').focus({preventScroll:true});
  }
  function closePanel(){
    state.right=false; state.readingReport=false; layout();
    if(floatingRail.matches)toggle.focus({preventScroll:true});
  }
  // Temporarily make room for a report without losing the editor preference.
  function setReportMode(active){
    state.readingReport=active;
    layout();
  }
  function closeOverlays(){
    state.left=false;
    if(floatingRail.matches)state.right=false;
    layout();
  }
  function renderModel(button,item){
    const detail=button.querySelector('small');
    if(item.ready && item.model && item.platform){
      const platform=document.createElement('em');
      // Keep the full provider label in the card tooltip and the settings dialog.
      platform.textContent=item.platform
        .replace(/^上海财经大学 SUFE · 中转接口$/, 'SUFE')
        .replace(/^GPT（OpenAI 官方）$/, 'OpenAI 官方');
      detail.replaceChildren(item.model+' ',platform);
    } else detail.textContent=item.summary;
    const indicator=el('id-connected');
    indicator.classList.toggle('ready',item.ready);
    indicator.parentElement.title='模型连接 · '+item.status;
  }
  function refresh(){
    const summary={...window.IDData.summary(),...window.IDSettings.summary()};
    for(const button of app.querySelectorAll('.id-config')){
      const key=button.dataset.open, item=summary[key];
      button.querySelector('span').textContent=item.badge ?? item.status;
      if(key==='model')renderModel(button,item);
      else button.querySelector('small').textContent=item.summary;
      button.title=titles[key]+' · '+item.summary;
      button.classList.toggle('ready',!!item.ready);
      const sub=dialogs[key].querySelector('.id-dialog-status');
      if(sub)sub.textContent=item.status;
    }
    layout();
  }
  function progress(run,stale,stages){
    const finished=!!run && !run.busy && (run.result || run.replay || run.estimates || run.status==='COMPLETED');
    const dirty=!!(stale&&finished&&!state.pending);
    const label=el('id-stage-1');
    const outcome=DirectIDView.conclusion(run?.result);
    const verified=!!outcome || !!run?.replay || !!(run?._route && ['POINT','PARTIAL'].includes(run.result?.state));
    label.textContent=state.pending||run?.busy?'分析中…':dirty?'需重跑':verified?'已核验':run?.review_kind==='science'?'待确认':run?.public_request?'待审阅':run?.user_question?'待补充':'待分析';
    label.classList.toggle('stale',dirty);
    label.classList.toggle('ready',!dirty&&verified);
    if(!dirty && !run?.busy && run?.result?.state==='BLOCKED')label.textContent='未完成';
    if(run?.preview&&run.stage==='RESULT'&&!dirty&&!verified)label.textContent=run.preview_accepted?'演示完成':'未完成';
    if(!dirty && !run?.busy && run?.result?.state==='BLOCKED')label.textContent='未完成';
    el('id-stage-2').textContent=stages[1]; el('id-stage-3').textContent=stages[2];
    el('id-stale').hidden=!dirty;
    layout();
  }
  function clearPromptValidation(){
    el('question').removeAttribute('aria-invalid');
    el('allow-send').removeAttribute('aria-invalid');
    const notice=el('id-toast');
    if(notice.hasAttribute('data-validation'))notice.hidden=true;
  }
  function validate(){
    const missing=el('question').value.trim().length<3;
    const consent=!missing && !el('allow-send').checked;
    el('question').setAttribute('aria-invalid',String(missing));
    el('allow-send').setAttribute('aria-invalid',String(consent));
    if(missing || consent){
      const target=el(missing?'question':'allow-send');
      target.scrollIntoView({block:'nearest'}); target.focus();
      toast(missing?'请先描述业务问题。':'请先确认允许将业务文字与提取材料发送给所选模型。',true);
      return false;
    }
    if(!window.IDSettings.requireModel())return false;
    foldCard();
    return true;
  }
  function canEnterEstimation(skipIdentification=false){
    if(pendingExampleFiles){
      toast('示例数据正在载入，请稍候。');
      return false;
    }
    // Commit inline file edits before pagechange closes the active panel.
    foldCard();
    window.EstimationExample?.leaveStandalone();
    // A previous run's review and stale guards must not capture this draft.
    // Keep completed, unchanged runs and leave running jobs alone.
    const project=window.AutoCFMProject, run=project.run;
    if(skipIdentification && run && !run.busy && !startSubmitting && !directedBusy &&
       (project.isStale() || (!run._route && !run.estimate &&
        !window.IDPanel.previewExample(run) && !DirectIDView.isVerified(run.result)))){
      project.newDraft({keepExample:true});
    }
    return true;
  }
  async function goToEstimation(){
    if(pendingExampleFiles){
      const generation=exampleLoadGeneration;
      try { await pendingExampleFiles; } catch { return; }
      if(generation!==exampleLoadGeneration || !hasExampleRail())return;
    }
    if(!window.WorkbenchRouter.navigate('estimation',{skipIdentification:true}))return;
    el('estimation-real-button').click();
    el('estimation-page').scrollTop=0;
  }
  function pending(){
    state.pending=true;
    el('id-stage-1').textContent='分析中…';
    el('id-stale').hidden=true;
    window.IDPanel.pending();
  }
  function settled(error){
    state.pending=false;
    if(error)window.IDPanel.failed(error);
    window.AutoCFMProject.changed();
  }
  function selectionChanged(loaded=false){
    window.IDPanel.syncSelection();
    clearPromptValidation();
    el('allow-send').checked=false;
    if(floatingRail.matches&&state.right)closePanel();
    refresh();
    const error=el('input-message').classList.contains('error');
    if(!error&&!loaded)toast('已新建空白研究问题');
  }
  function bind(){
    el('id-stale').textContent=el('project-stale').textContent;
    el('id-collapse').onclick=()=>{
      if(compact.matches)state.left=false;else state.collapsed=!state.collapsed;
      layout();
    };
    el('id-menu').onclick=()=>{if(floatingRail.matches)state.right=false;state.left=true;layout();el('id-collapse').focus();};
    el('id-shade').onclick=closeOverlays;
    el('id-cmd').onclick=()=>{state.left=false;layout();el('cmdk-trigger').click();};
    const toggleExamples=()=>pane.classList.contains('is-hidden')?openPanel():closePanel();
    toggle.onclick=toggleExamples;
    reportToggle.onclick=()=>{
      toggleExamples();
      // The cards above the report may switch between one and two rows.
      if(!floatingRail.matches)window.IDPanel.reveal();
    };
    el('id-examples').onclick=openPanel;
    for(const button of app.querySelectorAll('[data-open]'))button.onclick=()=>{
      const key=button.dataset.open;
      if(button===cards[key] && state.dialog===key)closeDialog('fold','card');
      else openDialog(key);
    };
    el('skip-to-estimation').onclick=el('skip-after-error').onclick=goToEstimation;
    const error=el('run-error');
    const syncRecovery=()=>{el('skip-after-error').hidden=error.hidden || !error.textContent.trim();};
    new MutationObserver(syncRecovery).observe(error,{attributeFilter:['hidden'],childList:true,subtree:true,characterData:true});
    syncRecovery();
    app.addEventListener('click',event=>{
      if(event.target===el('start-control')){
        if(event.target.hasAttribute('data-empty')&&!el('question').value.trim())validate();
        return;
      }
      if(!hasExampleRail() || event.target.closest('button,a,input,textarea,select,label,summary,[role="button"],[contenteditable]'))return;
      clearPromptValidation();
    });
    el('question').addEventListener('input',()=>{
      if(!el('question').value.trim()||el('question').getAttribute('aria-invalid')==='true')clearPromptValidation();
    });
    el('allow-send').addEventListener('change',()=>el('allow-send').removeAttribute('aria-invalid'));
    compact.addEventListener('change',()=>{state.left=false;layout();});
    floatingRail.addEventListener('change',()=>{state.left=false;state.right=!floatingRail.matches;layout();});
    document.addEventListener('id-open',event=>openDialog(event.detail));
    document.addEventListener('id-data-change',()=>{if(!state.dialog) refresh();});
    document.addEventListener('workbench-pagechange',event=>{
      el('id-toast').hidden=true;
      if(state.dialog)closeDialog();
      state.left=false;
      if(floatingRail.matches)state.right=false;
      layout();
      if(!app.hidden){
        el('id-heading').focus({preventScroll:true});
        if(location.hash==='#api-settings')openDialog('model');
        if(location.hash==='#example-library')openPanel();
      }
    });
    document.addEventListener('keydown',event=>{
      if(app.hidden)return;
      if(window.WorkbenchRouter.page==='identification'&&(event.ctrlKey||event.metaKey)&&event.key==='Enter'&&event.target===el('question')){
        event.preventDefault();
        const control=el('start-control');
        if(control.hasAttribute('data-empty'))control.click();
        else el('start').click();
      }
      if(event.key!=='Escape'||event.defaultPrevented||!el('cmdk-modal').hidden)return;
      if(isInline() && !document.querySelector('dialog:modal')){
        event.preventDefault();
        closeDialog();
        return;
      }
      if(state.dialog)return;
      if(state.left||(floatingRail.matches&&state.right)){
        const left=state.left;
        closeOverlays();
        (left?el('id-menu'):toggle).focus();
      }
    });
  }
  makeDialogs();
  window.IDWorkspace={openPanel,closePanel,setReportMode,openDialog,closeDialog,resetStudyCard,beforeReplace,revealQuestion,scrollBehavior,refresh,toast,progress,validate,canEnterEstimation,pending,settled,selectionChanged};
  window.IDData.init();
  window.IDSettings.init();
  window.IDPanel.init();
  bind();refresh();
  if(!app.hidden){
    if(location.hash==='#api-settings')openDialog('model');
    if(location.hash==='#example-library')openPanel();
  }
})();
