// Match each observed row to its own position in the model's undirected graph.
window.EstimationInput = (() => {
  'use strict';
  const text = value => String(value ?? '').trim();
  const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

  async function network(file, ids, count) {
    if (!file) throw Error('请在关系配置中上传关系表，每行填写一对对象编号。');
    const {headers, rows, sheets, error} = await readLocalTable(file, null, 1, true);
    if (error) throw Error('关系表读取失败。' + error);
    if (sheets.length !== 1) throw Error('关系表请使用单工作表 Excel 或 CSV、TSV 文件。');
    const columns = headers.map(name => text(name).toLowerCase()).sort().join(',');
    if (headers.length !== 2 || !['source,target','对象1,对象2'].includes(columns)) {
      throw Error('关系表须恰好包含 source、target 或对象1、对象2 两列。');
    }
    if (!rows.length || rows.length > 200000) throw Error('请提供 1 至 200000 条无向关系。');
    // Without an ID column, only a complete set of zero- or one-based row
    // indices is unambiguous. Never infer identity from the order of edges.
    if (!ids) {
      const base = rows.some(row => row.some(value => text(value) === '0')) ? 0 : 1;
      ids = Array.from({length:count}, (_, i) => String(i + base));
    }
    const positions = new Map(ids.map((id,i) => [id,i]));
    const linked = new Set(), seen = new Set(), edges = [];
    for (const row of rows) {
      if (row.length !== 2) throw Error('关系表每行须恰好包含两个对象编号。');
      const a = positions.get(text(row[0])), b = positions.get(text(row[1]));
      if (a === undefined || b === undefined) throw Error('关系表与数据表的对象编号不匹配，请核对编号列。');
      if (a === b) throw Error('关系表不能包含对象与自身的联系。');
      const i = Math.min(a,b), j = Math.max(a,b), key = i * count + j;
      if (seen.has(key)) throw Error('关系表存在重复的无向关系，每对对象只需填写一次。');
      seen.add(key);
      linked.add(i);
      linked.add(j);
      edges.push([i,j]);
    }
    if (linked.size !== count) throw Error('关系表存在孤立对象，每个对象都需要至少一条关系。');
    return {node_ids:ids, edges};
  }

  async function table(data, config, {edges, kind, features=[], demoRing=false}={}) {
    if (config.layout !== 'INDIVIDUAL') throw Error('iPFN 需要按对象记录的处理和结果，不支持配对汇总表。');
    if (kind && kind !== 'UNDIRECTED') throw Error('iPFN 仅支持无向关系，请核对关系方向。');
    const {headers,rows} = data;
    if (rows.length > 2000) throw Error('iPFN 单次最多支持 2000 个对象。');
    const missing = text(config.missing).split(/[,，]/).map(text);
    // Reuse the field, code, period, ID and observed-group checks.
    window.estimateContrast(data, {...config, missing});
    const reserved = new Set([config.id,config.period,config.treatment,config.outcome]);
    if (!Array.isArray(features) || features.length > 20) throw Error('请最多选择 20 列数值特征。');
    const columns = features.map(name => {
      const index = headers.indexOf(name);
      if (!text(name) || index < 0 || headers.lastIndexOf(name) !== index || reserved.has(name)) {
        throw Error('请核对数值特征列，不能重复或与编号、时期、处理、结果列重合。');
      }
      reserved.add(name);
      return index;
    });
    const id = headers.indexOf(config.id), t = headers.indexOf(config.treatment), y = headers.indexOf(config.outcome);
    const nodeIds = id < 0 ? null : rows.map(row => text(row[id]));
    const treatment = rows.map(row => Number(text(row[t]) === text(config.on)));
    const absent = new Set(['',...missing]);
    const outcomes = rows.map(row => {
      const raw = text(row[y]);
      if (absent.has(raw)) return null;
      if (!Number.isFinite(Math.fround(Number(raw)))) throw Error('结果超出模型支持的数值范围。');
      return Number(raw);
    });
    const x = rows.map(row => !columns.length ? [1] : columns.map(index => {
      const raw = text(row[index]);
      if (!decimal.test(raw) || !Number.isFinite(Math.fround(Number(raw)))) {
        throw Error('所选特征须全部为有效数值，不能包含缺失值。');
      }
      return Number(raw);
    }));
    if (!edges && demoRing) {
      // Explicit opt-in for the UI walkthrough only. Never infer actual ties.
      const n = rows.length;
      const pairs = Array.from({length:n === 2 ? 1 : n}, (_,i)=>[i,(i+1)%n]);
      return {node_ids:nodeIds || rows.map((_,i)=>String(i+1)), edges:pairs, treatment, outcomes, x};
    }
    return {...await network(edges,nodeIds,rows.length), treatment, outcomes, x};
  }
  return {table,network};
})();
