/* Reusable network and response-curve preview with independent state per panel. */
(() => {
  'use strict';
  // Render the shared explanation once. Each panel owns its disclosure state.
  const guide = document.getElementById('policy-mechanism');
  if (guide && window.ModelMath) {
    for (const item of guide.content.querySelectorAll('[data-math]')) {
      item.innerHTML = window.ModelMath.render(item.textContent.trim());
    }
    for (const body of document.querySelectorAll('.os-mechanism-body')) {
      body.prepend(guide.content.cloneNode(true));
    }
  }

  function create(prefix, endpoint, parameters) {
    const $ = id => document.getElementById(prefix + id);
    const rate = $('curve-rate');
    let selectedExposure = .5;
    const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    let context = null, previewVersion = 0, previewTimer;
    function status(message, error = false) {
      $('preview-status').textContent = message;
      $('preview-status').classList.toggle('os-error', error);
    }
    function drawNetwork() {
      if (!context) return;
      const pop = context.population, selected = $('node').value || pop.node_ids[0];
      const index = pop.node_ids.indexOf(selected), neighbors = new Set(pop.neighbors[index]);
      const points = pop.node_ids.map((id, i) => ({id, x:250+pop.positions[i][0]*218, y:178+pop.positions[i][1]*150}));
      const lookup = new Map(points.map((p,i) => [p.id, {...p,i}]));
      const edges = points.flatMap((p,i) => pop.neighbors[i].flatMap(id => {
        const q = lookup.get(id), active = p.id === selected || id === selected;
        if (q.i <= i || (!$('all-links').checked && !active)) return [];
        return `<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}" data-os-source="${esc(p.id)}" data-os-target="${esc(id)}" class="${active?'os-link-active':''}"/>`;
      }));
      $('network').innerHTML = `<svg viewBox="0 0 500 356" role="group" aria-label="${pop.node_ids.length} 名个体的关系网络">${edges.join('')}${points.map(p => `<g role="button" tabindex="${p.id===selected?0:-1}" aria-label="查看个体 ${esc(p.id)}" aria-pressed="${p.id===selected}" data-os-node="${esc(p.id)}"><circle class="os-hit" cx="${p.x}" cy="${p.y}" r="12"/><circle class="os-dot ${p.id===selected?'os-selected':neighbors.has(p.id)?'os-neighbor':''}" cx="${p.x}" cy="${p.y}" r="${p.id===selected?7:4.5}"/><title>个体 ${esc(p.id)}</title></g>`).join('')}</svg>`;
      $('degree').textContent = `${neighbors.size} 个邻居`;
      if ($('features')) $('features').innerHTML = context.features[index].map((v,i) => `<div><dt>X${i+1}</dt><dd>${v.toFixed(3)}</dd></div>`).join('');
    }
    function addCurveCursor(target, off, on, x, y) {
      const svg = target.querySelector('svg');
      const levels = context.curves.exposure;
      const percent = value => Math.round(value * 1000) / 10;
      svg.setAttribute('tabindex', '0');
      svg.setAttribute('role', 'slider');
      svg.setAttribute('aria-valuemin', percent(levels[0]));
      svg.setAttribute('aria-valuemax', percent(levels.at(-1)));
      svg.insertAdjacentHTML('beforeend', `<g class="os-cursor">
        <line y1="34" y2="204" stroke="var(--text-muted)" stroke-dasharray="3 4"/>
        <circle r="5" fill="var(--os-blue)" stroke="white" stroke-width="2"/>
        <circle r="4" fill="#687482" stroke="white" stroke-width="2"/>
      </g>`);
      const cursor = svg.querySelector('.os-cursor');
      const [treated, untreated] = cursor.querySelectorAll('circle');
      const [withScore, withoutScore] = Array.from(target.querySelectorAll('.os-legend span'),
        item => item.appendChild(document.createElement('b')));
      let index;
      function show(i) {
        if (index === i) return;
        index = i;
        selectedExposure = levels[i];
        const value = percent(selectedExposure);
        cursor.setAttribute('transform', `translate(${x(selectedExposure)} 0)`);
        treated.setAttribute('cy', y(on[i]));
        untreated.setAttribute('cy', y(off[i]));
        rate.textContent = value + '%';
        withScore.textContent = on[i].toFixed(3);
        withoutScore.textContent = off[i].toFixed(3);
        svg.setAttribute('aria-valuenow', value);
        svg.setAttribute('aria-valuetext', `邻居干预比例 ${value}%，本人接受干预 ${withScore.textContent}，未接受干预 ${withoutScore.textContent}`);
      }
      // Snap to the actual preview samples, including on a resized SVG.
      function nearest(value) {
        return levels.reduce((best, v, i) => Math.abs(v-value) < Math.abs(levels[best]-value) ? i : best, 0);
      }
      function follow(event) {
        const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
        show(nearest((point.x - x(0)) / (x(1) - x(0))));
      }
      svg.addEventListener('pointermove', follow);
      svg.addEventListener('pointerdown', follow);
      svg.addEventListener('keydown', event => {
        const next = {ArrowLeft:index-1, ArrowRight:index+1, ArrowDown:index-1, ArrowUp:index+1,
          Home:0, End:levels.length-1}[event.key];
        if (!Number.isInteger(next)) return;
        event.preventDefault();
        show(Math.max(0, Math.min(levels.length-1, next)));
      });
      show(nearest(selectedExposure));
    }
    function drawCurve(target, off, on, label) {
      const all = [0, ...off, ...on], min = Math.min(...all), max = Math.max(...all), pad = (max-min || 1)*.12;
      const low = min-pad, high = max+pad;
      const x = value => 64+value*402, y = value => 204-(value-low)/(high-low)*170;
      const path = values => values.map((v,i) => `${i?'L':'M'}${x(context.curves.exposure[i]).toFixed(2)},${y(v).toFixed(2)}`).join(' ');
      const tick = value => Math.abs(value) >= 10000 ? value.toExponential(1) : Number(value.toPrecision(3));
      target.innerHTML = `<svg viewBox="0 0 500 250" role="img" aria-label="${label}">
        <text x="64" y="18">预期得分</text>
        ${[0,.5,1].map(f => {
          const v = low + f * (high - low);
          return `<line class="os-grid" x1="64" y1="${y(v)}" x2="466" y2="${y(v)}"/><text x="54" y="${y(v)+4}" text-anchor="end">${tick(v)}</text>`;
        }).join('')}
        <path class="os-line os-untreated" d="${path(off)}"/>
        <path class="os-line os-treated" d="${path(on)}"/>
        ${[0,.25,.5,.75,1].map(v=>`<text x="${x(v)}" y="223" text-anchor="middle">${v*100}%</text>`).join('')}
        <text x="265" y="246" text-anchor="middle">邻居接受干预的比例</text>
      </svg><div class="os-legend"><span><i></i>本人接受干预</span><span><i class="os-legend-off"></i>本人未接受干预</span></div>`;
      if (rate && target === $('curves')) addCurveCursor(target, off, on, x, y);
    }
    function drawIndividual() {
      if (!context) return;
      const selected = $('node').value;
      const index = context.population.node_ids.indexOf(selected);
      const curves = context.curves;
      if (rate) $('score-title').textContent = `个体 ${selected} 的预期得分`;
      drawCurve($('curves'), curves.untreated[index], curves.treated[index], `个体 ${esc(selected)} 的预期得分`);
    }
    function drawMean() {
      if (!context || !$('mean-details').open) return;
      const curves = context.curves;
      drawCurve($('mean-curves'), curves.mean_untreated, curves.mean_treated, '相同干预状态和邻居比例下的全体平均响应');
    }
    async function updatePreview(version) {
      const body = parameters();
      if (!body) { status('请填写有效的环境参数', true); return; }
      status('正在更新环境…');
      try {
        const response = await window.AutoCFMAPI.request(endpoint, body);
        if (version !== previewVersion) return;
        context = response.preview;
        const selected = $('node').value;
        $('node').innerHTML = context.population.node_ids.map(id => `<option value="${esc(id)}">个体 ${esc(id)}</option>`).join('');
        if (context.population.node_ids.includes(selected)) $('node').value = selected;
        $('population-summary').textContent = `${context.population.node_ids.length} 名个体 · ${context.population.feature_count} 项特征 · ${context.population.edge_count} 条关系`;
        drawNetwork(); drawIndividual(); drawMean();
        $('curves').hidden = false;
        $('mean-curves').hidden = false;
        status('');
      } catch (error) {
        if (version === previewVersion) status(error.message, true);
      }
    }
    $('node').addEventListener('change', () => { drawNetwork(); drawIndividual(); });
    $('all-links').addEventListener('change', drawNetwork);
    function selectNode(target) {
      $('node').value = target.dataset.osNode;
      drawNetwork(); drawIndividual();
      $('network').querySelector(`[data-os-node="${CSS.escape($('node').value)}"]`).focus({preventScroll:true});
    }
    $('network').addEventListener('click', event => { const target=event.target.closest('[data-os-node]'); if(target) selectNode(target); });
    $('network').addEventListener('keydown', event => {
      const target=window.PolicyView.networkKeyTarget(event);
      if(target) selectNode(target);
    });
    $('mean-details').addEventListener('toggle', drawMean);

    return function refresh({immediate = false} = {}) {
      clearTimeout(previewTimer);
      const version = ++previewVersion;
      // Keep the offline chart at its current size while the new data loads.
      if (!rate) {
        $('curves').hidden = true;
        $('mean-curves').hidden = true;
      }
      if (immediate) return updatePreview(version);
      previewTimer = setTimeout(() => updatePreview(version), 250);
    };
  }
  window.SimulationPreview = Object.freeze({create});
})();
