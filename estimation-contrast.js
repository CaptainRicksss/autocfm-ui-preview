// Local, unadjusted sample contrasts. No inference or imputation.
(() => {
  'use strict';
  const text = value => String(value ?? '').trim();
  const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

  function estimateContrast({headers, rows}, config) {
    const wide = config.layout === 'PAIRED_SUMMARIES';
    const long = config.layout === 'PAIRED_SUMMARIES_LONG';
    const paired = wide || long;
    if (!paired && config.layout !== 'INDIVIDUAL') throw Error('请选择数据表布局。');
    if (!rows.length) throw Error('表格没有数据记录。');

    const used = new Set();
    function column(name, label) {
      const index = headers.indexOf(name);
      if (!text(name) || index < 0) throw Error('请选择' + label + '列。');
      if (headers.lastIndexOf(name) !== index) throw Error('表头有重复列名，请核对文件。');
      if (used.has(index)) throw Error('不同字段不能使用同一列，请核对' + label + '列。');
      used.add(index);
      return index;
    }
    const id = paired || config.id ? column(config.id, paired ? '配对编号' : '对象编号') : -1;
    const period = !paired && config.period ? column(config.period, '时期') : -1;
    const treatment = wide ? -1 : column(config.treatment, long ? '方案' : '处理');
    const outcome = wide ? -1 : column(config.outcome, '结果');
    const first = wide ? column(config.first, '第一方案结果') : -1;
    const second = wide ? column(config.second, '第二方案结果') : -1;
    const codes = [text(config.on), text(config.off)];
    if (!wide && (!codes[0] || !codes[1] || codes[0] === codes[1])) {
      throw Error(long ? '请填写两个不同的方案编码。' : '请填写不同的启用和未启用编码。');
    }

    const missing = new Set(['', ...(config.missing || []).map(text)]);
    const sums = [0, 0], counts = [0, 0], seen = [new Set(), new Set()];
    let skipped = 0, selectedPeriod;
    function add(group, value) {
      const raw = text(value);
      if (missing.has(raw)) {
        if (paired) throw Error('配对结果缺失，请补齐两种方案的比例。');
        skipped++;
        return;
      }
      const number = Number(raw);
      if (!decimal.test(raw) || !Number.isFinite(number)) throw Error('结果须为数值，请核对结果列或缺失标记。');
      if (paired && (number < 0 || number > 1)) throw Error('配对结果须为 0 到 1 之间的比例。');
      sums[group] += number;
      counts[group]++;
    }

    for (const row of rows) {
      if (period >= 0) {
        const value = text(row[period]);
        if (!value) throw Error('时期不能为空。');
        if (selectedPeriod !== undefined && value !== selectedPeriod) throw Error('请只保留同一时期的数据。');
        selectedPeriod = value;
      }
      let group = 0;
      if (!wide) {
        const code = text(row[treatment]);
        if (!code) throw Error(long ? '方案编码不能为空。' : '处理值不能为空。');
        group = codes.indexOf(code);
        if (group < 0) throw Error(long ? '方案编码不匹配，请核对。' : '处理值与启用、未启用编码不匹配。');
      }
      if (id >= 0) {
        const key = text(row[id]);
        if (!key) throw Error(paired ? '配对编号不能为空。' : '对象编号不能为空。');
        // Only a long-form pair may repeat an ID, once in each arm.
        const ids = seen[long ? group : 0];
        if (ids.has(key)) throw Error(long ? '同一配对的方案重复。' : paired ? '配对编号重复。' : '对象编号重复。');
        ids.add(key);
      }
      if (wide) {
        add(0, row[first]);
        add(1, row[second]);
      } else add(group, row[outcome]);
    }
    if (long && (seen[0].size !== seen[1].size || [...seen[0]].some(key => !seen[1].has(key)))) {
      throw Error('每个配对都需要两种方案各一条记录。');
    }
    if (!counts[0] || !counts[1]) throw Error('启用组和未启用组都需要有效结果。');
    const groups = counts.map((count, i) => ({count, mean:sums[i] / count}));
    const difference = groups[0].mean - groups[1].mean;
    if (!Number.isFinite(difference)) throw Error('结果超出计算范围，请调整数值单位。');
    return {first:groups[0], second:groups[1], difference, skipped, records:rows.length};
  }

  if (typeof module === 'object' && module.exports) module.exports = estimateContrast;
  else window.estimateContrast = estimateContrast;
})();
