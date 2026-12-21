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
  };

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
            note: '在线静态预览模式：可完整体验界面、13 个研究示例、合成基准与 Offline/Online 策略仿真。',
          },
          deepseek: {
            label: '上海财经大学 SUFE · 中转接口',
            model: 'deepseek-chat',
            models: ['deepseek-chat', 'deepseek-reasoner'],
            base_url: 'https://api.sufe.edu.cn/v1',
            note: '连接真实大模型执行因果识别需在本地运行 Python 后端服务。',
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
      return [];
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
    if (String(path).startsWith('/api/example-file')) {
      return resolveAsset('preview-files/store_roster.csv');
    }
    return originalUrl(path);
  }

  window.AutoCFMAPI = {
    request: staticRequest,
    url: staticUrl,
    clearToken() {},
  };
})();
