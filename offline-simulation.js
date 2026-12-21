/* Independent environment, sample and results for Offline synthetic Policy. */
(() => {
  'use strict';
  const root = document.getElementById('policy-synthetic');
  if (!root) return;
  const $ = id => document.getElementById('os-' + id);
  const fields = ['baseline', 'direct', 'spillover', 'interaction', 'nonlinear', 'noise', 'seed'];
  let initialized = false, busy = false, defaults, experiment = null;
  const environment = () => Object.fromEntries(fields.map(key => [key, Number($(key).value)]));
  const sameEnvironment = (a, b) => !!a && !!b && fields.every(key => a[key] === b[key]);
  const validEnvironment = () => fields.every(key => $(key).value.trim() !== '' && $(key).checkValidity());
  const preview = window.SimulationPreview.create('os-', '/api/offline-simulation/preview',
    () => validEnvironment() ? {environment: environment()} : null);

  function status(id, message, error = false) {
    $(id).textContent = message;
    $(id).classList.toggle('os-error', error);
  }
  function setEnvironment(value) { fields.forEach(key => { $(key).value = value[key]; }); }
  function refreshResult() {
    const matchesEnvironment = validEnvironment() && experiment && sameEnvironment(environment(), experiment.environment);
    const matches = matchesEnvironment
      && $('budget').checkValidity() && Number($('budget').value) === experiment.budget;
    $('result').hidden = !matches;
    $('sample').hidden = !matches;
    $('run').textContent = busy ? '正在计算…' : matchesEnvironment
      ? '按当前预算生成方案 →' : '生成数据并运行 →';
  }
  function showExperiment(value) {
    experiment = value;
    $('result').innerHTML = window.PolicyView.result(value.policy, {compact: true, simulation: true});
    window.PolicyView.mount($('result'));
    const sample = value.sample;
    $('sample').innerHTML = `<span><b>${sample.node_count}</b> 名个体</span><span><b>${sample.rounds}</b> 轮独立随机干预</span><span><b>${sample.observed_count}</b> 个观测结果</span>`;
    refreshResult();
  }
  function changed(isEnvironment) {
    refreshResult();
    status('run-status', experiment ? isEnvironment ? '环境已修改，运行后更新数据和方案。' : '预算已修改，运行后更新方案。' : '');
    if (isEnvironment) preview();
  }
  async function initialize() {
    if (initialized) return;
    initialized = true;
    status('run-status', '正在载入环境…');
    try {
      const data = await window.AutoCFMAPI.request('/api/offline-simulation');
      defaults = data.defaults;
      setEnvironment(data.experiment?.environment || defaults);
      if (data.experiment) { $('budget').value = data.experiment.budget; showExperiment(data.experiment); }
      $('settings').disabled = false;
      status('run-status', data.experiment ? '已恢复上次实验。' : '');
      await preview({immediate: true});
    } catch (error) {
      initialized = false;
      status('run-status', error.message, true);
    }
  }
  document.addEventListener('offline-simulation-open', initialize);
  fields.forEach(key => $(key).addEventListener('input', () => changed(true)));
  $('budget').addEventListener('input', () => changed(false));
  $('reset').addEventListener('click', () => { setEnvironment(defaults); changed(true); });
  $('form').addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !$('form').reportValidity()) return;
    const config = environment(), budget = Number($('budget').value);
    busy = true; $('settings').disabled = true;
    refreshResult();
    status('run-status', experiment && sameEnvironment(config, experiment.environment)
      ? '正在按当前预算计算分配与收益…' : '正在生成样本、估计响应并计算分配…');
    try {
      const data = await window.AutoCFMAPI.request('/api/offline-simulation/run', {environment: config, budget});
      showExperiment(data.experiment);
      const incomplete = data.experiment.policy.comparison.rows.some(row => row.status !== 'complete');
      status('run-status', incomplete ? '方案已生成，部分对照方法未完成，可重新运行。' : '方案与收益评价已完成。');
    } catch (error) {
      status('run-status', error.message, true);
    } finally {
      busy = false; $('settings').disabled = false; refreshResult();
    }
  });
})();
