/* Retain the original study, attachment, provider and directed-study contracts.
   Draft values live in the native controls and can be restored without re-uploading. */
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const MB = 1024 * 1024;
  let initialized = false, healthState = null, docsDraft, modelDraft;
  let pendingFiles = [], modelBusy = false;
  const previewMode = () => !!healthState?.preview_example || healthState?.csrf === 'preview-token';
  function refreshConnection() {
    if (initialized && !modelBusy && !connectionEdited()) return health(true).catch(() => {});
  }
  window.addEventListener('pageshow', event => { if (event.persisted) refreshConnection(); });
  function canReuseKey() {
    const h = healthState, provider = el('provider').value;
    return !!h?.configured && h.provider === provider &&
      connectionInput().base_url === (h.model_settings?.base_url || providerCatalog[provider]?.base_url || '').replace(/\/+$/, '');
  }
  function modelReady() {
    // The connection belongs to the session, not the currently mounted study.
    return !!healthState?.configured && !modelBusy && !connectionEdited();
  }

  // Only an explicit example selection may resume on save. Never auto-submit a study.
  function requireModel(example = null) {
    if (modelReady()) return true;
    if (modelBusy) {
      window.IDWorkspace.toast('正在保存模型连接，请稍候。');
      return false;
    }
    window.IDWorkspace.openDialog('model');
    modelDraft.example = example;
    el('ids-model-request').textContent = example
      ? '保存模型连接后，将自动载入「' + example.title + '」。'
      : '请先保存模型连接，再继续因果识别。';
    const key = el('api-key');
    const missing = !canReuseKey() && !key.value.trim();
    if (missing) key.setAttribute('aria-invalid','true');
    else key.removeAttribute('aria-invalid');
    (missing ? key : el('save-key')).focus({preventScroll:true});
    return false;
  }
  function dismissRequest() {
    if (modelDraft) modelDraft.example = null;
    el('ids-model-request').textContent = '';
    el('api-key').removeAttribute('aria-invalid');
  }
  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  function mountGuide(key, source, confirm) {
    const body = el('id-' + key + '-body');
    body.classList.add('id-guide-body');
    body.append(...source.children);
    confirm.type = 'button';
    confirm.className = 'id-btn id-primary';
    confirm.addEventListener('click', () => window.IDWorkspace.closeDialog());
    el('id-' + key + '-footer').append(confirm);
  }

  function assignFiles(input, files) {
    const transfer = new DataTransfer();
    files.forEach(file => transfer.items.add(file));
    input.files = transfer.files;
  }

  function renderFiles() {
    pendingFiles = [...el('documents').files];
    const list = el('file-list');
    list.replaceChildren();
    pendingFiles.forEach((file, index) => {
      const item = node('div', 'ids-attachment');
      const size = file.size >= MB ? (file.size / MB).toFixed(2) + ' MB' : Math.max(1, Math.ceil(file.size / 1024)) + ' KB';
      const remove = node('button', 'ids-link', '移除');
      remove.type = 'button';
      remove.setAttribute('aria-label', '移除 ' + file.name);
      remove.addEventListener('click', () => {
        assignFiles(el('documents'), pendingFiles.filter((_, i) => i !== index));
        el('ids-doc-error').textContent = '';
        renderFiles();
      });
      item.append(node('span', '', file.name), node('small', '', size), remove);
      list.append(item);
    });
  }

  function mountAttachments() {
    const input = el('documents');
    const group = node('section', 'ids-group');
    const upload = node('button', 'ids-upload');
    upload.type = 'button';
    upload.append(node('strong', '', '＋ 上传方案或其他说明'),
      node('small', '', '文字方案、报告等 TXT / MD / JSON / PDF / DOCX / CSV / TSV / XLSX'));
    input.hidden = true;
    upload.addEventListener('click', () => input.click());
    const help = node('p', 'ids-hint', '上传研究说明、因果关系表或已知概率表。这里上传的表格会完整提取文字，供模型读取和复核。用于估计的逐条数值记录请放在上方“上传数据”中。单文件 ≤ 8 MB，总计 ≤ 20 MB。');
    const error = node('p', 'ids-error');
    error.id = 'ids-doc-error';
    error.setAttribute('role', 'alert');
    group.append(node('h4', '', '方案或其他说明文件（可选）'), upload, input, help, error, el('file-list'));
    const previous = el('documents-input');
    group.id = previous.id;
    previous.remove();
    el('id-docs-body').append(group);
    input.onchange = event => {
      // A history restore calls onchange directly after replacing the FileList.
      if (event) {
        const merged = new Map([...pendingFiles, ...input.files].map(f => [f.name, f]));
        const files = [...merged.values()];
        error.textContent = '';
        if (files.some(f => !/\.(txt|md|json|pdf|docx|csv|tsv|xlsx)$/i.test(f.name))) {
          error.textContent = '请选择 TXT / MD / JSON / PDF / DOCX / CSV / TSV / XLSX 文件。';
        } else if (files.some(f => f.size > 8 * MB) || files.reduce((sum, f) => sum + f.size, 0) > 20 * MB) {
          error.textContent = '单文件 ≤ 8 MB，总计 ≤ 20 MB。';
        } else if (files.length + el('dictionary-file').files.length > 8) {
          error.textContent = '普通材料与字段说明合计最多8份。';
        }
        assignFiles(input, error.textContent ? pendingFiles : files);
      }
      renderFiles();
    };
  }

  const advancedTitle = el('directed-study').querySelector('summary').textContent;
  function mountDocs() {
    // Use the controls filled by fillStudyInput and read by studyInputValue.
    const description = el('study-description');
    description.classList.add('ids-group');
    el('id-docs-body').append(description);
    mountAttachments();
    const advanced = el('directed-study');
    advanced.classList.add('ids-group');
    el('id-docs-body').append(advanced);
  }

  function syncProvider() {
    // connectionFields owns the provider fields, hints and documentation link.
    el('ids-preview-note').hidden = !previewMode();
    const key = el('api-key');
    key.required = !canReuseKey();
    key.placeholder = !key.required ? '已保存密钥，留空可沿用' :
      previewMode() ? '预览请填写 demo，请勿输入真实密钥' : '请输入所选平台的 API Key';
    el('connection').hidden = false;
    el('connection').classList.toggle('ids-connected', el('connection').textContent.includes('已连接'));
    el('key-status').classList.toggle('ids-connected', modelReady());
  }

  function setVisible(visible) {
    el('api-key').type = visible ? 'text' : 'password';
    const btn = el('ids-key-eye');
    btn.title = visible ? '隐藏密钥' : '显示密钥';
    btn.setAttribute('aria-label', btn.title);
    btn.setAttribute('aria-pressed', String(visible));
  }

  function mountModel() {
    const body = el('id-model-body'), footer = el('id-model-footer');
    const source = el('api-settings');
    const status = node('div', 'ids-status');
    status.setAttribute('role', 'status');
    status.append(el('key-status'), el('connection'));
    el('id-model-title').parentElement.after(status);
    const help = node('p', 'ids-hint', '载入示例和进行因果识别需要 API Key。查看历史结果、效应估计和策略决策无需密钥。');
    const preview = node('p', 'ids-hint', '公开预览请填写 demo，勿输入真实密钥。此浏览器只记住演示平台和预设模型。');
    preview.id = 'ids-preview-note';
    preview.hidden = true;
    const hint = node('div', 'ids-model-help');
    hint.append(help, preview);
    const key = el('api-key'), label = key.parentElement;
    // Editing the question abandons any earlier request to replace the draft.
    el('question').addEventListener('input', dismissRequest);
    key.addEventListener('input', () => {
      el('key-status').textContent = key.value.trim() ? '密钥已填写，请保存设置' :
        providerSettingsDirty ? '连接参数已修改，请重新保存' : savedModelLabel(healthState);
    });
    const endpoints = label.parentElement;
    const eye = node('button');
    eye.type = 'button';
    eye.id = 'ids-key-eye';
    eye.innerHTML = '<svg class="id-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M2 12s3.7-7 10-7 10 7 10 7-3.7 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/><path class="ids-strike" d="M3 3l18 18"/></svg>';
    eye.addEventListener('click', () => setVisible(key.type === 'password'));
    const keyField = node('div', 'ids-key-field');
    const keyHead = node('div', 'ids-key-label');
    label.htmlFor = 'api-key';
    const wrap = node('div', 'ids-key-wrap');
    wrap.append(key, eye);
    keyHead.append(label, el('provider-docs'));
    keyField.append(keyHead, wrap);
    endpoints.append(keyField);
    const error = node('p', 'ids-error');
    error.id = 'ids-model-error';
    error.setAttribute('role', 'alert');
    const request = node('p', 'ids-request');
    request.id = 'ids-model-request';
    request.setAttribute('role', 'status');
    key.setAttribute('aria-describedby','ids-model-request ids-model-error ids-preview-note');
    const fields = node('section');
    const picker = el('provider').closest('.paired');
    picker.classList.add('ids-model-picker');
    picker.append(el('custom-model-field'));
    fields.append(request, picker,
      endpoints, el('workspace-field'), el('custom-protocol'),
      el('provider-note'), el('provider-verification').parentElement, error, hint);
    const save = el('save-key'), clear = el('clear-key');
    const importBtn = node('button', 'ids-link', '从本地 .txt 文件导入');
    importBtn.type = 'button';
    const file = el('key-file');
    file.hidden = true;
    importBtn.addEventListener('click', () => file.click());
    clear.className = 'ids-link';
    save.className = 'id-btn id-primary';
    footer.append(importBtn, file, clear, save);
    source.replaceWith(fields);
    fields.id = 'api-settings';
    body.append(fields);
    setVisible(false);
    el('provider').addEventListener('change', () => {
      setVisible(false);
      syncProvider();
      window.IDWorkspace.refresh();
      error.textContent = '';
    });
    fields.addEventListener('input', () => {
      error.textContent = '';
      key.removeAttribute('aria-invalid');
      syncProvider();
      window.IDWorkspace.refresh();
    });
    const importKey = file.onchange;
    file.onchange = async () => {
      const draft = modelDraft, provider = el('provider').value;
      try {
        if (file.files.length && !/\.txt$/i.test(file.files[0].name)) throw Error('请选择 .txt 文件。');
        setVisible(false);
        await importKey.call(file);
        if (!draft || draft !== modelDraft || el('provider').value !== provider) key.value = '';
        key.removeAttribute('aria-invalid');
        syncProvider();
        window.IDWorkspace.refresh();
      } catch (e) { error.textContent = e.message; }
      finally { file.value = ''; }
    };
    for (const button of [save, clear]) {
      const original = button.onclick;
      button.onclick = async () => {
        if (modelBusy) return;
        if (button === save && !key.value.trim() && !canReuseKey()) {
          error.textContent = previewMode() ? '请填写演示密钥 demo。' : '请填写 API Key。';
          key.setAttribute('aria-invalid','true');
          key.focus();
          return;
        }
        if (button === save && el('model-id').value === '__custom__' && !el('custom-model-id').value.trim()) {
          error.textContent = '请填写所选平台已开通的模型 ID。';
          el('custom-model-id').focus();
          return;
        }
        const previous = healthState, draft = modelDraft;
        save.disabled = clear.disabled = modelBusy = true;
        fields.inert = true;
        error.textContent = '';
        try {
          await original.call(button);
          if (healthState === previous || (button === save && !healthState?.configured)) {
            error.textContent = el('input-message').textContent || '模型设置未保存。';
            error.scrollIntoView({block:'nearest'});
            fields.inert = false;
            if (!key.value && body.closest('dialog').open) key.focus({preventScroll:true});
            return;
          }
          setVisible(false);
          // Clearing a key keeps the editor open. The refreshed health response
          // owns the default model and any pending parameter edits.
          if (button === clear) {
            dismissRequest();
            window.IDWorkspace.toast('已清除密钥');
            return;
          }
          if (modelDraft === draft) {
            const example = draft?.example;
            dismissRequest();
            modelDraft = null;
            if (body.closest('dialog').open) window.IDWorkspace.closeDialog('save','question');
            if (example) {
              // The finally block releases the busy state before the guarded load.
              queueMicrotask(() => loadExample(example));
              return;
            }
          }
          window.IDWorkspace.toast(previewMode() ? '已保存预览设置' : '模型连接已保存到本机内存，尚未测试账号权限。');
        } catch (e) { error.textContent = e.message; }
        finally {
          fields.inert = save.disabled = clear.disabled = modelBusy = false;
          syncProvider();
          window.IDWorkspace.refresh();
        }
      };
    }
  }

  function syncHealth(h) {
    healthState = h;
    if (!initialized) return;
    if (modelReady()) dismissRequest();
    syncProvider();
    window.IDWorkspace?.refresh();
  }

  function resetDocs() {
    if (!initialized) return;
    el('ids-doc-error').textContent = '';
    // Ordinary directed runs temporarily reuse this disclosure for their report.
    const advanced = el('directed-study');
    if (advanced.dataset.origin==='ordinary' && el('directed-ordinary-result')?.hidden) {
      delete advanced.dataset.origin;
      advanced.querySelector('summary').textContent = advancedTitle;
      el('directed-run')?.replaceChildren();
      el('id-docs-body').append(advanced);
    }
    if (el('id-docs-body').contains(advanced)) advanced.open = false;
    pendingFiles = [];
  }

  function docsSummary() {
    const files = [...el('documents').files];
    const {study_fields,common_assumptions} = studyInputValue();
    const notes = Object.values(study_fields).filter(value=>value.trim()).length;
    const parts = [];
    if (notes) parts.push(notes + ' 项研究说明');
    if (common_assumptions.length) parts.push(common_assumptions.length + ' 项假设');
    const ready = !!(parts.length || files.length);
    return {
      status: ready ? '已填写' : '可选',
      badge: files.length ? files.length + ' 份附件' : null,
      summary: [...parts,...files.map(file=>file.name)].join(' · ') || '研究说明、附件与高级规格',
      ready
    };
  }

  function summary() {
    const h = healthState, provider = h?.providers?.[h?.provider], ready = modelReady();
    const dirty = connectionEdited();
    const model = h?.model_settings?.model || provider?.model;
    const platform = provider?.label || h?.provider;
    return {docs: docsDraft?.summary || docsSummary(), model: {
      status: ready ? '已就绪' : dirty ? '待保存' : '必填', ready, model, platform,
      summary: ready ? [model,platform].filter(Boolean).join(' · ') :
        dirty ? '请保存模型连接' : '因果识别需配置 API Key'
    }};
  }

  function begin(name) {
    if (name === 'docs') {
      renderFiles();
      el('ids-doc-error').textContent = '';
      docsDraft = {summary:docsSummary(), files:[...pendingFiles], ...studyInputValue()};
    } else if (name === 'model') {
      modelDraft ??= {provider:el('provider').value};
      setVisible(false);
      syncProvider();
      el('ids-model-error').textContent = '';
    }
  }

  function commit(name) {
    if (name === 'docs' && docsDraft) {
      docsDraft = null;
      scheduleFilePreview();
    }
    return true;
  }

  function cancel(name) {
    if (name === 'docs' && docsDraft) {
      for (const [key,value] of Object.entries(docsDraft.study_fields)) el('study-'+key).value = value;
      el('assume-consistency').checked = docsDraft.common_assumptions.includes('consistency');
      el('assume-finite-means').checked = docsDraft.common_assumptions.includes('finite_means');
      showAssumptionChoices();
      assignFiles(el('documents'), docsDraft.files);
      renderFiles();
      docsDraft = null;
    } else if (name === 'model' && modelDraft) {
      dismissRequest();
      setVisible(false);
      el('api-key').value = el('key-file').value = '';
      providerSettingsDirty = false;
      el('provider').value = healthState?.configured ? healthState.provider : modelDraft.provider;
      el('key-status').textContent = savedModelLabel(healthState);
      connectionFields(true);
      syncProvider();
      modelDraft = null;
    }
  }

  function init() {
    if (initialized) return;
    const study = el('study-desc-modal');
    mountGuide('guide', study.querySelector('.id-guide-body'), el('save-study-desc-modal'));
    study.remove();
    const policyGuide = el('policy-help-content');
    mountGuide('policy-guide', policyGuide, node('button', '', '我知道了'));
    policyGuide.remove();
    mountDocs();
    mountModel();
    initialized = true;
    if (healthState || savedConnection) syncHealth(healthState || savedConnection);
  }

  window.IDSettings = {init, syncHealth, refreshConnection, begin, commit, cancel, summary, resetDocs,
    requireModel, canReuseKey, previewMode, dismissRequest,
    maskKey(){dismissRequest();setVisible(false);}};
})();
