/* Presentation only: switching modes never starts, resets or copies a model run. */
(() => {
  'use strict';
  const root = document.getElementById('policy-workspace');
  if (!root) return;
  const modes = ['offline', 'sequential'];
  const tabs = modes.map(mode => document.getElementById('policy-tab-' + mode));
  const controls = document.getElementById('policy-controls');
  const mechanism = document.getElementById('policy-simulation-mechanism');
  const onlineMechanism = document.getElementById('online-mechanism');

  const exampleSwitch = document.getElementById('policy-example-spillover');
  const examplePlans = document.getElementById('policy-example-plans');
  const exampleResult = document.getElementById('policy-example-result');
  const exampleRule = document.getElementById('policy-example-rule');
  // A–B–C, one treatment. Each node gains 2 × its treated-neighbor fraction
  // when the switch is on. The example uses no noise or interaction term.
  const exampleNodes = [
    {name: 'A', direct: 4, neighbors: ['B']},
    {name: 'B', direct: 3, neighbors: ['A', 'C']},
    {name: 'C', direct: 2, neighbors: ['B']},
  ];
  function renderExample() {
    const spillover = exampleSwitch.checked ? 2 : 0;
    const plans = ['A', 'B'].map(treated => {
      const scores = exampleNodes.map(node => (node.name === treated ? node.direct : 0)
        + (node.neighbors.includes(treated) ? spillover / node.neighbors.length : 0));
      const mean = scores.reduce((sum, score) => sum + score, 0) / scores.length;
      return {treated, scores, mean};
    });
    const best = plans[0].mean > plans[1].mean ? 'A' : 'B';
    exampleRule.textContent = spillover
      ? `邻居贡献 = ${spillover} × 接受干预的邻居占比。例如，B 的两位邻居中有一位接受干预，B 就增加 1。`
      : '邻居影响已关闭：收益只来自自身接受干预。';
    examplePlans.innerHTML = plans.map(({treated, scores, mean}, planIndex) => `
      <article class="policy-example-plan" data-example-plan="${treated}" data-leading="${treated === best}">
        <div class="policy-example-plan-head">
          <h4>方案${planIndex === 0 ? '一' : '二'}：干预 ${treated}</h4>
          <span class="policy-example-verdict">${treated === best ? '平均收益更高' : ''}</span>
        </div>
        <p class="policy-example-graph-label">分配后的个体收益</p>
        <ol class="policy-example-graph" aria-label="干预 ${treated} 后，各个体的收益及来源">
          ${exampleNodes.map((node, index) => {
            const active = node.name === treated;
            const source = active ? '来自自身干预' : scores[index] ? '来自邻居干预' : '无收益变化';
            return `<li aria-label="${node.name}，${active ? '接受干预' : '未接受干预'}，收益 ${scores[index]}，${source}">
              <span class="policy-example-dot${active ? ' policy-example-treated' : ''}">${node.name}</span>
              <span class="policy-example-node-score">收益 <b>${scores[index]}</b></span>
              <span class="policy-example-source${!active && scores[index] ? ' policy-example-spillover-source' : ''}">${source}</span>
            </li>`;
          }).join('')}
        </ol>
        <div class="policy-example-calculation">
          <div class="policy-example-formula"><span>3 位个体的收益取平均</span><span>(${scores.join(' + ')}) ÷ ${scores.length} ≈</span></div>
          <div class="policy-example-mean"><span>全网平均收益</span><strong>${mean.toFixed(2)}</strong></div>
        </div>
      </article>`).join('');
    exampleResult.textContent = spillover
      ? '算上邻居的收益，给 B 更好：B 的两位邻居也获益，改变了两种方案的排序。'
      : '只有自身收益时，给 A 更好：4 ÷ 3 > 3 ÷ 3。';
  }
  exampleSwitch.addEventListener('change', renderExample);
  renderExample();

  const page = document.getElementById('policy-page');
  const offline = document.getElementById('policy-panel-offline');
  const real = document.getElementById('policy-real');

  function selectData(view, reveal = false) {
    const openingSimulation = view === 'synthetic' && !real.hidden;
    if (view === 'real' && location.hash === '#policy-synthetic') {
      const url = new URL(location.href);
      url.hash = 'policy-workspace';
      history.replaceState(history.state, '', url);
    }
    for (const name of ['real', 'synthetic']) {
      document.getElementById('policy-' + name).hidden = name !== view;
      document.getElementById('policy-' + name + '-button').setAttribute('aria-pressed', String(name === view));
    }
    if (view === 'synthetic') {
      document.dispatchEvent(new CustomEvent('offline-simulation-open'));
      if (reveal && openingSimulation && offline.querySelector('.os-explore').getBoundingClientRect().bottom > window.innerHeight) {
        offline.querySelector('.policy-source').scrollIntoView({block:'start'});
      }
    }
  }
  for (const name of ['real', 'synthetic']) {
    document.getElementById('policy-' + name + '-button').addEventListener('click', () => selectData(name, true));
  }
  function select(mode, {persist = true, focus = false} = {}) {
    if (!modes.includes(mode)) mode = 'offline';
    onlineMechanism.hidden = mode !== 'sequential';
    modes.forEach((name, index) => {
      const active = name === mode;
      tabs[index].setAttribute('aria-selected', String(active));
      tabs[index].tabIndex = active ? 0 : -1;
      document.getElementById('policy-panel-' + name).hidden = !active;
      if (active && focus) tabs[index].focus();
    });
    if (mode === 'sequential') document.dispatchEvent(new CustomEvent('online-simulation-open'));
    if (persist) {
      const url = new URL(location.href);
      url.searchParams.set('policy', mode);
      if (['#policy-sequential', '#policy-controls', '#policy-result', '#policy-synthetic', '#' + mechanism.id].includes(url.hash)) url.hash = 'policy-workspace';
      history.replaceState(history.state, '', url);
    }
  }
  function fromLocation() {
    const anchor = location.hash.slice(1);
    if (anchor === mechanism.id || anchor === 'policy-synthetic') {
      select('offline', {persist: false});
      selectData('synthetic');
      if (anchor === mechanism.id) mechanism.open = true;
      document.getElementById(anchor).scrollIntoView({block: 'start'});
      return;
    }
    if (['policy-controls', 'policy-result'].includes(anchor)) selectData('real');
    select(anchor === 'policy-sequential' ? 'sequential' :
      ['policy-controls', 'policy-result'].includes(anchor) ? 'offline' :
      new URL(location.href).searchParams.get('policy'), {persist: false});
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(modes[index]));
    tab.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? modes.length - 1 : (index + 1) % modes.length;
      select(modes[next], {focus: true});
    });
  });
  // Reveal the mode before the existing site navigation scrolls to its anchor.
  document.addEventListener('click', event => {
    const link = event.target.closest('a[data-site-anchor]');
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = link.dataset.siteAnchor;
    if (anchor === 'policy-sequential') select('sequential');
    if (['policy-controls', 'policy-result'].includes(anchor)) { select('offline'); selectData('real'); }
  }, true);
  function availability() {
    if(window.renderPolicyReadiness)window.renderPolicyReadiness(window.AutoCFMProject?.run||(typeof current==='undefined'?null:current));
    // A newly completed estimate should be visible even after trying the simulator.
    if (page.hidden && !controls.hidden && real.hidden) selectData('real');
  }
  new MutationObserver(availability).observe(controls, {attributes: true, attributeFilter: ['hidden']});
  window.addEventListener('popstate', fromLocation);
  document.addEventListener('workbench-pagechange',event=>{
    if (event.detail.page !== 'policy' || location.hash || !window.EstimationExample?.active?.estimate) return;
    select('offline');
    selectData('real');
    controls.scrollIntoView({block:'nearest'});
  });
  window.addEventListener('hashchange', fromLocation);
  // Wait for the simulation preview listeners in the deferred scripts.
  document.addEventListener('DOMContentLoaded', fromLocation, {once: true});
  availability();
})();
