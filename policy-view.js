/* Offline Policy: recommendations use predictions; evaluation uses a verified simulator. */
(() => {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const finite = value => typeof value === 'number' && Number.isFinite(value);
  const num = value => finite(value) ? value.toFixed(4) : '—';
  const record = value => JSON.stringify(value).replace(/</g, '\\u003c');
  const names = {pfn:'冻结 PFN', greedy:'Greedy', local_swap:'Greedy + Local Swap',
    majority_greedy:'Majority-Ridge + Greedy', majority_swap:'Majority-Ridge + Greedy + Local Swap',
    continuous_poly_greedy:'Continuous-Poly-Ridge + Greedy', continuous_poly_swap:'Continuous-Poly-Ridge + Greedy + Local Swap',
    continuous_mlp_greedy:'Continuous-MLP + Greedy', continuous_mlp_swap:'Continuous-MLP + Greedy + Local Swap',
    catalog_exact:'簇降维 + 直接排序', random:'随机分配'};
  const greedy = ['逐个增加投放个体', '从空名单开始，逐个尝试所有未入选个体；估计的平均收益没有改善时停止，预算可以不用满。'];
  const swap = ['先增加，再尝试替换', '从同一估计器的 Greedy 名单出发，在预算内尝试增加、删除或交换个体，保留估计收益更高的方案。'];
  const methods = {
    pfn: ['联合考虑整个网络', 'PFN 使用冻结的预训练权重，结合公开观测、特征和网络预测响应，在预算内给出完整分配方案。'],
    greedy, local_swap:swap, majority_greedy:greedy, majority_swap:swap,
    continuous_poly_greedy:greedy, continuous_poly_swap:swap,
    continuous_mlp_greedy:greedy, continuous_mlp_swap:swap,
    catalog_exact: ['簇降维后，按评分直接排序', '对簇降维后的完整分配候选，按所用响应估计计算的全网平均收益直接排序，选择最高分方案。'],
    random: ['随机分配', '在预算上限内随机选择一份干预名单。'],
  };
  // The service groups catalog_exact with Majority-Ridge. Use the N100 tab
  // order for all examples and their CSVs, independent of response order.
  const exampleMethods = Object.keys(methods).filter(id=>id!=='greedy' && id!=='local_swap');
  function exampleRows(rows) {
    if (!Array.isArray(rows) || rows.length!==exampleMethods.length) return null;
    const byMethod = new Map(rows.map(row=>[row?.method,row]));
    if (!exampleMethods.every(id=>byMethod.has(id))) return null;
    return exampleMethods.map(id=>({...byMethod.get(id),title:names[id]}));
  }
  function people(ids, selectedNode, interactive = true) {
    if (!ids.length) return '<p>本次不干预</p>';
    if (!interactive) return `<p>${ids.map(esc).join('、')}</p>`;
    const buttons = ids.map(id => `<button type="button" data-pv-person="${esc(id)}" aria-label="查看个体 ${esc(id)}" aria-pressed="${id===selectedNode}">${esc(id)}</button>`);
    return `<p class="pv-people" role="group" aria-label="点击编号查看个体状态">${buttons.join('<span hidden>、</span>')}</p>`;
  }
  function comparison(report, interactive) {
    const evaluation = report?.evaluation;
    if (evaluation?.state !== 'AVAILABLE') return '<section class="pv-comparison"><h4>收益评价</h4><p class="pv-note">暂未获得模拟收益。</p></section>';
    const rows=evaluation.rows.filter(row=>methods[row.method]), complete=rows.filter(r=>r.status==='complete'&&finite(r.mean_reward));
    const ranked=[...complete].sort((a,b)=>b.mean_reward-a.mean_reward);
    const rawLo=Math.min(0,...complete.map(r=>r.mean_reward)),rawHi=Math.max(0,...complete.map(r=>r.mean_reward));
    const step=10**Math.floor(Math.log10(Math.max(Math.abs(rawLo),rawHi)||1));
    const lo=Math.floor(rawLo/step)*step, hi=rawHi>0?(Math.floor(rawHi/step)+1)*step:lo===0?1:0;
    const span=hi-lo||1, zero=-lo/span*100;
    return `<section class="pv-comparison" aria-label="仿真名单得分对照"><div class="pv-section-heading"><div><h4>各方案的全网预期平均得分</h4><p>各方法使用相同观测数据生成名单，再由同一个模拟环境评价。</p></div></div>
      <div class="pv-ranking" role="img" aria-label="按全网预期平均得分排列各方案">${ranked.map(row=>`<div data-pv-rank="${esc(row.method)}" class="pv-rank-row ${row.method==='pfn'?'pv-rank-pfn':''}"><span>${esc(names[row.method]||row.method)}${row.method==='pfn'?'<small>本模型</small>':''}</span><div class="pv-bar-space"><i class="pv-zero" data-pv-left="${zero}"></i><i class="pv-bar" data-pv-left="${Math.min(zero,(row.mean_reward-lo)/span*100)}" data-pv-width="${Math.abs(row.mean_reward)/span*100}"></i></div><b>${num(row.mean_reward)}</b></div>`).join('')}
      <div class="pv-rank-axis"><span></span><div>${[lo,lo+span/2,hi].map((v,i)=>`<span data-pv-left="${i*50}">${Number(v.toPrecision(3))}</span>`).join('')}</div><span>得分</span></div></div>
      <details class="pv-detail-table"><summary>查看得分与名单</summary><div class="pv-table-frame" tabindex="0" role="region" aria-label="模拟策略评价表"><table class="pv-table"><thead><tr><th scope="col">方法</th><th scope="col">全网预期平均得分</th><th scope="col">干预个体</th><th scope="col">完整名单</th></tr></thead><tbody>${rows.map(row=>`<tr data-pv-row="${esc(row.method)}"><th scope="row">${esc(names[row.method]||row.method)}</th><td>${num(row.mean_reward)}</td><td>${row.status==='complete'?row.treated_count:'—'}</td><td>${row.status==='complete'?`<details><summary>查看名单</summary>${people(row.selected_node_ids, undefined, interactive)}</details>`:'未完成'}</td></tr>`).join('')}</tbody></table></div></details>
      <p class="pv-note">每份名单的得分取全网个体预期得分的平均值。${report.protocol==='static_response_64_grouped_v1'?'各方法使用同一份 64 轮观测。同名估计器的 Greedy 与 Local Swap 共用一次拟合的响应；Majority-Ridge 还用于对 '+esc(report.catalog_size)+' 个簇降维候选直接排序。Continuous-Poly-Ridge 与 Continuous-MLP 使用连续邻居暴露比例。':'各方法在相同预算下选择名单，Greedy 与 Local Swap 使用同一份响应估计。'}</p></section>`;
  }
  function network(population,row,selectedNode,allLinks) {
    const chosen=new Set(row.selected_node_ids),ids=population.node_ids;
    const points=ids.map((id,i)=>({id,x:250+population.positions[i][0]*210,y:208+population.positions[i][1]*175}));
    const pointsById=new Map(points.map(p=>[p.id,p])), indexById=new Map(ids.map((id,i)=>[id,i]));
    const edges=points.flatMap((p,i)=>population.neighbors[i].flatMap(id=>{
      const q=pointsById.get(id);if(!q||indexById.get(id)<=i)return [];
      if(!allLinks&&p.id!==selectedNode&&q.id!==selectedNode)return [];
      return [`<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}" data-pv-source="${esc(p.id)}" data-pv-target="${esc(q.id)}" class="${p.id===selectedNode||q.id===selectedNode?'pv-link-focus':'pv-link'}"/>`];
    })).join('');
    const small = population.demo && ids.length <= 12;
    // Neighboring store centers can be just 11 SVG units apart.
    const hitRadius = population.archivedLayout ? 8 : 13;
    const nodes=points.map(p=>`<g tabindex="${p.id===selectedNode?0:-1}" role="button" aria-pressed="${p.id===selectedNode}" aria-label="个体 ${esc(p.id)}，${chosen.has(p.id)?'接受干预':'未接受干预'}" data-pv-node="${esc(p.id)}"><circle cx="${p.x}" cy="${p.y}" r="${hitRadius}" class="pv-node-hit"/><circle cx="${p.x}" cy="${p.y}" r="${small ? (chosen.has(p.id)?9:7) : (chosen.has(p.id)?6.5:4.5)}" class="${chosen.has(p.id)?'pv-node-on':'pv-node-off'}"/>${p.id===selectedNode?`<circle cx="${p.x}" cy="${p.y}" r="${small?13:11}" class="pv-node-focus"/>`:''}<title>个体 ${esc(p.id)}</title></g>`).join('');
    const label = population.archivedLayout ? '' : points.filter(p=>small || p.id===selectedNode).map(p=>
      `<text class="pv-node-label${p.id===selectedNode?'':' pv-node-muted'}" x="${p.x}" y="${p.y - (small?21:16)}" text-anchor="middle" aria-hidden="true">${esc(p.id)}</text>`).join('');
    return `<svg class="${small?'pv-small-network':''}" viewBox="0 0 500 416" role="group" aria-label="数据中的 ${ids.length} 名个体、${population.edge_count} 条网络关系">${edges}${nodes}${label}</svg>`;
  }
  function nodeDetail(population,row,node) {
    const index=population.node_ids.indexOf(node), neighbors=population.neighbors[index];
    const chosen=new Set(row.selected_node_ids),enabled=neighbors.filter(id=>chosen.has(id)).length;

    const score = row.node_outcomes?.[index];
    return `<h5>个体 ${esc(node)}</h5>
      ${population.demo ? `<p class="pv-profile">${esc(population.demo.profiles[index])}</p>` : ''}
      <dl>
        <div><dt>${esc(population.demo?.action || '干预安排')}</dt><dd>${population.demo ? (chosen.has(node)?'已入选':'未入选') : (chosen.has(node)?'接受干预':'未接受干预')}</dd></div>
        ${population.demo && !population.edge_count ? '' : `<div><dt>${population.demo?'入选邻居':'接受干预的邻居'}</dt><dd>${enabled} / ${neighbors.length} 个</dd></div>`}
        ${finite(score)?`<div><dt>个体预期得分</dt><dd>${num(score)}</dd></div>`:''}
      </dl>`;
  }
  function methodContent(id,rows,population,selectedNode,allLinks=false) {
    const [title,description]=methods[id] || [id, '按已有分配结果展示名单。'], row=rows.find(r=>r.method===id&&r.status==='complete');
    const selected=row?.selected_node_ids;
    const demo=population?.demo;
    const useSelectionLabels=demo && !population.archivedLayout;
    const score=finite(row?.predicted_value) ? ' 全网预测均值 '+num(row.predicted_value)+
      (finite(row.objective_gain)?'，相对零干预的增益 '+(row.objective_gain>0?'+':'')+num(row.objective_gain):'')+'。' : '';
    const lead=`<div class="pv-method-story"><h5>${esc(title)}</h5><p>${esc(row?.description || description)}${demo?'':score}</p></div>`;
    if(!row)return lead+`<p class="pv-note">${esc(rows.find(r=>r.method===id)?.reason||'这个方法尚未返回名单。')}</p>`;
    if(!population)return lead+`<p>${selected.length} 名个体入选。</p><details><summary>查看完整名单</summary>${people(selected, undefined, false)}</details>`;
    const initialNode = population.archivedLayout ? population.node_ids[0] : selected[0] ?? population.node_ids[0];
    const node = population.node_ids.find(id => String(id) === selectedNode) ?? initialNode;
    return `${lead}
      <div class="pv-network-workbench">
        <div class="pv-network-map${population.archivedLayout?' pv-archived-network':''}">
          ${network(population,row,node,allLinks)}
          <div class="pv-map-legend"><span><i class="pv-swatch-on"></i>${useSelectionLabels?'已入选':'接受干预'}</span><span><i class="pv-swatch-off"></i>${useSelectionLabels?'未入选':'未接受干预'}</span></div>
          ${demo && !population.edge_count ? '<span class="pv-grid-note">每个点代表一个模拟对象</span>' :
            `<label class="pv-all-links"><input type="checkbox" data-pv-all-links${allLinks?' checked':''}>查看全部 ${population.edge_count} 条网络关系</label>`}
        </div>
        <aside>
          <label class="pv-store-picker">查看个体
            <select data-pv-store-select>${population.node_ids.map(id=>`<option value="${esc(id)}"${id===node?' selected':''}>个体 ${esc(id)}</option>`).join('')}</select>
          </label>
          <div class="pv-store-details" role="status">${nodeDetail(population,row,node)}</div>
        </aside>
      </div>
      <details class="pv-allocation-record">
        <summary>查看这份完整名单（${selected.length} 名个体）</summary>
        ${people(selected,node)}
      </details>`;
  }
  function explorer(policy, population, evaluation, {view = {}, simulation, fromExample}) {
    const demo = population?.demo;
    // Compare all rosters on the same prediction surface, never a method's
    // internal estimator value or simulated outcomes.
    const scored=!demo && !simulation && policy.comparison?.score_kind==='current_ipfn_prediction';
    const rows = demo ? policy.comparison.rows : (policy.comparison?.rows || []).filter(row=>Object.hasOwn(methods,row.method)).map(row=>{
      const {method,status,selected_node_ids,reason}=row;
      if (status!=='complete'||!Array.isArray(selected_node_ids)) return {method,status:'failed',reason};
      return {method,status,selected_node_ids,...(scored?{predicted_value:row.predicted_value,objective_gain:row.objective_gain}:{})};
    });
    const primary = policy.request?.method || 'pfn';
    if (!rows.some(row => row.method === primary)) {
      rows.push({method:primary, status:'complete', selected_node_ids:policy.decision.selected_node_ids,
        ...(scored?{predicted_value:policy.decision.predicted_value,objective_gain:policy.decision.objective_gain}:{})});
    }
    if (evaluation) for (const row of rows) {
      row.node_outcomes = evaluation?.rows?.find(item => item.method === row.method)?.node_outcomes;
    }
    const method = rows.some(row => row.method === view.method) ? view.method : primary;
    const data = {rows, population};
    // N100 has no demo metadata. Keep example scores in the details only.
    const showHeaderScores=scored && !policy.example_id && !fromExample;
    const heading=demo?`<div class="pv-demo-head"><h4>方案对照 <span>· ${esc(demo.metric)}</span></h4>
        <a href="${esc(policy.download)}" download="${esc(policy.example_id)}-policy-${policy.request.budget}.csv">下载分配名单</a></div>
      <p class="pv-demo-note">${esc(demo.note)}</p>`:
      '<h4>查看推荐名单'+(showHeaderScores?' · 本次 iPFN 全网预测均值'+
        (finite(policy.comparison.initial_value)?'（零干预 '+num(policy.comparison.initial_value)+'）':''):'')+'</h4>';
    const tabs=Object.keys(methods).filter(id=>rows.some(row=>row.method===id)).map(id=>{
      const row=rows.find(row=>row.method===id);
      const suffix=showHeaderScores?' · '+(row.status==='complete'?num(row.predicted_value):'暂不可用'):'';
      return `<button type="button" data-pv-method="${id}" aria-pressed="${id===method}">${esc(names[id])}${suffix}</button>`;
    });
    const links=view.links ?? (!!demo && population.node_ids.length <= 12);
    return `<section class="pv-explorer${demo?' pv-demo':''}" data-pv-explorer>
      ${heading}
      <div class="pv-method-tabs" role="group" aria-label="查看已计算的分配方案">${tabs.join('')}</div>
      <div data-pv-method-content>${methodContent(method,rows,population,view.node,links)}</div>
      <script type="application/json" data-pv-method-data>${record(data)}</script>
    </section>`;
  }
  function result(policy, options={}) {
    const {simulation=false}=options;
    if(!policy||policy.state==='POLICY_REVIEW_REQUIRED')return '';
    if(policy.state!=='POLICY_DECIDED')return '<article class="pv-root"><h3>分配建议尚未完成</h3></article>';
    const decision = policy.decision;
    const evaluation = simulation ? policy.comparison?.evaluation : null;
    const population = evaluation?.population ?? policy.network;
    return `<article class="pv-root pv-result">
      <div class="pv-title-row"><h3>本次分配建议</h3>${simulation?'<span class="pv-update"></span>':population?.demo?'<span class="pv-demo-tag">合成演示</span>':''}</div>
      <dl class="pv-kpis"><div><dt>${population?.demo?'当前方案入选数':esc(names[policy.request?.method] || 'PFN')+' 推荐个体'} / 预算上限</dt><dd><span data-pv-count>${decision.selected_node_ids.length}</span> <small>/ ${esc(policy.request?.budget??'—')}</small></dd></div></dl>
      ${explorer(policy, population, evaluation, options)}
      ${simulation?comparison(policy.comparison, !!population):''}</article>`;
  }
  // Keep the current exploration independent of the newly computed allocation.
  function updateSimulation(root, policy) {
    const view = {
      method: root.querySelector('[data-pv-method][aria-pressed="true"]')?.dataset.pvMethod,
      node: root.querySelector('[data-pv-store-select]')?.value,
      links: root.querySelector('[data-pv-all-links]')?.checked
    };
    const next = document.createElement('template');
    next.innerHTML = result(policy, {simulation:true, view});
    const content = next.content;
    const scrollPositions = [];
    const active = document.activeElement;
    let restore;
    for (const before of root.querySelectorAll('details[open], details:focus-within')) {
      const method = before.closest('[data-pv-row]')?.dataset.pvRow;
      const selector = method ? `[data-pv-row="${CSS.escape(method)}"] details`
        : before.matches('.pv-detail-table') ? '.pv-detail-table' : '.pv-allocation-record';
      const after = content.querySelector(selector);
      if (!after) continue;
      after.open = before.open;
      const list = before.querySelector(':scope > .pv-people');
      if (list?.scrollTop) scrollPositions.push([after.querySelector('.pv-people'), list.scrollTop]);
      if (before.querySelector('summary') === active) restore = after.querySelector('summary');
      if (list?.contains(active)) {
        restore = after.querySelector(`[data-pv-person="${CSS.escape(active.dataset.pvPerson)}"]`) || after.querySelector('summary');
      }
    }
    if (root.contains(active)) {
      const selector = active.matches('[data-pv-method]') ? '[data-pv-method][aria-pressed="true"]'
        : active.matches('[data-pv-node]') ? '[data-pv-node][aria-pressed="true"]'
        : ['[data-pv-store-select]', '[data-pv-all-links]', '.pv-table-frame', '.pv-comparison'].find(s=>active.matches(s));
      if (selector) restore = content.querySelector(selector);
      if (selector === '.pv-comparison' && restore) restore.tabIndex = -1;
    }
    const scrollLeft = root.querySelector('.pv-table-frame')?.scrollLeft;
    root.replaceChildren(content);
    if (scrollLeft) root.querySelector('.pv-table-frame')?.scrollTo({left:scrollLeft});
    mount(root);
    for (const [list, top] of scrollPositions) if (list) list.scrollTop = top;
    restore?.focus({preventScroll:true});
  }
  // Roving focus gives every policy network a single tab stop. Its node list
  // follows the same individual order as the corresponding drop-down.
  function networkKeyTarget(event) {
    if(event.altKey||event.ctrlKey||event.metaKey)return null;
    const node=event.target.closest('g[role="button"]');
    if(!node)return null;
    const nodes=[...node.parentElement.querySelectorAll('g[role="button"]')];
    const current=nodes.indexOf(node);
    let index=current;
    switch(event.key){
      case 'ArrowLeft': case 'ArrowUp': index=current-1;break;
      case 'ArrowRight': case 'ArrowDown': index=current+1;break;
      case 'Home': index=0;break;
      case 'End': index=nodes.length-1;break;
      case 'Enter': case ' ': break;
      default:return null;
    }
    event.preventDefault();
    return nodes[(index+nodes.length)%nodes.length];
  }
  function syncSelection(explorer) {
    const result = explorer.closest('.pv-result');
    const method = explorer.querySelector('[data-pv-method][aria-pressed="true"]').dataset.pvMethod;
    const node = explorer.querySelector('[data-pv-store-select]')?.value;
    for (const item of result.querySelectorAll('[data-pv-row], [data-pv-rank]')) {
      const current = (item.dataset.pvRow || item.dataset.pvRank) === method;
      item.setAttribute('aria-current', String(current));
    }
    const matches = node == null ? '' : `, [data-pv-person="${CSS.escape(node)}"]`;
    for (const person of result.querySelectorAll(`[data-pv-person][aria-pressed="true"]${matches}`)) {
      const row = person.closest('[data-pv-row]');
      const selected = person.dataset.pvPerson === node && (!row || row.dataset.pvRow === method);
      person.setAttribute('aria-pressed', String(selected));
      if (selected && !row && person.closest('details').open) {
        const list = person.parentElement;
        if (person.offsetTop < list.scrollTop || person.offsetTop + person.offsetHeight > list.scrollTop + list.clientHeight) {
          list.scrollTop = person.offsetTop - (list.clientHeight - person.offsetHeight) / 2;
        }
      }
    }
  }
  // Switch strategies only when needed. Selecting a person keeps the open
  // roster, keyboard focus and the "all links" control in place.
  function selectStore(explorer, node, method) {
    const {rows, population} = JSON.parse(explorer.querySelector('[data-pv-method-data]').textContent);
    const current = explorer.querySelector('[data-pv-method][aria-pressed="true"]').dataset.pvMethod;
    const picker = explorer.querySelector('[data-pv-store-select]');
    const links = explorer.querySelector('[data-pv-all-links]')?.checked ?? explorer.dataset.pvShowAllLinks === 'true';
    // A tab change follows the new roster's first store unless the user
    // has explicitly selected a store to compare across methods.
    if (method == null || population?.demo || !explorer.closest('#policy-result')) node ??= picker?.value;
    node ??= explorer.dataset.pvSelectedStore;
    method ??= current;
    if (node != null) explorer.dataset.pvSelectedStore = node;
    explorer.dataset.pvShowAllLinks = String(links);
    if (current !== method) {
      const record = explorer.querySelector('.pv-allocation-record');
      for (const button of explorer.querySelectorAll('[data-pv-method]')) {
        button.setAttribute('aria-pressed', String(button.dataset.pvMethod === method));
      }
      explorer.querySelector('[data-pv-method-content]').innerHTML = methodContent(method, rows, population, node, links);
      if (population?.demo) explorer.closest('.pv-result').querySelector('[data-pv-count]').textContent =
        rows.find(row=>row.method===method).selected_node_ids.length;
      const next = explorer.querySelector('.pv-allocation-record');
      if (next && record?.open) next.open = true;
    } else if (picker) {
      const row = rows.find(item => item.method === method);
      node = population.node_ids.find(id => String(id) === node);
      if (node == null) return;
      picker.value = node;
      explorer.querySelector('.pv-network-map svg').outerHTML = network(population, row, node, links);
      explorer.querySelector('.pv-store-details').innerHTML = nodeDetail(population, row, node);
    }
    syncSelection(explorer);
  }
  function selectNetworkNode(node) {
    const explorer = node.closest('[data-pv-explorer]');
    selectStore(explorer, node.dataset.pvNode);
    explorer.querySelector('[data-pv-node][aria-pressed="true"]').focus({preventScroll:true});
  }
  // Transparent hit areas overlap in dense graphs. Resolve pointer clicks by
  // centre distance in SVG coordinates, keeping keyboard activation on its target.
  function clickedNode(event, target) {
    const svg = target.ownerSVGElement;
    if (!event.detail || !svg) return target;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    let nearest = target, best = Infinity;
    for (const hit of svg.querySelectorAll('.pv-node-hit')) {
      const distance = (hit.cx.baseVal.value - point.x) ** 2 + (hit.cy.baseVal.value - point.y) ** 2;
      if (distance < best) {
        nearest = hit.parentNode;
        best = distance;
      }
    }
    return nearest;
  }
  document.addEventListener('click', event => {
    const summary = event.target.closest('.pv-allocation-record > summary');
    if (summary && !summary.parentElement.open) {
      const explorer = summary.closest('[data-pv-explorer]');
      requestAnimationFrame(() => {
        if (!summary.isConnected || !summary.parentElement.open) return;
        syncSelection(explorer);
        explorer.querySelector('[data-pv-method-content]').scrollIntoView({block:'nearest'});
      });
      return;
    }
    const person = event.target.closest('[data-pv-person]');
    if (person) {
      const explorer = person.closest('.pv-result').querySelector('[data-pv-explorer]');
      const row = person.closest('[data-pv-row]');
      selectStore(explorer, person.dataset.pvPerson, row?.dataset.pvRow);
      person.dispatchEvent(new CustomEvent('policy-person-selected', {bubbles:true, detail:person.dataset.pvPerson}));
      if (row) {
        explorer.querySelector('.pv-method-tabs').scrollIntoView({block:'start'});
        explorer.querySelector('[data-pv-node][aria-pressed="true"]')?.focus({preventScroll:true});
      }
      explorer.querySelector('[data-pv-method-content]').scrollIntoView({block:'nearest'});
      return;
    }
    const method = event.target.closest('[data-pv-method]');
    if (method) selectStore(method.closest('[data-pv-explorer]'), undefined, method.dataset.pvMethod);
    const node = event.target.closest('[data-pv-node]');
    if (node) selectNetworkNode(clickedNode(event, node));
  });
  document.addEventListener('change', event => {
    if (event.target.matches('[data-pv-store-select], [data-pv-all-links]')) {
      selectStore(event.target.closest('[data-pv-explorer]'));
    }
  });
  document.addEventListener('keydown', event => {
    if (!event.target.closest('[data-pv-node]')) return;
    const node = networkKeyTarget(event);
    if (node) selectNetworkNode(node);
  });
  function mount(root=document) {
    root.querySelectorAll('[data-pv-explorer]').forEach(syncSelection);
    root.querySelectorAll('[data-pv-left]').forEach(node=>{node.style.left=`${Number(node.dataset.pvLeft)}%`;if(node.dataset.pvWidth!==undefined)node.style.width=`${Number(node.dataset.pvWidth)}%`;});
  }
  new MutationObserver(changes=>{for(const change of changes)for(const node of change.addedNodes)if(node.nodeType===1)mount(node);}).observe(document.documentElement,{childList:true,subtree:true});
  window.PolicyView=Object.freeze({result,mount,networkKeyTarget,updateSimulation,exampleRows});
})();
