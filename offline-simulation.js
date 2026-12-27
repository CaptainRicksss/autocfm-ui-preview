/* Independent environment, sample and results for Offline synthetic Policy. */
(() => {
  'use strict';
  const root = document.getElementById('policy-synthetic');
  if (!root) return;
  const $ = id => document.getElementById('os-' + id);
  const fields = ['baseline', 'direct', 'spillover', 'interaction', 'nonlinear', 'noise', 'seed'];
  const environment = () => Object.fromEntries(fields.map(key => [key, $(key).valueAsNumber]));
  const validEnvironment = () => fields.every(key => $(key).validity.valid);
  const preview = window.SimulationPreview.create('os-', '/api/offline-simulation/preview',
    () => validEnvironment() ? {environment: environment()} : null);
  const draft = () => validEnvironment() && $('budget').validity.valid
    ? {environment: environment(), budget: $('budget').valueAsNumber} : null;
  const matches = (a, b) => !!a && !!b && a.budget === b.budget
    && fields.every(key => a.environment[key] === b.environment[key]);

  let initialized = false, defaults, experiment, saved, timer, running = false, queued = false;

  function status(state, message) {
    root.dataset.update = state;
    const pending = state === 'updating', failed = state === 'error';
    $('run-status').textContent = message;
    $('run-status').classList.toggle('os-error', failed || state === 'invalid');
    $('result').setAttribute('aria-busy', String(pending));
    $('run').disabled = pending;
    $('run').textContent = !experiment ? pending ? '正在计算…' : '生成数据并运行 →'
      : failed ? '重试更新' : '重新运行';
    const tag = $('result').querySelector('.pv-update');
    if (tag) {
      tag.textContent = pending ? '正在更新，当前显示上次结果'
        : state === 'invalid' || failed ? '上次有效结果' : '';
    }
  }
  function ready() {
    const incomplete = experiment.policy.comparison.rows.some(row => row.status !== 'complete');
    status('ready', incomplete ? '部分对照方法未完成，可重新运行。' : '已开启自动更新');
  }
  function setEnvironment(value) { fields.forEach(key => { $(key).value = value[key]; }); }

  function showExperiment(value) {
    window.PolicyView.updateSimulation($('result'), value.policy);
    const sample = value.sample;
    $('sample').innerHTML = `<span><b>${sample.node_count}</b> 名个体</span><span><b>${sample.rounds}</b> 轮独立随机干预</span><span><b>${sample.observed_count}</b> 个观测结果</span>`;
    if (!experiment) {
      root.classList.add('os-live');
      $('reset').before($('run'));
      $('run').className = 'os-rerun';
      $('jumps').hidden = false;
      $('sample').hidden = false;
    }
    experiment = value;
  }

  // /run also saves the latest experiment. Serialize writes and keep only the
  // newest draft, even when an edit returns to the last displayed parameters.
  async function run() {
    if (running) { queued = true; return; }
    const request = draft();
    if (!request) return;
    const first = !experiment;
    running = true;
    saved = null;
    if (first) $('settings').disabled = true;
    status('updating', first ? '正在生成样本、估计响应并计算分配…' : '正在更新分配和收益…');
    try {
      const data = await window.AutoCFMAPI.request('/api/offline-simulation/run', request);
      if (!matches(data.experiment, request)) throw Error('返回的参数与当前请求不一致，请重试。');
      saved = data.experiment;
      if (!matches(draft(), request)) return;
      showExperiment(saved);
      clearTimeout(timer);
      queued = false;
      ready();
      if (first && $('sample').getClientRects().length && !document.querySelector('dialog:modal')) {
        jumpTo($('sample'));
      }
    } catch (error) {
      if (matches(draft(), request)) status('error', error.message);
    } finally {
      running = false;
      $('settings').disabled = false;
      if (queued) { queued = false; run(); }
    }
  }

  function changed(isEnvironment) {
    if (isEnvironment) preview();
    if (!experiment) return;
    clearTimeout(timer);
    queued = false;
    const current = draft();
    if (!current) {
      status('invalid', $('budget').validity.valid ? '请填写有效的环境参数。' : '干预预算须为 0 到 100 的整数。');
      return;
    }
    if (!running && matches(experiment, current) && matches(saved, current)) {
      ready();
      return;
    }
    status('updating', '正在更新分配和收益…');
    timer = setTimeout(run, 320);
  }

  async function initialize() {
    if (initialized) return;
    initialized = true;
    status('loading', '正在载入环境…');
    try {
      const data = await window.AutoCFMAPI.request('/api/offline-simulation');
      if (data.preview_only) $('mode-note').textContent = '快速预览使用模拟名单。';
      defaults = data.defaults;
      setEnvironment(data.experiment?.environment || defaults);
      if (data.experiment) {
        saved = data.experiment;
        $('budget').value = saved.budget;
        showExperiment(saved);
        ready();
      } else status('idle', '');
      $('settings').disabled = false;
      await preview({immediate: true});
    } catch (error) {
      initialized = false;
      status('error', error.message);
    }
  }
  function jumpTo(target) {
    if (!target) return;
    target.tabIndex = -1;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'start'});
  }
  new ResizeObserver(() => {
    root.style.setProperty('--os-form-height', $('form').offsetHeight + 'px');
  }).observe($('form'));
  document.addEventListener('offline-simulation-open', initialize);
  const scaleNote = $('scale-note').textContent;
  $('form').addEventListener('focusin', event => {
    const hint = event.target.closest('.os-control')?.querySelector('small');
    $('scale-note').textContent = hint?.textContent || scaleNote;
  });
  $('form').addEventListener('focusout', () => { $('scale-note').textContent = scaleNote; });
  $('form').addEventListener('invalid', event => {
    const details = event.target.closest('details');
    if (details) details.open = true;
  }, true);
  fields.forEach(key => $(key).addEventListener('input', () => changed(true)));
  $('budget').addEventListener('input', () => changed(false));
  $('result').addEventListener('policy-person-selected', event => {
    const picker = $('node');
    if (picker.value === event.detail || !Array.from(picker.options).some(option => option.value === event.detail)) return;
    picker.value = event.detail;
    picker.dispatchEvent(new Event('change'));
  });
  $('jump-plan').addEventListener('click', () => jumpTo($('sample')));
  $('jump-scores').addEventListener('click', () => jumpTo($('result').querySelector('.pv-comparison')));
  $('change-budget').addEventListener('click', () => {
    const page = document.getElementById('policy-page');
    const scroller = page.scrollHeight > page.clientHeight ? page : window;
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    document.getElementById('id-heading').focus({preventScroll:true});
    scroller.scrollTo({top:0, behavior});
  });
  $('reset').addEventListener('click', () => { setEnvironment(defaults); changed(true); });
  $('form').addEventListener('submit', event => {
    event.preventDefault();
    if (running || !$('form').reportValidity()) return;
    clearTimeout(timer);
    run();
  });
})();
