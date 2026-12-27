// Reuse the original inputs, including their FileLists, event handlers and
// option values. Only the card's presentation controls are new.
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const field = id => byId(id).closest('label');
  const file = id => byId(id).files[0];
  const counts = new WeakMap();
  const pending = new WeakSet();
  let mounted = false, draft = null;

  function node(tag, className, ...children) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    el.append(...children);
    return el;
  }
  const grid = (...items) => node('div', 'id-file-grid', ...items);
  const group = (title, ...items) => node('section', 'id-file-group', node('h3', '', title), ...items);
  function notify() {
    if (!draft) document.dispatchEvent(new CustomEvent('id-data-change'));
  }

  function radioGroup(select, title, style) {
    select.hidden = true;
    const options = node('div', style);
    for (const option of select.options) {
      const radio = node('input');
      radio.type = 'radio';
      radio.name = 'id-' + select.id;
      radio.value = option.value;
      radio.addEventListener('change', () => {
        select.value = radio.value;
        select.dispatchEvent(new Event('change', {bubbles: true}));
      });
      const label = node('label', '', radio, node('span', '', option.label));
      if (option.hasAttribute('label')) label.title = option.text;
      options.append(label);
    }
    return node('fieldset', 'id-file-choices', node('legend', '', title), select, options);
  }

  function syncRadios(id) {
    for (const radio of document.getElementsByName('id-' + id)) radio.checked = byId(id).value === radio.value;
  }

  function uploadField(id) {
    const label = field(id);
    const input = byId(id);
    input.setAttribute('aria-label', label.textContent.trim());
    const name = node('span', 'id-picker-name', '选择文件');
    const plus = node('span', 'id-picker-add', '＋');
    plus.setAttribute('aria-hidden', 'true');
    label.append(node('span', 'id-file-picker', plus, name, input));
    return label;
  }

  function syncFileNames(root) {
    for (const picker of root.querySelectorAll('.id-file-picker')) {
      const name = picker.querySelector('input').files[0]?.name;
      picker.querySelector('.id-picker-name').textContent = name || '选择文件';
      picker.title = name || '';
      picker.classList.toggle('has-file', !!name);
    }
  }

  function previewBar(prefix) {
    const refresh = byId(prefix + '-refresh');
    refresh.className = 'id-preview-refresh';
    const bar = node('div', 'id-preview-bar', field(prefix + '-sheet'), field(prefix + '-header'), refresh);
    const preview = byId(prefix + '-preview');
    preview.setAttribute('aria-live', 'polite');
    return [bar, preview];
  }

  function mountData() {
    const old = byId('data-input');
    const status = node('div', 'id-upload-status',
      node('div', 'id-upload-line', byId('data-file-status'), byId('data-file-actions')),
      byId('selected-data-files'));
    const formats = radioGroup(byId('data-format'), '文件格式', 'id-file-segments');
    const layouts = radioGroup(byId('table-layout'), '每行代表什么？', 'id-file-layouts');
    const individual = byId('individual-table-mapping');
    const featureLabel = field('map-features');
    const featureOptions = node('div', 'id-feature-options');
    featureOptions.setAttribute('role', 'group');
    featureOptions.setAttribute('aria-label', featureLabel.textContent.trim());
    byId('map-features').hidden = true;
    const features = node('div', 'id-feature-field', featureLabel, featureOptions);
    const mapping = group('核心列映射', grid(field('map-id'), field('map-treatment'), field('map-outcome'), field('map-period')), features);
    const coding = group('取值编码与缺失口径', grid(field('map-on'), field('map-off'), field('map-kind'), field('map-missing')));
    const meanings = node('details', 'id-file-group id-file-meanings', node('summary', '', '字段语义说明'),
      grid(field('map-treatment-text'), field('map-outcome-text'), field('map-context'), field('map-observation')));
    meanings.open = true;
    individual.replaceChildren(individual.querySelector('p'), mapping, coding, meanings, individual.querySelector('p.muted'));

    const paired = byId('paired-summary-mapping');
    const wide = byId('pair-wide-fields'), long = byId('pair-long-fields');
    wide.className = 'id-pair-columns';
    long.className = 'id-pair-columns';
    long.replaceChildren(field('pair-arm'), field('pair-value'), field('pair-first-code'), field('pair-second-code'));
    paired.replaceChildren(paired.querySelector('p'),
      grid(field('pair-id'), wide, long, field('pair-first-label'), field('pair-second-label'), field('pair-outcome')));
    const table = byId('table-upload'), tableMapping = byId('table-mapping');
    // Keep file-dependent fields under the original visibility controls.
    tableMapping.replaceChildren(...previewBar('table'), layouts, individual, paired);
    table.replaceChildren(uploadField('table-file'), tableMapping);
    const npz = byId('npz-upload');
    npz.replaceChildren(grid(uploadField('data-file'), uploadField('schema-file')));
    const replacement = byId('data-replacement');
    replacement.replaceChildren(byId('data-replacement-hint'), formats, table, npz);

    const actions = old.querySelector('.data-dictionary-actions');
    actions.className = 'id-dictionary-actions';
    const dictionary = byId('data-dictionary'), settings = byId('dictionary-settings');
    settings.replaceChildren(...previewBar('dictionary'));
    dictionary.replaceChildren(uploadField('dictionary-file'), settings);
    const content = node('section', 'id-file-stack', status, replacement, actions, dictionary);
    content.id = 'data-input';
    for (const el of content.querySelectorAll('button.secondary,button.text-button')) el.classList.remove('secondary', 'text-button');
    old.replaceWith(content);
    byId('id-data-body').append(content);
    byId('replace-data').addEventListener('click', () => {
      if (!replacement.hidden) formats.querySelector('input:checked')?.focus();
    });
    byId('table-layout').addEventListener('change', syncMapping);
    byId('map-features').addEventListener('change', syncMapping);
  }

  function mountNetwork() {
    const old = byId('network-input');
    const [hint, templates, note] = old.querySelectorAll(':scope > p');
    hint.className = 'id-network-hint';
    templates.className = 'id-network-templates';
    const links = node('span', 'id-template-links', ...templates.querySelectorAll('a'));
    links.firstElementChild.after(' · ');
    const extra = templates.lastChild;
    extra.textContent = extra.textContent.replace(/^。/, '');
    templates.replaceChildren(templates.firstChild, links, node('span', 'id-template-note', extra));
    const uploads = grid(uploadField('network-nodes'), uploadField('network-edges'));
    const metadata = group('关系信息', field('network-description'), grid(field('network-kind'), field('network-completeness')));
    const remove = node('button', 'id-network-clear', '移除');
    remove.type = 'button';
    remove.addEventListener('click', () => {
      byId('network-nodes').value = '';
      byId('network-edges').value = '';
      byId('use-example-network').checked = false;
      updateFileStatus();
    });
    const status = node('div', 'id-upload-line', byId('network-file-status'), remove);
    const content = node('section', 'id-file-stack', hint, byId('selected-network-files'), uploads, status, templates, metadata, note);
    content.id = 'network-input';
    old.replaceWith(content);
    byId('id-network-body').append(content);
  }

  function syncMapping() {
    if (!mounted) return;
    if (draft?.kind === 'data') {
      byId('id-data-dialog').querySelector('.id-dialog-status').textContent = dataSummary().status;
    }
    syncRadios('table-layout');
    const host = byId('data-input').querySelector('.id-feature-options');
    const select = byId('map-features');
    // Keep focus on a chip when it is toggled with the keyboard.
    if (!select.options.length || host.children.length !== select.options.length ||
        [...select.options].some((option, index) => host.children[index]?.textContent !== option.text)) {
      host.replaceChildren(...Array.from(select.options, (option, index) => {
        const chip = node('button', '', option.text);
        chip.type = 'button';
        chip.addEventListener('click', () => {
          const item = select.options[index];
          item.selected = !item.selected;
          select.dispatchEvent(new Event('change', {bubbles: true}));
        });
        return chip;
      }));
      if (!select.options.length) host.textContent = '请先选择数据文件。';
    }
    [...select.options].forEach((option, i) => host.children[i].setAttribute('aria-pressed', String(option.selected)));
    notify();
  }

  function syncData(files) {
    if (!mounted) return;
    const actions = byId('data-file-actions');
    // study-input.js handles the standard example and upload actions.
    // Ordinary examples use a cached File instead of the use-example flag.
    const example = exampleFileCache.get(selected)?.table_data;
    if (example && file('table-file') !== example) {
      byId('restore-example-data').hidden = false;
      actions.hidden = false;
    }
    actions.closest('.id-upload-status').hidden = !files.length && actions.hidden;
    syncFileNames(byId('data-input'));
    syncRadios('data-format');
    syncMapping();
  }

  function syncNetwork() {
    if (!mounted) return;
    const root = byId('network-input');
    syncFileNames(root);
    const nodes = file('network-nodes'), edges = file('network-edges');
    root.querySelector('.id-upload-line').hidden = !nodes && !edges;
    for (const input of [nodes, edges]) {
      if (!input || counts.has(input) || pending.has(input)) continue;
      pending.add(input);
      readLocalTable(input).then(result => {
        if (!result.error && result.sheets.length === 1) counts.set(input, result.records);
        notify();
      }).catch(() => {
        // Summary counts are optional. The file checker reports import errors.
      }).finally(() => pending.delete(input));
    }
  }

  // Bundled data is a reference, so it does not populate the file controls.
  // Resolve the same source for the upload card and the estimation handoff.
  function source() {
    const table = file('table-file'), npz = file('data-file'), schema = file('schema-file');
    const bundled = !table && !npz && !schema && byId('use-example-data')?.checked &&
      (selected?.data || selected?.preview_table) ? selected : null;
    return {table, npz, schema, bundled};
  }

  function dataSummary() {
    const {table, npz, schema, bundled} = source();
    const namedFile = bundled?.preview_table || bundled?.data;
    const filename = table?.name || npz?.name || schema?.name || namedFile?.split('/').pop();
    const layout = {INDIVIDUAL:'单对象表', PAIRED_SUMMARIES:'配对实验', PAIRED_SUMMARIES_LONG:'配对网络'};
    let format = 'NPZ+JSON', issue = '', status = '需检查';
    if (table) {
      format = layout[byId('table-layout').value];
      const preview = byId('table-preview');
      if (!table.size || !/\.(csv|tsv|xlsx)$/i.test(table.name)) issue = '请上传非空的 CSV、TSV 或 Excel 表格。';
      else if (preview.querySelector('.error')) issue = '请先修正上传数据中的表格错误。';
      else if (preview.querySelector('table') && !preview.querySelector('tbody tr')) issue = '请上传包含数据记录的表格。';
      // A restored run can have its saved sheet and mappings without a preview.
      else if (!preview.querySelector('table') && (preview.hasChildNodes() || !byId('table-sheet').options.length)) {
        status = '读取中';
        issue = '正在读取表格，请稍候。';
      }
    } else if (npz || schema) {
      if (!npz || !schema) {
        status = '待补充';
        format = npz ? '缺少 JSON' : '缺少 NPZ';
        issue = npz ? '请补充配套的 JSON 变量说明。' : '请补充 NPZ 数据文件。';
      } else if (!npz.size || !schema.size || !/\.npz$/i.test(npz.name) || !/\.json$/i.test(schema.name)) {
        issue = '请上传非空的 NPZ 数据文件和配套的 JSON 变量说明。';
      }
    } else if (bundled?.preview_table) {
      format = bundled.preview_estimation?.source==='bounds' ? '总体均值' : '合成演示';
    } else if (!bundled?.data) {
      status = '未选择';
      issue = '请先上传估计所需的数据。';
    }
    return {
      status: issue ? status : '已就绪',
      summary: bundled?.preview_table ? format + ' · ' + filename :
        filename ? filename + ' · ' + format : 'CSV/Excel 或 NPZ+JSON',
      ready: !issue, issue
    };
  }

  function summary() {
    const data = dataSummary(), table = file('table-file');
    const nodes = file('network-nodes'), edges = file('network-edges');
    const kind = byId('network-kind').value;
    const example = byId('use-example-network').checked ? selected?.network_files : null;
    const ready = !!((example || edges && (nodes || kind === 'DIRECTED' && table)) && kind && byId('network-description').value.trim());
    const direction = {UNDIRECTED:'无向', DIRECTED:'有向', UNKNOWN:'方向尚不清楚'}[kind];
    const original = exampleFileCache.get(selected);
    const bundled = example || (edges && edges === original?.network_edges && nodes === original?.network_nodes);
    const n = counts.get(nodes) ?? (bundled ? selected?.data_summary?.nodes : null);
    const e = counts.get(edges) ?? (bundled ? selected?.data_summary?.edges : null);
    const size = n != null && e != null ? n + '节点 ' + e + '边' :
      edges?.name || example?.files.find(entry => entry.role === 'network_edges')?.name || nodes?.name;
    const network = {
      status: ready ? '已配置' : '可选',
      summary: size ? [direction, size].filter(Boolean).join(' · ') : '对象名单与关系边表',
      ready
    };
    return {data, network};
  }

  // Save values separately from the DOM so cancel restores file contents,
  // selected options and previews without replacing any bound controls.
  function capture(kind) {
    const fields = byId('id-' + kind + '-body').querySelectorAll('input[id],textarea[id],select[id]');
    return Object.fromEntries(Array.from(fields, el => [el.id,
      el.type === 'file' ? {files: [...el.files]} :
      el.tagName === 'SELECT' ? {options: [...el.options].map(o => [o.text, o.value, o.selected])} :
      {value: el.value, checked: el.checked}]));
  }

  function begin(kind) {
    updateFileStatus();
    setTableLayout();
    draft = {kind, fields: capture(kind), replacement: dataReplacementOpen, dictionary: dataDictionaryOpen, previews: {}};
    if (kind === 'data') {
      for (const prefix of ['table', 'dictionary']) {
        const host = byId(prefix + '-preview');
        draft.previews[prefix] = host.innerHTML;
        if (!host.textContent && file(prefix + '-file')) previewTable(prefix);
      }
    }
  }

  function cancel(kind) {
    if (!draft || draft.kind !== kind) return;
    for (const [id, state] of Object.entries(draft.fields)) {
      const el = byId(id);
      if (state.files) setInputFiles(el, state.files);
      else if (state.options) el.replaceChildren(...state.options.map(([label, value, selected]) => new Option(label, value, false, selected)));
      else {
        el.value = state.value;
        if (el.type === 'checkbox') el.checked = state.checked;
      }
    }
    for (const [prefix, html] of Object.entries(draft.previews)) {
      tablePreviewSequence[prefix] = (tablePreviewSequence[prefix] || 0) + 1;
      byId(prefix + '-preview').innerHTML = html;
    }
    dataReplacementOpen = draft.replacement;
    dataDictionaryOpen = draft.dictionary;
    draft = null;
    setTableLayout();
    updateFileStatus();
  }

  function save(kind) {
    if (!draft || draft.kind !== kind) return false;
    const fingerprint = fields => JSON.stringify(fields, (_, value) =>
      value instanceof File ? [value.name, value.size, value.lastModified] : value);
    const changed = fingerprint(draft.fields) !== fingerprint(capture(kind));
    draft = null;
    if (changed) scheduleFilePreview();
    return changed;
  }

  function init() {
    if (mounted) return;
    mountData();
    mountNetwork();
    mounted = true;
    updateFileStatus();
    setTableLayout();
  }

  window.IDData = {init, begin, save, cancel, source, summary, syncData, syncMapping, syncNetwork,
    get editing() { return !!draft; }, get mounted() { return mounted; }};
})();
