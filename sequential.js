/* Independent of the research-run state and API-key workflow. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const storageKey = 'autocfm-sequential-fc-pending';
  let totalSteps = 6;
  let state = {session: null, round: 0, node: '0', busy: false, pending: null, error: ''};
  let evaluation = null, evaluationError = false, loadingEvaluation = false;
  const number = value => Number(value).toFixed(6);
  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function savePending(pending) {
    state = {...state, pending};
    try {
      if (pending && !pending.body.dataset) sessionStorage.setItem(storageKey, JSON.stringify(pending));
      else sessionStorage.removeItem(storageKey);
    } catch { /* Recovery also uses the server's durable current session. */ }
  }
  async function api(path, body) {
    return window.AutoCFMAPI.request(path, body);
  }

  const absoluteStep = round => (state.session?.episode_start || 0) + round;
  const objectName = () => '个体';
  function currentRound() { return state.session?.rounds[state.round - 1]; }
  function showMessage() {
    $('seq-message').textContent = state.error || (state.busy ? '正在运行本轮模拟，请稍候…' : '');
    $('seq-message').className = state.error ? 'seq-error' : '';
    $('seq-retry').hidden = !state.error || !state.pending;
    $('seq-retry').disabled = state.busy;
  }
  function renderControls() {
    const session = state.session;
    totalSteps = session?.total_steps ?? 6;
    $('seq-advance').disabled = state.busy || !session || session.total_completed_steps >= totalSteps || !!state.pending;
    $('seq-advance').hidden = !session || session.total_completed_steps >= totalSteps;
    $('seq-round-budget-control').hidden = !session || session.total_completed_steps >= totalSteps;
    $('seq-round-budget').disabled = state.busy || !!state.pending;
    $('seq-round-budget-label').textContent = `第 ${(session?.total_completed_steps ?? 0) + 1} 轮最多干预多少名个体`;
    $('seq-reset').disabled = state.busy || !session;
    $('seq-reset').hidden = !session;
    if (session) $('seq-advance').setAttribute('aria-label', `推进第 ${session.total_completed_steps + 1} 轮`);
    $('seq-advance').textContent = session ? `运行第 ${session.total_completed_steps + 1} 轮` : '运行下一轮';
    $('seq-progress').textContent = !session ? '尚未开始' :
      `已完成 ${session.total_completed_steps} / ${totalSteps} 轮${session.phase === 'complete' ? ' · 已结束，可回看' : ''}`;
    $('seq-event-key').textContent = session ? '每个蓝点代表本轮接受干预的一名个体。点选已完成轮次，回看分配与得分。' : '开启新的模拟周期后，模型逐轮选择接受干预的个体，再根据模拟反馈继续决策。';
    renderDgp();
    renderTimeline();
    if (session) $('seq-model-info').textContent = `实际加载：${session.model.path} · ${session.model.device}\nSHA256：${session.model.sha256}\n配置：${JSON.stringify(session.model.model_config)}。候选集 seed=${session.config.seed}，${session.catalog_size} 个候选方案；${session.config.dynamics} 疲劳系数 ${session.config.fatigue_cost}，节点可连续选择。得分单位：${session.config.outcome_unit}。`;
    showMessage();
  }
  function renderDgp() {
    for (const input of $('seq-dgp-form').querySelectorAll('input, button, select')) input.disabled = state.busy;
    if (window.SequentialWorld) window.SequentialWorld.update(state.session, state.round);
  }

  function renderTimeline() {
    const timeline = $('seq-timeline');
    timeline.replaceChildren();
    const last = state.session?.completed_rounds ?? 0;
    for (let round = 0; round <= totalSteps; round++) {
      const label = round ? `第 ${absoluteStep(round)} 轮` : '起点';
      const button = element('button');
      button.id = `seq-round-${round}`;
      button.type = 'button';
      const record = state.session?.rounds[round - 1];
      const allocation = record?.execution.executed_node_ids;
      const unit = '个';
      const status = round === 0 ? '模拟起点' : round <= last ? '已完成' : round === last + 1 ? '待运行' : '未开始';
      button.disabled = state.busy || round > last;
      button.setAttribute('data-status', status);
      button.setAttribute('aria-label', allocation ? `${label}，已分配 ${allocation.length} ${unit}${objectName()}` : `${label}，${status}`);
      button.setAttribute('aria-current', round === state.round ? 'step' : 'false');
      const events = element('span', undefined, 'seq-event-field');
      events.setAttribute('aria-hidden', 'true');
      events.append(...(allocation || []).map(() => element('i', undefined, 'seq-event-dot')));
      button.append(events, element('span', label, 'seq-round-label'),
        element('span', allocation ? `${allocation.length} ${unit}` : round ? status : '初始', 'seq-round-count'));
      button.onkeydown = event => {
        const target = {ArrowLeft: round - 1, ArrowRight: round + 1, Home: 0, End: last}[event.key];
        if (target === undefined) return;
        event.preventDefault();
        $(`seq-round-${Math.max(0, Math.min(last, target))}`).focus();
      };
      button.onclick = () => { state = {...state, round}; render(); };
      timeline.append(button);
    }
  }
  function renderRound() {
    const record = currentRound(), container = $('seq-round-details'), object = objectName();
    const round = absoluteStep(state.round);
    $('seq-round-title').textContent = record ? `第 ${round} 轮 · 分配记录` : '一次决策如何完成？';
    const phases = element('ol', undefined, 'seq-round-phases');
    const addPhase = (title, headline, detail) => {
      const phase = element('li');
      phase.append(element('span', title, 'seq-phase-label'), element('strong', headline),
        typeof detail === 'string' ? element('p', detail) : detail);
      phases.append(phase);
    };
    const count = state.session?.node_ids.length ?? 100;
    const cap = record ? record.budget : state.session?.next_budget;
    addPhase('读入信息', record && round > 1 ? `已收到 ${round - 1} 轮反馈` : `查看${object}关系`,
      record && round === 1 ? '第一轮使用场景关系与个体特征，历史反馈从这一轮开始积累。' : '模型参考个体之间的关系和已经收到的反馈。');
    const executed = record?.execution.executed_node_ids;
    let allocationDetail = `模型从候选方案中选择一组${object}。`;
    if (executed?.length) {
      const list = element('div', undefined, 'seq-allocation-list');
      list.setAttribute('role', 'group');
      list.setAttribute('aria-label', `已分配的${object}`);
      for (const id of executed) {
        const button = element('button', id);
        button.id = `seq-allocated-${id}`;
        button.type = 'button';
        button.setAttribute('aria-label', `查看${object} ${id} 的模拟结果`);
        button.setAttribute('aria-pressed', String(state.node === id));
        button.onclick = () => { state = {...state, node: id}; render(); };
        list.append(button);
      }
      allocationDetail = list;
    } else if (record) allocationDetail = '本轮模拟未分配名额。';
    addPhase('选择干预个体', executed ? (cap == null ? `${executed.length} 名个体` : `${executed.length} / ${cap} 个名额`) :
      (cap == null ? '干预人数不设上限' : `每轮最多 ${cap} 名个体`), allocationDetail);
    addPhase('收到反馈', record ? `本轮全网平均得分 ${number(record.outcome_mean)}` : '查看模拟结果',
      record ? `累计收益 ${number(record.cumulative_reward)}` : `模拟环境为全部 ${count} 名个体返回结果。`);
    container.replaceChildren(phases, element('p', record && round === totalSteps ?
      '本次模拟已结束。可点击时间轴回看每次分配。' :
      '本轮得分会作为下一轮决策的参考。', 'seq-feedback-link'));
    if (record) {
      if (executed.includes(state.node)) {
        const neighbors = state.session.neighbors[Number(state.node)];
        const related = neighbors.filter(id => executed.includes(id)).length;
        const relationship = neighbors.length ? `关联${object}中有 ${related} / ${neighbors.length} 获得名额。` : `此${object}在模拟中没有关联${object}。`;
        container.append(element('p', `${object} ${state.node} 本轮模拟结果 ${number(record.feedback.outcomes[state.node])}。${relationship}`, 'seq-allocation-focus'));
      }
      const details = element('details', undefined, 'seq-round-record');
      details.append(element('summary', '查看推荐与得分明细'),
        element('p', `推荐${object}编号 ${record.selected_node_ids.join('、') || '无'}`),
        element('p', `本轮收益 = 全网平均得分 ${number(record.outcome_mean)} − 疲劳扣分 ${number(record.fatigue_penalty)}。`));
      container.append(details);
    }
  }
  function svgNode(tag, attributes) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  }
  const styles = {
    PFN: ['PFN', '#1d5fbf', ''],
    Random: ['Random', '#67727a', '3 5'],
    'Dyna-Q': ['Dyna-Q', '#c57712', '8 4'],
    'Q-learning': ['Q-learning', '#b14444', '2 4'],
    'PPO (From Scratch)': ['PPO', '#26733d', '10 4 2 4'],
  };
  function renderRegret() {
    const note = $('seq-regret-note'), target = $('seq-regret-plot');
    const round = absoluteStep(state.round);
    target.replaceChildren();
    if (!round || !evaluation || evaluation.completed_rounds < round) {
      note.textContent = evaluationError ? '方案差距对照暂未返回，可重试模拟对照。' :
        loadingEvaluation ? '正在比较方案差距…' : '运行一轮后比较方案差距，越小越好。';
      return;
    }
    if (state.session.config.fatigue_cost !== 0) {
      note.textContent = '此图适用于零疲劳实验；非零疲劳需另用完整回合最优策略作参照。';
      return;
    }
    const series = evaluation.series.filter(item => item.status === 'complete' && styles[item.method]);
    if (!series.length) {
      note.textContent = '当前暂无已完成的策略对照，可重试模拟对照。';
      return;
    }
    note.textContent = '每轮选择与候选最佳方案的平均差距，越小越好；比较时排除随机波动。';
    // Index is the global interaction count, not the six-step episode position.
    // R_0 / 0 is undefined: start each curve at the first observed decision.
    const curves = series.map(item => ({method: item.method,
      points: item.points.slice(1, round + 1).map((point, index) =>
        ({step: index + 1, value: point.cumulative_gap / (index + 1)}))}));
    const maximum = Math.max(0, ...curves.flatMap(item => item.points.map(point => point.value)));
    const ceiling = maximum > 0 ? maximum * 1.1 : 1;
    const chartWidth = Math.max(260, Math.round(target.getBoundingClientRect().width));
    const x = step => 56 + step * (chartWidth - 76) / totalSteps;
    const y = value => 110 - value / ceiling * 94;
    const svg = svgNode('svg', {viewBox: `0 0 ${chartWidth} 144`, role: 'img',
      'aria-label': `截至第 ${round} 步的平均伪遗憾 R_T/T，越低越好，单位为模拟得分`});
    for (const value of [0, ceiling / 2, ceiling]) {
      svg.append(svgNode('line', {x1: x(0), x2: x(totalSteps), y1: y(value), y2: y(value), class: 'seq-chart-axis'}));
      const label = svgNode('text', {x: 48, y: y(value) + 4, 'text-anchor': 'end'});
      label.textContent = value ? value.toPrecision(2) : '0';
      svg.append(label);
    }
    for (let index = 0; index <= totalSteps; index++) {
      const step = index;
      const label = svgNode('text', {x: x(step), y: 134, 'text-anchor': 'middle'});
      label.textContent = String(step);
      svg.append(label);
    }
    const legend = element('ul', undefined, 'seq-chart-legend');
    for (const item of curves) {
      const [label, stroke, dash] = styles[item.method];
      const lineStyle = {stroke, 'stroke-width': 2, 'stroke-dasharray': dash};
      svg.append(svgNode('polyline', {...lineStyle, fill: 'none',
        points: item.points.map(point => `${x(point.step)},${y(point.value)}`).join(' ')}));
      const last = item.points.at(-1);
      svg.append(svgNode('circle', {cx: x(last.step), cy: y(last.value), r: 2.5, fill: stroke}));
      const swatch = svgNode('svg', {viewBox: '0 0 28 8', 'aria-hidden': 'true'});
      swatch.append(svgNode('line', {...lineStyle, x1: 0, x2: 28, y1: 4, y2: 4}));
      const entry = element('li');
      entry.append(swatch, element('span', `${label} ${number(last.value)}`));
      legend.append(entry);
    }
    target.append(svg, legend);
  }
  function renderEvaluation() {
    renderRegret();
    const note = $('seq-evaluation-note'), target = $('seq-evaluation-plot');
    const round = absoluteStep(state.round);
    $('seq-baseline-charts').hidden = !round;
    $('seq-baseline-intro').textContent = round ? `查看各策略截至第 ${round} 轮的模拟表现。` :
      '完成第一轮后，这里会显示各策略在同一模拟场景中的表现。';
    target.replaceChildren();
    $('seq-retry-evaluation').hidden = !evaluationError &&
      !evaluation?.series.some(item => item.status === 'failed');
    $('seq-retry-evaluation').disabled = loadingEvaluation;
    if (!round || !evaluation || evaluation.completed_rounds < round) {
      note.textContent = evaluationError ? '本次对照暂未返回。已完成的 PFN 轮次仍可回看和继续。' :
        loadingEvaluation ? '正在计算当前模拟的策略对照…' : '推进一步后对比 PFN、Random、Dyna-Q、Q-learning 和 PPO。';
      return;
    }
    note.textContent = '累计收益是各轮全网平均得分之和。';
    const series = evaluation.series.filter(item => item.status === 'complete' && styles[item.method]);
    const values = series.flatMap(item => item.points.slice(0, round + 1)
      .map(point => point.cumulative_reward));
    const min = Math.min(0, ...values), max = Math.max(0, ...values);
    const padding = (max - min || 1) * 0.1;
    const floor = min < 0 ? min - padding : 0;
    const ceiling = max > 0 ? max + padding : (min < 0 ? 0 : 1);
    const chartWidth = Math.max(260, Math.round(target.getBoundingClientRect().width));
    const x = index => 56 + index * (chartWidth - 76) / totalSteps;
    const y = value => 156 - (value - floor) / (ceiling - floor) * 132;
    const svg = svgNode('svg', {viewBox: `0 0 ${chartWidth} 190`, role: 'img',
      'aria-label': `截至第 ${round} 轮的累计收益，单位为分`});
    for (const value of [floor, (floor + ceiling) / 2, ceiling]) {
      svg.append(svgNode('line', {x1: x(0), x2: x(totalSteps), y1: y(value), y2: y(value), class: 'seq-chart-axis'}));
      const label = svgNode('text', {x: 48, y: y(value) + 5, 'text-anchor': 'end'});
      label.textContent = value ? value.toPrecision(2) : '0';
      svg.append(label);
    }
    for (let index = 0; index <= totalSteps; index++) {
      const step = index;
      const label = svgNode('text', {x: x(step), y: 178, 'text-anchor': 'middle'});
      label.textContent = String(step);
      svg.append(label);
    }
    const legend = element('ul', undefined, 'seq-chart-legend');
    for (const item of series) {
      const [label, stroke, dash] = styles[item.method];
      const points = item.points.slice(0, round + 1);
      const lineStyle = {stroke, 'stroke-width': 2, 'stroke-dasharray': dash};
      svg.append(svgNode('polyline', {...lineStyle, fill: 'none',
        points: points.map((point, index) => `${x(index)},${y(point.cumulative_reward)}`).join(' ')}));
      const swatch = svgNode('svg', {viewBox: '0 0 28 8', 'aria-hidden': 'true'});
      swatch.append(svgNode('line', {...lineStyle, x1: 0, x2: 28, y1: 4, y2: 4}));
      const entry = element('li');
      entry.append(swatch, element('span', `${label} ${number(points.at(-1).cumulative_reward)}`));
      legend.append(entry);
    }
    const interval = evaluation.series.find(item => item.method === 'PPO (From Scratch)')?.protocol?.update_interval ?? 120;
    const protocolCopy = element('p', `单次冷启动模拟，各方法使用相同初始条件和噪声序列。PFN 使用预训练权重；Dyna-Q、Q-learning 和 PPO 从零开始。PPO 与 PFN 共享网络结构和动作打分公式，两个动作输出层从零初始化，首次更新前对合法动作均匀采样。PPO 每 ${interval} 步更新，本例 ${totalSteps} 步内参数更新 0 次；Q-learning 与 Dyna-Q 的曲线可能重合。`, 'seq-note');
    const protocol = element('details', undefined, 'seq-baseline-protocol');
    protocol.id = 'seq-baseline-protocol';
    protocol.append(element('summary', '查看基线训练与比较口径'), protocolCopy);
    target.append(element('p', '横轴为模拟轮次，纵轴为累计收益。', 'seq-note'),
      svg, legend, protocol);
    for (const item of evaluation.series.filter(item => item.status === 'failed' && styles[item.method])) {
      target.append(element('p', `${styles[item.method][0]} 本次未完成，可重试。`));
    }
  }
  async function loadEvaluation() {
    const session = state.session;
    if (!session?.completed_rounds || loadingEvaluation) return;
    loadingEvaluation = true;
    evaluationError = false;
    renderEvaluation();
    try {
      const response = await api('/api/sequential/evaluation?id=' + encodeURIComponent(session.demo_id));
      if (state.session === session) evaluation = response.evaluation;
    } catch {
      if (state.session === session) evaluationError = true;
    } finally {
      if (state.session === session) {
        loadingEvaluation = false;
        renderEvaluation();
      }
    }
  }
  function adoptSession(session) {
    if (state.session?.demo_id !== session?.demo_id) {
      evaluation = null;
      evaluationError = false;
      loadingEvaluation = false;
    }
    loadingEvaluation = false;
    state = {...state, session, round: Math.min(state.round, session?.completed_rounds || 0),
      node: session?.node_ids.includes(state.node) ? state.node : '0'};
  }
  function render() {
    const focus = document.activeElement?.id;
    renderControls(); renderRound(); renderEvaluation();
    if (focus?.startsWith('seq-')) $(focus)?.focus({preventScroll: true});
  }
  async function execute(operation) {
    if (state.busy) return;
    const focused = document.activeElement?.id;
    state = {...state, busy: true, error: ''};
    savePending(operation); renderControls();
    try {
      const response = await api(`/api/sequential/${operation.action}`, operation.body);
      if (response.session) {
        adoptSession(response.session);
        state = {...state, round: response.session.completed_rounds};
        loadEvaluation();
      }
      savePending(null);
    } catch (error) {
      if (error.code === 'INVALID_SIMULATION_INPUT') {
        savePending(null);
        state = {...state, error: error.message};
        return;
      }
      state = {...state, error: `${error.message}。可重试同一请求；已提交的执行和奖励不会重复累计。`};
      try {
        const response = await api('/api/sequential');
        if (response.session?.demo_id === operation.body.id) {
          adoptSession(response.session);
          loadEvaluation();
        }
      } catch { /* Keep the last known snapshot and the retry token. */ }
    } finally {
      state = {...state, busy: false};
      render();
      if (!state.error && focused && $(focused)?.hidden && document.activeElement === document.body) {
        $(state.session?.phase === 'complete' ? `seq-round-${state.round}` : 'seq-advance').focus({preventScroll: true});
      }
    }
  }
  const begin = (parameters = {}) => execute({action: 'start',
    body: {id: crypto.randomUUID().replaceAll('-', ''), ...parameters}});
  $('seq-dgp-form').onsubmit = event => {
    event.preventDefault();
    if (state.busy) return;
    if (!$('seq-dgp-form').checkValidity()) {
      $('seq-dgp-form').querySelectorAll('details').forEach(details => { if (details.querySelector(':invalid')) details.open = true; });
      $('seq-dgp-form').reportValidity(); return;
    }
    const custom = window.SequentialWorld.parameters();
    return begin({custom, ...(state.session ? {source_from: state.session.demo_id} : {})});
  };
  $('seq-retry-evaluation').onclick = loadEvaluation;
  $('seq-reset').onclick = () => begin({reset_from: state.session.demo_id});
  $('seq-advance').onclick = () => {
    if (!$('seq-round-budget').reportValidity()) return;
    return execute({action: 'advance', body: {id: state.session.demo_id,
      round: state.session.total_completed_steps + 1, budget: window.SequentialWorld.budget()}});
  };
  $('seq-retry').onclick = () => execute(state.pending);
  function initialize() {
    // A newly opened page waits for Start; saved server sessions are not auto-adopted.
    savePending(null);
    render();
  }
  const chartResize = new ResizeObserver(() => { if (evaluation) renderEvaluation(); });
  chartResize.observe($('seq-evaluation-plot'));
  chartResize.observe($('seq-regret-plot'));
  window.SequentialWorld?.install();
  initialize();
})();
