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
  function comparison(report) {
    const evaluation = report?.evaluation;
    if (evaluation?.state !== 'AVAILABLE') return '<section class="pv-comparison"><h4>收益评价</h4><p class="pv-note">暂未获得模拟收益。</p></section>';
    const rows=evaluation.rows.filter(row=>methods[row.method]), complete=rows.filter(r=>r.status==='complete'&&finite(r.mean_reward));
    const ranked=[...complete].sort((a,b)=>b.mean_reward-a.mean_reward);
    const rawLo=Math.min(0,...complete.map(r=>r.mean_reward)),rawHi=Math.max(0,...complete.map(r=>r.mean_reward));
    const step=10**Math.floor(Math.log10(Math.max(Math.abs(rawLo),rawHi)||1));
    const lo=Math.floor(rawLo/step)*step, hi=rawHi>0?(Math.floor(rawHi/step)+1)*step:lo===0?1:0;
    const span=hi-lo||1, zero=-lo/span*100;
    return `<section class="pv-comparison" aria-label="仿真名单得分对照"><div class="pv-section-heading"><div><h4>各方案的全网预期平均得分</h4><p>各方法使用相同观测数据生成名单，再由同一个模拟环境评价。</p></div></div>
      <div class="pv-ranking" role="img" aria-label="按全网预期平均得分排列各方案">${ranked.map(row=>`<div class="pv-rank-row ${row.method==='pfn'?'pv-rank-pfn':''}"><span>${esc(names[row.method]||row.method)}${row.method==='pfn'?'<small>本模型</small>':''}</span><div class="pv-bar-space"><i class="pv-zero" data-pv-left="${zero}"></i><i class="pv-bar" data-pv-left="${Math.min(zero,(row.mean_reward-lo)/span*100)}" data-pv-width="${Math.abs(row.mean_reward)/span*100}"></i></div><b>${num(row.mean_reward)}</b></div>`).join('')}
      <div class="pv-rank-axis"><span></span><div>${[lo,lo+span/2,hi].map((v,i)=>`<span data-pv-left="${i*50}">${Number(v.toPrecision(3))}</span>`).join('')}</div><span>得分</span></div></div>
      <details class="pv-detail-table"><summary>查看得分与名单</summary><div class="pv-table-frame" tabindex="0" role="region" aria-label="模拟策略评价表"><table class="pv-table"><thead><tr><th scope="col">方法</th><th scope="col">全网预期平均得分</th><th scope="col">干预个体</th><th scope="col">完整名单</th></tr></thead><tbody>${rows.map(row=>`<tr><th scope="row">${esc(names[row.method]||row.method)}</th><td>${num(row.mean_reward)}</td><td>${row.status==='complete'?row.treated_count:'—'}</td><td>${row.status==='complete'?`<details><summary>查看名单</summary><p>${row.selected_node_ids.map(esc).join('、')||'本次不干预'}</p></details>`:'未完成'}</td></tr>`).join('')}</tbody></table></div></details>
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
    const nodes=points.map(p=>`<g tabindex="0" role="button" aria-pressed="${p.id===selectedNode}" aria-label="个体 ${esc(p.id)}，${chosen.has(p.id)?'接受干预':'未接受干预'}" data-pv-node="${esc(p.id)}"><circle cx="${p.x}" cy="${p.y}" r="13" class="pv-node-hit"/><circle cx="${p.x}" cy="${p.y}" r="${chosen.has(p.id)?6.5:4.5}" class="${chosen.has(p.id)?'pv-node-on':'pv-node-off'}"/>${p.id===selectedNode?`<circle cx="${p.x}" cy="${p.y}" r="11" class="pv-node-focus"/>`:''}<title>个体 ${esc(p.id)}</title></g>`).join('');
    return `<svg viewBox="0 0 500 416" role="group" aria-label="数据中的 ${ids.length} 名个体、${population.edge_count} 条网络关系">${edges}${nodes}</svg>`;
  }
  function nodeDetail(population,row,node) {
    const index=population.node_ids.indexOf(node), neighbors=population.neighbors[index];
    const chosen=new Set(row.selected_node_ids),enabled=neighbors.filter(id=>chosen.has(id)).length;

    return `<div class="pv-store-details"><h5>个体 ${esc(node)}</h5><dl><div><dt>干预安排</dt><dd>${chosen.has(node)?'接受干预':'未接受干预'}</dd></div><div><dt>接受干预的邻居</dt><dd>${enabled} / ${neighbors.length} 个</dd></div></dl></div>`;
  }
  function methodContent(id,rows,population,selectedNode,allLinks=false) {
    const [title,description]=methods[id] || [id, '按已有分配结果展示名单。'], row=rows.find(r=>r.method===id&&r.status==='complete');
    const selected=row?.selected_node_ids;
    const lead=`<div class="pv-method-story"><h5>${esc(title)}</h5><p>${esc(description)}</p></div>`;
    if(!row)return lead+`<p class="pv-note">${esc(rows.find(r=>r.method===id)?.reason||'这个方法尚未返回名单。')}</p>`;
    if(!population)return lead+`<p>${selected.length} 名个体入选。</p><details><summary>查看完整名单</summary><p>${selected.map(esc).join('、')||'本次不干预'}</p></details>`;
    const node=population.node_ids.includes(selectedNode)?selectedNode:selected[0]??population.node_ids[0];
    return `${lead}<div class="pv-network-workbench"><div class="pv-network-map">${network(population,row,node,allLinks)}<div class="pv-map-legend"><span><i class="pv-swatch-on"></i>接受干预</span><span><i class="pv-swatch-off"></i>未接受干预</span></div><label class="pv-all-links"><input type="checkbox" data-pv-all-links${allLinks?' checked':''}>查看全部 ${population.edge_count} 条网络关系</label></div><aside><label class="pv-store-picker">查看个体<select data-pv-store-select>${population.node_ids.map(id=>`<option value="${esc(id)}"${id===node?' selected':''}>个体 ${esc(id)}</option>`).join('')}</select></label>${nodeDetail(population,row,node)}</aside></div><details class="pv-allocation-record"><summary>查看这份完整名单（${selected.length} 名个体）</summary><p>${selected.map(esc).join('、')||'本次不干预'}</p></details>`;
  }
  function explorer(policy, population) {
    const rows = (policy.comparison?.rows || []).filter(row=>methods[row.method]).map(({method, status, selected_node_ids, reason}) =>
      ({method, status, selected_node_ids, reason}));
    const method = policy.request?.method || 'pfn';
    if (!rows.some(row => row.method === method)) {
      rows.push({method, status:'complete', selected_node_ids:policy.decision.selected_node_ids});
    }
    const data = {rows, population};
    return `<section class="pv-explorer" data-pv-explorer>
      <h4>查看推荐名单</h4>
      <div class="pv-method-tabs" role="group" aria-label="查看已计算的分配方案">${Object.keys(methods).filter(id=>rows.some(row=>row.method===id)).map(id=>`<button type="button" data-pv-method="${id}" aria-pressed="${id===method}">${esc(names[id])}</button>`).join('')}</div>
      <div data-pv-method-content>${methodContent(method,rows,population)}</div>
      <script type="application/json" data-pv-method-data>${record(data)}</script>
    </section>`;
  }
  function result(policy, {compact=false, simulation=false}={}) {
    if(!policy||policy.state==='POLICY_REVIEW_REQUIRED')return '';
    if(policy.state!=='POLICY_DECIDED')return '<article class="pv-root"><h3>分配建议尚未完成</h3></article>';
    const decision = policy.decision;
    const population = simulation ? policy.comparison?.evaluation?.population : policy.network;
    return `<article class="pv-root pv-result${compact?' pv-compact':''}">
      <div class="pv-title-row"><h3>本次分配建议</h3></div>
      <dl class="pv-kpis"><div><dt>推荐个体 / 预算上限</dt><dd>${decision.selected_node_ids.length} <small>/ ${esc(policy.request?.budget??'—')}</small></dd></div></dl>
      ${explorer(policy, population)}
      ${simulation?comparison(policy.comparison):''}</article>`;
  }
  function selectStore(root,node) {
    const data=JSON.parse(root.querySelector('[data-pv-method-data]').textContent);
    const method=root.querySelector('[data-pv-method][aria-pressed="true"]').dataset.pvMethod;
    root.dataset.pvSelectedStore=node;
    root.querySelector('[data-pv-method-content]').innerHTML=methodContent(method,data.rows,data.population,node,root.dataset.pvShowAllLinks==='true');
    mount(root);
  }
  document.addEventListener('click',event=>{
    const method=event.target.closest('[data-pv-method]');
    if(method){
      const root=method.closest('[data-pv-explorer]'),data=JSON.parse(root.querySelector('[data-pv-method-data]').textContent);
      root.querySelectorAll('[data-pv-method]').forEach(button=>button.setAttribute('aria-pressed',String(button===method)));
      root.querySelector('[data-pv-method-content]').innerHTML=methodContent(method.dataset.pvMethod,data.rows,data.population,root.dataset.pvSelectedStore,root.dataset.pvShowAllLinks==='true');
      mount(root);
    }
    const node=event.target.closest('[data-pv-node]');
    if(node){const root=node.closest('[data-pv-explorer]'),id=node.dataset.pvNode;selectStore(root,id);root.querySelector(`[data-pv-node="${CSS.escape(id)}"]`).focus({preventScroll:true});}

  });
  document.addEventListener('change',event=>{
    if(event.target.matches('[data-pv-store-select]')){const root=event.target.closest('[data-pv-explorer]');selectStore(root,event.target.value);root.querySelector('[data-pv-store-select]').focus({preventScroll:true});}
    if(event.target.matches('[data-pv-all-links]')){const root=event.target.closest('[data-pv-explorer]');root.dataset.pvShowAllLinks=String(event.target.checked);selectStore(root,root.querySelector('[data-pv-store-select]').value);root.querySelector('[data-pv-all-links]').focus({preventScroll:true});}
  });
  document.addEventListener('keydown',event=>{
    const node=event.target.closest('[data-pv-node]');
    if(node&&(event.key==='Enter'||event.key===' ')){event.preventDefault();const root=node.closest('[data-pv-explorer]'),id=node.dataset.pvNode;selectStore(root,id);root.querySelector(`[data-pv-node="${CSS.escape(id)}"]`).focus({preventScroll:true});}
  });
  function mount(root=document) {
    root.querySelectorAll('[data-pv-left]').forEach(node=>{node.style.left=`${Number(node.dataset.pvLeft)}%`;if(node.dataset.pvWidth!==undefined)node.style.width=`${Number(node.dataset.pvWidth)}%`;});
  }
  new MutationObserver(changes=>{for(const change of changes)for(const node of change.addedNodes)if(node.nodeType===1)mount(node);}).observe(document.documentElement,{childList:true,subtree:true});
  window.PolicyView=Object.freeze({result,mount});
})();
