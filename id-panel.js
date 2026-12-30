/* The rail only selects examples. Saved examples and live analysis share a
   full-width output region outside the inputs used to fingerprint a draft. */
window.IDPanel = (() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const topics = {all:'全部', network:'网络干扰', literature:'文献改编', partial:'部分识别', dag:'DAG'};
  let root, results, topic = 'all', catalog = [], currentRun = null;
  let output = null, savedOpen = false, expandedId = null, historyOpener = null;
  let analysisProgress;
  const batchSize = 3;
  let batchStart = 0;
  // Use the reference library's descriptive short titles at every desktop width.
  const compactTitles = {
    n100:'百店助手试点', n60:'60家门店三效应', lit_vaccine:'疫苗两阶段试验', lit_school:'校园社交网络',
    lit_seed_policy:'双名单抽签培训', lit_observational_peers:'同伴学习与成绩', partial_policy:'试点推广识别界',
    partial_mean_order:'网络部分识别界', dag_backdoor:'经典后门因果图', dag_frontdoor:'经典前门因果图',
    lit_seed_alternative:'培训名单换算率', lit_school_clarification:'邀请抽取追问',
    lit_training_adjustment:'参训选择偏差', customer_support_clarification:'同事溢出追问'
  };
  const icon = paths => `<svg class="id-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
  const remix = name => `<i class="id-remix ri-${name}" aria-hidden="true"></i>`;
  function caseActions(index,item) {
    return `<div class="idp-actions" role="group" aria-label="${esc(item.title)}">
      <button type="button" class="idp-load" data-case="${index}">${remix('edit')}载入并修改</button>
      <button type="button" class="idp-history" data-case="${index}">${remix('history')}查看历史结果</button>
    </div>`;
  }
  // Hover only previews the question. A click pins the same panel for actions.
  let previewButton, previewTimer, pinned = false;
  function hidePreview() {
    clearTimeout(previewTimer);
    byId('id-question-preview').hidden = true;
    previewButton?.removeAttribute('aria-describedby');
    previewButton?.setAttribute('aria-expanded','false');
    previewButton = null;
    pinned = false;
  }
  function showPreview(button, interactive=false) {
    hidePreview();
    const index = Number(button.dataset.case), item = catalog[index];
    if (!item || !button.isConnected) return;
    const preview = byId('id-question-preview');
    const header = preview.parentElement.getBoundingClientRect();
    const anchor = button.getBoundingClientRect();
    previewButton = button;
    pinned = interactive;
    preview.querySelector('strong').textContent = item.title;
    preview.querySelector('p').textContent = item.form_question || item.case?.business_question || item.title;
    preview.querySelector('.idp-actions')?.remove();
    preview.setAttribute('role',pinned ? 'group' : 'tooltip');
    if (pinned) {
      expandedId = null;
      syncSelection();
      preview.firstElementChild.insertAdjacentHTML('beforeend',caseActions(index,item));
      button.setAttribute('aria-expanded','true');
    } else button.setAttribute('aria-describedby',preview.id);
    preview.hidden = false;
    preview.querySelector('p').scrollTop = 0;
    const center = anchor.left - header.left + anchor.width / 2;
    const left = Math.max(0, Math.min(center - preview.offsetWidth / 2, header.width - preview.offsetWidth));
    preview.style.left = left + 'px';
    preview.style.setProperty('--tip-x', (center - left) + 'px');
  }
  function bindPreview() {
    const list = byId('id-quick-list'), preview = byId('id-question-preview');
    const leave = () => {
      clearTimeout(previewTimer);
      if (!pinned) previewTimer = setTimeout(hidePreview, 120);
    };
    list.addEventListener('pointerover',event=>{
      const button = event.target.closest('button[data-case]');
      if (pinned || !button || button.contains(event.relatedTarget) || event.pointerType === 'touch') return;
      clearTimeout(previewTimer);
      if (previewButton!==button) {
        hidePreview();
        previewTimer = setTimeout(()=>showPreview(button),180);
      }
    });
    list.addEventListener('pointerout',event=>{
      const button = event.target.closest('button[data-case]');
      if (button && !button.contains(event.relatedTarget)) leave();
    });
    preview.addEventListener('pointerenter',()=>clearTimeout(previewTimer));
    preview.addEventListener('pointerleave',leave);
    list.addEventListener('focusin',e=>{
      if (!pinned && e.target.matches('button:focus-visible')) showPreview(e.target);
    });
    list.addEventListener('click',e=>{
      const button = e.target.closest('button[data-case]');
      if (!button) return;
      if (pinned && previewButton===button) return hidePreview();
      showPreview(button,true);
      if (e.detail===0) preview.querySelector('.idp-load')?.focus();
    });
    const dismissOutside = e => {
      if (!preview.contains(e.target) && !previewButton?.contains(e.target)) hidePreview();
    };
    document.addEventListener('pointerdown',dismissOutside);
    document.addEventListener('focusin',dismissOutside);
    document.addEventListener('keydown',e=>{
      if (!previewButton) return;
      if (e.key==='Escape') {
        e.preventDefault();
        if (pinned) previewButton.focus({preventScroll:true});
        hidePreview();
      } else if (e.target===previewButton && (e.key==='ArrowDown' || (pinned && e.key==='Tab' && !e.shiftKey))) {
        e.preventDefault();
        if (!pinned) showPreview(previewButton,true);
        preview.querySelector('.idp-load').focus();
      } else if (e.key==='Tab' && e.shiftKey && e.target.matches('#id-question-preview .idp-load')) {
        e.preventDefault();
        previewButton.focus();
      }
    });
    new ResizeObserver(hidePreview).observe(preview.parentElement);
    document.addEventListener('workbench-pagechange',hidePreview);
  }
  function init() {
    if (root) return;
    root = byId('id-right');
    results = byId('idp-results');
    root.innerHTML = `
      <div class="idp-head">
        <h2 id="idp-example-heading">示例 <span id="idp-count"></span></h2>
        <button type="button" id="idp-close" aria-label="关闭示例栏">${icon('<path d="m6 6 12 12M6 18 18 6"/>')}</button>
      </div>
      <div id="idp-examples" class="idp-body" aria-labelledby="idp-example-heading">
        <div id="idp-filters" role="group" aria-label="按类型筛选示例">
          ${Object.entries(topics).map(([id,label])=>`<button type="button" data-topic="${id}" aria-pressed="${id==='all'}">${label}</button>`).join('')}
        </div>
        <div id="idp-list" aria-label="研究示例"></div>
      </div>`;
    results.innerHTML = `
        <div id="idp-pending" hidden></div>
        <div id="idp-error" role="alert" hidden><h3>分析未能启动</h3><p></p><button class="secondary" type="button" hidden>模型连接</button></div>
        <div id="idp-live" hidden><p id="idp-notice" hidden></p></div>`;
    analysisProgress = createStageProgress('idp','正在分析你的问题');
    // Preserve form listeners and review position markers shared with estimation.
    byId('example-library').hidden = true;
    byId('idp-live').append(byId('workspace'));
    byId('idp-results').prepend(byId('saved'));
    byId('idp-error').querySelector('button').onclick = () => window.IDWorkspace.openDialog('model');
    byId('idp-close').onclick = () => window.IDWorkspace.closePanel();
    byId('idp-filters').addEventListener('click', e => {
      const chip = e.target.closest('[data-topic]');
      if (!chip) return;
      expandedId = null;
      syncSelection();
      topic = chip.dataset.topic;
      filter();
    });
    const openExample = e => {
      const button = e.target.closest('button[data-case]');
      if (!button) return;
      const x = catalog[Number(button.dataset.case)];
      if (!x) return;
      if (button.matches('.idp-expand')) {
        expandedId = expandedId===x.id ? null : x.id;
        syncSelection();
        if (expandedId) button.nextElementSibling.querySelector('.idp-actions').scrollIntoView({block:'nearest'});
        return;
      }
      if (window.WorkbenchRouter.page==='estimation') window.WorkbenchRouter.navigate('identification');
      if (button.matches('.idp-history')) {
        historyOpener = previewButton || button;
        hidePreview();
        showExample(x);
      } else {
        expandedId = null;
        hidePreview();
        syncSelection();
        loadExample(x);
      }
    };
    byId('idp-list').addEventListener('click', openExample);
    // Native <details> shortens the page before 'toggle' fires. Reserve just
    // the visible height on activation, then let the scroll range ease back.
    let collapse;
    results.addEventListener('click',event=>{
      const summary=event.target.closest('#workspace.idp-science #decision-options[open] > summary');
      if (!summary || window.IDWorkspace.scrollBehavior()==='instant') return;
      const row=summary.closest('.review-decision-row');
      const pane=byId('identification-page');
      const visibleHeight=pane.getBoundingClientRect().bottom-row.getBoundingClientRect().top;
      const from=Math.min(row.offsetHeight,visibleHeight);
      const to=byId('primary-decision').offsetHeight;
      if (from<=to) return;
      collapse=row.animate({minHeight:[from+'px',to+'px']},{
        duration:320,easing:'cubic-bezier(.35,0,.25,1)'
      });
      collapse.onfinish=()=>{collapse=null;};
    });
    // Keep the alternate choices and their submit button within reach, even
    // when the user opens the disclosure near the bottom of a short screen.
    results.addEventListener('toggle',event=>{
      const options=event.target;
      if (options.id!=='decision-options' || !options.open) return;
      collapse?.cancel();
      collapse=null;
      requestAnimationFrame(()=>{
        if (!options.open || !options.getClientRects().length) return;
        // The button is a sibling of the disclosure. Scroll their common row
        // so the last choice and submit action stay together.
        options.closest('.review-decision-row')?.scrollIntoView({
          block:'start',behavior:window.IDWorkspace.scrollBehavior()
        });
      });
    },true);
    results.addEventListener('change',event=>{
      const choice=event.target;
      if (!choice.matches('#review [data-science-choice][aria-invalid=true]') || !choice.value) return;
      choice.removeAttribute('aria-invalid');
      if (!byId('review').querySelector('[aria-invalid=true]')) byId('review-message').textContent='';
    });
    bindPreview();
    byId('id-question-preview').addEventListener('click', openExample);
    byId('id-next-examples').addEventListener('click', () => {
      if (catalog.length <= batchSize) return;
      batchStart = (batchStart + batchSize) % catalog.length;
      renderSuggestions();
    });
    refresh();
  }

  // Only an explicit request or a new analysis stage changes the scroll position.
  // Polls and review keystrokes leave the current reading position untouched.
  function reveal() {
    if (window.WorkbenchRouter.page !== 'identification') return;
    if (results.hidden) {
      window.IDWorkspace.revealQuestion();
      window.IDWorkspace.toast('点击「开始分析」后，可在下方查看识别结果。');
      return;
    }
    if (document.body.classList.contains('id-mobile-overlay')) window.IDWorkspace.closePanel();
    requestAnimationFrame(() => {
      if (results.hidden || !results.getClientRects().length) return;
      const area=results.parentElement;
      const short=!results.classList.contains('is-report') &&
        area.offsetHeight<=byId('identification-page').clientHeight;
      const target=short ? area : results;
      target.scrollIntoView({block:short?'nearest':'start',behavior:window.IDWorkspace.scrollBehavior()});
    });
  }
  function hasReport(run) {
    return !!run && !run._route && (!!run.result || run.stage==='RESULT');
  }
  // Keep one clock across submission and subsequent polls. Reading a saved
  // example must not cancel or restart the analysis in the background.
  function loading(active) {
    const start = byId('start');
    const visible = active && !savedOpen;
    analysisProgress(active,visible);
    // Follow the panel into view when the editor scrolls to the running task.
    const stop=byId('stop-analysis');
    const control=byId('start-control');
    let host=control.parentNode;
    if(visible)host=byId('idp-pending');
    else if(output==='live'&&!savedOpen&&!currentRun?._route)host=byId('workspace').querySelector('.section-head');
    if(stop.parentNode!==host)host.insertBefore(stop,host===control.parentNode?control:null);
    results.classList.toggle('is-loading',visible);
    if (start.getAttribute('aria-busy') === String(active)) return;
    start.setAttribute('aria-busy',String(active));
    start.textContent = active ? '分析中…' : '开始分析';
  }
  function display() {
    results.hidden = !output && !savedOpen;
    const showingReport = savedOpen || (output==='live' && hasReport(currentRun) &&
      currentRun.review_kind!=='science' && stateOf(currentRun)!=='NEED_INFO');
    const busy = output==='live' && currentRun?.busy && !currentRun.error &&
      !currentRun.result && !currentRun.feedback?.progress?.downstream;
    loading(output==='pending' || !!busy);
    results.classList.toggle('is-report',showingReport);
    const toggle = byId('id-result-toggle');
    toggle.hidden = !showingReport;
    if (showingReport) {
      const head = byId(savedOpen?'saved':'workspace').querySelector('.section-head');
      if (toggle.parentNode!==head) head.append(toggle);
    }
    syncSelection();
    byId('saved').hidden = !savedOpen;
    for (const mode of ['error','live']) {
      byId('idp-'+mode).hidden = savedOpen || output !== mode;
    }
  }
  function reset() {
    savedOpen = false;
    window.IDWorkspace?.setReportMode(false);
    output = currentRun = null;
    byId('workspace').hidden = true;
    byId('saved-result').replaceChildren();
    delete byId('saved-result').dataset.exampleId;
    display();
  }
  function showSaved() {
    byId('id-toast').hidden = true;
    savedOpen = true;
    window.IDWorkspace.setReportMode(true);
    byId('close-saved').textContent = output ? '返回本次分析' : '收起结果';
    display();
    byId('close-saved').focus({preventScroll:true});
    reveal();
  }
  function closeSaved() {
    savedOpen = false;
    if (!hasReport(currentRun)) window.IDWorkspace.setReportMode(false);
    display();
    if (output) reveal();
    else {
      byId('question').scrollIntoView({block:'center'});
      const target=historyOpener?.getClientRects().length ? historyOpener : byId('question');
      target.focus({preventScroll:true});
    }
    historyOpener = null;
  }

  // A literature adaptation can also belong to the network or DAG group.
  function categories(x) {
    const source = [x.title,x.badge,x.description].join(' ');
    const dag = x.id.startsWith('dag_') || /DAG|因果图|后门调整/.test(source);
    const set = [dag?'dag':'network'];
    if (x.id.startsWith('lit_') || x.citation || /文献改编/.test(source)) set.unshift('literature');
    if (x.id.startsWith('partial_') || /PARTIAL|部分识别/.test(source)) set.unshift('partial');
    if (dag) return ['dag',...set.filter(key => key!=='dag')];
    return set;
  }
  function previewHTML(x,index) {
    const summary = x.data_summary || x;
    const details = [
      summary.nodes && `${summary.nodes} 个节点`,
      Number.isInteger(summary.observed) && `${summary.observed} 个结果记录`,
      summary.features && `${summary.features} 项特征`
    ].filter(Boolean);
    const source = x.citation && /^https:\/\//.test(x.citation.url) ? `<a href="${esc(x.citation.url)}" target="_blank" rel="noopener noreferrer">${esc(x.citation.label)} ↗</a>` : '';
    return `<div class="idp-preview" id="idp-preview-${index}" hidden>
      ${caseActions(index,x)}
      ${x.badge && x.badge!==x.description?`<p>${esc(x.badge)}</p>`:''}
      ${details.length?`<p>${esc(details.join(' · '))}</p>`:''}
      <p class="idp-question">${esc(x.form_question||x.case?.business_question)}</p>
      ${x.scope_note||source?`<details><summary>来源与说明</summary><p>${esc(x.scope_note)}</p>${source}</details>`:''}
    </div>`;
  }
  function card(x,index) {
    const keys = categories(x);
    return `<article class="idp-case" data-categories="${keys.join(' ')}">
      <button type="button" class="idp-expand" data-case="${index}" aria-controls="idp-preview-${index}" aria-expanded="false">
        <span class="idp-title">${esc(x.title)}${remix('right')}</span>
        <span class="idp-meta"><span class="idp-badge" data-kind="${keys[0]}">${topics[keys[0]]}</span>
        <span class="idp-description" title="${esc(x.description)}">${esc(x.description)}</span></span>
      </button>
      ${previewHTML(x,index)}
    </article>`;
  }
  // Rotate the catalog independently of rail filters, without changing the draft.
  function renderSuggestions() {
    hidePreview();
    const list = byId('id-quick-list');
    byId('id-suggestions').hidden = !catalog.length;
    byId('id-next-examples').hidden = catalog.length <= batchSize;
    const buttons = [];
    for (let offset = 0; offset < Math.min(batchSize,catalog.length); offset++) {
      const index = (batchStart + offset) % catalog.length;
      const item = catalog[index];
      const title = item.title;
      const short = compactTitles[item.id] || item.short_title || title;
      buttons.push(`<button type="button" data-case="${index}" aria-expanded="false" aria-controls="id-question-preview" aria-label="示例 · ${esc(short)} · ${esc(title)}" aria-pressed="${selected?.id === item.id}"><span class="id-example-title">${esc(short)}</span>${remix('down')}</button>`);
    }
    list.innerHTML = buttons.join('');
  }
  function refresh() {
    if (!root) return;
    // Both lists use one display order. Keep the file library indexes unchanged.
    const main = examples.filter(x=>x.featured!==false).sort((a,b)=>
      a.id==='n100' ? -1 : b.id==='n100' ? 1 : (a.display_order??99)-(b.display_order??99));
    const extra = examples.filter(x=>x.featured===false);
    catalog = [...main,...extra];
    byId('id-total').textContent = catalog.length || '';
    const additional = extra.length ? `<details class="examples-extra">
      <summary>基础例子与缺条件追问（${extra.length} 项）</summary>
      <p class="muted">缺条件例子用于演示追问，预期不会直接给出识别公式。历史记录不保证本次模型读取成功。</p>
      ${extra.map((x,i)=>card(x,main.length+i)).join('')}
    </details>` : '';
    byId('idp-list').innerHTML = main.map(card).join('') + additional || '<p class="muted">正在载入示例</p>';
    renderSuggestions();
    filter();
    syncSelection();
  }
  function filter() {
    const rows = byId('idp-list').querySelectorAll('.idp-case');
    byId('idp-filters').querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.topic===topic)));
    rows.forEach(row => {row.hidden = topic!=='all' && !row.dataset.categories.split(' ').includes(topic);});
    const extra = byId('idp-list').querySelector('.examples-extra');
    if (extra) {
      const count = extra.querySelectorAll('.idp-case:not([hidden])').length;
      extra.hidden = !count;
      extra.querySelector('summary').textContent = `基础例子与缺条件追问（${count} 项）`;
      if (topic!=='all' && count) extra.open = true;
    }
    byId('idp-count').textContent = catalog.length ? [...rows].filter(row=>!row.hidden).length : '';
  }
  function syncSelection() {
    if (!root) return;
    const id = savedOpen ? byId('saved-result').dataset.exampleId : selected?.id;
    byId('id-quick-list').querySelectorAll('button[data-case]').forEach(button => {
      button.setAttribute('aria-pressed', String(selected?.id === catalog[Number(button.dataset.case)].id));
    });
    byId('idp-list').querySelectorAll('.idp-case').forEach((row,index)=>{
      const active = id===catalog[index].id;
      row.classList.toggle('idp-selected',active);
      const expanded = expandedId===catalog[index].id;
      row.querySelector('.idp-expand').setAttribute('aria-expanded',String(expanded));
      row.querySelector('.idp-preview').hidden = !expanded;
      row.querySelector('.idp-history').setAttribute('aria-current',String(active && savedOpen));
      row.querySelector('.idp-load').setAttribute('aria-current',String(active && !savedOpen));
    });
  }

  function pending() {
    window.IDWorkspace.setReportMode(false);
    byId('id-toast').hidden = true;
    byId('idp-activity').textContent = '正在准备问题和研究材料';
    savedOpen = false;
    currentRun = null;
    output = 'pending';
    display();
    reveal();
  }
  function failed(reason) {
    savedOpen = false;
    output = 'error';
    const box = byId('idp-error');
    box.querySelector('p').textContent = reason;
    box.querySelector('button').hidden = !/API Key|模型连接|密钥|模型设置/i.test(reason);
    display();
    reveal();
  }

  function stateOf(r) {
    if (!r) return '';
    const state = r.result?.state || r.result?.kind || r.state;
    if (r.public_request?.kind==='CLARIFICATION' || r.user_question?.items?.length) return 'NEED_INFO';
    if (['NEEDS_INPUT','NEED_INFO'].includes(state)) return 'NEED_INFO';
    if (['UNSUPPORTED','UNCOVERED','ADAPTER_NOT_CONNECTED'].includes(state)) return 'UNCOVERED';
    return DirectIDView.conclusion(r.result)?.category || state || '';
  }
  // The offline server does not store user inputs or issue download URLs.
  // Export only this run's submitted study and any real archived result.
  function previewDownloads(r,archives) {
    const links=byId('downloads').querySelector('.download-links');
    if (!links || r.downloads.length) return;
    const files={input:window.AutoCFMProject.previewInput(r.id),result:archives || r.result};
    for (const [name,value] of Object.entries(files)) {
      if (!value) continue;
      const link=document.createElement('a');
      link.href='#';
      link.download=name+'.json';
      link.textContent=link.download+' ↓';
      link.addEventListener('click',()=>{
        const blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'});
        const url=URL.createObjectURL(blob);
        link.href=url;
        setTimeout(()=>URL.revokeObjectURL(url),30000);
      });
      links.append(link);
    }
  }
  // Keep the answer local until the reviewer explicitly submits the form.
  function showExampleAnswer(r) {
    byId('id-fill-example-answer')?.remove();
    if (!r.preview || r.stage!=='CLARIFICATION' || byId('clarification').hidden) return;
    const answer=catalog.find(x=>x.id===r.preview_example_id)?.clarification_practice?.answer;
    if (!answer) return;
    const button=document.createElement('button');
    button.type='button';
    button.id='id-fill-example-answer';
    button.className='secondary';
    button.textContent='填入示例答案';
    button.onclick=()=>{
      const field=byId('clarification-answer');
      field.value=answer;
      field.setSelectionRange(0,0);
      field.dispatchEvent(new Event('input',{bubbles:true}));
      byId('clarification-message').textContent='';
      field.focus({preventScroll:true});
    };
    byId('send-clarification').after(button);
  }
  // Only the preview service can match an untouched study and any required
  // clarification to the example's archive.
  function previewExample(r) {
    if (!r.preview || !r.preview_accepted || r.stage!=='RESULT' || r.result?.direct_verification) return null;
    const example=catalog.find(x=>x.id===r.preview_example_id);
    if (!example || (example.clarification_practice && r.preview_answer_matched!==true)) return null;
    return example.id==='n100' || example.saved_runs?.length || example.verification_note ? example : null;
  }
  function update(r) {
    if (!root || !r) return;
    const state = stateOf(r);
    const newReview = r.public_request?.binding_digest!==currentRun?.public_request?.binding_digest;
    const changed = r.id!==currentRun?.id || r.stage!==currentRun?.stage ||
      (currentRun?.busy && !r.busy) || state!==stateOf(currentRun) || hasReport(r)!==hasReport(currentRun);
    currentRun = r;
    output = 'live';
    if (r.busy) {
      const message = r.feedback?.progress?.label || (!r._route && byId('progress').dataset.message) || stageNames[r.stage] || '正在处理研究材料';
      if (byId('idp-activity').textContent!==message) byId('idp-activity').textContent = message;
    }
    display();
    const note = byId('idp-notice');
    note.hidden = (!r.preview && !r.preview_message) || (r.preview && r.review_kind==='science');
    note.textContent = r.preview_message || '本地预览 · 仅演示审阅流程，不调用在线模型。';
    if (changed && !savedOpen && !r.preview_decisions) reveal();
    if (r._route) return;
    const complete = !r.busy && !r.public_request && !r.error && (r.result || (r.preview && r.stage==='RESULT'));
    byId('workspace').classList.toggle('idp-complete', complete);
    byId('workspace').classList.toggle('idp-science',r.review_kind==='science' && !!byId('primary-decision'));
    // Keep all live titles, actions, disclosures and workflow labels supplied
    // by renderRun and the native review form. Adapt only local playback.
    showExampleAnswer(r);
    if (!r.preview) return;
    if (newReview && r.preview_decisions && r.review_kind==='science') {
      // Restore the submitted choices only when a new review is mounted.
      // A repeated poll must not replace any edits the reviewer has made.
      const options=byId('decision-options');
      let pending;
      for (const item of byId('compact-review').querySelectorAll('[data-science-id]')) {
        const field=item.querySelector('[data-science-choice]');
        field.value=r.preview_decisions[item.dataset.scienceId]||'';
        if (field.value==='PENDING') pending??=field;
      }
      if (options && pending) {
        options.open=true;
        options.querySelector('p').textContent='仍有条件尚未决定，请核对后再提交。';
        if (!savedOpen) pending.focus({preventScroll:true});
      }
    }
    const example = previewExample(r);
    const multiple = r.result && example?.saved_runs?.length>1;
    previewDownloads(r,multiple ? example.saved_runs : null);
    if (r.public_request || r.user_question || complete) byId('progress').textContent='';
    if (r.user_question) byId('workspace-title').textContent='需要你确认或补充';
    if (example) {
      note.hidden=true;
      byId('workspace-title').textContent='本次分析结果';
    }
  }
  return {init,refresh,syncSelection,pending,failed,update,reset,reveal,showSaved,closeSaved,previewExample};
})();
