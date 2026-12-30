/* Public GitHub Pages build. No study requests, credentials or visitor files are sent to a server. */
(() => {
  'use strict';
  const asset = file => new URL(file, document.baseURI).href;
  const files = {"n100:network_nodes": "preview-files/n100_estimation/store_roster.csv", "n100:network_edges": "preview-files/n100_estimation/store_links.csv", "n60:data": "preview-files/ipfn_N60_m30_seed331029_f0_m0_r0.npz", "n60:data_schema": "preview-files/data_schema.json", "lit_seed_policy:network_nodes": "preview-files/objects.csv", "lit_seed_policy:network_edges": "preview-files/relationships.csv", "lit_observational_peers:network_nodes": "preview-files/objects.csv", "lit_observational_peers:network_edges": "preview-files/relationships.csv", "lit_seed_alternative:network_nodes": "preview-files/objects.csv", "lit_seed_alternative:network_edges": "preview-files/relationships.csv", "customer_support_clarification:network_nodes": "preview-files/employees.csv", "customer_support_clarification:network_edges": "preview-files/collaboration.csv", "n60:preview_table": "preview-files/n60.csv", "lit_vaccine:preview_table": "preview-files/lit_vaccine.csv", "lit_school:preview_table": "preview-files/lit_school.csv", "lit_seed_policy:preview_table": "preview-files/lit_seed_policy.csv", "lit_observational_peers:preview_table": "preview-files/lit_observational_peers.csv", "partial_policy:preview_table": "preview-files/partial_policy.csv", "partial_mean_order:preview_table": "preview-files/partial_mean_order.csv", "dag_backdoor:preview_table": "preview-files/dag_backdoor.csv", "dag_frontdoor:preview_table": "preview-files/dag_frontdoor.csv", "lit_seed_alternative:preview_table": "preview-files/lit_seed_alternative.csv", "lit_school_clarification:preview_table": "preview-files/lit_school_clarification.csv", "lit_training_adjustment:preview_table": "preview-files/lit_training_adjustment.csv", "customer_support_clarification:preview_table": "preview-files/customer_support_clarification.csv", "n100:data": "preview-files/n100_estimation/data.npz", "n100:data_schema": "preview-files/n100_estimation/data_schema.json", "n60:network_nodes": "preview-files/network-examples/n60/objects.csv", "n60:network_edges": "preview-files/network-examples/n60/relationships.csv", "lit_vaccine:network_nodes": "preview-files/network-examples/lit_vaccine/objects.csv", "lit_vaccine:network_edges": "preview-files/network-examples/lit_vaccine/relationships.csv", "lit_school:network_nodes": "preview-files/network-examples/lit_school/objects.csv", "lit_school:network_edges": "preview-files/network-examples/lit_school/relationships.csv", "partial_policy:network_nodes": "preview-files/network-examples/partial_policy/objects.csv", "partial_policy:network_edges": "preview-files/network-examples/partial_policy/relationships.csv", "partial_mean_order:network_nodes": "preview-files/network-examples/partial_mean_order/objects.csv", "partial_mean_order:network_edges": "preview-files/network-examples/partial_mean_order/relationships.csv", "lit_school_clarification:network_nodes": "preview-files/network-examples/lit_school/objects.csv", "lit_school_clarification:network_edges": "preview-files/network-examples/lit_school/relationships.csv"};
  const methods = ["current_ipfn", "kernel-old", "kernel-new", "hinet", "hypersci", "tnet", "f-z2", "lin-z2", "causalpfn", "non-interference"];
  const modelKey = 'autocfm.preview-model.v1:' + new URL('.', document.baseURI).pathname;
  let preferences;
  // Only catalogue selections survive reloads. Never persist a key, a custom
  // endpoint, workspace or any free-form input in the public preview.
  function restoreModel(providers) {
    try {
      const saved = JSON.parse(localStorage.getItem(modelKey));
      // Preserve the selected platform when upgrading the public catalogue.
      if (saved && !saved.catalog) {
        const aliases = {sufe:'deepseek', deepseek:'deepseek_official', zhipu:'glm'};
        if (Object.hasOwn(aliases, saved.provider)) saved.provider = aliases[saved.provider];
      }
      if (typeof saved?.provider === 'string' && Object.hasOwn(providers,saved.provider)) {
        const p = providers[saved.provider];
        const model = p.models?.includes(saved.model) ? saved.model : p.model;
        return {configured:true,provider:saved.provider,model_settings:{model,base_url:p.base_url}};
      }
    } catch { /* Storage is optional. */ }
    return {configured:false};
  }
  window.addEventListener('storage', event => {
    if (event.key !== modelKey && event.key !== null) return;
    preferences = undefined;
    window.IDSettings?.refreshConnection();
  });
  const pending = new Map();
  function read(file) {
    if (!pending.has(file)) pending.set(file, fetch(asset(file+'?v=20261230-1')).then(r => {
      if (!r.ok) throw Error('无法读取预览资料。请刷新重试。');
      return r.json();
    }).catch(e => {pending.delete(file);throw e;}));
    return pending.get(file);
  }
  function exampleFile(id, role) {
    const path = files[id+':'+role];
    if (!path) throw Error('该示例未提供这份附件。');
    return asset(path);
  }
  const votes = new Set();
  function likes(body) {
    const key = 'autocfm-ui-preview:method-likes';
    try {
      const saved=JSON.parse(localStorage.getItem(key)||'[]');
      if(Array.isArray(saved)){votes.clear();for(const m of saved)if(methods.includes(m))votes.add(m);}
    } catch {}
    if(body && methods.includes(body.method_id)) {
      if(body.liked)votes.add(body.method_id);else votes.delete(body.method_id);
      try {localStorage.setItem(key,JSON.stringify([...votes]));} catch {}
    }
    return {methods:Object.fromEntries(methods.map(m=>[m,{liked:votes.has(m),count:Number(votes.has(m))}]))};
  }
  async function policy(id,budget) {
    const {network,meta,budgets,input_digest,initial_value,lower_is_better}=await read('preview-data/'+id+'-budgets.json');
    if(!Number.isInteger(budget)||budget<0||!Array.isArray(budgets[budget]))throw Error('预算超出示例范围。');
    const rows=window.PolicyView.exampleRows(budgets[budget].map(([idx,metric,indices,predicted_value,objective_gain])=>{
      if(!meta[idx] || !Array.isArray(indices) || indices.length>budget || new Set(indices).size!==indices.length ||
          !indices.every(i=>Number.isInteger(i)&&i>=0&&i<network.node_ids.length) ||
          !Number.isFinite(predicted_value)||!Number.isFinite(objective_gain))throw Error('示例名单或评分不完整。');
      const [method,title,description]=meta[idx];
      return {method,title,description,status:'complete',metric,predicted_value,objective_gain,
        selected_node_ids:indices.map(i=>network.node_ids[i])};
    }));
    if(!rows || !Number.isFinite(initial_value))throw Error('示例方法对照不完整，请刷新重试。');
    const chosen=rows[0].selected_node_ids;
    return {example_id:id,input_digest,state:'POLICY_DECIDED',request:{budget,method:'pfn'},
      decision:{method:'factual_pfn',factual_digest:input_digest,budget_mode:'at_most',budget_used:chosen.length,selected_node_ids:chosen},
      network:structuredClone(network),comparison:{rows,score_kind:'current_ipfn_prediction',
        factual_digest:input_digest,initial_value,lower_is_better}};
  }
  function policyDownload(inputs, policy) {
    const plans = policy.comparison.rows;
    const groups = plans.map(plan => new Set(plan.selected_node_ids));
    const rows = [['演示案例','预算上限','对象','演示资料',...plans.map(plan => plan.title)]];
    inputs.node_ids.forEach((id,i) => rows.push([inputs.title, policy.request.budget, id, inputs.profiles[i],
      ...groups.map(group => group.has(id) ? '入选' : '未入选')]));
    const cell = value => '"' + String(value).replaceAll('"','""') + '"';
    const csv = rows.map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
    return 'data:text/csv;charset=utf-8,' + encodeURIComponent('\uFEFF' + csv);
  }
  async function request(raw,body) {
    if(raw==='assets/identification/providers.json')return read(raw);
    const {pathname:path,searchParams:params}=new URL(raw,location.origin);
    const identification=['/api/start','/api/directed/start','/api/directed/review','/api/directed/clarify'].includes(path)||
      (path==='/api/action'&&['clarify','review','retry_reading','recheck','retry_review'].includes(body?.action));
    if(path==='/api/health'||path==='/api/credentials'||identification){
      const info=await read('preview-health.json');
      preferences ??= restoreModel(info.providers);
      if(path==='/api/health')return {...info,...preferences,features:[...(info.features||[]),'stop_identification']};
    }
    if(path==='/api/examples'){
      const health=await read('preview-health.json');
      return structuredClone([health.preview_example,...await read('examples.json')]);
    }
    if(path==='/api/credentials'){
      const {provider,settings}=body;
      if(!body.key?.trim()&&!body.reuse_key){
        preferences={configured:false};
        try { localStorage.removeItem(modelKey); } catch {}
        return {ok:true,configured:false};
      }
      const {providers}=await read('preview-health.json');
      if(!settings?.model||!settings.base_url||typeof provider!=='string'||!Object.hasOwn(providers,provider))
        throw Error('MODEL_SETTINGS_INVALID');
      if(!body.key?.trim()&&(!preferences.configured||provider!==preferences.provider||
          settings.base_url!==preferences.model_settings.base_url))
        throw Error('切换平台或服务地址后，请重新填写 API Key。');
      Object.assign(preferences,{configured:true,provider,model_settings:settings});
      const catalog = providers[provider];
      const model = catalog.models?.includes(settings.model) ? settings.model : catalog.model;
      try { localStorage.setItem(modelKey,JSON.stringify({provider,model,catalog:2})); } catch {}
      return {ok:true,configured:true};
    }
    if(identification&&(!preferences.configured||(body.provider&&body.provider!==preferences.provider)))
      throw Error('请先保存因果识别的模型连接和 API Key。');
    if(path==='/api/method-likes')return likes(body);
    if(path==='/api/example-policy'||path==='/api/example-estimation'){
      const id=params.get('id');
      if(!/^[a-z0-9_]+$/.test(id)||!(files[id+':preview_table']||(id==='n100'&&path==='/api/example-policy')))throw Error('未找到示例。');
      return path.endsWith('-policy')?policy(id,Number(params.get('budget')||NaN)):read('preview-data/'+id+'.json');
    }
    if(/^\/api\/(directed|offline-simulation|sequential)(\/|$)/.test(path))return window.PreviewSimulation.request(raw,body);
    if(path==='/api/stop'&&body?.route==='directed')return window.PreviewSimulation.request(raw,body);
    if(['/api/input-preview','/api/table-preview','/api/run','/api/start','/api/stop','/api/action'].includes(path))
      return window.PreviewReview.request(raw,body);
    throw Error('公开预览只演示内置案例。自定义数据计算需连接研究服务。');
  }
  function url(raw) {
    const {pathname,searchParams}=new URL(raw,location.origin);
    if(pathname==='/api/example-file')return exampleFile(searchParams.get('id'),searchParams.get('role'));
    if(pathname.startsWith('/api/directed/'))return window.PreviewSimulation.url(raw);
    return asset(raw.replace(/^\//,''));
  }
  window.AutoCFMAPI={request,url,exampleFile,policyDownload,clearToken(){}};
})();
