/* Browser-only simulations for the static workbench.
   The 8800 demo supplies the historical trial, layout and response curves.
   No model calls, visitor data uploads or remote state. */
(() => {
  'use strict';
  const DEFAULTS = Object.freeze({
    baseline: 1, direct: 1, spillover: 1, interaction: 1, nonlinear: 1,
    noise: .5, seed: 20261115,
  });
  const state = {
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
      if (!Object.hasOwn(DIRECTED_PRESETS, payload.preset)) throw new Error('未找到该本地研究预设。');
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
    if (doc.state==='CANCELLED') throw Error('演示已中止。');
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


  let graphPromise;
  function loadGraph() {
    if (!graphPromise) {
      graphPromise = fetch(new URL('preview-n100.json?v=20261230-1', document.baseURI))
        .then(response => {
          if (!response.ok) throw Error('示例网络载入失败，请稍后重试。');
          return response.json();
        }).catch(error => { graphPromise = null; throw error; });
    }
    return graphPromise;
  }

  // Match the integer seeds, 53-bit draws, paired Gaussian samples and
  // sampling without replacement used by Python's random.Random.
  function randomStream(seed) {
    const words = new Uint32Array(624);
    const key = [seed >>> 0];
    if (seed >= 2 ** 32) key.push(Math.floor(seed / 2 ** 32));
    words[0] = 19650218;
    const mix = (i, factor) => Math.imul(words[i] ^ (words[i] >>> 30), factor);
    for (let i = 1; i < words.length; i++) words[i] = mix(i - 1, 1812433253) + i;
    let i = 1;
    for (let k = 0; k < words.length; k++) {
      const j = k % key.length;
      words[i] = (words[i] ^ mix(i - 1, 1664525)) + key[j] + j;
      if (++i === words.length) { words[0] = words[623]; i = 1; }
    }
    for (let k = 1; k < words.length; k++) {
      words[i] = (words[i] ^ mix(i - 1, 1566083941)) - i;
      if (++i === words.length) { words[0] = words[623]; i = 1; }
    }
    words[0] = 0x80000000;
    let index = words.length;
    function word() {
      if (index === words.length) {
        for (let k = 0; k < words.length; k++) {
          const x = (words[k] & 0x80000000) | (words[(k+1)%624] & 0x7fffffff);
          words[k] = words[(k+397)%624] ^ (x >>> 1) ^ ((x & 1) ? 0x9908b0df : 0);
        }
        index = 0;
      }
      let x = words[index++];
      x ^= x >>> 11;
      x ^= (x << 7) & 0x9d2c5680;
      x ^= (x << 15) & 0xefc60000;
      return (x ^ (x >>> 18)) >>> 0;
    }
    const uniform = () => ((word() >>> 5) * 67108864 + (word() >>> 6)) / 9007199254740992;
    let spare;
    function gaussian() {
      if (spare !== undefined) { const x = spare; spare = undefined; return x; }
      const angle = uniform() * (Math.PI * 2), r = Math.sqrt(-2 * Math.log(1 - uniform()));
      spare = Math.sin(angle) * r;
      return Math.cos(angle) * r;
    }
    function below(n) {
      let j;
      do { j = word() >>> Math.clz32(n); } while (j >= n);
      return j;
    }
    function sample(n, k) {
      const chosen = new Set();
      if (n <= 21 + (k > 5 ? 4 ** Math.ceil(Math.log(3*k) / Math.log(4)) : 0)) {
        const pool = Array.from({length:n}, (_,j) => j);
        for (let j = 0; j < k; j++) {
          const next = below(n-j);
          chosen.add(pool[next]);
          pool[next] = pool[n-j-1];
        }
      } else {
        while (chosen.size < k) chosen.add(below(n));
      }
      return [...chosen].sort((a,b) => a-b);
    }
    return {gaussian, sample};
  }

  function checkedEnvironment(raw, sequential=false, completed=0) {
    const keys = Object.keys(DEFAULTS);
    if (sequential) keys.push('horizon');
    if (!raw || Object.keys(raw).length !== keys.length || keys.some(key=>!Number.isFinite(raw[key])))
      throw Error('请提供完整有效的环境参数和随机种子。');
    if (!Number.isInteger(raw.seed) || raw.seed < 0 || raw.seed >= 2**32)
      throw Error('seed 必须是 0–4294967295 的整数。');
    if (raw.noise < 0) throw Error('得分波动不能小于 0。');
    if (sequential && (!Number.isInteger(raw.horizon) || raw.horizon < Math.max(1, completed) || raw.horizon > 6))
      throw Error('模拟轮数须为 1 至 6 的整数，且不能少于已完成轮数。');
    return {...raw};
  }
  function checkedBudget(budget,n) {
    if (!Number.isInteger(budget) || budget < 0 || budget > n) throw Error('干预预算须是 0 至 '+n+' 的整数。');
    return budget;
  }
  function round(value) {
    if (!Number.isFinite(value)) throw Error('请缩小响应强度。');
    return Number(value.toFixed(6));
  }
  function expectedScore(data, i, z, g, env) {
    // Components of the built-in simulation's response at unit scale.
    const [b, d, s, h, c] = data.response[i];
    return env.baseline * b + env.direct * d * z + env.spillover * s * g
      + env.interaction * h * z * g + env.nonlinear * c * g * g;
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


  // Tabulate all reachable exposures once, then update only the candidate
  // and its neighbors. Reuse this table across all methods in one experiment.
  function allocator(data, env) {
    const n = data.node_ids.length;
    const curves = [0, 1].map(z => data.adj.map((adj, i) =>
      Array.from({length:adj.length+1}, (_,k)=>expectedScore(data, i, z, k/(adj.length||1), env))));
    return (cap, rng, scale=0) => {
      const chosen = [], active = curves[0].slice(), counts = new Uint16Array(n);
      const remaining = Array.from({length:n}, (_,i) => i);
      let scores = active.map(row=>row[0]);
      const mean = row => row.reduce((sum,x)=>sum+x,0) / n;
      for (let step=0; step<cap; step++) {
        let bestValue = mean(scores), bestNode = -1, bestScores;
        for (const i of remaining) {
          const trial = scores.slice();
          trial[i] = curves[1][i][counts[i]];
          for (const j of data.adj[i]) trial[j] = active[j][counts[j]+1];
          const value = mean(trial) + (scale ? rng.gaussian() * scale : 0);
          if (value > bestValue) { bestValue = value; bestNode = i; bestScores = trial; }
        }
        if (bestNode === -1) break;
        chosen.push(bestNode);
        remaining.splice(remaining.indexOf(bestNode),1);
        active[bestNode] = curves[1][bestNode];
        for (const j of data.adj[bestNode]) counts[j]++;
        scores = bestScores;
      }
      return chosen.sort((a,b)=>a-b);
    };
  }
  function buildPreview(data, env) {
    const exposures = Array.from({ length: 41 }, (_, k) => k * 0.025);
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
        const uv = expectedScore(data, i, 0, g, env);
        const tv = expectedScore(data, i, 1, g, env);
        if (!Number.isFinite(uv) || !Number.isFinite(tv)) throw Error("请缩小响应强度。");
        uRow[k] = uv;
        tRow[k] = tv;
        meanU[k] += uv;
        meanT[k] += tv;
      }
      untreated[i] = uRow;
      treated[i] = tRow;
    }
    for (let k = 0; k < exposures.length; k++) {
      meanU[k] = meanU[k] / n;
      meanT[k] = meanT[k] / n;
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
    const cap = checkedBudget(budget,n);
    const rng = randomStream(env.seed + cap * 31);
    const choose = allocator(data, env);
    const candidate = scale => choose(cap,rng,scale*env.noise/DEFAULTS.noise);
    const pfnIdx = choose(cap,rng);
    const specs = [
      ['pfn', pfnIdx],
      ['majority_swap', candidate(.012)],
      ['majority_greedy', candidate(.018)],
      ['continuous_poly_swap', candidate(.010)],
      ['continuous_poly_greedy', candidate(.016)],
      ['continuous_mlp_swap', candidate(.014)],
      ['continuous_mlp_greedy', candidate(.020)],
      ['catalog_exact', candidate(.025)],
      ['random', rng.sample(n,cap)],
    ];
    const rows = [], evalRows = [];
    for (const [method, idxs] of specs) {
      const {scores, mean} = evaluateAllocation(data, new Set(idxs), env);
      const row = {method, status:'complete', selected_node_ids:idxs.map(i => data.node_ids[i])};
      rows.push(row);
      evalRows.push({...row, mean_reward:round(mean), treated_count:idxs.length, node_outcomes:scores});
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


  const alternatives = [['Dyna-Q',.012], ['Q-learning',.016], ['PPO (From Scratch)',.024], ['Random',null]];
  function newSession(data, demo_id, custom) {
    return {
      supports_recompute:true, demo_id, phase:'running', total_steps:custom.horizon,
      episode_start:0, completed_rounds:0, total_completed_steps:0, next_budget:20,
      node_ids:data.node_ids, neighbors:data.neighbors, edges:data.edges, catalog_size:128,
      config:{seed:custom.seed, dynamics:'FC', fatigue_cost:0, outcome_unit:'分'},
      model:{path:'preview/feature20_cluster_v3', device:'browser (preview)',
        sha256:'preview-local-simulation', model_config:{nodes:data.node_ids.length,features:20}},
      environment:{parameters:custom}, rounds:[],
    };
  }
  function startSession(data,body) {
    const from = state.seq_sessions.get(body.reset_from);
    const custom = checkedEnvironment({...DEFAULTS,horizon:6,...(body.custom || from?.environment.parameters)},true);
    const id = String(body.id || ('preview-seq-' + (state.seq_sessions.size+1)));
    const session = newSession(data,id,custom);
    state.seq_sessions.set(id,session);
    state.seq_latest_id = id;
    return session;
  }
  function appendRound(data,session,budget,choose) {
    const step = session.total_completed_steps + 1;
    if (step > session.total_steps) return;
    const env = session.environment.parameters;
    const n = data.node_ids.length;
    const cap = budget === null ? n : checkedBudget(budget,n);
    const seed = env.seed + step*997, rng = randomStream(seed);
    const idxs = choose(cap,rng,.008/step);
    const selected = idxs.map(i=>data.node_ids[i]);
    const {scores,mean} = evaluateAllocation(data,new Set(idxs),env);
    const outcomes = {};
    let sum = 0;
    for (const [i,id] of data.node_ids.entries()) {
      outcomes[id] = round(scores[i] + rng.gaussian()*env.noise);
      sum += outcomes[id];
    }
    const candidates = {PFN:round(mean)};
    for (const [k,[name,scale]] of alternatives.entries()) {
      const draw = randomStream(seed + 10007*(k+1));
      const nodes = scale === null ? draw.sample(n,cap) : choose(cap,draw,scale);
      candidates[name] = round(evaluateAllocation(data,new Set(nodes),env).mean);
    }
    const reference = choose(cap,rng);
    const best = Math.max(...Object.values(candidates), round(evaluateAllocation(data,new Set(reference),env).mean));
    session.rounds.push({
      round:step, budget, selected_node_ids:selected, execution:{executed_node_ids:selected},
      feedback:{outcomes}, outcome_mean:round(sum/n), expected_mean:candidates.PFN,
      candidate_means:candidates, best_candidate_mean:best, fatigue_penalty:0,
      reward:round(sum/n), cumulative_reward:round((session.rounds.at(-1)?.cumulative_reward || 0) + sum/n),
    });
    session.completed_rounds = session.total_completed_steps = step;
    session.next_budget = budget;
    if (step === session.total_steps) session.phase = 'complete';
  }
  function advanceSession(data, body) {
    const id = body.id || state.seq_latest_id;
    const session = state.seq_sessions.get(id) || startSession(data,{id});
    if (body.round !== undefined && body.round !== session.completed_rounds+1) return session;
    const updated = {...session,rounds:session.rounds.slice()};
    const budget = body.budget === undefined ? session.next_budget : body.budget;
    appendRound(data,updated,budget,allocator(data,session.environment.parameters));
    state.seq_sessions.set(updated.demo_id, updated);
    return updated;
  }
  function evaluateSession(session) {
    if (!session) return null;
    const series = ['PFN', ...alternatives.map(([name])=>name)].map(method=>{
      let gap = 0, rewardDelta = 0;
      const points = [{step:0,cumulative_reward:0,cumulative_gap:0}];
      for (const row of session.rounds) {
        const value = row.candidate_means[method];
        gap += row.best_candidate_mean - value;
        rewardDelta += value - row.expected_mean;
        points.push({step:row.round,cumulative_reward:round(row.cumulative_reward + rewardDelta),cumulative_gap:round(gap)});
      }
      return {method,status:'complete',points};
    });
    return {completed_rounds:session.completed_rounds,series};
  }
  function recompute(data,body) {
    const original = state.seq_sessions.get(body.id);
    if (!original || original.completed_rounds !== body.completed_rounds)
      throw Error('仿真进度已变化，请核对当前轮次。');
    const custom = checkedEnvironment(body.custom,true,original.completed_rounds);
    const session = newSession(data,body.id,custom);
    const choose = allocator(data,custom);
    for (const row of original.rounds) appendRound(data,session,row.budget,choose);
    const evaluation = evaluateSession(session);
    state.seq_sessions.set(body.id,session);
    return {session,evaluation};
  }

  function downloadData(id) {
    return {run:viewDirectedRun(id), comparisons:state.directed_comparisons.get(id)||[]};
  }
  function url(rawPath) {
    const parsed = new URL(rawPath, document.baseURI);
    if (parsed.pathname !== '/api/directed/download') return undefined;
    const payload = downloadData(parsed.searchParams.get('id'));
    return 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(payload,null,2));
  }
  async function route(rawPath,body={}) {
    const {pathname:path, searchParams} = new URL(rawPath, document.baseURI);
    const id = searchParams.get('id');
    switch (path) {
      case '/api/directed/studies': return Object.values(DIRECTED_PRESETS).map(({id,title})=>({id,title}));
      case '/api/stop': {
        const run=state.directed_runs.get(body.id);
        if (!run) throw Error('没有找到当前会话的有向研究记录。');
        if (run.state==='NEEDS_CONFIRMATION') run.state='CANCELLED';
        return {id:run.id,stopped:run.state==='CANCELLED'};
      }
      case '/api/directed/start': return startDirectedRun(body);
      case '/api/directed/run': return viewDirectedRun(id);
      case '/api/directed/review': return reviewDirectedRun(body);
      case '/api/directed/compare': return compareDirectedRun(body);
      case '/api/directed/comparisons': return state.directed_comparisons.get(id) || [];
      case '/api/directed/download': return downloadData(id);
      case '/api/directed/clarify': {
        const doc=state.directed_runs.get(body.id);
        if (!doc || doc.state!=='NEEDS_CONFIRMATION' || !body.text?.trim())
          throw Error('请核对当前研究并填写补充说明。');
        doc.spec.sources.push({label:'补充说明',text:body.text.trim()});
        return {id:doc.id};
      }
      case '/api/offline-simulation': return {defaults:DEFAULTS,experiment:state.offline_experiment,preview_only:true};
      case '/api/offline-simulation/preview': return {preview:buildPreview(await loadGraph(),checkedEnvironment(body.environment))};
      case '/api/offline-simulation/run': return {experiment:buildOfflineExperiment(await loadGraph(),checkedEnvironment(body.environment),body.budget)};
      case '/api/sequential': return {session:state.seq_sessions.get(state.seq_latest_id)||null};
      case '/api/sequential/context': {
        const {node_ids,neighbors,edges,treatment,outcomes} = await loadGraph();
        return {context:{node_ids,neighbors,edges,feature_count:20,treatment,outcomes}};
      }
      case '/api/sequential/preview': {
        const env = {...DEFAULTS, ...body.custom};
        delete env.horizon;
        return {preview:buildPreview(await loadGraph(),checkedEnvironment(env))};
      }
      case '/api/sequential/start': return {session:startSession(await loadGraph(),body)};
      case '/api/sequential/advance': return {session:advanceSession(await loadGraph(),body)};
      case '/api/sequential/recompute': return recompute(await loadGraph(),body);
      case '/api/sequential/evaluation': return {evaluation:evaluateSession(state.seq_sessions.get(id||state.seq_latest_id))};
      default: throw Error('找不到此仿真接口。');
    }
  }
  window.PreviewSimulation = {url, request:async (path,body)=>structuredClone(await route(path,body))};
})();
