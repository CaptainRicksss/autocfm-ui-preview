/* The timeline displays the selected round from the session journal. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const defaults = Object.freeze({baseline:1,direct:1,spillover:1,interaction:1,nonlinear:1,noise:.5,seed:20261115,horizon:6});
  const presets = {default:{}, direct:{direct:1.8}, spillover:{spillover:1.8},
    heterogeneity:{baseline:1.8}, noise:{noise:.9}, interaction:{interaction:1.8,nonlinear:1.8}};
  const responseFields = ['baseline','direct','spillover','interaction','nonlinear','noise'];
  let session = null;
  let context = null;
  let historicalMean = '—';
  let round = 0;
  let budgetStep = null;
  let selectedNode = null;
  const num = v => Number(v).toFixed(4);
  const svg = (name,attrs={}) => {const node=document.createElementNS('http://www.w3.org/2000/svg',name);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);return node;};
  const el = (tag,text,cls) => {const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
  const record = () => session?.rounds[round-1];
  const population = () => session || context;
  let previewOpened = false;
  // A draft must not change the reference plots for the active experiment.
  const preview = window.SimulationPreview.create('online-preview-',
    '/api/sequential/preview', () => ({
      custom: session?.environment?.parameters ?? defaults,
      ...(session ? {source_from: session.demo_id} : {})
    }));
  function facts() {
    const r=record(), data=population();
    const historical=!session&&context ? context.node_ids.filter((_,i)=>context.treatment[i]===1) : [];
    const chosen=new Set(r?.execution?.executed_node_ids||historical);
    const exposed=new Set((data?.node_ids||[]).filter((id,i)=>!chosen.has(id)&&data.neighbors[i].some(n=>chosen.has(n))));
    return {r,chosen,exposed};
  }
  function positions() {
    const ids=population().node_ids;
    return ids.map((id,i)=>{const radius=185*Math.sqrt((i+.5)/ids.length), angle=i*2.3999632297;
      return {id,x:300+Math.cos(angle)*radius,y:235+Math.sin(angle)*radius};});
  }

  function network() {
    const target=$('sw-network');target.replaceChildren();
    const data=population();
    if(!data){target.append(el('p','正在载入个体关系网络…','sw-empty'));return;}
    const {r,chosen,exposed}=facts(), points=positions(), lookup=new Map(points.map(p=>[p.id,p]));
    const graph=svg('svg',{viewBox:'90 25 420 420',role:'group','aria-label':`关系网络，${points.length} 名个体；点击个体查看得分`});
    for(const p of points) for(const id of data.neighbors[Number(p.id)]||[]) {
      const q=lookup.get(id);if(!q||Number(q.id)<=Number(p.id))continue;
      const highlighted = selectedNode===p.id || selectedNode===q.id;
      graph.append(svg('line', {x1:p.x, y1:p.y, x2:q.x, y2:q.y,
        'data-source':p.id,'data-target':q.id,
        class:highlighted ? 'sw-exposure-edge' : 'sw-edge'}));
    }
    for(const p of points){
      const active=chosen.has(p.id), neighbor=exposed.has(p.id);
      const node=svg('g',{'data-node-id':p.id,tabindex:selectedNode===p.id?0:-1,role:'button','aria-pressed':String(selectedNode===p.id),class:'sw-node','aria-label':`个体 ${p.id}${active?'，接受干预':neighbor?'，邻居干预':''}`});
      node.append(svg('circle',{cx:p.x,cy:p.y,r:12,fill:'transparent'}));
      node.append(svg('circle',{cx:p.x,cy:p.y,r:active?7:5,class:active?'sw-selected-node':neighbor?'sw-exposed-node':'sw-neutral-node'}));
      if(active)node.append(svg('circle',{cx:p.x,cy:p.y,r:11,class:'sw-selected-ring'}));
      if(selectedNode===p.id)node.append(svg('circle',{cx:p.x,cy:p.y,r:14,class:'sw-focus-ring'}));
      const title=svg('title');title.textContent=`个体 ${p.id}${r?` · 模拟得分 ${num(r.feedback.outcomes[p.id])}`:!session?` · 历史观测结果 ${num(context.outcomes[Number(p.id)])}`:''}`;node.append(title);
      node.onclick=()=>selectNetworkNode(p.id);
      node.onkeydown=event=>{
        const next=window.PolicyView.networkKeyTarget(event);
        if(next)selectNetworkNode(next.dataset.nodeId);
      };
      graph.append(node);
    }
    target.append(graph);
  }
  function selectNetworkNode(id) {
    selectedNode=id;
    network();
    nodeInfo();
    $('sw-network').querySelector('[data-node-id][aria-pressed="true"]').focus({preventScroll:true});
  }
  function nodeInfo() {
    const {r,chosen}=facts();
    const data=population();
    if(!data||selectedNode===null){$('sw-node-info').textContent='点选个体，查看邻居、干预情况和得分。';return;}
    const index=Number(selectedNode),neighbors=data.neighbors[index]||[],count=neighbors.filter(n=>chosen.has(n)).length;
    const state=r?`本轮${chosen.has(selectedNode)?'接受干预':'未接受干预'} · ${count} 个相邻个体干预 · 模拟得分 ${num(r.feedback.outcomes[selectedNode])}`:
      !session?`历史样本${context.treatment[index]?'接受干预':'未接受干预'} · 历史观测结果 ${num(context.outcomes[index])}`:'模拟起点，等待本轮分配';
    $('sw-node-info').textContent=`个体 ${selectedNode} · ${neighbors.length} 个相邻个体 · ${state}`;
    $('store-node-select').value=selectedNode;
  }
  function draw() {
    const result = record();
    $('sw-selected-legend').textContent=session?'本轮干预':'历史干预';
    $('sw-related-legend').textContent='邻居干预';
    $('sw-neutral-legend').textContent = result||!session ? '均未干预' : '等待本轮分配';
    $('sw-average-label').textContent = session ? '本轮全网平均得分' : '历史全网平均得分';
    $('sw-average').textContent = result ? num(result.outcome_mean) : session ? '—' : historicalMean;
    $('sw-feedback-copy').textContent = result
      ? `第 ${round} 轮 · ${session.node_ids.length} 名个体的模拟得分均值`
      : session ? '运行首轮后显示全网平均得分。' : '历史样本中全网所有个体的平均得分。';
    if (population()) $('store-edge-note').textContent=`蓝线突出所选个体的关系，灰点表示自身与邻居均未干预。`;
    network();
    nodeInfo();
  }
  function parameters() {return Object.fromEntries(Object.keys(defaults).map(k=>[k,Number($(`seq-dgp-${k}`).value)]));}
  function budget() {const value=$('seq-round-budget').value;return value===''?null:Number(value);}
  function syncPreset() {
    const values = parameters();
    $('store-preset').value = Object.keys(presets).find(name =>
      responseFields.every(key => values[key] === (presets[name][key] ?? defaults[key]))) ?? 'custom';
  }
  function settingsSummary() {
    const preset = $('store-preset').selectedOptions[0]?.textContent;
    const horizon = $('seq-dgp-horizon').value;
    const status = $('sw-draft-status');
    const message = status.dataset.state === 'ready' ? '' : status.textContent;
    $('online-settings-summary').textContent = [preset, horizon && horizon + ' 轮', message].filter(Boolean).join(' · ');
  }
  function update(next, nextRound, retuned) {
    const newSession = !retuned && next?.demo_id !== session?.demo_id;
    if (newSession) selectedNode = next?.node_ids[0] ?? context?.node_ids[0] ?? null;
    session = next;
    round = nextRound;
    if(newSession&&next){
      const applied=next.environment?.parameters;
      if(applied)for(const k of Object.keys(defaults))$(`seq-dgp-${k}`).value=applied[k];
       else $('seq-dgp-horizon').value = next.total_steps;
      syncPreset();
    }
    $('seq-dgp-horizon').min = Math.max(1, session?.completed_rounds ?? 0);
    settingsSummary();
    if ((newSession || retuned) && previewOpened) preview({immediate: true});
    const config=session?.environment?.parameters;
    const key=session?`${session.demo_id}:${session.total_completed_steps}`:null;
    if (!retuned && key !== budgetStep) $('seq-round-budget').value = session?.next_budget ?? '';
    budgetStep = key;
    $('sw-active-parameters').textContent=config?JSON.stringify(config,null,2):session?'当前使用数据配套的原始响应参数。':'尚无运行记录。';
    draw();
  }
  function install(onDraft) {
    function draft() {
      syncPreset();
      onDraft();
      settingsSummary();
    }
    document.addEventListener('online-simulation-open', () => {
      if (previewOpened && $('online-preview-curves').querySelector('svg')) return;
      previewOpened = true;
      preview({immediate: true});
    });
    for (const key of Object.keys(defaults)) $(`seq-dgp-${key}`).addEventListener('input', draft);
    $('store-preset').onchange = () => {
      const preset = presets[$('store-preset').value];
      if (!preset) return;
      for (const key of responseFields) $(`seq-dgp-${key}`).value = preset[key] ?? defaults[key];
      draft();
    };
    $('seq-dgp-form').addEventListener('reset', event => {
      event.preventDefault();
      for (const [key, value] of Object.entries(defaults)) $(`seq-dgp-${key}`).value = value;
      draft();
    });
    $('store-node-select').onchange=()=>{selectedNode=$('store-node-select').value;network();nodeInfo();};
    window.AutoCFMAPI.request('/api/sequential/context').then(response=>{
      context=response.context;
      const outcomes = context.outcomes;
      historicalMean = outcomes.length ? num(outcomes.reduce((sum, score) => sum + score, 0) / outcomes.length) : '—';
      $('store-trial-mean').textContent = historicalMean;
      $('seq-round-budget').max=context.node_ids.length;
      const treated=context.treatment.reduce((a,b)=>a+b,0);
      $('store-trial-on').textContent=treated;
      $('store-trial-off').textContent=context.node_ids.length-treated;
      $('store-data-status').textContent=`${context.outcomes.length} 名个体有历史观测得分。`;
      $('store-node-select').replaceChildren(...context.node_ids.map(id=>{const o=el('option',`个体 ${id}`);o.value=id;return o;}));
      selectedNode=context.node_ids[0];draw();
    }).catch(()=>{$('store-data-status').textContent='历史样本数据暂未载入，请刷新重试。模拟仍可独立开始。';});
  }
  window.SequentialWorld=Object.freeze({update,install,parameters,budget,defaults,settingsSummary});
})();
