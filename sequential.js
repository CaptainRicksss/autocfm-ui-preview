/* Independent of the research-run state and API-key workflow. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const storageKey = 'autocfm-sequential-fc-pending';
  let totalSteps = 6;
  const form = $('seq-dgp-form');
  const world = window.SequentialWorld;
  let updateTimer, updating = false, revision = 0;
  let updateStatus = 'ready', needsSync = false, legacySource = null;
  let state = {session: null, round: 0, node: null, busy: false, pending: null, error: ''};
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
  function showProgress() {
    const session = state.session;
    const complete = session?.total_completed_steps ?? 0;
    $('seq-progress').textContent = state.busy
      ? (state.pending?.action === 'advance' ? `运行中 ${complete + 1} / ${totalSteps} 轮` : '启动中…')
      : !session ? '尚未开始' : `已完成 ${complete} / ${totalSteps} 轮`;
    $('seq-message').textContent = state.error;
    $('seq-message').className = state.error ? 'seq-error' : '';
    $('seq-retry').hidden = !state.error || !state.pending;
    $('seq-retry').disabled = state.busy;
  }
  function syncActions() {
    const session = state.session;
    const blocked = state.busy || !!state.pending || updateStatus !== 'ready';
    $('seq-advance').disabled = blocked || !session || session.total_completed_steps >= totalSteps;
    $('seq-reset').disabled = blocked || !session;
    $('seq-retry-evaluation').disabled = blocked || loadingEvaluation;
  }
  // A pending request changes only the controls. Keep the last complete
  // timeline, network and comparison visible until the next snapshot is ready.
  function syncRequestState() {
    const locked = state.busy || !!state.pending;
    syncActions();
    showProgress();
    $('seq-timeline').inert = state.busy;
    $('seq-round-budget').readOnly = locked;
    form.inert = locked;
    $('online-quick-start').disabled = locked;
    $('online-quick-start').textContent = state.busy ? '正在启动仿真实验…' : '开始仿真实验 →';
    $('seq-dgp-generate').disabled = locked;
  }
  function renderControls(retuned) {
    const session = state.session;
    totalSteps = session?.total_steps ?? 6;
    syncRequestState();
    $('online-quick-start-bar').hidden = !!session;
    $('seq-advance').hidden = !session || session.total_completed_steps >= totalSteps;
    $('seq-round-budget-control').hidden = !session || session.total_completed_steps >= totalSteps;
    $('seq-round-budget-label').textContent = `第 ${(session?.total_completed_steps ?? 0) + 1} 轮`;
    $('seq-reset').hidden = !session;
    if (session) $('seq-advance').setAttribute('aria-label', `推进第 ${session.total_completed_steps + 1} 轮`);
    $('seq-advance').textContent = session ? `运行第 ${session.total_completed_steps + 1} 轮` : '运行下一轮';
    world.update(session, state.round, retuned);
    renderTimeline();
    if (session) $('seq-model-info').textContent = session.supports_recompute
      ? `本地预览使用模拟候选方案。网络包含 ${session.node_ids.length} 名个体，随机种子为 ${session.config.seed}，得分单位为${session.config.outcome_unit}。`
      : `实际加载：${session.model.path} · ${session.model.device}\nSHA256：${session.model.sha256}\n配置：${JSON.stringify(session.model.model_config)}。候选集 seed=${session.config.seed}，${session.catalog_size} 个候选方案；${session.config.dynamics} 疲劳系数 ${session.config.fatigue_cost}，节点可连续选择。得分单位：${session.config.outcome_unit}。`;
  }
  function renderTimeline() {
    const timeline = $('seq-timeline');
    timeline.replaceChildren();
    timeline.closest('.online-timeline-row').hidden = !state.session;
    $('seq-event-key').hidden = !state.session;
    if (!state.session) return;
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
      button.disabled = round > last;
      button.setAttribute('data-status', status);
      if (record) {
        const cap = record.budget == null ? '不设上限' : `上限 ${record.budget} 人`;
        button.title = `${label}，${cap}，实际干预 ${allocation.length} 人`;
      }
      button.setAttribute('aria-label', button.title || `${label}，${status}`);
      button.setAttribute('aria-current', round === state.round ? 'step' : 'false');
      const events = element('span', undefined, 'seq-event-field');
      events.setAttribute('aria-hidden', 'true');
      events.append(...(allocation || []).map(() => element('i', undefined, 'seq-event-dot')));
      button.append(events, element('span', label.replaceAll(' ', ''), 'seq-round-label'),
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
    const focused = executed?.includes(state.node) ? state.node : executed?.[0];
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
        button.setAttribute('aria-pressed', String(focused === id));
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
      if (focused != null) {
        const neighbors = state.session.neighbors[state.session.node_ids.indexOf(focused)];
        const related = neighbors.filter(id => executed.includes(id)).length;
        const relationship = neighbors.length ? `关联${object}中有 ${related} / ${neighbors.length} 获得名额。` : `此${object}在模拟中没有关联${object}。`;
        container.append(element('p', `${object} ${focused} 本轮模拟结果 ${number(record.feedback.outcomes[focused])}。${relationship}`, 'seq-allocation-focus'));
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
    PFN: ['PFN', '#4f46e5', ''],
    'Dyna-Q': ['Dyna-Q', '#b96900', '8 4'],
    'Q-learning': ['Q-learning', '#bd4049', '2 4'],
    'PPO (From Scratch)': ['PPO', '#047857', '10 4 2 4'],
    Random: ['Random', '#64748b', '3 5']
  };
  function lineStyle(method) {
    const [, stroke, dash] = styles[method];
    return {stroke, 'stroke-width': 2, 'stroke-dasharray': dash};
  }
  // Both plots use the same round axis, even when browsing earlier decisions.
  function drawPlot(id, title, curves, round, waiting) {
    const target = $(id);
    const width = target.clientWidth, height = target.clientHeight;
    if (!width || !height) return;
    const compact = width < 210;
    const left = compact ? 36 : 48;
    const x = step => left + step * (width - left - 10) / totalSteps;
    const values = curves.flatMap(curve => curve.points.map(point => point.value));
    const min = Math.min(0, ...values), max = Math.max(0, ...values);
    const padding = (max - min || 1) * 0.1;
    const floor = min < 0 ? min - padding : 0;
    const ceiling = max > 0 ? max + padding : (min < 0 ? 0 : 1);
    const y = value => height - 26 - (value - floor) / (ceiling - floor) * (height - 41);
    const svg = svgNode('svg', {viewBox: `0 0 ${width} ${height}`, role: 'img',
      'aria-label': curves.length ? `截至第 ${round} 轮的${title}，单位为模拟得分` : waiting});
    function label(text, px, py, anchor) {
      const node = svgNode('text', {x:px, y:py, 'text-anchor':anchor});
      node.textContent = text;
      svg.append(node);
    }
    for (const value of [floor, (floor + ceiling) / 2, ceiling]) {
      svg.append(svgNode('line', {x1:x(0), x2:x(totalSteps), y1:y(value), y2:y(value), class:'seq-chart-axis'}));
      if (curves.length) {
        const tick = value ? String(Number(value.toPrecision(2))) : '0';
        label(tick.length > (compact ? 5 : 7) ? value.toExponential(0) : tick, left - 5, y(value) + 4, 'end');
      }
    }
    for (let index = 0; index <= totalSteps; index++) label(index, x(index), height - 6, 'middle');
    for (const {method, points} of curves) {
      const style = lineStyle(method);
      svg.append(svgNode('polyline', {...style, fill:'none',
        points:points.map(point => `${x(point.step)},${y(point.value)}`).join(' ')}));
      const last = points.at(-1);
      svg.append(svgNode('circle', {cx:x(last.step), cy:y(last.value), r:3, fill:style.stroke}));
    }
    target.replaceChildren(svg);
    if (!curves.length) target.append(element('span', waiting, 'lab-plot-empty'));
  }

  // One legend doubles as a numeric comparison, with matching method order in both plots.
  function comparisonTable(gaps, rewards, failed) {
    const table = element('table');
    table.setAttribute('aria-label','所选轮次的多策略对比');
    const headings = table.createTHead().insertRow();
    for (const title of ['策略','平均差距','累计收益']) {
      const cell = element('th',title);
      cell.scope = 'col';
      headings.append(cell);
    }
    const body = table.createTBody();
    for (const [method,[name]] of Object.entries(styles)) {
      const row = body.insertRow();
      const header = element('th');
      header.scope = 'row';
      const swatch = svgNode('svg', {viewBox:'0 0 20 8', 'aria-hidden':'true'});
      swatch.append(svgNode('line', {...lineStyle(method), x1:0, x2:20, y1:4, y2:4}));
      header.append(swatch, name);
      row.append(header);
      for (const series of [gaps,rewards]) {
        const last = series.find(curve => curve.method === method)?.points.at(-1);
        row.insertCell().textContent = last ? number(last.value) : failed.has(method) ? '未完成' : '—';
      }
    }
    $('seq-comparison-values').replaceChildren(table);
  }
  function renderEvaluation() {
    const round = absoluteStep(state.round);
    const ready = round > 0 && evaluation && evaluation.completed_rounds >= round;
    const series = ready ? evaluation.series.filter(item => item.status === 'complete' && styles[item.method]) : [];
    const failed = new Set(ready ? evaluation.series.filter(item => item.status === 'failed').map(item => item.method) : []);
    const fatigue = !!state.session?.config.fatigue_cost;
    // Average pseudo-regret starts at the first observation; R_0 / 0 is undefined.
    const gaps = fatigue ? [] : series.map(item => ({method:item.method,
      points:item.points.slice(1, round + 1).map((point,index) =>
        ({step:index + 1, value:point.cumulative_gap / (index + 1)}))}));
    const rewards = series.map(item => ({method:item.method,
      points:item.points.slice(0, round + 1).map((point,step) => ({step,value:point.cumulative_reward}))}));
    const waiting = !round ? '运行首轮后显示' : loadingEvaluation ? '正在计算…' : '暂无对照结果';
    const cap = currentRound()?.budget;
    $('seq-baseline-intro').textContent = round
      ? `截至第 ${round} 轮 · ${cap == null ? '本轮不限' : `本轮上限 ${cap} 人`}`
      : '运行后可按轮次回看';
    $('seq-regret-note').textContent = fatigue ? '非零疲劳需用完整回合最优策略作参照。' : '平均差距越小越好，已排除随机波动。';
    $('seq-evaluation-note').textContent = evaluationError ? '对照暂未返回，可重试。' : '每轮全网平均得分之和，越高越好。';
    $('seq-retry-evaluation').hidden = !evaluationError && !failed.size;
    syncActions();
    drawPlot('seq-regret-plot','平均伪遗憾 R_T/T',gaps,round,fatigue ? '不适用' : waiting);
    drawPlot('seq-evaluation-plot','累计收益',rewards,round,waiting);
    comparisonTable(gaps,rewards,failed);
    const interval = evaluation?.series.find(item => item.method === 'PPO (From Scratch)')?.protocol?.update_interval ?? 120;
    $('seq-baseline-protocol').querySelector('p').textContent = state.session?.supports_recompute
      ? '本地预览使用模拟策略，未加载或训练真实模型。各策略使用相同的逐轮干预上限和得分噪声。差距按每轮候选方案中的最高预期得分计算，单独调整得分波动不会改变预期差距。'
      : `单次冷启动模拟，各方法使用相同初始条件和噪声序列。PFN 使用预训练权重。Dyna-Q、Q-learning 和 PPO 从零开始。PPO 与 PFN 共享网络结构和动作打分公式，两个动作输出层从零初始化，首次更新前对合法动作均匀采样。PPO 每 ${interval} 步更新，本例 ${totalSteps} 步内参数更新 ${Math.floor(totalSteps/interval)} 次。Q-learning 与 Dyna-Q 的曲线可能重合。`;
  }
  async function fetchEvaluation(session) {
    const response = await api('/api/sequential/evaluation?id=' + encodeURIComponent(session.demo_id));
    return response.evaluation;
  }
  async function retryEvaluation() {
    const session = state.session;
    if (!session?.completed_rounds || loadingEvaluation) return;
    loadingEvaluation = true;
    evaluationError = false;
    syncActions();
    try {
      const result = await fetchEvaluation(session);
      if (state.session === session) evaluation = result;
    } catch {
      if (state.session === session) evaluationError = true;
    } finally {
      if (state.session === session) {
        loadingEvaluation = false;
        renderEvaluation();
      }
    }
  }
  async function acceptRun(session) {
    // Stage network and comparison data together. A failed comparison can be
    // retried independently, without submitting the completed round again.
    let result = null;
    if (session.completed_rounds) {
      try { result = await fetchEvaluation(session); }
      catch { /* Show the new round with a comparison retry action. */ }
    }
    adoptSession(session);
    evaluation = result;
    evaluationError = !!session.completed_rounds && !result;
    state.round = session.completed_rounds;
  }
  function adoptSession(session) {
    if (state.session?.demo_id !== session?.demo_id) {
      evaluation = null;
      evaluationError = false;
    }
    loadingEvaluation = false;
    state = {...state, session, round: Math.min(state.round, session?.completed_rounds || 0),
      node: session?.completed_rounds && session.node_ids.includes(state.node) ? state.node : null};
  }
  function render(retuned = false) {
    const focus = document.activeElement?.id;
    renderControls(retuned); renderRound(); renderEvaluation();
    if (focus?.startsWith('seq-')) $(focus)?.focus({preventScroll: true});
  }
  async function execute(operation) {
    if (state.busy || updateStatus !== 'ready') return;
    const focused = document.activeElement?.id;
    state = {...state, busy: true, error: ''};
    savePending(operation);
    syncRequestState();
    try {
      const response = await api(`/api/sequential/${operation.action}`, operation.body);
      if (response.session) await acceptRun(response.session);
      savePending(null);
      if (operation.action === 'start') {
        legacySource = null;
        setUpdateStatus('ready');
        requestAnimationFrame(fitExperiment);
      }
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
          await acceptRun(response.session);
        }
      } catch { /* Keep the last known snapshot and the retry token. */ }
    } finally {
      state = {...state, busy: false};
      render();
      if (!state.error && focused && !$(focused)?.getClientRects().length && document.activeElement === document.body) {
        $(state.session?.phase === 'complete' ? `seq-round-${state.round}` : 'seq-advance').focus({preventScroll: true});
      }
    }
  }
  const begin = (parameters = {}) => execute({action: 'start',
    body: {id: crypto.randomUUID().replaceAll('-', ''), ...parameters}});
  function setUpdateStatus(status, message = '') {
    updateStatus = status;
    const feedback = $('sw-draft-status');
    feedback.dataset.state = status;
    feedback.textContent = message || (state.session ? '自动更新 · 保留各轮干预上限' : '');
    $('seq-dgp-generate').hidden = !state.session || status !== 'error';
    document.querySelector('.online-live').setAttribute('aria-busy', String(status === 'updating'));
    world.settingsSummary();
    syncActions();
  }

  // Older services expose only start/advance. Keep replay private until all
  // recorded caps and the comparison series have been restored.
  async function recompute(session, custom) {
    if (session.supports_recompute) {
      return api('/api/sequential/recompute', {
        id: session.demo_id, custom, completed_rounds: session.completed_rounds
      });
    }
    const id = crypto.randomUUID().replaceAll('-', '');
    const started = await api('/api/sequential/start', {
      id, custom, source_from: legacySource ?? session.demo_id
    });
    legacySource = id;
    let result = started.session;
    for (const record of session.rounds) {
      const response = await api('/api/sequential/advance', {
        id, round: record.round, budget: record.budget
      });
      result = response.session;
    }
    return {session: result, evaluation: session.completed_rounds ? await fetchEvaluation(result) : null};
  }

  // At most one server write at a time. While it runs, edits replace the
  // queued draft; stale responses cannot overwrite controls or flash old data.
  async function updateEnvironment() {
    updateTimer = null;
    if (updating || updateStatus !== 'updating') return;
    const version = revision;
    const original = state.session;
    updating = needsSync = true;
    try {
      const result = await recompute(original, world.parameters());
      if (version !== revision) return;
      const next = result.session;
      if (next.completed_rounds !== original.completed_rounds ||
          original.rounds.some((r, i) => r.budget !== next.rounds[i]?.budget) ||
          (next.completed_rounds && result.evaluation?.completed_rounds !== next.completed_rounds)) {
        throw new Error('仿真返回的轮次或上限不一致');
      }
      adoptSession(next);
      evaluation = result.evaluation;
      evaluationError = false;
      needsSync = false;
      setUpdateStatus('ready');
      render(true);
    } catch {
      if (version === revision) setUpdateStatus('error', '更新失败，保留上次结果');
    } finally {
      updating = false;
      if (version !== revision && !updateTimer) updateEnvironment();
    }
  }

  function scheduleUpdate(immediate = false) {
    if (!state.session || state.busy || state.pending) return;
    revision++;
    clearTimeout(updateTimer);
    updateTimer = null;
    const invalid = form.querySelector('input:invalid');
    if (invalid) {
      const horizon = $('seq-dgp-horizon');
      const message = horizon.validity.rangeUnderflow ? `至少 ${horizon.min} 轮` : '请检查参数';
      setUpdateStatus('invalid', message);
      return;
    }
    const applied = state.session.environment?.parameters;
    if (!needsSync && applied && Object.entries(world.parameters()).every(([k,v]) => applied[k] === v)) {
      setUpdateStatus('ready');
      return;
    }
    setUpdateStatus('updating', '正在更新…');
    if (immediate) updateEnvironment();
    else updateTimer = setTimeout(updateEnvironment, 180);
  }

  form.onsubmit = event => {
    event.preventDefault();
    if (state.busy || state.pending) return;
    if (!form.checkValidity()) {
      form.closest('details').open = true;
      form.querySelectorAll('details').forEach(details => { if (details.querySelector(':invalid')) details.open = true; });
      form.reportValidity(); return;
    }
    if (state.session) {
      if (!updating || updateTimer) scheduleUpdate(true);
      return;
    }
    return begin({custom: world.parameters()});
  };
  $('seq-retry-evaluation').onclick = retryEvaluation;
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
  // Bring the whole working area into view only when part of it would be obscured.
  function fitExperiment() {
    const lab = $('online-experiment');
    if (!lab.getClientRects().length) return;
    const rect = lab.getBoundingClientRect();
    const top = document.querySelector('#id-app .topbar').getBoundingClientRect().bottom;
    if (rect.bottom > window.innerHeight || rect.top < top) {
      lab.scrollIntoView({block:'start',behavior:'instant'});
    }
  }
  for (const panel of document.querySelectorAll('.online-params-drawer, #seq-dgp-form .os-more')) {
    // The parameters are open on first paint. Keep the mode selector visible
    // until the user expands a panel or starts a simulation.
    panel.addEventListener('toggle', () => {
      if (panel.open && panel.matches(':focus-within')) fitExperiment();
    });
  }
  const chartResize = new ResizeObserver(() => {
    if ($('seq-baseline-charts').clientWidth) renderEvaluation();
  });
  chartResize.observe($('seq-evaluation-plot'));
  chartResize.observe($('seq-regret-plot'));
  world.install(scheduleUpdate);
  initialize();
})();
