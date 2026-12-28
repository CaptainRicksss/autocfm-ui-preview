// Read only the numeric observation, feature and adjacency arrays. Never
// deserialize Python objects or extract archive members to disk.
(() => {
  'use strict';
  const getters = {
    b1:'getUint8', i1:'getInt8', u1:'getUint8', i2:'getInt16', u2:'getUint16',
    i4:'getInt32', u4:'getUint32', i8:'getBigInt64', u8:'getBigUint64',
    f4:'getFloat32', f8:'getFloat64'
  };
  const invalid = () => Error('无法读取 NPZ，请检查文件或改用 CSV 表格。');
  const oversized = () => Error('NPZ 解压后过大，请缩小文件或改用 CSV 表格。');

  function numericArray(bytes, name, matrix) {
    const unsupported = () => Error(name + ' 需要是' + (matrix?'二维':'一维') + '数值数组，请核对 NPZ。');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.length < 12 || view.getUint32(0) !== 0x934e554d || view.getUint16(4) !== 0x5059 ||
        ![1,2,3].includes(bytes[6]) || bytes[7] !== 0) throw unsupported();
    const start = bytes[6] === 1 ? 10 : 12;
    const offset = start + (start === 10 ? view.getUint16(8,true) : view.getUint32(8,true));
    if (offset > bytes.length || offset - start > 65536) throw unsupported();
    // Parse only scalar dtypes and vector/matrix shapes without evaluating
    // the Python dictionary literal as code.
    const header = new TextDecoder().decode(bytes.subarray(start,offset)).trim();
    if (!header.startsWith('{') || !header.endsWith('}')) throw unsupported();
    const fields = header.slice(1,-1).replaceAll("'",'"').replace(/,\s*$/,'')
      .split(/,\s*(?=")/).map(field => field.trim()).sort();
    const dtype = /^"descr"\s*:\s*"([<>|])([biuf][1248])"$/.exec(fields[0]);
    const layout = /^"fortran_order"\s*:\s*(True|False)$/.exec(fields[1]);
    const shape = /^"shape"\s*:\s*\(\s*(\d+)\s*,\s*(?:(\d+)\s*,?\s*)?\)$/.exec(fields[2]);
    if (fields.length !== 3 || !dtype || !layout || !shape || matrix !== (shape[2] !== undefined)) throw unsupported();
    const [,order,type] = dtype, getter = getters[type], width = Number(type[1]);
    const length = Number(shape[1]), columns = Number(shape[2] ?? 1), fortran = layout[1] === 'True';
    if (!getter || (order === '|' && width !== 1) || offset + length * columns * width !== bytes.length) throw unsupported();
    return {length, columns, type, at(row, column=0) {
      const index = fortran ? column * length + row : row * columns + column;
      const value = Number(view[getter](offset + index * width, order === '<'));
      if (!Number.isFinite(value) || (type[0] !== 'f' && !Number.isSafeInteger(value))) {
        throw Error(name + ' 中有非有限值或超出精度范围的整数。');
      }
      return value;
    }};
  }

  async function modelInput(load, ids, rows) {
    const n = ids.length;
    if (n > 2000) throw Error('当前模型最多支持 2000 个节点。');
    const features = await load('x', true);
    if (features.length !== n || features.columns < 1 || features.columns > 20) {
      throw Error('x 必须与对象名单逐行对应，且包含 1 至 20 列特征。');
    }
    const x = ids.map((_, i) => Array.from({length:features.columns}, (_, j) => features.at(i,j)));
    const graph = await load('adjacency', true);
    if (graph.length !== n || graph.columns !== n) throw Error('adjacency 必须是与对象名单对应的方阵。');
    const edges = [], connected = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if (graph.at(i,i) !== 0) throw Error('adjacency 对角线必须为零，不能有自环。');
      for (let j = i + 1; j < n; j++) {
        const link = graph.at(i,j);
        if (link !== graph.at(j,i)) throw Error('当前模型要求无向网络，adjacency 必须对称。');
        if (link === 0) continue;
        if (link !== 1) throw Error('adjacency 只能包含 0 和 1。');
        if (edges.length >= 200000) throw Error('当前模型最多支持 20 万条无向边。');
        edges.push([i,j]);
        connected[i] = connected[j] = 1;
      }
      if (!connected[i]) throw Error('adjacency 含孤立节点，请核对关系数据。');
    }
    return {node_ids:ids, treatment:rows.map(row => row[1]),
      outcomes:rows.map(row => row[2] === '' ? null : row[2]), x, edges};
  }

  window.readEstimationNPZ = async (file, schemaFile) => {
    if (!file || !schemaFile) throw Error('请同时提供 NPZ 数据文件及配套 JSON 变量说明。');
    if (file.size > 8*1024*1024 || schemaFile.size > 8*1024*1024) throw Error('单文件最多 8 MB。');
    let schema;
    try { schema = JSON.parse(await schemaFile.text()); }
    catch { throw Error('无法读取变量说明，请检查 JSON 格式。'); }
    if ((schema?.version != null && schema.version !== 'autocfm-data-1') ||
        !Array.isArray(schema?.node_ids) || !schema.node_ids.length) {
      throw Error('请使用含 node_ids 对象名单的 autocfm-data-1 变量说明。');
    }
    const ids = schema.node_ids.map(id => typeof id === 'string' || Number.isSafeInteger(id) ? String(id).trim() : '');
    if (ids.includes('') || new Set(ids).size !== ids.length) throw Error('JSON 中的对象编号须非空且不重复。');

    const {entries, read} = await readLocalArchive(file, invalid, oversized);
    const load = async (name, matrix=false) => {
      if (!entries.has(name + '.npy')) throw Error('NPZ 缺少 ' + name + ' 数组，请补齐数据。');
      return numericArray(await read(name + '.npy'), name, matrix);
    };
    const treatment = await load('treatment');
    if (treatment.length !== ids.length) throw Error('处理数组长度与 JSON 中的对象数量不一致。');
    const rows = ids.map((id, i) => {
      const value = treatment.at(i);
      if (value !== 0 && value !== 1) throw Error('NPZ 的 treatment 只能取 0 或 1。');
      return [id, value, ''];
    });
    const partial = entries.has('outcomes_observed.npy');
    const indices = partial || entries.has('observed_indices.npy') ? await load('observed_indices') : null;
    const outcomes = await load(partial ? 'outcomes_observed' : 'outcomes');
    if (indices && (!/^[iu]/.test(indices.type) || !indices.length || indices.length > rows.length)) {
      throw Error('observed_indices 需要是非空的整数索引数组。');
    }
    if (outcomes.length !== (partial ? indices.length : rows.length)) throw Error('结果数组长度与观测名单不一致。');
    // The table aligns outcomes by node, but the estimator also needs the
    // archive's original order of observations to reproduce its input digest.
    const observed = indices ? [] : null;
    for (let j = 0; j < (indices?.length ?? rows.length); j++) {
      const i = indices ? indices.at(j) : j;
      if (i < 0 || i >= rows.length || rows[i][2] !== '') throw Error('observed_indices 中的对象索引越界或重复。');
      observed?.push(i);
      rows[i][2] = outcomes.at(partial ? j : i);
    }
    // Retain valid observed rows even if this network cannot be modelled.
    const data = {headers:['对象编号','处理','结果'], rows};
    try {
      data.modelInput = await modelInput(load, ids, rows);
      if (observed) data.modelInput.observed_indices = observed;
    } catch (error) { data.modelIssue = error.message; }
    return data;
  };
})();
