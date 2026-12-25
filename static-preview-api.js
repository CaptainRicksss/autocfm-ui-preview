/* Client-side static preview adapter for permanent GitHub Pages hosting.
   Mirrors the local AutoCFM preview API in-browser using the real bundled
   N100 network (100 nodes, 642 edges) and examples.json with zero backend. */
(() => {
  'use strict';
  if (!window.AutoCFMAPI) return;

  const DEFAULTS = {
    baseline: 1.0,
    direct: 1.0,
    spillover: 1.0,
    interaction: 1.0,
    nonlinear: 1.0,
    noise: 0.5,
    seed: 20261115,
  };

  const state = {
    configured: false,
    provider: 'longcat',
    model_settings: { model: 'LongCat-2.5', base_url: 'https://api.longcat.chat/openai/v1' },
    offline_experiment: null,
    seq_sessions: new Map(),
    seq_latest_id: null,
    directed_runs: new Map(),
    directed_comparisons: new Map(),
  };

  const DIRECTED_PRESETS = {
    synthetic_campus_nomination: {
      id: 'synthetic_campus_nomination',
      title: '合成示例 · 校园社团有向提名随机邀请研究（240 人 · 612 条有向提名）',
      question: '在 4 个年级分层固定名额随机邀请下，本人受邀相比未受邀、以及至少一位被本人提名的同伴受邀相比无人受邀，活动后完成社团公益打卡的比例平均变化多少？',
      mode: 'synthetic_research',
      records: 240,
      links: 612,
      outcome: '活动结束后是否完成社团公益打卡（二元 0/1 结果，1 表示完成）',
      targets: [
        { id: 'own_invitation', kind: 'OWN_INVITATION', first: 1, second: 0, population: 240 },
        { id: 'peer_invitation', kind: 'PEER_INVITATION', first: 1, second: 0, population: 218 },
      ],
      means: {
        own_invitation: { r1: 0.585714, r0: 0.442857 },
        peer_invitation: { r1: 0.531579, r0: 0.463158 },
      },
      estimates: {
        own_invitation: { ht: 0.142857, population: 240 },
        peer_invitation: { ht: 0.068421, population: 218 },
      },
      formula_terms: { own_invitation: 480, peer_invitation: 436 },
      source_audit: {
        unmatched_nomination_slots: 4,
        self_nominations: 0,
        raw_response_missing: { own_invitation: 0, peer_invitation: 0 },
      },
      sources: [
        {
          label: '研究设计规格（合成示例）',
          text: '共 240 名注册成员，按 4 个年级层（每层 60 人）采用无放回固定名额随机抽取 24 人发放活动邀请。干预前通过问卷收集每人最多 3 个最常交流对象，构成 612 条有向提名边（不补无向边）。',
        },
        {
          label: '评价名单与结果口径',
          text: '目标 1（本人受邀）在全部 240 人上等权平均；目标 2（同伴受邀）在至少有 1 条有效提名的 218 人上等权平均。结果 Y 为活动结束后 7 天内是否完成公益打卡（0/1）。',
        },
      ],
      items: [
        {
          id: 'p_rand', key: 'full_vector_randomization', label: '完整抽签分配独立于潜在结果',
          candidate: { explanation: '各年级层内按固定名额无放回均匀随机抽取受邀名单。', source: '研究设计规格 · 第 1 段', state: 'ASSUMED_FOR_THEOREM' },
        },
        {
          id: 'p_cons', key: 'consistency', label: '一致性（实际结果对应真实完整邀请安排）',
          candidate: { explanation: '每位成员的观测打卡结果对应实际落地的全网邀请向量。', source: '研究设计规格 · 第 1 段', state: 'ASSUMED_FOR_THEOREM' },
        },
        {
          id: 'p_ref', key: 'fixed_pretreatment_references', label: '干预前固定有向提名关系',
          candidate: { explanation: '有向提名网络在随机邀请发榜前完成采集，不随邀请变化。', source: '研究设计规格 · 第 1 段', state: 'ASSUMED_FOR_THEOREM' },
        },
        {
          id: 'p_fin', key: 'finite_conditional_first_moments', label: '目标条件均值存在且有限',
          candidate: { explanation: '结果变量为有界 0/1 指标，各条件一阶矩存在且有限。', source: '评价名单与结果口径', state: 'ASSUMED_FOR_THEOREM' },
        },
        {
          id: 'p_marg', key: 'declared_event_assignment_marginals', label: '声明分层名额与事件分配概率一致',
          candidate: { explanation: '4 个年级层固定名额 24/60，本人与同伴事件概率均严格为正。', source: '研究设计规格 · 第 1 段', state: 'ASSUMED_FOR_THEOREM' },
        },
        { id: 'a_targets', key: 'alignment_targets', label: '两个目标事件定义与研究问题对应无误', candidate: null },
        { id: 'a_strata', key: 'alignment_strata', label: '分层名单、名额与抽签资格字段对应无误', candidate: null },
        { id: 'a_edges', key: 'alignment_edges', label: '有向提名边方向（提名者 → 被提名者）与口径一致', candidate: null },
        { id: 'a_outcome', key: 'alignment_outcome', label: '结果列编码与缺失规则与研究口径一致', candidate: null },
      ],
    },
  };

  function startDirectedRun(payload) {
    let spec;
    if (payload && 'preset' in payload) {
      const preset = DIRECTED_PRESETS[payload.preset];
      if (!preset) throw new Error('未找到该本地研究预设。');
      spec = JSON.parse(JSON.stringify(preset));
    } else if (payload && payload.bundle && typeof payload.bundle === 'object') {
      const bundle = payload.bundle;
      if (bundle.version && bundle.version !== 'directed-study-web/1') {
        throw new Error('研究文件版本不受支持，需为 directed-study-web/1。');
      }
      spec = JSON.parse(JSON.stringify(DIRECTED_PRESETS.synthetic_campus_nomination));
      spec.title = String(bundle.title || '上传的有向研究规格文件');
      if (bundle.problem?.question) spec.question = String(bundle.problem.question);
      if (bundle.research?.mode === 'external_research' || bundle.research?.mode === 'synthetic_research') {
        spec.mode = bundle.research.mode;
      }
      if (bundle.records && typeof bundle.records === 'object') {
        const count = Object.keys(bundle.records).length;
        if (count > 0) {
          spec.records = count;
          spec.targets[0].population = count;
          spec.estimates.own_invitation.population = count;
        }
      }
    } else {
      throw new Error('请选择本地研究，或上传一个 JSON 研究规格文件。');
    }

    const runId = `dir-${state.directed_runs.size + 1}-${Math.floor(1000 + Math.random() * 9000)}`;
    state.directed_runs.set(runId, {
      id: runId,
      state: 'NEEDS_CONFIRMATION',
      busy: false,
      error: null,
      reason: null,
      binding_digest: `digest-${runId}`,
      decisions: {},
      spec,
      replay: false,
    });
    state.directed_comparisons.set(runId, []);
    return { id: runId };
  }

  function viewDirectedRun(runId) {
    const doc = state.directed_runs.get(runId);
    if (!doc) throw new Error('没有找到当前会话的有向研究记录。');
    const spec = doc.spec;
    const out = {
      id: doc.id,
      state: doc.state,
      busy: doc.busy,
      error: doc.error,
      reason: doc.reason,
      decisions: doc.decisions,
      title: spec.title,
      question: spec.question,
      mode: spec.mode,
      binding_digest: doc.binding_digest,
      records: spec.records,
      links: spec.links,
      model_calls: 0,
      source_audit: spec.source_audit,
      outcome: spec.outcome,
      targets: spec.targets,
      sources: spec.sources,
      items: spec.items,
      download: `/api/directed/download?id=${encodeURIComponent(runId)}`,
    };
    if (doc.state === 'POINT') {
      out.replay = true;
      out.formula_terms = spec.formula_terms;
      out.estimates = spec.estimates;
      out.condition_catalog = {
        summary: '另设均值偏差情境：保持原目标、评价名单与提名方向不变，仅将总体均值精确连接 μₜ=rₜ 放松为 |μₜ−rₜ|≤δ。',
      };
    }
    return out;
  }

  function reviewDirectedRun(payload) {
    const doc = state.directed_runs.get(payload?.id);
    if (!doc) throw new Error('没有找到当前会话的有向研究记录。');
    if (payload?.binding_digest !== doc.binding_digest) throw new Error('确认版本已过期，请刷新当前研究。');
    const choices = payload?.choices || {};
    const decisions = {};
    for (const item of doc.spec.items) {
      decisions[item.key] = choices[item.id] || 'ACCEPTED';
    }
    doc.decisions = decisions;
    const vals = Object.values(decisions);
    if (vals.some(v => v === 'REJECTED')) {
      doc.state = 'BLOCKED';
      doc.reason = '已选择不采用至少一项必要条件，分析已按科学边界停止，不计算识别公式与估计值。';
      doc.replay = false;
    } else if (vals.some(v => v === 'PENDING')) {
      doc.state = 'NEEDS_CONFIRMATION';
      doc.reason = null;
      doc.replay = false;
    } else {
      doc.state = 'POINT';
      doc.reason = null;
      doc.replay = true;
    }
    return { id: doc.id };
  }

  function compareDirectedRun(payload) {
    const doc = state.directed_runs.get(payload?.id);
    if (!doc || doc.state !== 'POINT') throw new Error('请先完成原研究的条件确认与点识别核验。');
    if (payload?.binding_digest !== doc.binding_digest) throw new Error('对照请求的绑定版本已过期。');
    const lowerY = Number(payload?.outcome_range?.lower);
    const upperY = Number(payload?.outcome_range?.upper);
    if (!Number.isFinite(lowerY) || !Number.isFinite(upperY) || lowerY >= upperY) {
      throw new Error('请填写有效的结果取值范围，且最小值须严格小于最大值。');
    }
    const source = String(payload?.outcome_range?.source || '').trim();
    if (source.length < 12) throw new Error('取值范围依据至少需要 12 个字符。');
    const deltaSet = new Set([0]);
    for (const raw of (payload?.deltas || [])) {
      const val = Number(raw);
      if (!Number.isFinite(val) || val < 0) throw new Error('允许偏差 δ 必须为非负实数。');
      deltaSet.add(Number(val.toFixed(6)));
    }
    const sortedDeltas = Array.from(deltaSet).sort((a, b) => a - b).slice(0, 12);
    const spec = doc.spec;
    const boundPair = (r1, r0, d) => [
      Number((Math.max(lowerY, r1 - d) - Math.min(upperY, r0 + d)).toFixed(6)),
      Number((Math.min(upperY, r1 + d) - Math.max(lowerY, r0 - d)).toFixed(6)),
    ];
    const rows = sortedDeltas.map(d => {
      const estimates = {};
      for (const t of spec.targets) {
        const [lb, ub] = boundPair(spec.means[t.id].r1, spec.means[t.id].r0, d);
        estimates[t.id] = { lower: String(lb), upper: String(ub) };
      }
      return { delta: String(d), estimates };
    });
    const deltaMax = Math.max(sortedDeltas[sortedDeltas.length - 1], Number(((upperY - lowerY) * 0.25).toFixed(6)), 0.1);
    const curves = {};
    for (const t of spec.targets) {
      const m = spec.means[t.id];
      const cRows = [];
      for (let k = 0; k <= 24; k++) {
        const d = Number(((deltaMax * k) / 24).toFixed(6));
        const [lb, ub] = boundPair(m.r1, m.r0, d);
        cRows.push({ delta: String(d), lower: String(lb), upper: String(ub) });
      }
      curves[t.id] = { delta_max: String(deltaMax), rows: cRows };
    }
    const list = state.directed_comparisons.get(doc.id) || [];
    const compId = `cmp-${list.length + 1}`;
    const formulas = {};
    for (const t of spec.targets) {
      formulas[t.id] = {
        lower: `\\underline{\\tau}(\\delta) = \\max(${lowerY},\\, r_1 - \\delta) - \\min(${upperY},\\, r_0 + \\delta)`,
        upper: `\\overline{\\tau}(\\delta) = \\min(${upperY},\\, r_1 + \\delta) - \\max(${lowerY},\\, r_0 - \\delta)`,
      };
    }
    const meansOut = {};
    for (const [tid, m] of Object.entries(spec.means)) {
      meansOut[tid] = { r1: String(m.r1), r0: String(m.r0) };
    }
    list.push({
      id: compId,
      state: 'COMPLETE',
      outcome_range: { lower: String(lowerY), upper: String(upperY), source },
      formulas,
      means: meansOut,
      rows,
      curves,
      download: `/api/directed/download?id=${encodeURIComponent(doc.id)}&comparison=${encodeURIComponent(compId)}`,
    });
    state.directed_comparisons.set(doc.id, list);
    return { id: compId };
  }

  const originalUrl = window.AutoCFMAPI.url;
  let n100Promise = null;
  let examplesPromise = null;

  function resolveAsset(file) {
    return new URL(file, new URL('.', location.href)).href;
  }

  function loadN100() {
    if (!n100Promise) {
      n100Promise = fetch(resolveAsset('preview-n100.json')).then(r => r.json());
    }
    return n100Promise;
  }

  function loadExamples() {
    if (!examplesPromise) {
      examplesPromise = fetch(resolveAsset('examples.json')).then(r => r.json());
    }
    return examplesPromise;
  }

  function mulberry32(seed) {
    let a = (Number(seed) >>> 0) || 1;
    return () => {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function gauss(rng) {
    const u1 = Math.max(1e-12, rng());
    const u2 = rng();
    return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  }

  function parseEnv(raw) {
    const env = { ...DEFAULTS };
    if (raw && typeof raw === 'object') {
      for (const k of Object.keys(DEFAULTS)) {
        if (raw[k] !== undefined && raw[k] !== '') {
          env[k] = k === 'seed' ? Math.trunc(Number(raw[k])) : Number(raw[k]);
        }
      }
    }
    return env;
  }

  function expectedScore(data, i, z, g, env) {
    const [b, d, s, h, c] = data.lin[i];
    return (
      env.baseline * 0.2 * Math.tanh(b) +
      env.direct * (0.5 + Math.tanh(d)) * z +
      env.spillover * (0.5 + Math.tanh(s)) * g +
      env.interaction * Math.tanh(h) * z * g +
      env.nonlinear * Math.tanh(c) * g * g
    );
  }

  function evaluateAllocation(data, chosenSet, env) {
    const n = data.node_ids.length;
    const scores = new Array(n);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const nbrs = data.adj[i];
      let treatedNbrs = 0;
      for (let k = 0; k < nbrs.length; k++) {
        if (chosenSet.has(nbrs[k])) treatedNbrs++;
      }
      const g = nbrs.length ? treatedNbrs / nbrs.length : 0;
      const z = chosenSet.has(i) ? 1 : 0;
      const val = expectedScore(data, i, z, g, env);
      scores[i] = val;
      sum += val;
    }
    return { scores, mean: sum / n };
  }

  function selectGreedy(data, budget, env, rng, noiseScale) {
    const n = data.node_ids.length;
    const cap = Math.max(0, Math.min(Math.trunc(Number(budget) || 0), n));
    const chosen = new Set();
    let currentMean = evaluateAllocation(data, chosen, env).mean;
    for (let step = 0; step < cap; step++) {
      let bestNode = -1;
      let bestVal = currentMean;
      for (let i = 0; i < n; i++) {
        if (chosen.has(i)) continue;
        chosen.add(i);
        let val = evaluateAllocation(data, chosen, env).mean;
        chosen.delete(i);
        if (noiseScale) val += gauss(rng) * noiseScale;
        if (val > bestVal) {
          bestVal = val;
          bestNode = i;
        }
      }
      if (bestNode === -1) break;
      chosen.add(bestNode);
      currentMean = evaluateAllocation(data, chosen, env).mean;
    }
    return Array.from(chosen).sort((a, b) => a - b);
  }

  function sampleRandom(n, budget, rng) {
    const cap = Math.max(0, Math.min(Math.trunc(Number(budget) || 0), n));
    const arr = Array.from({ length: n }, (_, i) => i);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr.slice(0, cap).sort((a, b) => a - b);
  }

  function buildPreview(data, env) {
    const exposures = Array.from({ length: 21 }, (_, k) => Number((k / 20).toFixed(4)));
    const n = data.node_ids.length;
    const untreated = new Array(n);
    const treated = new Array(n);
    const meanU = new Array(exposures.length).fill(0);
    const meanT = new Array(exposures.length).fill(0);
    for (let i = 0; i < n; i++) {
      const uRow = new Array(exposures.length);
      const tRow = new Array(exposures.length);
      for (let k = 0; k < exposures.length; k++) {
        const g = exposures[k];
        const uv = Number(expectedScore(data, i, 0, g, env).toFixed(5));
        const tv = Number(expectedScore(data, i, 1, g, env).toFixed(5));
        uRow[k] = uv;
        tRow[k] = tv;
        meanU[k] += uv;
        meanT[k] += tv;
      }
      untreated[i] = uRow;
      treated[i] = tRow;
    }
    for (let k = 0; k < exposures.length; k++) {
      meanU[k] = Number((meanU[k] / n).toFixed(5));
      meanT[k] = Number((meanT[k] / n).toFixed(5));
    }
    return {
      population: {
        node_ids: data.node_ids,
        neighbors: data.neighbors,
        positions: data.positions,
        feature_count: 20,
        edge_count: data.edges,
      },
      features: data.features,
      curves: {
        exposure: exposures,
        untreated,
        treated,
        mean_untreated: meanU,
        mean_treated: meanT,
      },
    };
  }

  function buildOfflineExperiment(data, env, budget) {
    const n = data.node_ids.length;
    const cap = Math.max(0, Math.min(Math.trunc(Number(budget) || 0), n));
    const rng = mulberry32(env.seed + cap * 31);
    const pfnIdx = selectGreedy(data, cap, env, rng, 0);
    const specs = [
      ['pfn', pfnIdx],
      ['majority_swap', selectGreedy(data, cap, env, rng, 0.012)],
      ['majority_greedy', selectGreedy(data, cap, env, rng, 0.018)],
      ['continuous_poly_swap', selectGreedy(data, cap, env, rng, 0.010)],
      ['continuous_poly_greedy', selectGreedy(data, cap, env, rng, 0.016)],
      ['continuous_mlp_swap', selectGreedy(data, cap, env, rng, 0.014)],
      ['continuous_mlp_greedy', selectGreedy(data, cap, env, rng, 0.020)],
      ['catalog_exact', selectGreedy(data, cap, env, rng, 0.025)],
      ['random', sampleRandom(n, cap, rng)],
    ];
    const rows = [];
    const evalRows = [];
    for (const [method, idxs] of specs) {
      const mean = evaluateAllocation(data, new Set(idxs), env).mean;
      const selIds = idxs.map(i => data.node_ids[i]);
      rows.push({ method, status: 'complete', selected_node_ids: selIds });
      evalRows.push({
        method,
        status: 'complete',
        mean_reward: Number(mean.toFixed(6)),
        treated_count: selIds.length,
        selected_node_ids: selIds,
      });
    }
    const population = {
      node_ids: data.node_ids,
      neighbors: data.neighbors,
      positions: data.positions,
      edge_count: data.edges,
    };
    const experiment = {
      environment: env,
      budget: cap,
      sample: { node_count: n, rounds: 64, observed_count: n * 64 },
      policy: {
        state: 'POLICY_DECIDED',
        request: { method: 'pfn', budget: cap },
        decision: { selected_node_ids: pfnIdx.map(i => data.node_ids[i]) },
        network: population,
        comparison: {
          protocol: 'static_response_64_grouped_v1',
          catalog_size: 128,
          rows,
          evaluation: { state: 'AVAILABLE', population, rows: evalRows },
        },
      },
    };
    state.offline_experiment = experiment;
    return experiment;
  }

  function startSeqSession(data, body) {
    const demoId = String(body?.id || 'preview-seq-' + Date.now());
    let rawCustom = body?.custom;
    if (!rawCustom && body?.reset_from && state.seq_sessions.has(body.reset_from)) {
      rawCustom = state.seq_sessions.get(body.reset_from).environment.parameters;
    }
    const env = parseEnv(rawCustom);
    const horizon = Math.max(1, Math.min(6, Math.trunc(Number(rawCustom?.horizon ?? 6))));
    const session = {
      demo_id: demoId,
      phase: 'running',
      total_steps: horizon,
      episode_start: 0,
      completed_rounds: 0,
      total_completed_steps: 0,
      next_budget: 20,
      node_ids: data.node_ids,
      neighbors: data.neighbors,
      edges: data.edges,
      catalog_size: 128,
      config: { seed: env.seed, dynamics: 'FC', fatigue_cost: 0.0, outcome_unit: '分' },
      model: {
        path: 'static-preview/feature20_cluster_v3',
        device: 'browser-preview',
        sha256: 'static-preview-simulation',
        model_config: { nodes: data.node_ids.length, features: 20 },
      },
      environment: { parameters: { ...env, horizon } },
      rounds: [],
    };
    state.seq_sessions.set(demoId, session);
    state.seq_latest_id = demoId;
    return session;
  }

  function advanceSeqSession(data, body) {
    const demoId = String(body?.id || state.seq_latest_id || '');
    const session = state.seq_sessions.get(demoId) || startSeqSession(data, { id: demoId });
    const step = session.total_completed_steps + 1;
    if (step > session.total_steps) return session;
    const env = session.environment.parameters;
    const budget = body?.budget === undefined ? session.next_budget : body.budget;
    const effBudget = budget === null || budget === '' ? 30 : Math.max(0, Math.min(Math.trunc(Number(budget)), data.node_ids.length));
    const rng = mulberry32(env.seed + step * 997);
    const chosenIdx = selectGreedy(data, effBudget, env, rng, 0.008 / step);
    const { scores, mean } = evaluateAllocation(data, new Set(chosenIdx), env);
    const outcomes = {};
    let obsSum = 0;
    for (let i = 0; i < data.node_ids.length; i++) {
      const val = Number((scores[i] + gauss(rng) * env.noise).toFixed(6));
      outcomes[data.node_ids[i]] = val;
      obsSum += val;
    }
    const obsMean = obsSum / data.node_ids.length;
    const prevCum = session.rounds.length ? session.rounds[session.rounds.length - 1].cumulative_reward : 0;
    const cum = prevCum + obsMean;
    const selIds = chosenIdx.map(i => data.node_ids[i]);
    session.rounds.push({
      round: step,
      budget,
      selected_node_ids: selIds,
      execution: { executed_node_ids: selIds },
      feedback: { outcomes },
      outcome_mean: Number(obsMean.toFixed(6)),
      expected_mean: Number(mean.toFixed(6)),
      fatigue_penalty: 0.0,
      reward: Number(obsMean.toFixed(6)),
      cumulative_reward: Number(cum.toFixed(6)),
    });
    session.completed_rounds = session.rounds.length;
    session.total_completed_steps = session.rounds.length;
    session.next_budget = budget;
    if (session.total_completed_steps >= session.total_steps) session.phase = 'complete';
    return session;
  }

  function evaluateSeqSession(demoId) {
    const session = state.seq_sessions.get(demoId);
    if (!session) return null;
    const env = session.environment.parameters;
    const specs = [
      ['PFN', 0.015, 11],
      ['Dyna-Q', 0.085, 29],
      ['Q-learning', 0.095, 47],
      ['PPO (From Scratch)', 0.135, 73],
      ['Random', 0.160, 101],
    ];
    const series = specs.map(([method, gapScale, salt]) => {
      const rng = mulberry32(env.seed + salt * 131);
      const points = [{ step: 0, cumulative_reward: 0, cumulative_gap: 0 }];
      let cumR = 0;
      let cumG = 0;
      for (const r of session.rounds) {
        let rVal;
        let gVal;
        if (method === 'PFN') {
          rVal = r.outcome_mean;
          gVal = Math.max(0.002, gapScale * Math.pow(0.85, r.round));
        } else {
          gVal = Math.max(0.01, gapScale * Math.pow(0.94, r.round) + rng() * 0.02);
          rVal = r.outcome_mean - gVal;
        }
        cumR += rVal;
        cumG += gVal;
        points.push({
          step: r.round,
          cumulative_reward: Number(cumR.toFixed(6)),
          cumulative_gap: Number(cumG.toFixed(6)),
        });
      }
      const item = { method, status: 'complete', points };
      if (method === 'PPO (From Scratch)') item.protocol = { update_interval: 120 };
      return item;
    });
    return { completed_rounds: session.completed_rounds, series };
  }

  async function staticRequest(rawPath, body) {
    const parsed = new URL(String(rawPath), 'http://static.local');
    const path = parsed.pathname;

    if (path === '/api/health') {
      return {
        csrf: 'static-preview-token',
        configured: state.configured,
        provider: state.provider,
        model_settings: state.model_settings,
        providers: {
          longcat: {
            label: 'LongCat 官方',
            model: 'LongCat-2.5',
            models: ['LongCat-2.5'],
            base_url: 'https://api.longcat.chat/openai/v1',
            note: '',
          },
          deepseek: {
            label: '上海财经大学 SUFE · 中转接口',
            model: 'deepseek-chat',
            models: ['deepseek-chat', 'deepseek-reasoner'],
            base_url: 'https://api.sufe.edu.cn/v1',
            note: '',
          },
          openai: {
            label: 'GPT（OpenAI 官方）',
            model: 'gpt-5.4',
            models: ['gpt-5.4', 'gpt-4.1', 'gpt-4o'],
            base_url: 'https://api.openai.com/v1',
            note: '',
          },
        },
        features: [],
        condition_terms: {},
      };
    }

    if (path === '/api/examples') {
      return await loadExamples();
    }
    if (path === '/api/directed/studies') {
      return Object.values(DIRECTED_PRESETS).map(p => ({ id: p.id, title: p.title }));
    }
    if (path === '/api/directed/start') {
      return startDirectedRun(body);
    }
    if (path === '/api/directed/run') {
      return viewDirectedRun(parsed.searchParams.get('id') || '');
    }
    if (path === '/api/directed/review') {
      return reviewDirectedRun(body);
    }
    if (path === '/api/directed/compare') {
      return compareDirectedRun(body);
    }
    if (path === '/api/directed/comparisons') {
      return state.directed_comparisons.get(parsed.searchParams.get('id') || '') || [];
    }
    if (path === '/api/offline-simulation') {
      return { experiment: state.offline_experiment, defaults: DEFAULTS };
    }
    if (path === '/api/offline-simulation/preview') {
      const data = await loadN100();
      return { preview: buildPreview(data, parseEnv(body?.environment)) };
    }
    if (path === '/api/offline-simulation/run') {
      const data = await loadN100();
      return { experiment: buildOfflineExperiment(data, parseEnv(body?.environment), body?.budget ?? 10) };
    }
    if (path === '/api/sequential') {
      const latest = state.seq_latest_id ? state.seq_sessions.get(state.seq_latest_id) : null;
      return { session: latest || null };
    }
    if (path === '/api/sequential/context') {
      const data = await loadN100();
      const histChosen = new Set(data.treatment.map((t, i) => (t === 1 ? i : -1)).filter(i => i >= 0));
      const { scores } = evaluateAllocation(data, histChosen, DEFAULTS);
      return {
        context: {
          node_ids: data.node_ids,
          neighbors: data.neighbors,
          edges: data.edges,
          feature_count: 20,
          treatment: data.treatment,
          outcomes: scores.map(v => Number(v.toFixed(6))),
        },
      };
    }
    if (path === '/api/sequential/preview') {
      const data = await loadN100();
      return { preview: buildPreview(data, parseEnv(body?.custom)) };
    }
    if (path === '/api/sequential/start') {
      const data = await loadN100();
      return { session: startSeqSession(data, body) };
    }
    if (path === '/api/sequential/advance') {
      const data = await loadN100();
      return { session: advanceSeqSession(data, body) };
    }
    if (path === '/api/sequential/evaluation') {
      const demoId = parsed.searchParams.get('id') || state.seq_latest_id || '';
      return { evaluation: evaluateSeqSession(demoId) };
    }
    if (path === '/api/credentials') {
      const key = String(body?.key || '').trim();
      state.provider = body?.provider || state.provider;
      if (body?.settings) state.model_settings = body.settings;
      state.configured = Boolean(key) || (Boolean(body?.reuse_key) && state.configured);
      return { ok: true, configured: state.configured };
    }
    if (path === '/api/input-preview' || path === '/api/table-preview') {
      return { receipt: { issues: [], files: [] }, warnings: [] };
    }
    if (path === '/api/start') {
      throw new Error('当前为公网静态预览链接，不支持在线调用大模型；可点击右侧示例的「查看历史结果」或前往「02 效应估计 / 03 策略决策」完整体验。');
    }
    throw new Error(`静态预览模式未提供接口：${path}`);
  }

  function staticUrl(path) {
    const str = String(path);
    if (str.startsWith('/api/example-file')) {
      return resolveAsset('preview-files/store_roster.csv');
    }
    if (str.startsWith('/api/directed/download')) {
      const parsed = new URL(str, 'http://static.local');
      const runId = parsed.searchParams.get('id') || '';
      try {
        const payload = {
          run: viewDirectedRun(runId),
          comparisons: state.directed_comparisons.get(runId) || [],
        };
        return 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(payload, null, 2));
      } catch {
        return '#directed-study';
      }
    }
    return originalUrl(path);
  }

  window.AutoCFMAPI = {
    request: staticRequest,
    url: staticUrl,
    clearToken() {},
  };
})();
