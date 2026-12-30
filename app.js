'use strict';
const $=s=>document.querySelector(s), esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let csrf='', examples=[], selected=null, runId=null, timer=null, current=null, reviewSignature='', reviewSubmitting=false, querySubmitting=false, serviceFeatures=[], conditionTerms={}, coverageInfo=null;
let startSubmitting=false, policySubmitting=false, policyInputRun='', policyNavigationKey='', inputTouched=false;
let providerCatalog={}, savedConnection=null, providerSettingsDirty=false, displayedConnection='';
let resultViewKey='', pendingBaseline=null, policyResultMarkup='', policyDraftEdited=false;
let pendingEstimate=null, estimationActionError=null, estimationNavigationKey='';
$('#calculate-baselines').onclick=async()=>{
 if(window.EstimationExample?.active)return window.EstimationExample.compare();
 if(window.DirectEstimation?.complete)return window.DirectEstimation.compare();
 if(!current||window.AutoCFMProject?.isStale()||pendingBaseline||current.baseline_busy||current.busy)return;
 const submission={id:runId,reconnecting:false};
 pendingBaseline=submission;
 renderBaselineControls(current);
 try{await api('/api/action',{id:submission.id,action:'baselines'});}
 catch(e){
  if(pendingBaseline!==submission)return;
  pendingBaseline=null;
  renderBaselineControls(current);
  $('#baseline-status').textContent=e.message;
  return;
 }
 if(pendingBaseline===submission&&runId===submission.id)await poll();
};
const names={POINT:'可点识别',PARTIAL:'可确定上下界',NEEDS_INPUT:'需要补充信息',CHECK_BLOCKED:'审核未通过',REVIEW_REQUIRED:'等待研究者审核',READING_RECHECK_REQUIRED:'读取需要复核',UNSUPPORTED:'当前方法未覆盖',ADAPTER_NOT_CONNECTED:'此类问题暂未接通',NO_ADAPTER:'估计目标未接通',ESTIMATED:'估计已完成',FAILED:'本次执行未完成'};
const stageNames={PREPARING:'整理输入',READING:'读取业务',SELECT_QUERY:'选择问题',REVIEW_REQUIRED:'等待核对',READING_FACTS:'读取事实',IDENTIFYING:'计算并验证识别结果',ESTIMATING:'效应估计',RESULT:'执行结束',STOPPED:'本次分析已停止'};
Object.assign(stageNames,{PREPARING_POLICY:'准备策略确认',POLICY_PREPARING:'准备策略确认',POLICY_OPTIMIZING:'计算策略',POLICY:'计算策略'});
Object.assign(stageNames,{DIRECT_DRAFT:'模型起草识别答案',DIRECT_READ:'核对原文与研究目标',DIRECT_AUDIT:'后台复核材料与条件',IDENTIFICATION:'数学库识别与证书核验'});
Object.assign(stageNames,{A0:'读取研究问题',FACT:'读取研究安排与资料',FACT_RECHECK:'按核对意见重新读取',
 RESEARCH_USE:'核对研究用途',EXTERNAL_DISCLOSURE:'核对材料发送授权',QUERY_SELECTION:'选择研究问题',
 FIELD_REVIEW:'核对读取内容',METHOD_READING_REVIEW:'核对方法适用范围',PLAN_REVIEW:'核对计算目标',
 READING_RECHECK:'核对读取分歧',READING_CHANGE_REVIEW:'核对重新读取的结果',SCIENCE_REVIEW:'确认研究假设',
 INFORMATION_REVIEW:'核对信息来源',MATERIAL_REVIEW:'核对研究材料',NOTE_REVIEW:'核对材料说明',
 CONFLICT_REVIEW:'核对材料中的分歧',CLARIFICATION:'补充必要信息',DATA_ALIGNMENT:'核对估计数据',
 DATA_INPUT:'准备数据',PROVIDER_INPUT:'继续效应估计',ESTIMATION_ADMISSION:'检查能否继续估计',POLICY_PURPOSE:'确认策略目标'});
function activityMessage(event){
 const match=String(event?.message||'').match(/^([A-Z][A-Z_0-9]*) · ([A-Z][A-Z_0-9]*)$/);
 if(!match)return event?.message||stageNames[event?.stage]||'流程状态已更新';
 const statuses={READY:'待执行',RUNNING:'进行中',NEEDS_CONFIRMATION:'待核对',NEEDS_SELECTION:'待选择',
  NEEDS_INPUT:'待补充',NEEDS_RETRY:'等待重试',WAITING:'等待处理',COMPLETED:'已完成',
  UNSUPPORTED:'当前方法不支持',FAILED:'未完成',BLOCKED:'未通过',CANCELLED:'已取消'};
 return `${stageNames[match[1]]||'流程处理'}：${statuses[match[2]]||'状态已更新'}`;
}
function activityEvents(events){
 // Parent/child callbacks can report the same transition. Collapse only
 // adjacent duplicates; a later reread of the same stage remains visible.
 const unique=events.filter((event,index)=>{
  const previous=events[index-1];
  return previous?.stage!==event.stage||previous.message!==event.message;
 });
 return unique.filter((event,index)=>{
  const next=unique[index+1];
  if(event.message===event.stage+' · READY'&&next?.stage===event.stage&&next.message===event.stage+' · RUNNING')return false;
  return true;
 });
}
const labels={query:'业务目标与研究结构',source:'事实及来源',notes:'备注与缺项',information:'总体信息来源',plan:'目标与方法计划',data:'估计数据检查',binding:'数据与研究变量对应',science:'识别条件',field_role:'字段归属',value_state:'取值与确定程度',source_coverage:'引用是否完整',assignment_outcome_independence:'完整分配与潜在结果独立',consistency:'观察结果与实际完整安排一致',finite_conditional_means:'条件均值存在且有限',network_fixed_before_treatment:'网络在处理前固定',fixed_conditioning_matches_reviewed_query:'固定背景与已确认问题一致',conditioning_is_only_fixed_pretreatment_study_background:'背景仅限固定处理前条件',node_feature_order_and_original_outcome_scale:'节点、特征顺序及原始结果尺度一致',data_population_treatment_outcome_and_fixed_context_match:'数据与目标的对象、变量和背景一致',outcome_observation_ignorable_for_estimator:'结果观测机制符合估计要求',preprocessing_and_frozen_model_applicability_reviewed:'已核对预处理和冻结模型适用范围'};
const choiceLabels={PENDING:'待核对',ACCEPTED:'确认',REJECTED:'拒绝',MATERIAL_GAP:'原材料确实缺项',READING_ERROR:'模型读取错误',NONBLOCKING_COMMENT:'不阻断的说明',DEFER_TO_MATHEMATICS:'交由数学检查',REPRESENTED:'已在事实中保留',SOURCE_STATES_MISSING:'原文明示缺失',OMITTED_ESTIMATION_NOTE:'遗漏的纯估计说明'};
Object.assign(labels,{
 selected_query_matches_native_target:'将要计算的目标，是否仍是用户提出的问题？',
 complete_model_and_constraints_preserved:'全部已有信息与限制是否完整保留？',
 method_requests_and_projections_preserved:'交给定理的对象与信息转换是否正确？',
 target_policy_population_and_weights:'政策、评价名单与权重是否对应原问？',
 network_assignment_and_variable_meaning:'网络、随机分配与变量含义是否对应材料？',
 all_information_and_restrictions_preserved:'总体信息和科学限制是否完整交接？',
 source_entailment:'原文是否支持这里采用的解释？',
 known_assignment_law:'分配规则已明确，包括联合安排的概率',
 full_vector_randomization:'完整分配向量与潜在结果独立',
 fixed_pretreatment_network:'合作网络在处理前确定并固定',
 finite_conditional_first_moments:'所需条件均值存在且有限',
 a4_source_0:'总体信息声明 1：可用范围与来源已确认',
 target_kind_and_comparison:'效应类别与比较两端保持一致',
 treatment_same_variable_and_0_1_coding_without_transformation:'数据与研究使用同一个处理变量和 0/1 编码',
 outcome_same_variable_units_scale_and_direction_without_transformation:'结果变量、单位、尺度和方向完全对应',
 context_same_fixed_pretreatment_background_without_added_selection:'固定背景对应，未增加新的筛选条件'
});
const methodNames={R1B_FULL_ASSIGNMENT:'完整分配识别',R1A_COMPOSITION:'局部效应组合识别',R2_MEAN_SUFFICIENCY:'均值充分性识别'};
async function api(path,body,options){return window.AutoCFMAPI.request(path,body,options);}
function message(text,error=false){$('#input-message').textContent=text;$('#input-message').className='message'+(error?' error':'');}
function syncProviderOptions(h){
 const select=$('#provider'), providers=h.providers||{}, prior=select.value;
 providerCatalog=providers;savedConnection=h;
 const html=Object.entries(providers).map(([id,p])=>`<option value="${esc(id)}">${esc(p.label||p.model||id)}</option>`).join('');
 if(select.innerHTML!==html)select.innerHTML=html;
 const configured=h.configured&&providers[h.provider]?h.provider:null;
 select.value=(!connectionEdited()&&configured) || (providers[prior]?prior:null) || configured || Object.keys(providers)[0] || '';
}
function connectionFields(force=false){
 const id=$('#provider').value,p=providerCatalog[id]||{},h=savedConnection||{};
 const config=h.configured&&h.provider===id?{...p,...h.model_settings}:p;
 const signature=id+JSON.stringify(config);
 if(force||(!connectionEdited()&&displayedConnection!==signature)){
  const models=p.models||[p.model].filter(Boolean);
  $('#model-id').innerHTML=models.map(m=>`<option value="${esc(m)}">${esc(m)}</option>`).join('')+'<option value="__custom__">其他模型，自行填写…</option>';
  $('#model-id').value=models.includes(config.model)?config.model:'__custom__';
  $('#custom-model-id').value=models.includes(config.model)?'':config.model||'';
  $('#custom-model-field').hidden=$('#model-id').value!=='__custom__';
  $('#model-base-url').value=config.base_url||'';
  $('#model-workspace').value=config.workspace_id||'';
  $('#output-token-parameter').value=config.output_token_parameter||'max_tokens';
  $('#model-json-mode').value=String(config.json_mode!==false);displayedConnection=signature;
 }
 $('#provider-note').textContent=p.note||'';$('#provider-verification').textContent=p.verification||'';
 const docs=$('#provider-docs');docs.hidden=!/^https:\/\//.test(p.docs_url||'');docs.href=docs.hidden?'':p.docs_url;
 $('#workspace-field').hidden=id!=='claude';$('#custom-protocol').hidden=id!=='custom';
}
function connectionInput(){
 const id=$('#provider').value;
 return {model:($('#model-id').value==='__custom__'?$('#custom-model-id').value:$('#model-id').value).trim(),base_url:$('#model-base-url').value.trim().replace(/\/+$/,''),
  ...(id==='claude'?{workspace_id:$('#model-workspace').value.trim()}:{}),
  ...(id==='custom'?{output_token_parameter:$('#output-token-parameter').value,json_mode:$('#model-json-mode').value==='true'}:{})};
}
function connectionEdited(){
 return providerSettingsDirty||!!$('#api-key').value.trim();
}
function savedModelLabel(h){
 const p=h?.providers?.[h.provider];
 return h?.configured?'已保存 '+(p?.label||h.provider)+' · '+(h.model_settings?.model||p?.model):'尚未配置 API Key';
}
function connectionChanged(message){
 const h=savedConnection,id=$('#provider').value;
 const saved={workspace_id:'',json_mode:true,output_token_parameter:'max_tokens',...providerCatalog[id],...h?.model_settings};
 saved.base_url=(saved.base_url||'').replace(/\/+$/,'');
 providerSettingsDirty=!h?.configured||id!==h.provider||
  Object.entries(connectionInput()).some(([key,value])=>value!==saved[key]);
 $('#key-status').textContent=$('#api-key').value.trim()?'密钥已填写，请保存设置':
  providerSettingsDirty?message:savedModelLabel(h);
}
function connectionError(error){
 const labels={MODEL_ID_REQUIRED:'请填写所选平台已开通的模型 ID。',MODEL_BASE_URL_INVALID:'请填写 HTTPS Base URL，不含密钥、查询参数或末尾的 /chat/completions。',PROVIDER_ENDPOINT_MISMATCH:'此地址不属于所选服务。使用中转服务请选择 SUFE 或“其他 OpenAI 兼容服务”。',MODEL_WORKSPACE_INVALID:'请检查 Claude 工作空间 ID。',MODEL_SETTINGS_INVALID:'模型连接参数格式不正确。',PROVIDER_PROTOCOL_MISMATCH:'所选官方接口的协议参数不匹配。',RUN_ALREADY_BUSY:'当前任务正在运行，完成后再修改模型连接。'};
 return labels[error.message]||error.message;
}
async function health(background=false,options){
 const previous=savedConnection;
 const h=await api('/api/health',undefined,options);
 if(background && (previous!==savedConnection || connectionEdited()))return;
 csrf=h.csrf;serviceFeatures=h.features||[];
 if(analysisTask)showAnalysisStop(analysisTask);
 conditionTerms=h.condition_terms||{};coverageInfo=h.coverage_summary||null;
 syncProviderOptions(h);connectionFields();$('#connection').textContent='公开预览';
 if(!connectionEdited())$('#key-status').textContent=savedModelLabel(h);
 if(!h.configured)$('#api-settings').open=true;
 window.IDFeatured=h.preview_example;window.IDSettings?.syncHealth(h);return h;
}
function claim(x){if(x===null||x===undefined)return '未提供';if(typeof x==='string')return x==='UNKNOWN'?'原文未提供／保持未知':x;if(x.value!==undefined)return x.value??x.reason??x.state;if(x.reason)return x.reason;if(x.kind&&Object.keys(x).length===1)return x.kind;return JSON.stringify(x,null,2);}
function selects(options,value,attrs=''){return `<select ${attrs}>${options.map(x=>`<option value="${esc(x)}" ${x===value?'selected':''}>${esc(choiceLabels[x]||x)}</option>`).join('')}</select>`;}
function renderExamples(){
 $('#example-count').textContent=`${examples.length} 个示例 · 栏内滚动`;
 const card=(x,i)=>`<article class="example"><span class="tag">${esc(x.badge)}</span><h3>${esc(x.title)}</h3><p>${esc(x.description)}</p>${(x.scope_note||x.citation)?`<details class="example-source"><summary>来源与说明</summary>`:''}${x.scope_note?`<p class="muted">${esc(x.scope_note)}</p>`:''}${x.citation&&/^https:\/\//.test(x.citation.url)?`<p><a href="${esc(x.citation.url)}" target="_blank" rel="noopener noreferrer">${esc(x.citation.label)}</a></p>`:''}${(x.scope_note||x.citation)?'</details>':''}<div class="example-actions"><button class="text-button" data-load="${i}">载入并修改 →</button><button class="text-button" data-view="${i}">查看历史结果</button></div></article>`;
 const main=examples.map((x,i)=>({x,i})).filter(({x})=>x.featured!==false).sort((a,b)=>(a.x.id==='n100'?-1:b.x.id==='n100'?1:(a.x.display_order??99)-(b.x.display_order??99)));
 const extra=examples.map((x,i)=>({x,i})).filter(({x})=>x.featured===false);
 $('#examples').innerHTML=main.map(({x,i})=>card(x,i)).join('')+(extra.length?`<details class="examples-extra"><summary>基础例子与缺条件追问（${extra.length} 项）</summary><p class="muted">缺条件例子用于演示追问，预期不会直接给出识别公式。历史记录不保证本次模型读取成功。</p>${extra.map(({x,i})=>card(x,i)).join('')}</details>`:'');
 $('#examples').onclick=e=>{if(e.target.dataset.load!==undefined)loadExample(examples[+e.target.dataset.load]);if(e.target.dataset.view!==undefined)showExample(examples[+e.target.dataset.view]);};
 window.IDPanel?.refresh();window.IDWorkspace?.refresh();
}
function exampleNotice(x){const data=x.data_summary||x;return `<div class="selected">已载入「${esc(x.title)}」，可在下方修改。${data.nodes?`<br>${esc(data.nodes)} 个节点 · ${esc(data.observed??'未说明')} 个结果记录 · ${esc(data.features??'未说明')} 项特征 · 合成示例数据。`:''}修改后请重新分析。</div>`;}
let exampleLoadGeneration=0, pendingExampleFiles=null;
function analysisBusy(){
 return !!(pendingExampleFiles||startSubmitting||current?.busy||directedBusy);
}
function canStartAnalysis(){
 return !analysisBusy()&&!!$('#question').value.trim();
}
function syncAnalysisStart(){
 const busy=analysisBusy(), empty=!$('#question').value.trim();
 $('#start').disabled=busy||empty;
 $('#start-control').toggleAttribute('data-empty',empty&&!busy);
}
$('#question').addEventListener('input',syncAnalysisStart);
window.addEventListener('pageshow',syncAnalysisStart);
function invalidateExampleLoad(){
 pendingExampleFiles=null;
 $('#allow-send').disabled=false;
 return ++exampleLoadGeneration;
}
async function loadExample(x){
 if(current?.busy||directedBusy||startSubmitting){window.IDWorkspace.toast('当前研究仍在处理，请等待完成后再载入。');return;}
 return populateStudy(x);
}
async function populateStudy(x){
 window.AutoCFMProject?.newDraft();
 const generation=invalidateExampleLoad();
 window.IDSettings?.resetDocs();
 resetTableInputs();
 for(const id of ['documents','data-file','schema-file','network-nodes','network-edges'])$('#'+id).value='';
 $('#file-list').innerHTML='';selected=x;inputTouched=true;
 $('#question').value=x.form_question||x.case.business_question;fillStudyInput(x);$('#synthetic').checked=x.synthetic!==false;
 $('#selected-example').hidden=false;$('#selected-example').innerHTML=exampleNotice(x);
 $('#example-practice').hidden=!x.clarification_practice;$('#example-practice').innerHTML=clarificationPracticeHTML(x);
 const question=$('#question');
 question.setSelectionRange(0,0);
 question.scrollTop=0;
 if(window.IDWorkspace)window.IDWorkspace.revealQuestion();
 else question.focus();
 try{
  if(x.ordinary_files){
   $('#allow-send').disabled=true;
   message('正在载入示例文件…');
   pendingExampleFiles=loadOrdinaryExampleFiles(x,()=>generation===exampleLoadGeneration);
   syncAnalysisStart();
   await pendingExampleFiles;
   if(generation!==exampleLoadGeneration)return;
  }
  message('');
 }catch(e){if(generation===exampleLoadGeneration)message('示例文件未载入完整：'+e.message,true);}
 finally{
  if(generation===exampleLoadGeneration){
   pendingExampleFiles=null;
   window.EstimationExample.rememberDraft(x);
   $('#allow-send').disabled=false;
   syncAnalysisStart();
   window.AutoCFMProject?.changed();
   window.IDWorkspace?.selectionChanged(true);
  }
 }
}
function clearInput(){
 if(current?.busy||directedBusy||startSubmitting){window.IDWorkspace.toast('当前研究仍在处理，请等待完成后再新建。');return;}
 window.AutoCFMProject?.newDraft();
 window.IDSettings?.resetDocs();
 invalidateExampleLoad();
 window.AutoCFMDirected?.hide();
 window.AutoCFMPaired?.hide();
 resetTableInputs();inputTouched=true;selected=null;$('#question').value='';syncAnalysisStart();resetStudyInput();
 for(const id of ['documents','data-file','schema-file','network-nodes','network-edges'])$('#'+id).value='';
 $('#network-description').value='';$('#network-kind').value='';$('#network-completeness').value='UNKNOWN';
 $('#file-list').innerHTML='';$('#selected-example').hidden=true;$('#example-practice').hidden=true;$('#example-practice').innerHTML='';
 $('#synthetic').checked=false;updateFileStatus();scheduleFilePreview();message('');window.AutoCFMProject?.changed();window.IDWorkspace?.selectionChanged();$('#question').focus();
}
$('#question').oninput=()=>{inputTouched=true;if(selected)$('#selected-example').innerHTML='<div class="selected">正在修改「'+esc(selected.title)+'」。请一并核对下方研究说明和文件；只提交当前表单内容。</div>';};
function literatureComparisonHTML(x){const a=x.literature_comparison;if(!a)return '';return `<details class="optional literature-comparison"><summary>改编来源与公式依据：${esc(a.label)}</summary><p>${esc(a.verdict)}</p><ul>${a.checks.map(t=>`<li>${esc(t)}</li>`).join('')}</ul><p class="muted">${esc(a.execution_boundary)}</p></details>`;}
async function showExample(x){
 window.IDSettings.dismissRequest();
 if(window.IDWorkspace && !(await window.IDWorkspace.beforeReplace($('#idp-results'))))return;
 $('#saved-title').textContent=x.title;
 $('#saved-result').dataset.exampleId=x.id;
 const files=(x.ordinary_files||[]).map(f=>{
  const url=window.AutoCFMAPI.url('/api/example-file?'+new URLSearchParams({id:x.id,role:f.role}));
  return `<a href="${esc(url)}" download>${esc(f.name)}</a>`;
 }).join(' · ');
 $('#saved-result').innerHTML=IDExampleResults.render(x)+literatureComparisonHTML(x)+clarificationPracticeHTML(x)
  +(files?`<details><summary>示例数据与附件</summary><p>${files}</p></details>`:'');
 window.IDPanel.showSaved();
}
async function upload(file,role){const bytes=new Uint8Array(await file.arrayBuffer());let parts=[];for(let i=0;i<bytes.length;i+=32768)parts.push(String.fromCharCode(...bytes.subarray(i,i+32768)));return {name:file.name,role,content:btoa(parts.join(''))};}
$('#documents').onchange=()=>{$('#file-list').innerHTML=Array.from($('#documents').files).map(f=>`<span class="file-chip">${esc(f.name)} · ${(f.size/1024).toFixed(0)} KB</span>`).join('');};
$('#key-file').onchange=async()=>{let text=await $('#key-file').files[0]?.text();if(text!==undefined){$('#api-key').value=text.trim();text=null;$('#key-file').value='';$('#key-status').textContent='密钥已导入，请保存模型设置';}};
$('#save-key').onclick=async()=>{
 if(!savedConnection)throw Error('请等待模型设置加载完成。');
 const provider=$('#provider').value,settings=connectionInput(),preview=window.IDSettings.previewMode();
 const key=$('#api-key').value.trim(),reuse_key=!key&&window.IDSettings.canReuseKey();
 if(!key&&!reuse_key)throw Error('请填写所选服务的 API Key。');
 if(!settings.model)throw Error('请填写模型 ID。');
 if(!settings.base_url||!$('#model-base-url').validity.valid)throw Error('请填写有效的模型服务地址。');
 $('#api-key').value='';
 try{
  // A preview needs only a presence flag. Never forward the typed secret.
  await api('/api/credentials',{provider,key:preview&&key?'demo':key,reuse_key,settings});
  providerSettingsDirty=false;
  await health();
  $('#api-settings').open=false;
  message(preview?'已保存预览设置。':'模型连接已保存到本机内存，尚未测试账号权限。');
 }catch(e){throw Error(connectionError(e));}
};
$('#clear-key').onclick=async()=>{
 await api('/api/credentials',{provider:$('#provider').value,key:''});
 $('#api-key').value='';
 providerSettingsDirty=false;
 await health();
 connectionFields(true);
};
$('#clear-input').onclick=clearInput;$('#close-saved').onclick=()=>window.IDPanel.closeSaved();
$('#provider').onchange=()=>{$('#api-key').value='';$('#key-file').value='';connectionFields(true);connectionChanged('已切换服务，请导入对应密钥并保存');};
for(const selector of ['#model-id','#custom-model-id','#model-base-url','#model-workspace','#output-token-parameter','#model-json-mode'])$(selector).oninput=()=>connectionChanged('连接参数已修改，请重新保存');
$('#model-id').onchange=()=>{$('#custom-model-field').hidden=$('#model-id').value!=='__custom__';connectionChanged('模型已修改，请保存连接设置');};
// Keep a pending stop attached to its own start, even before the server assigns an ID.
let analysisTask=null, checkingConnection=false;
function showAnalysisStop(task){
 analysisTask=task;
 const button=$('#stop-analysis');
 button.hidden=!task;
 const unsupported=task?.sent&&!serviceFeatures.includes('stop_identification');
 button.disabled=!!task?.stopping||!!unsupported;
 button.title=unsupported?'当前研究服务尚未启用中止功能。':'';
 button.textContent=task?.stopping?'中止中…':'中止分析';
}
function syncAnalysisStop(run){
 if(analysisTask&&!analysisTask.id)return;
 const route=run?._route||'research';
 const waiting=['NEEDS_CONFIRMATION','NEEDS_INPUT','NEEDS_SELECTION'].includes(run?.status||run?.state);
 const downstream=['POINT','PARTIAL'].includes(run?.result?.state)||run?.estimates||run?.estimate||run?.policy||
  run?.feedback?.progress?.downstream||
  /^(ESTIMATION|POLICY|DATA_|EVIDENCE_REPLAY)/.test(run?.stage)||
  ['DATA_ALIGNMENT','DATA_INPUT','POLICY_PURPOSE'].includes(run?.public_request?.kind);
 if(!run?.id||downstream||!(run.busy||waiting||run.public_request||run.user_question))return showAnalysisStop(null);
 if(analysisTask?.id!==run.id||analysisTask.route!==route)showAnalysisStop({id:run.id,route,sent:true});
}
function analysisStopped(){
 showAnalysisStop(null);
 window.AutoCFMProject.newDraft({keepExample:true,cancelled:true});
 document.dispatchEvent(new CustomEvent('directed-busy',{detail:false}));
 window.IDWorkspace.settled();
 syncAnalysisStart();
 const text=$('#question').value.trim()?'分析已中止，已保留当前输入。':'本次分析已中止。';
 message(text);
 window.IDWorkspace.toast(text);
}
async function stopAnalysis(task){
 task.stopping=true;
 showAnalysisStop(task);
 // A start already sent must be acknowledged before we can stop the right job.
 if(!task.sent)task.preflight.abort();
 if(!task.id)return;
 try{
  const response=await api('/api/stop',{id:task.id,route:task.route});
  if(analysisTask!==task)return;
  if(response?.id!==task.id||typeof response.stopped!=='boolean')throw Error();
  if(response.stopped){
   analysisStopped();
   return;
  }
  showAnalysisStop(null);
  window.IDWorkspace.toast('任务已结束或已进入后续步骤，正在更新结果。');
  if(task.route==='research')await poll();
  else await (task.route==='directed'?window.AutoCFMDirected:window.AutoCFMPaired).show(task.id);
 }catch(error){
  if(analysisTask!==task)return;
  task.stopping=false;
  showAnalysisStop(task);
  const text=error.status===404?'当前服务未找到任务或尚未启用中止功能。':'未能确认中止，请检查任务状态后重试。';
  message(text,true);
  window.IDWorkspace.toast(text);
 }
}
$('#stop-analysis').onclick=()=>{
 if(!analysisTask||analysisTask.stopping)return;
 $('#allow-send').checked=false;
 stopAnalysis(analysisTask);
};
function stopBeforeSubmit(task){
 if(!task.stopping||task.sent)return false;
 showAnalysisStop(null);
 $('#allow-send').checked=false;
 window.IDWorkspace.settled();
 const previous=window.AutoCFMProject.run;
 if(previous)window.IDPanel.update(previous);
 else window.IDPanel.reset();
 message('分析已中止，未发送分析请求。');
 window.IDWorkspace.toast('分析已中止，未发送分析请求。');
 return true;
}
$('#start').onclick=async()=>{
 if(!canStartAnalysis()||checkingConnection||analysisTask?.stopping)return;
 if(!savedConnection?.configured&&!connectionEdited()&&$('#allow-send').checked&&$('#question').value.trim().length>=3){
  const generation=exampleLoadGeneration;
  checkingConnection=true;
  try{await window.IDSettings.refreshConnection();}finally{checkingConnection=false;}
  if(generation!==exampleLoadGeneration||!canStartAnalysis())return;
 }
 if(window.IDWorkspace&&!window.IDWorkspace.validate())return;
 startSubmitting=true;syncAnalysisStart();
 const task={sent:false,stopping:false,preflight:new AbortController()};
 showAnalysisStop(task);
 window.IDWorkspace?.pending();
 const provider=$('#provider').value;
 try{
 const consentError='请先确认允许将业务文字与提取材料发送给所选模型。';
 if(!$('#allow-send').checked)throw Error(consentError);
 // Use the same question and study inputs for the receipt, the run and the
 // review, even when the author starts editing again while health is pending.
 const submitted=window.AutoCFMProject?.inputs();
 const draft={question:$('#question').value,...inputSelection()};
 const synthetic=$('#synthetic').checked;
 const options={signal:task.preflight.signal};
 const [h,input]=await Promise.all([health(false,options),buildUploadInput()]);
 if(stopBeforeSubmit(task))return;
 if(!h.configured||h.provider!==provider||connectionEdited()){
  window.IDSettings.requireModel();
  throw Error('请先保存所选模型的连接设置和 API Key。');
 }
 if(draft.question.trim().length<3)throw Error('请先描述业务问题。');
 await checkUploadInput(input,null,draft,options);
 if(stopBeforeSubmit(task))return;
 if(!$('#allow-send').checked)throw Error(consentError);
 task.sent=true;
 showAnalysisStop(task);
 const response=await api('/api/start',{provider,...input,...draft,synthetic,allow_send:true,automatic_review:true});
 if(!response?.id)throw Error('未收到分析任务编号，请检查服务连接。');
 window.IDWorkspace?.settled();
 const route=['paired','directed'].includes(response.route)?response.route:'research';
 const hash=(route==='research'?'#run=':'#'+route+'-run=')+response.id;
 clearTimeout(timer);
 window.AutoCFMPaired?.hide();
 window.AutoCFMDirected?.hide();
 runId=route==='research'?response.id:null;
 current=runId?{id:runId,busy:true}:null;
 reviewSignature='';
 $('#workspace').hidden=!runId;
 $('#saved').hidden=true;
 window.AutoCFMProject.started(hash,submitted);
 Object.assign(task,{id:response.id,route});
 if(task.stopping)stopAnalysis(task);
 else message(route==='paired'?'已开始读取配对实验及研究说明。':route==='directed'?'已开始读取本次问题和文件；如需补充，会在结果区提问。':'已开始分析。上方输入框的后续修改不影响本次运行。');
 // Polling owns the busy state once the task has an ID. A slow first read
 // must not keep a cancelled task's submission lock across the next start.
 if(route==='research')return poll();
 document.dispatchEvent(new CustomEvent('directed-busy',{detail:true}));
 return (route==='paired'?window.AutoCFMPaired:window.AutoCFMDirected).show(task.id);
 }catch(e){
  if(stopBeforeSubmit(task))return;
  if(task.stopping&&!task.id){
   const text='未收到任务编号，无法确认是否已中止。请先在分析记录中核对状态。';
   message(text,true);
   window.IDWorkspace.settled(text);
   return;
  }
  message(e.message,true);window.IDWorkspace?.settled(e.message);
 }finally{
  startSubmitting=false;
  if(!task.id){showAnalysisStop(null);syncAnalysisStop(window.AutoCFMProject.run);}
  syncAnalysisStart();
 }
};
async function poll(){
 clearTimeout(timer);
 const requestedRun=runId;
 if(!requestedRun)return;
 const baseline=pendingBaseline?.id===requestedRun?pendingBaseline:null;
 try{
  const run=await api('/api/run?id='+encodeURIComponent(requestedRun));
  if(runId!==requestedRun)return;
  if(run.status==='CANCELLED')return analysisStopped();
  if(baseline&&baseline===pendingBaseline){
   if(run.baseline_busy)baseline.reconnecting=false;
   else pendingBaseline=null;
  }
  if(pendingEstimate?.id===requestedRun){
   if(run.busy)pendingEstimate.reconnecting=false;
   else pendingEstimate=null;
  }
  current=normalizeRun(run);renderRun(current);
  if(run.busy||run.baseline_busy)timer=setTimeout(poll,1600);
 }catch(error){
  if(runId!==requestedRun)return;
  if(error.code==='RUN_NOT_FOUND'||/RUN_NOT_FOUND/.test(error.message)||[400,404,410].includes(error.status)){
   if(pendingEstimate?.id===requestedRun)pendingEstimate=null;
   window.IdentificationStatus?.unavailable();
   $('#run-error').hidden=true;
   if(current)current={...current,busy:false};syncAnalysisStart();
   window.AutoCFMProject?.unavailable();return;
  }
  window.IdentificationStatus?.disconnected();
  if(baseline&&baseline===pendingBaseline){
   baseline.reconnecting=true;
   renderBaselineControls(current);
  }
  if(pendingEstimate?.id===requestedRun){
   pendingEstimate.reconnecting=true;
   renderEstimationAction(current);
  }
  const activity=$('#idp-activity');
  if(activity)activity.textContent='连接暂时中断，正在重新获取分析进度';
  timer=setTimeout(poll,3000);
 }
}
function normalizeRun(run){
 if(run.preview && run.public_request?.kind==='SCIENCE_REVIEW' && !run.preview_example_id){
  const input=window.AutoCFMProject.previewInput(run.id);
  if(input){
   const {design,data,conditions}=input.study_fields;
   const information=[design,data,input.network,...input.files].filter(Boolean).join('\n') || input.question;
   const quotes={targets:input.question,information,conditions};
   for(const item of run.public_request.items){
    if(Object.hasOwn(quotes,item.label))item.details.quote=quotes[item.label];
   }
   const study=run.public_request.source_catalog.find(source=>source.ref==='study');
   if(study)study.details.text=[input.question,design,data,conditions,input.network,...input.files].filter(Boolean).join('\n\n');
  }
 }
 const kinds={SCIENCE_REVIEW:'science',DATA_ALIGNMENT:'data',POLICY_PURPOSE:'policy',INFORMATION_REVIEW:'information'};
 return {...run,id:run.id||run.public_request?.run_id,queries:run.queries||[],events:run.events||[],downloads:run.downloads||[],review_kind:run.public_request?(kinds[run.public_request.kind]||'public'):null};
}
// A late response must not clear another study’s inputs or poll its run.
function ownsRunAction(run){
 return !!run?.id&&run.id===runId&&current?.id===run.id&&!analysisTask?.stopping;
}
function renderRun(r){
 if(reviewSubmitting&&reviewSubmitting.id!==r.id)reviewSubmitting=false;
 if(querySubmitting&&querySubmitting.id!==r.id)querySubmitting=false;
 syncAnalysisStart();
 const backgroundReview=['FIELD_REVIEW','READING_RECHECK','READING_CHANGE_REVIEW','METHOD_READING_REVIEW','MATERIAL_REVIEW','NOTE_REVIEW','PLAN_REVIEW','INFORMATION_REVIEW'].includes(r.public_request?.kind);
 $('#workspace-title').textContent=r.busy?'正在分析':r.public_request?(backgroundReview?'读取尚未完成':'需要你确认或补充'):DirectIDView.isVerified(r.result)?'本次分析结果':'分析尚未完成';
 $('#run-label').textContent=(r.synthetic_data?'合成数据研究':r.synthetic?'合成条件审核':'研究审核')+' · '+(r.model_connection?.label||r.provider)+(r.model_connection?.model?' · '+r.model_connection.model:'')+' · '+r.id.slice(0,8);
 const last=r.events.at(-1),elapsed=Math.round((Date.now()/1000)-(last?.time||r.created));
 const identificationOnly=!r.busy&&r.stage==='ESTIMATION_ADMISSION'&&r.status==='UNSUPPORTED'&&r.result?.state==='POINT'&&r.result?.independent_replay===true;
 const identificationComplete=!r.busy&&r.stage==='IDENTIFICATION'&&r.status==='COMPLETED'&&r.result?.independent_replay===true;
 const progressMessage=backgroundReview?(r.busy?'正在后台核对材料，无需操作。':'后台核对已暂停。请查看下面的原因。'):identificationOnly?'识别已完成；这类问题暂不能在本页计算估计值。':identificationComplete?'识别已完成。':last?activityMessage(last):stageNames[r.stage];
 $('#progress').dataset.message=progressMessage||'';
 $('#progress').innerHTML=(r.busy?'<span class="spinner"></span>':'')+esc(progressMessage)+ (r.busy?` <span class="muted">本阶段 ${elapsed} 秒</span>`:'');
 renderPolicy(r);
 $('#run-error').hidden=!r.error;$('#run-error').innerHTML=r.error?`<p>${esc(errorExplanation(r.error))}</p><details><summary>技术诊断（可选）</summary><p>${esc(r.error.code+'：'+r.error.message)}</p></details>`:'';
 $('#retry-reading').hidden=!r.can_retry_reading;$('#retry-reading').disabled=r.busy;
 $('#retry-reading').textContent=r.reading_diagnostic?.binding_sha256?'按原材料重试':'重新核对（再请求模型）';
 $('#query-select').innerHTML=r.stage==='SELECT_QUERY'?r.queries.map(q=>`<button class="secondary query-button" data-query="${esc(q.query_id)}">${esc(claim(q.business_goal||q.goal))} →</button>`).join(''):'';
 $('#query-select').onclick=async e=>{
  if(!ownsRunAction(r)||!e.target.dataset.query||querySubmitting||current.busy)return;
  if(!window.IDSettings.requireModel())return;
  querySubmitting=r;$('#query-select').querySelectorAll('button').forEach(b=>b.disabled=true);
  try{await api('/api/action',{id:r.id,action:'select',payload:{query_id:e.target.dataset.query,request_identity:window.AutoCFMReview.identity(r.public_request)}});if(ownsRunAction(r))await poll();}
  catch(error){if(!ownsRunAction(r))return;$('#run-error').hidden=false;$('#run-error').textContent=error.message;}
  finally{
   if(querySubmitting===r)querySubmitting=false;
   if(current===r)$('#query-select').querySelectorAll('button').forEach(b=>b.disabled=!!r.busy);
  }
 };
 const warnings=r.attachment_report?.receipt?.issues||r.attachment_report?.warnings||[],data=r.attachment_report?.factual_data;$('#material-summary').innerHTML=(data?`<p class="muted">本次数据：${esc(data.nodes)} 个节点 · ${esc(data.observed)} 个结果记录 · ${esc(data.features)} 项特征${r.synthetic_data?' · 合成示例，不是真实业务采集':''}</p>`:'')+(warnings.length?`<p class="message error">附件读取提示：${esc(warnings.join('；'))}。请检查是否需要补充文字材料。</p>`:'');
 renderPublicReview(r);
 renderClarification(r);
 const goal=r.queries.find(q=>q.query_id===r.query_id)?.business_goal;
 const resultKey=JSON.stringify([r.id,r.query_id,r.estimate?.estimate?.identification_binding_sha256||r.result?.binding_sha256||'']);
 const openResultSections=resultKey===resultViewKey?[...$('#estimation-result').querySelectorAll('details[data-result-section][open]')].map(el=>el.dataset.resultSection):[];
 const example=window.IDPanel?.previewExample(r);
 const submittedQuestion=r.preview && window.AutoCFMProject?.previewInput(r.id)?.question;
 if(example){
  $('#result').innerHTML=IDExampleResults.render(example,{showMetadata:!r.attachment_report?.factual_data,conditions:r.preview_conditions});
 }else if(r.result){
  const goalHTML=goal?`<p class="answer-goal"><b>你提出的问题</b><br>${esc(claim(goal))}</p>`:'';
  const context=r.automatic_review?`<p class="muted">${DirectIDView.isVerified(r.result)?'以下结论基于所列研究假设。':'尚无通过核验的识别结果。'}</p>`:'';
  $('#result').innerHTML=goalHTML+context+resultHTML(r.result,null,{questionsInForm:!$('#clarification').hidden,submittedQuestion});
 }else if(r.preview && r.preview_accepted){
  $('#result').innerHTML=DirectIDView.comparisonHTML(null,'<p class="muted">本地预览未执行数学库核验。</p>',{},submittedQuestion);
 }else $('#result').replaceChildren();
 if(!r.preview&&!r.busy&&!r.public_request&&!r.error)window.ConditionComparisonUI?.attach($('#result'),{run_id:r.id},r.result);
 renderEstimationTables(window.EstimationExample?.forRun(r)||r);
 $('#estimation-result').querySelectorAll('details[data-result-section]').forEach(el=>{el.open=openResultSections.includes(el.dataset.resultSection);});
 renderEstimationAction(r);
 resultViewKey=resultKey;
 $('#events').innerHTML=activityEvents(r.events).map(e=>`<li>${new Date(e.time*1000).toLocaleTimeString()} · ${esc(activityMessage(e))}</li>`).join('');
 $('#downloads').innerHTML=`<details class="optional"><summary>下载输入与结果</summary><div class="download-links">${r.downloads.map(n=>`<a href="${esc(window.AutoCFMAPI.url('/api/download'))}?id=${encodeURIComponent(r.id)}&name=${encodeURIComponent(n)}">${esc(n)}.json ↓</a>`).join('')}</div></details>`;
 window.IdentificationStatus?.render(r,async(action,binding)=>{
  if(!ownsRunAction(r)||(action.model_request&&!window.IDSettings.requireModel()))return;
  try{await api('/api/action',{id:r.id,action:action.id,payload:{...(action.payload||{}),feedback_binding:binding}});}
  catch(error){if(ownsRunAction(r))throw error;return;}
  if(ownsRunAction(r))await poll();
 },{moveForms:"identification"});
 window.AutoCFMProject?.rendered(r);
 navigateEstimationStage(r);navigatePolicyStage(r);
}
function renderEstimationTables(r){
 $('#estimation-result').innerHTML=r.estimate?estimationHTML(r.estimate):'';
 if(r.exampleReplay && r.estimate?.estimate && r.report?.original){
  $('#estimation-result').insertAdjacentHTML('beforeend',window.EstimationExample.caseHTML(r.report.original));
 }
 $('#baseline-results').innerHTML=typeof window.baselineComparisonHTML==='function'?window.baselineComparisonHTML(r.estimate,r.baseline_busy):'';
}
// Identification and estimation share the same indicator. Each clock survives
// repeated renders and measures elapsed time independently of polling frequency.
function createStageProgress(prefix,title,{showElapsed=true}={}){
 const panel=document.getElementById(prefix+'-pending');
 const elapsed=showElapsed?'<span class="idp-elapsed" role="timer">已等待 <span id="'+prefix+'-clock">00:00</span></span>':'';
 panel.innerHTML=`
  <span class="idp-spinner" aria-hidden="true"></span>
  <div role="status" aria-atomic="true">
   <h3>${esc(title)}</h3>
   <p id="${prefix}-activity"></p>
  </div>
  ${elapsed}`;
 const clock=panel.querySelector('.idp-elapsed span');
 let interval=null;
 return (active,visible=active)=>{
  panel.hidden=!visible;
  if(!clock||active===(interval!==null))return;
  if(!active){clearInterval(interval);interval=null;return;}
  const began=performance.now();
  const tick=()=>{
   const seconds=Math.floor((performance.now()-began)/1000);
   clock.textContent=[Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
  };
  tick();
  interval=setInterval(tick,1000);
 };
}
const estimationProgress=createStageProgress('estimation','正在进行效应估计');
const baselineProgress=createStageProgress('baseline','正在运行 Baseline 方法对照',{showElapsed:false});
function estimationState(r){
 if(r?.exampleReplay){
  const skipped=!!r.skipped, study=r.source.study;
  const info={skipped,identified:!skipped,linked:true};
  const note=r.source.teaching?window.EstimationExample.teachingNote(study):'';
  if(r.estimate)return {...info,state:'complete',title:'效应估计已完成',badge:'示例完成',
   message:note || '已加载示例结果，可切换评价节点或查看方法对照。'};
  if(r.busy)return {...info,state:'running',title:'正在读取示例',badge:'处理中'};
  return {...info,state:'ready',title:skipped?'示例数据已就绪':'因果识别已完成',badge:skipped?'已跳过':'示例就绪',
   message:note || study?.note || (skipped?'已关联百店试点的示例数据，可以直接查看对应的存档估计。':'已关联示例数据，可以开始效应估计。')};
 }
 const identified=DirectIDView.isVerified(r?.result);
 const estimated=r?.estimate?.state==='ESTIMATED';
 const kind=r?.public_request?.kind;
 const reason=r?.pipeline_reason||r?.result?.reason_code||r?.error?.code;
 const linked=!!(r?.attachment_report?.factual_data||r?.public_request?.context?.factual_digest||estimated||r?.can_estimate);
 if(window.AutoCFMProject?.isStale())return {state:'stale',identified,linked,title:'识别内容已修改',badge:'需要重算',message:'研究问题、数据或识别条件已修改，请重新执行因果识别后再估计。',destination:'identification'};
 if(estimated)return {state:'complete',identified,linked,title:'效应估计已完成',badge:'估计完成',message:'已有估计结果已加载，可查看结果或继续策略决策。'};
 if(r?.busy||(pendingEstimate&&r?.id===pendingEstimate.id))return {state:'running',identified,linked,title:identified?'正在执行估计流程':'因果识别进行中',badge:'处理中',message:identified?'正在按已有识别结果与数据执行估计流程，请稍候。':'因果识别尚未完成，请等待当前分析。'};
 if(!identified){
  const skipped=history.state?.skippedIdentification===true&&!startSubmitting&&!r?.public_request&&(!r?.user_question||r?.error)&&!r?.result&&!r?.preview_accepted;
  if(!r&&!startSubmitting&&!$('#question').value.trim()){
   const {data}=window.IDData.summary();
   return {state:'preview',identified,skipped,linked:data.ready,title:'效应估计预览',badge:'待补充',
    message:data.ready?'已关联本次数据，补充研究问题后即可开始估计。':'估计完成后，可查看个体效应（ITE）、平均效应（ATE）及 Baseline 方法对照。',
    startHint:data.ready?'请在「因果识别」页填写研究问题。已关联的数据无需重复上传。':'请先在「因果识别」页填写研究问题并上传数据。'};
  }
  if(window.IDFeatured&&selected&&(skipped||r?.preview_accepted))return {state:'waiting',identified,linked,skipped,
   title:'本次输入与示例不一致',badge:'需核对',message:'本地预览只提供原示例的估计。请重新载入原示例，或在研究服务中分析修改后的内容。',destination:'identification'};
  return {state:'waiting',identified,linked,skipped,title:'等待因果识别',badge:skipped?'已跳过':r?.error?'识别未完成':'尚未完成',
   message:skipped?'本次已跳过因果识别。估计真实数据前，请先完成识别。':'尚未完成因果识别，请先完成识别。',destination:'identification'};
 }
 if(['IDENTIFICATION_ONLY_ESTIMATION_NOT_CONNECTED','ESTIMAND_NOT_CONNECTED','POINT_REQUIRED'].includes(reason))return {state:'unsupported',identified,linked,title:'因果识别已完成',badge:'暂不支持估计',message:'因果识别已完成，但该识别目标尚未接入当前效应估计器。已有识别结论已保留，无需重复确认。',destination:'identification'};
 if(kind==='DATA_INPUT'||!linked)return {state:'missing',identified,linked:false,title:'因果识别已完成',badge:'缺少数据',message:'因果识别已完成，但缺少本次估计数据。请补充与本研究对应的数据后继续。',destination:'identification'};
 if(kind==='DATA_ALIGNMENT'||r.can_estimate)return {state:'ready',identified,linked,title:'因果识别已完成',badge:'识别成功',message:'因果识别已完成，可以开始效应估计。已自动加载识别结果及对应数据。'};
 return {state:'blocked',identified,linked,title:'因果识别已完成',badge:'估计尚未就绪',message:r.error?.message?'估计暂未就绪：'+r.error.message:'识别结果已加载，当前估计流程尚未就绪。请查看本次研究的处理状态。',destination:'identification'};
}
function stageLink(container,page,label){
 const link=document.createElement('a');link.className='secondary';link.textContent=label;
 link.href=window.WorkbenchRouter?.urlFor(page)||('/'+page);
 link.setAttribute('data-site-view','workbench');link.setAttribute('data-workbench-route',page);
 container.append(link);
}
function estimationStartButton(host,enabled,label='开始效应估计'){
 const button=document.createElement('button');
 button.type='button';button.className='primary';button.textContent=label;
 button.disabled=!enabled;
 if(!enabled)button.setAttribute('aria-describedby','estimation-empty');
 host.append(button);
 return button;
}
function estimationHintButton(host,message){
 const button=estimationStartButton(host,true);
 button.classList.add('hint-only');
 button.setAttribute('aria-description',message);
 button.onclick=()=>window.IDWorkspace.toast(message);
}
function renderEstimationAction(r){
 const example=window.EstimationExample?.sync(r);
 const direct=window.DirectEstimation?.sync(r,example);
 $('#estimation-readiness').hidden=!!r?._route;
 const state=direct||(r?._route?{state:'alternative'}:estimationState(example||r));
 const submission=pendingEstimate?.id===r?.id?pendingEstimate:null;
 const estimating=state.state==='running'&&(!!direct||example?.busy||!!submission||r?.stage==='ESTIMATING');
 const entering=estimating&&$('#estimation-pending').hidden;
 estimationProgress(estimating);
 $('#estimation-result').setAttribute('aria-busy',String(estimating));
 $('#estimation-readiness .stage-readiness-heading').hidden=estimating;
 if(estimating){
  const activity=direct?'正在使用本机 iPFN 模型计算个体效应（ITE）与平均效应（ATE）。':example?'正在读取示例的个体效应（ITE）和平均效应（ATE）。':
   submission?.reconnecting?'连接暂时中断，正在重新获取估计进度。':'正在根据识别结果和关联数据估计个体效应（ITE）和平均效应（ATE）。';
  if($('#estimation-activity').textContent!==activity)$('#estimation-activity').textContent=activity;
  $('#id-stage-2').textContent='估计中…';
 }else if($('#id-stage-2').textContent==='估计中…'){
  $('#id-stage-2').textContent=state.state==='ready'?'可开始估计':'待识别';
 }
 const dataReview=!estimating&&(example?!example.estimate:r?.public_request?.kind==='DATA_ALIGNMENT');
 window.IdentificationHandoff?.render(r,state.state,estimateNumber);
 if(example?.runId){
  const next=$('#id-estimate-return');
  next.replaceChildren();
  stageLink(next,'estimation',example.estimate?'查看估计详情 →':'前往效应估计 →');
  next.hidden=false;
 }
 if(r?._route){$('#estimation-action').innerHTML='';return;}
 const status=$('#estimation-empty'),error=estimationActionError&&estimationActionError.id===r?.id?estimationActionError.message:'';
 $('#estimation-readiness').dataset.state=state.state;
 if(state.state==='preview')$('#id-stage-2').textContent='待补充';
 $('#estimation-state-title').textContent=state.title;$('#estimation-state-badge').textContent=state.badge;
 $('#estimation-id-status').textContent=state.identified?'已完成':state.skipped?'已跳过':'尚未完成';
 if(!r&&!startSubmitting)$('#id-stage-1').textContent=state.skipped?'已跳过':'待分析';
 $('#estimation-result-status').textContent=state.skipped?'未执行':state.identified?'已加载':'未加载';
 $('#estimation-data-status').textContent=state.linked?'已关联':'待关联';
 status.hidden=estimating;status.className=error?'message error':'';
 status.textContent=error?'估计未继续：'+error+'。已有识别结果和数据已保留。':
  state.message || '';
 $('#estimation-data-details').hidden=!dataReview;
 $('#estimation-click-note').hidden=!dataReview;
 const actions=$('#estimation-action');
 actions.replaceChildren();
 if(estimating){
  const busy=document.createElement('button');
  busy.type='button';busy.disabled=true;busy.setAttribute('aria-busy','true');busy.textContent='估计中…';
  actions.append(busy);
  if(entering&&$('#estimation-pending').getClientRects().length)$('#estimation-pending').scrollIntoView({block:'nearest'});
  return;
 }
 if(direct){window.DirectEstimation.actions(actions,state.state);return;}
 if(dataReview&&!example)$('#submit-review').hidden=true;
 if(state.startHint)return estimationHintButton(actions,state.startHint);
 if(state.destination)stageLink(actions,state.destination,'前往因果识别 →');
 if(state.state!=='ready'){
  if(['missing','waiting','stale'].includes(state.state))estimationStartButton(actions,false);
  return;
 }
 const btn=estimationStartButton(actions,true);
 btn.onclick=async()=>{
  if(example)return window.EstimationExample.start(btn);
  if(reviewSubmitting||current?.id!==r.id||estimationState(current).state!=='ready')return;
  estimationActionError=null;btn.disabled=true;
  try{
   if(current.public_request?.kind==='DATA_ALIGNMENT'){
    // The explicit click submits the existing data-use choices and signature.
    // It never supplies or reconfirms scientific assumptions.
    await $('#submit-review').onclick();
    if($('#review-message').textContent){estimationActionError={id:r.id,message:$('#review-message').textContent};$('#estimation-data-details').open=true;}
   }else{await submitEstimation(r,{action:'estimate'});}
  }catch(e){estimationActionError={id:r.id,message:e.message};}
  finally{if(current?.id===r.id)renderEstimationAction(current);}
 };
}
async function submitEstimation(r,action){
 // Only start after any data-use choices have passed the form validation.
 const submission={id:r.id,reconnecting:false};
 pendingEstimate=submission;
 renderEstimationAction(r);
 try{await api('/api/action',{id:r.id,...action});}
 catch(error){
  if(pendingEstimate===submission)pendingEstimate=null;
  throw error;
 }
 if(current?.id===r.id&&pendingEstimate===submission)await poll();
}
function policySource(run){
 return window.EstimationExample?.forRun(run)||run;
}
$('#policy-start-hint').onclick=()=>{
 window.IDWorkspace.toast(window.DirectEstimation?.complete
  ?'当前估计尚未关联策略模型，可切换至「仿真合成」试算。'
  :'请先完成效应估计，再开始策略决策。');
};
function renderPolicyReadiness(run){
 const r=policySource(run);
 const estimated=r?.estimate?.state==='ESTIMATED',stale=!!window.AutoCFMProject?.isStale();
 const ready=policyReady(run);
 syncPolicyControls(r,ready,stale);
 const complete=r?.policy?.state==='POLICY_DECIDED'&&!policyBudgetChanged(r);
 const stage=stale?'stale':r?.busy?'running':complete?'complete':ready?'ready':'waiting';
 $('#policy-readiness').dataset.state=stage;
 $('#policy-state-title').textContent=stale?'上游研究内容已修改':complete?'策略决策已完成':estimated?'效应估计已完成':'等待效应估计';
 $('#policy-state-badge').textContent=stale?'需要重算':r?.busy?'处理中':complete?'策略已生成':ready?'估计成功':'尚未就绪';
 $('#policy-estimate-status').textContent=estimated?'已完成':'尚未完成';$('#policy-data-status').textContent=estimated?'已关联':'待关联';
 $('#policy-offline-empty').hidden=false;
 $('#policy-offline-empty').textContent=stale?'上游研究内容已修改，请重新识别并估计后再执行策略决策。':r?.busy?'本次研究正在处理，完成后可继续策略决策。':complete?'策略结果已加载，可查看结果，或调整预算后重新运行。':ready?'效应估计已完成，可以开始策略决策。已自动加载估计结果与对应数据，设置预算后点击“开始策略决策”。':estimated?'估计结果已加载，当前策略流程尚未就绪。':'请先完成效应估计，系统会自动关联研究数据。也可以先用仿真数据试算分配方案。';
 const upstream=$('#policy-upstream-action');
 upstream.hidden=!!r?._route||(stale?!!r?.busy:estimated);
 $('#policy-start-hint').hidden=stale;
 upstream.querySelector('a').hidden=!stale;
 if(r?.exampleReplay && !stale){
  $('#id-stage-3').textContent=complete?'示例完成':ready?'可开始决策':'待估计';
  if(ready&&r.source.study){
   $('#policy-state-badge').textContent='合成演示';
   const study=r.source.study;
   $('#policy-data-status').textContent='已关联 · '+study.nodes+' 个对象'+(study.edges?' · '+study.edges+' 条关系':'');
   $('#policy-offline-empty').textContent=r.source.title+'。可按预算查看冻结 PFN 和 8 种对照方法预先计算的名单，实际入选人数可能少于上限。';
  }else if(ready){
   $('#policy-state-badge').textContent='示例试算';
   $('#policy-data-status').textContent='已关联 · '+r.source.edges+' 条关系';
   $('#policy-offline-empty').textContent='已关联本次估计的示例数据。可按预算查看冻结 PFN 和 8 种对照方法预先计算的名单，实际干预人数可能少于上限。';
  }
 }else if(!r && window.DirectEstimation?.complete){
  $('#id-stage-3').textContent='暂不支持';
  $('#policy-state-title').textContent='当前估计尚未关联策略模型';
  $('#policy-estimate-status').textContent='已完成';
  $('#policy-offline-empty').textContent='跳过识别的自定义数据可查看模型估计与方法对照。策略决策可使用仿真数据试算。';
 }else if(!r)$('#id-stage-3').textContent='待估计';
 if(r?._route){
  $('#policy-state-title').textContent='当前研究暂不支持策略决策';$('#policy-state-badge').textContent='暂不支持';
  $('#policy-offline-empty').textContent='此类研究尚未接入策略模型，识别与估计结果已保留。';
  return;
 }
}

function selectEstimationView(view){
 for(const name of ['real','synthetic']){
  const selected=name===view;
  $('#estimation-'+name).hidden=!selected;
  $('#estimation-'+name+'-button').setAttribute('aria-pressed',String(selected));
 }
 if(view==='synthetic')return window.SyntheticPaper?.mount($('#estimation-synthetic'));
}
$('#estimation-real-button').onclick=()=>selectEstimationView('real');
$('#estimation-synthetic-button').onclick=()=>selectEstimationView('synthetic');

function navigateEstimationStage(r,force=false){
 if(!r||r.busy)return;
 if(window.WorkbenchRouter){if(!force&&window.WorkbenchRouter.page!=='estimation')return;if(force&&window.WorkbenchRouter.navigate('estimation')===false)return;}
 const dataReview=r.review_kind==='data'&&!$('#review').hidden;
 if(dataReview&&!force)return;
 const target=dataReview?'#review':r.estimate?.state==='ESTIMATED'&&!r.policy?'#estimation-section':null;
 const key=dataReview?'data:'+reviewSignature:'result:'+r.id;
 if(!target||(!force&&key===estimationNavigationKey))return;
 estimationNavigationKey=key;
 if(!dataReview&&(force||!window.WorkbenchRouter))selectEstimationView('real');
 $(target).scrollIntoView({behavior:'smooth',block:'start'});
}
function policyReady(run){
 const replay=window.EstimationExample?.forRun(run);
 const r=replay||run;
 return !window.AutoCFMProject?.isStale()&&!run?._route&&!run?.busy&&!r?.busy&&
  r?.estimate?.state==='ESTIMATED'&&(!!replay||r.can_prepare_policy===true);
}
function policyPopulation(source){
 return source?.exampleReplay ? source.source.study?.nodes ?? source.report?.estimand.population.length : source?.attachment_report?.factual_data?.nodes;
}
function policyDraft(){
 const raw=$('#policy-budget').value.trim(),budget=Number(raw),method='pfn';
 const outcome_unit=current?.policy?.request?.outcome_unit||current?.public_request?.context?.data_schema?.outcome_unit||current?.attachment_report?.factual_data?.outcome_unit||'原始结果尺度';
 const nodes=policyPopulation(policySource(current));
 if(!raw||!Number.isSafeInteger(budget)||budget<0||(Number.isInteger(nodes)&&budget>nodes)){
  $('#policy-budget').setAttribute('aria-invalid','true');
  $('#policy-budget').focus();
  throw Error(Number.isInteger(nodes)?'预算须为 0 到 '+nodes+' 之间的整数。':'预算须为不超过本次节点总数的非负整数。');
 }
 return {budget,outcome_unit,method};
}
function clearBaselineControls(){
 pendingBaseline=null;
 renderBaselineControls({});
}
function renderBaselineControls(r){
 const primaryReady=r.estimate?.state==='ESTIMATED';
 const submission=pendingBaseline?.id===r.id?pendingBaseline:null;
 const busy=primaryReady&&!!(submission||r.baseline_busy);
 const panel=$('#baseline-controls'),button=$('#calculate-baselines'),status=$('#baseline-status');
 panel.hidden=!primaryReady;
 panel.dataset.phase=busy?'busy':r.baseline_retryable||r.baseline_state==='FAILED'?'retry':r.baseline_state==='COMPLETE'?'complete':'ready';
 $('#baseline-controls > h3').hidden=busy;
 status.hidden=busy;
 baselineProgress(busy);
 $('#baseline-results').setAttribute('aria-busy',String(busy));
 button.setAttribute('aria-busy',String(busy));
 if(r.exampleReplay && r.baseline_state==='COMPLETE' && r.report?.supplement && !busy){
  button.disabled=!!r.busy;
  button.textContent=r.showSupplement?'返回原始对照':'查看 CausalPFN 补算结果';
  status.textContent=r.showSupplement?'CausalPFN 使用本地官方权重补算，其他方法沿用原始结果。':'原始运行缺少 CausalPFN 权重，表格和图表仅显示原始结果。';
  return;
 }
 button.disabled=!primaryReady||r.busy||busy||(r.baseline_state==='COMPLETE'&&!r.baseline_retryable);
 button.textContent=busy?'计算中…':r.baseline_state==='FAILED'?'重试 baseline':r.baseline_retryable?'补算 baseline':r.exampleReplay&&r.runId?'查看 Baseline 对照':'计算 baseline';
 const pendingMethods=(r.baseline_pending_methods||[]).join('、');
 if(busy){
  const activity=submission?.reconnecting?'连接暂时中断，正在重新获取对照进度。':
   r.exampleReplay?(r.baseline_retryable?'正在重新读取示例，保留上次的对照结果。':'正在读取示例中各方法的 ITE、ATE 和计算耗时。'):
   pendingMethods?'正在计算 '+pendingMethods+'。':'正在用本次数据计算各方法的 ITE、ATE 和耗时。';
  if($('#baseline-activity').textContent!==activity)$('#baseline-activity').textContent=activity;
  return;
 }
 if(r.baseline_state==='FAILED')status.textContent='Baseline 计算中断，可点击重试。'+(r.baseline_error||'');
 else if(r.showSupplement)status.textContent='CausalPFN 使用本地官方权重补算，其他方法沿用原始结果。';
 else if(r.baseline_retryable)status.textContent=pendingMethods?'可补算 '+pendingMethods+' 的缺失项。':'可补算缺失的估计、方差或耗时。';
 else if(r.baseline_state==='COMPLETE' && r.report?.example_id==='n60')status.textContent='已完成 9 种 Baseline 方法对照。部分方法仅提供点估计，详见下方不确定性图表。';
 else if(r.baseline_state==='COMPLETE' && r.estimate?.estimate?.comparison?.status==='PARTIAL')status.textContent='已完成对照。部分效应或方差在当前数据下不可估计。';
 else if(r.exampleReplay && r.runId)status.textContent='使用同一份门店数据的存档结果与本次估计进行对照。';
 else status.textContent=r.baseline_state==='COMPLETE'?'Baseline 对照已完成，结果见下方。':'点击后将计算本次数据的 ITE 和 ATE 方法对照。';
}
function renderPolicy(r){
 renderBaselineControls(policySource(r));
 renderPolicyReadiness(r);
}
function syncPolicyControls(r,ready,stale){
 const hidden=stale||!!r?._route||r?.estimate?.state!=='ESTIMATED';
 const controls=$('#policy-controls');
 if(controls.hidden!==hidden)controls.hidden=hidden;
 $('#prepare-policy').disabled=!ready||policySubmitting||reviewSubmitting;
 if(hidden){
  policyInputRun='';policyDraftEdited=false;
  renderCurrentPolicyResult({});
  return;
 }
 const key=r.exampleReplay?r:r.id;
 if(policyInputRun!==key){
  policyInputRun=key;policyDraftEdited=false;const req=r.policy?.request||{},data=r.attachment_report?.factual_data||{};
  $('#policy-budget').removeAttribute('aria-invalid');
  const nodes=policyPopulation(r);
  $('#policy-budget').max=Number.isInteger(nodes)?String(nodes):'';
  const initial=r.report?.allocation?.suggested_budget ?? Math.min(data.suggested_policy_budget??10,nodes??10);
  $('#policy-budget').value=String(req.budget??initial);
  $('#policy-message').textContent='';
 }
 $('#prepare-policy').textContent=(policySubmitting||r.busy)?'正在运行…':'开始策略决策';
 if(!r.busy)$('#policy-message').textContent=r.error?.message||'';
 renderCurrentPolicyResult(r);
}
function policyBudgetChanged(run){
 const input=$('#policy-budget');
 return policyDraftEdited&&run?.policy?.state==='POLICY_DECIDED'&&
  (!input.value.trim() || input.valueAsNumber!==run.policy.request?.budget);
}
function renderCurrentPolicyResult(run){
 const changed=policyBudgetChanged(run);
 $('#policy-budget-hint').textContent=changed?'预算已修改，请重新运行以更新分配建议。':
  run.report?.allocation?'设置「'+run.report.allocation.action+'」的名额上限，填 0 表示不分配。':'设置最多干预的个体数，填 0 表示不干预。';
 const fromExample=!!run.attachment_report?.example_source_selection?.example_id;
 const markup=changed?'':window.PolicyView.result(run.policy,{fromExample});
 if(markup!==policyResultMarkup){
  policyResultMarkup=markup;
  $('#policy-result').innerHTML=markup;
 }
}
function navigatePolicyStage(r,force=false){
 if(!r||r.busy)return;
 if(window.WorkbenchRouter){if(!force&&window.WorkbenchRouter.page!=='policy')return;if(force)window.WorkbenchRouter.navigate('policy');}
 let key,target;
 if(r.policy?.state==='POLICY_DECIDED'&&r.policy.result?.state==='POLICY_DECIDED'){
  key='result:'+r.id+':'+(r.policy.result.binding_sha256||'');target='#policy-result';
 }
 if(target&&(force||key!==policyNavigationKey)){
  policyNavigationKey=key;$(target).scrollIntoView({behavior:'smooth',block:'start'});
 }
}
$('#policy-controls').onsubmit=async event=>{
 event.preventDefault();
 if(policySubmitting||reviewSubmitting)return;
 try{
  if(!policyReady(current))throw Error('需要本次效应估计成功后，才能生成策略。');
  const payload=policyDraft();policySubmitting=true;$('#prepare-policy').disabled=true;$('#prepare-policy').textContent='正在运行…';$('#policy-message').textContent='';
  const replay=window.EstimationExample?.forRun(current);
  if(replay){
   $('#policy-budget').readOnly=true;
   await window.EstimationExample.allocate(current,payload.budget);
   if(replay!==policySource(current)||!replay.policy)return;
   policyResultMarkup=null;
   renderPolicyReadiness(current);
   if($('#policy-result').getClientRects().length)$('#policy-result').scrollIntoView({
    block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }else{
   await api('/api/action',{id:runId,action:'prepare_policy',payload});await poll();
  }
 }catch(e){$('#policy-message').textContent=e.message;}
 finally{policySubmitting=false;$('#policy-budget').readOnly=false;$('#prepare-policy').disabled=!policyReady(current);$('#prepare-policy').textContent=current?.busy?'正在运行…':'开始策略决策';}
};
$('#policy-budget').oninput=()=>{
 if($('#policy-budget').hasAttribute('aria-invalid')){
  $('#policy-budget').removeAttribute('aria-invalid');
  $('#policy-message').textContent='';
 }
 policyDraftEdited=true;
 if(policySource(current)?.policy)renderPolicyReadiness(current);
};
$('#retry-reading').onclick=async()=>{
 const run=current;
 if(!ownsRunAction(run)||!window.IDSettings.requireModel())return;
 const unknown=current?.error?.code==='EXTERNAL_OUTCOME_UNKNOWN';
 if(unknown&&!window.confirm('上次模型请求是否已完成未知，重试可能重复发送材料并再次计费。确认重试吗？'))return;
 const countBinding=current?.reading_diagnostic?.binding_sha256;
 try{$('#retry-reading').disabled=true;await api('/api/action',{id:run.id,action:'retry_reading',payload:{...(unknown?{acknowledge_possible_duplicate:true}:{}),...(countBinding?{material_count_binding:countBinding}:{})}});if(ownsRunAction(run))await poll();}
 catch(e){if(ownsRunAction(run))$('#run-error').textContent=e.message;}
 finally{if(current===run)$('#retry-reading').disabled=!!current?.busy;}
};
function clarificationText(item,result){
 const raw=typeof item==='string'?item:item.display_question||item.question||item.text||'请说明下面这段原文的意思；不清楚时可以直接注明。';
 const copies={"请说明理论识别可以使用的总体观测信息及覆盖范围；有限样本不能代替。": "除了这一次收集的记录，你还有其他可用资料吗？例如以往试验的记录，或研究方案已经给出的平均结果、发生比例。请说明资料来自哪里、包括哪些对象，以及他们接受了什么处理。只有这一次的记录，或暂时不清楚，也请直接说明；系统会检查这些资料能用于哪一步。", "请核对并补充完整历史分配规则及其参数；规则资料不完整不等于当前数学方法未覆盖。": "当时是怎样决定谁接受处理、谁不接受的？如果抽签，请说明每人中签的机会，或各组抽多少人；如果不是抽签，请说明实际选择办法。可以直接上传试验方案。", "请说明原试点是否逐对象独立抽签，以及每个对象的已知概率。": "当时是每个对象分别抽签，还是先规定一共选多少个？如果分别抽签，每个对象中签的机会是多少？例如“每家各自抽签，各有一半机会”；没有记录时请说明。", "请明确比较两端的自身处理、同伴状态及相减方向。": "你想比较哪两种情形？请分别说明本人做什么、相关的人或单位做什么，以及想知道哪一种比另一种增加或减少多少。", "请明确评价全体、指定子集还是单个对象，以及汇总方式。": "你关心全部对象、其中一组，还是某一个对象？如果有多个对象，是看每个对象的结果，还是平均结果？如果取平均，每个对象是否同等重要？", "请明确同伴分组定义；不能仅凭受到同事影响而选择分组规则。": "你想怎样描述相关对象的参与情况？例如参与的人数、参与比例，或是否有人参与。请说明你的分法；还没决定时可以直接注明。", "请核对原文是否明确：处理前固定网络。": "这些联系是在实施处理前就确定的吗？实施处理后，哪些人或单位彼此相连会不会改变？", "请核对原文是否明确：两端结果定义、期间和背景相同。": "两种情形是否比较同一个指标、同一段时间和同样的背景？如果有不同，请说明具体哪里不同。", "本问希望在哪些已指定的条件下评价，还是希望跨背景评价？请说明条件、所指背景及时间；尚未决定可以保留。": "这个问题只看某个地区、时期或条件下的效果，还是把不同情况合在一起看？请说明你关心的范围；还没决定可以直接说。", "本次评价的是处理前研究名单中的全体／事先确定的小组，还是按本轮实际启用、回访或结果筛选出的对象？请说明选择依据；不需要提供提出问题的日期。": "这次想评价哪些对象，是怎样选出来的？是试点前名单中的全部或事先选好的一组，还是试点后按是否使用、是否回访或实际表现选出的？不需要说明你何时提出问题。", "关注的结果是二元状态、次数，还是连续数值？请说明结果的取值含义。": "这个结果记录的是什么？例如是否感染（是/否）、投诉次数，或收入金额。若用数字编码，请说明每个值的含义。", "请核对效应名称、两端条件和相减方向；系统不会交换两端或补齐基准。": "你想知道哪种情形比哪种情形增加或减少多少？请分别写明本人和相关对象在两种情形下做什么。", "请核对要用哪个完整方案减去哪个基准方案，以及是否比较同一结果、单位、期间与研究背景。": "你希望用哪个方案与哪个方案比较？请写明各方案中谁接受处理、谁不接受，以及比较的是不是同一批对象、同一指标、同一时期和同一背景。", "下面这些说明是在描述已有资料与待确认事项，还是希望为本次计算另外增加条件？请说明你的原意。": "这段话是在介绍已有资料，还是你希望本次分析采用的一项假设？如果只是可能采用、还没有决定，或明确不采用，请直接说明。"};
 // This registered field diagnostic asks for the same assignment rule as
 // the accompanying business question. Share its wording so the existing
 // display deduplication leaves one actionable question; keep raw records.
 const key=raw==='请补充原文中的设计或暴露字段：assignment.kind'?'请核对并补充完整历史分配规则及其参数；规则资料不完整不等于当前数学方法未覆盖。':raw;
 if(Object.hasOwn(copies,key))return copies[key];
 const finite=finiteClarification(raw);if(finite)return finite;
 const match=raw.match(/^本次计算需要以下条件，请说明是否采用：“(.+)”。不知道或尚未决定也可以说明。$/);
 if(match){
  const science={"给定本次背景，完整处理安排与潜在结果独立": "在本次限定的背景下，处理名单不因对象在不同安排下可能出现的结果而被选择。", "实际观察结果对应实际完整安排下的潜在结果": "实际记录的结果对应当时实际执行的安排，包括本人和其他对象接受的处理。", "本次所需的总体条件均值存在且有限": "本次比较用到的平均结果有定义，而且不是无穷大。", "最终完整处理名单相同时，第一阶段配额方案不再直接影响结果": "只要最终每个对象接受的处理相同，最初抽到哪一种名额方案就不会另外改变结果。"};
  const known=Object.values(conditionTerms).find(x=>x.text===match[1]);
  const meaning=science[match[1]]||known?.explanation?.meaning;
  if(meaning)return '本方法需要采用这项假设：'+meaning+' 本次是否采用？可以回答“采用”“不采用”或“尚未决定”，并说明依据；系统不会默认采用。';
 }
 return raw;
}
function renderClarification(r){
 if(r.public_request?.kind==='CLARIFICATION'){$('#clarification').hidden=true;return;}
 const items=(r.user_question?.items||[]).map(x=>clarificationText(x,r.result));
 if(r.result?.state==='NEEDS_INPUT'&&stopExplanation(r.result).kind!=='reading')items.push(...(r.result.clarification_questions||[]).map(x=>clarificationText(x,r.result)));
 $('#clarification').hidden=r.busy||!items.length;
 const quotes=[...new Set((r.user_question?.items||[]).flatMap(x=>x.source_texts||[]))];
 $('#clarification-questions').innerHTML=(r.user_question?.message?`<p>${esc(r.user_question.message)}</p>`:'')+'<ul>'+[...new Set(items)].map(q=>`<li>${esc(q)}</li>`).join('')+'</ul>'+ (quotes.length?`<div class="clarification-source"><b>需要说明的原文</b>${quotes.map(q=>`<blockquote>${esc(q)}</blockquote>`).join('')}</div>`:'')+'<p class="muted">提交后继续分析。暂时无法补充时，可以稍后再回答。</p>';
 $('#send-clarification').disabled=r.busy;
}
function errorExplanation(error){
 if(error.code==='AUTOMATIC_READING_LIMIT')return '后台读取和复核已达到本轮自动请求上限，已暂停。原材料和已有记录保留；这不是缺少研究条件。';
 if(['MATERIAL_COUNT_MODEL_FAILED','MATERIAL_COUNT_READING_INVALID'].includes(error.code))return error.message;
 const text=error.code+' '+error.message;
 if(error.code==='READING_REVIEW_DISAGREEMENT')return '模型对原文的理解仍有冲突，识别尚未开始。可点击“重新核对”；无需改写已明确的条件。';
 if(error.code==='INCOMPLETE_COMPLETION')return '模型回复被截断，核对未完成。请点击“重新核对”；无需修改研究问题。';
 if(error.code==='LOCAL_API_CALL_LIMIT')return '已达到本地演示服务设置的 API 调用次数上限，本次未继续发送模型请求。输入和已有结果仍保留。';
 if(/\bcredit_balance_exhausted\b/.test(text))return '模型服务返回：API 余额不足。请检查当前 API Key 所属组织的账单余额；本次材料已保存。';
 if(/\bproject_spend_limit_exceeded\b/.test(text))return '当前 API 项目已达到消费额度上限。请检查该项目的额度设置；本次材料已保存。';
 if(/\borganization_spend_limit_exceeded\b/.test(text))return '当前 API 组织已达到消费额度上限。请检查组织的额度设置；本次材料已保存。';
 if(/\borganization_usage_limit_exceeded\b/.test(text))return '当前 API 组织已达到服务商分配的用量上限。请检查组织的用量额度；本次材料已保存。';
 if(/\binsufficient_quota\b/.test(text))return '模型服务返回 API 额度不足，具体类别见技术诊断。请检查该密钥所属项目和组织的额度；本次材料已保存。';
 if(/\b(rate_limit_exceeded|rate_limit_error|slow_down)\b/.test(text))return '模型服务正在限流，请按服务端提示等待后重试；本次材料已保存。';
 if(/API_KEY|401|403|Unauthorized/.test(text))return '模型连接失败，请检查 API Key 和模型权限。已提交的材料仍保留。';
 if(/TIMEOUT|timeout|timed out/i.test(text))return '模型请求超时。此前的读取已保存，可点击“重新核对”继续。';
 if(/\b429\b/.test(text))return '模型服务拒绝了本次请求（HTTP 429），具体原因请展开技术诊断查看。本次材料已保存。';
 if(/READING_AUDIT/.test(text))return '模型的核对回复格式不正确，识别尚未开始。材料已保存，可重新核对。';
 return '本次运行未完成，输入和读取记录已保存。请展开技术诊断查看错误。';
}
$('#send-clarification').onclick=async()=>{
 const run=current;
 if(!ownsRunAction(run))return;
 const text=$('#clarification-answer').value.trim();
 if(text.length<3){$('#clarification-message').textContent='请先填写补充说明。';return;}
 if(!window.IDSettings.requireModel())return;
 try{
  $('#send-clarification').disabled=true;
  await api('/api/action',{id:run.id,action:'clarify',payload:{text}});
  if(current!==run||!ownsRunAction(run))return;
  if($('#clarification-answer').value.trim()===text)$('#clarification-answer').value='';
  $('#clarification-message').textContent='';
  await poll();
 }catch(e){if(current===run&&ownsRunAction(run))$('#clarification-message').textContent=e.message;}
 finally{if(current===run)$('#send-clarification').disabled=!!current?.busy;}
};
function finishReviewSubmission(owner){
 if(reviewSubmitting!==owner)return;
 reviewSubmitting=false;
 if(runId!==owner.id||current?.id!==owner.id)return;
 for(const selector of ['#submit-review','#request-recheck','#continue-provider','#attach-run-data']){
  const button=$(selector);
  if(button)button.disabled=!!current.busy;
 }
 $('#prepare-policy').disabled=!policyReady(current)||policySubmitting;
}
function renderPublicReview(r){
 const request=r.public_request;
 const fallback=['FIELD_REVIEW','METHOD_READING_REVIEW','PLAN_REVIEW','MATERIAL_REVIEW','NOTE_REVIEW','INFORMATION_REVIEW','READING_CHANGE_REVIEW','CONFLICT_REVIEW','INTAKE_STOP_REVIEW'];
 $('#request-recheck').hidden=!request||r.busy||!(r.can_recheck??fallback.includes(request.kind));
 $('#request-recheck').disabled=r.busy||reviewSubmitting;
 $('#request-recheck').textContent=readingAuditRetry(r)?'重试后台复核':'让模型核对这些说明';
 window.AutoCFMReviewView.mount(document,{...r,condition_terms:conditionTerms},async payload=>{
  if(!ownsRunAction(r)||reviewSubmitting||current.busy){
   // The review form disables its button before calling us. A failed stop must allow retry.
   if(current?.id===r.id&&analysisTask?.stopping)$('#submit-review').disabled=!!(current.busy||reviewSubmitting);
   return;
  }
  if(!current?.public_request||window.AutoCFMReview.key(current.public_request)!==window.AutoCFMReview.key(request))throw Error('本次请求已变化，请按最新条目重新核对。');
  const submission=current;
  reviewSubmitting=submission;
  try{
   if(request.kind==='DATA_ALIGNMENT')return await submitEstimation(r,{action:'review',payload});
   if(!['POLICY_PURPOSE','ESTIMATION_ADMISSION'].includes(request.kind) && !window.IDSettings.requireModel())return;
   await api('/api/action',{id:r.id,action:'review',payload});
   if(!ownsRunAction(r)||reviewSubmitting!==submission)return;
   if(request.kind==='SCIENCE_REVIEW' &&
      (payload.answers.every(a=>a.disposition==='ACCEPTED') || payload.answers.some(a=>a.disposition==='REJECTED'))){
    await window.IDWorkspace?.beforeReplace($('#idp-results'));
    if(!ownsRunAction(r)||reviewSubmitting!==submission)return;
    window.IDWorkspace?.setReportMode(true);
   }
   await poll();
  }
  finally{finishReviewSubmission(submission);}
 },error=>{
  if(!ownsRunAction(r)||!current.public_request||window.AutoCFMReview.key(current.public_request)!==window.AutoCFMReview.key(request))return;
  $('#review-message').textContent=error.message;
  $('#submit-review').disabled=!!current?.busy||reviewSubmitting;
  if(request?.kind==='SCIENCE_REVIEW'){
   const choices=document.querySelectorAll('#review [data-explicit-decision] select,#review #decision-options[open] select');
   const missing=[...choices].filter(choice=>!choice.value);
   missing.forEach(choice=>choice.setAttribute('aria-invalid','true'));
   missing[0]?.focus();
  }
 });
 if(!request||!['PROVIDER_INPUT','DATA_INPUT'].includes(request.kind))return;
 const provider=request.kind==='PROVIDER_INPUT',fields=$('#review-fields');
 const supplementKey=window.AutoCFMReview.key(request);
 if(fields.dataset.supplementKey!==supplementKey){
  fields.dataset.supplementKey=supplementKey;
  fields.innerHTML=provider?'<button type="button" class="primary" id="continue-provider">继续效应估计 →</button>':'<p>请在上方数据输入区选择要补充的数值数据与关系文件，并核对字段映射。检查后将数据补充到当前运行。</p><button type="button" class="primary" id="attach-run-data">检查文件并补充到本次运行 →</button>';
 }
 const button=$(provider?'#continue-provider':'#attach-run-data');
 button.disabled=r.busy||reviewSubmitting;
 button.onclick=async()=>{
  if(!ownsRunAction(r)||reviewSubmitting||current.busy)return;
  const submission=current;
  reviewSubmitting=submission;
  button.disabled=true;$('#review-message').textContent='';
  try{
   if(!current?.public_request||window.AutoCFMReview.key(current.public_request)!==supplementKey)throw Error('当前请求已变化，请重新检查任务状态。');
   if(provider)await api('/api/action',{id:r.id,action:'estimate'});
   else{
    const input=await buildUploadInput(),selection=inputSelection();
    if(!ownsRunAction(r)||reviewSubmitting!==submission)return;
    if(!input.files.some(file=>['data','table_data'].includes(file.role))&&!selection.use_example_data)throw Error('请先选择数值表格或 NPZ 数据，或勾选配套示例数据。');
    await checkUploadInput(input);
    if(!ownsRunAction(r)||reviewSubmitting!==submission)return;
    await api('/api/action',{id:r.id,action:'attach_data',payload:{...input,...selection}});
   }
   if(ownsRunAction(r)&&reviewSubmitting===submission)await poll();
  }catch(error){
   if(ownsRunAction(r)&&reviewSubmitting===submission)$('#review-message').textContent=error.message;
  }finally{finishReviewSubmission(submission);}
 };
}
function readingAuditRetry(r){
 const diagnostics=r.reading_diagnostic?.diagnostics||[];
 if(r.public_request?.kind==='READING_RECHECK'||diagnostics.some(d=>/INVALID|FAILED|REQUIRED$/.test(d.code)&&d.code!=='READING_AUDIT_REQUIRES_INPUT'))return true;
 if(!['FIELD_REVIEW','METHOD_READING_REVIEW','PLAN_REVIEW'].includes(r.public_request?.kind))return false;
 const findings=diagnostics.filter(d=>d.code==='READING_AUDIT_REQUIRES_INPUT').flatMap(d=>d.findings||[]);
 const states=['disposition','field_role','value_state','source_coverage'];
 // A pending audit has not located a reading error. Retry that audit; do not
 // ask a different reader to invent a correction. No judgment is approved here.
 return findings.length>0&&findings.every(f=>states.some(k=>f[k]==='PENDING')&&!states.some(k=>f[k]==='REJECTED'));
}
$('#request-recheck').onclick=async()=>{
 const run=current;
 if(!ownsRunAction(run)||reviewSubmitting||run.busy||!window.IDSettings.requireModel())return;
 reviewSubmitting=run;
 $('#request-recheck').disabled=true;
 try{
  const retry=readingAuditRetry(run);
  await api('/api/action',{id:run.id,action:retry?'retry_review':'recheck',payload:retry?{request_identity:window.AutoCFMReview.identity(run.public_request)}:{}});
  if(ownsRunAction(run)&&reviewSubmitting===run)await poll();
 }catch(error){
  if(ownsRunAction(run)&&reviewSubmitting===run)$('#review-message').textContent=error.message;
 }finally{finishReviewSubmission(run);}
};
function conditionEntry(text){
 const exact=Object.values(conditionTerms).find(item=>item.text&&item.text===text);
 return exact?{...exact,text}:{text,label:text,term:'',category:'other'};
}
function conditionExplanation(item){
 const known=item.key?conditionTerms[item.key]:Object.values(conditionTerms).find(x=>x.text&&x.text===item.text);
 return known?.explanation||null;
}
function conditionHeading(item){const help=conditionExplanation(item);return esc(help?.label||item.label||item.text)+(item.term?` <span class="condition-heading-term">(${esc(item.term)})</span>`:'');}
function conditionDetailHTML(item){
 const help=conditionExplanation(item);
 return `<b>${conditionHeading(item)}</b>`+(help?
  `<p>${esc(help.meaning)}</p><p><b>${item.category==='science'?'为什么需要：':'用于：'}</b>${esc(help.purpose)}</p><details class="condition-formal"><summary>本次记录的正式条件</summary><p>${esc(item.text||item.label)}</p></details>`:
  `<p>${esc(item.text||item.label)}</p><p class="muted">此项暂无简明解释，保留本次记录的原文。</p>`);
}

function mathText(x){return `<mtext>${esc(x)}</mtext>`;}
function policyText(policy){const pairs=Object.entries(policy||{});return [1,0].map(level=>{const nodes=pairs.filter(([,v])=>v===level).map(([n])=>n);return nodes.length?(pairs.length<=6?nodes.join('、'):nodes.length+' 个对象')+(level?'接受处理':'不接受处理'):null;}).filter(Boolean).join('；');}
function peerText(kind,state){
 if(kind==='THREE_LEVEL_TREATED_NEIGHBOR_FRACTION')return {0:'启用的邻居不足三分之一',1:'启用的邻居至少三分之一且不足三分之二',2:'启用的邻居至少三分之二'}[state]||'同伴状态待明确';
 if(kind==='PRETREATMENT_CORE_COLLABORATOR_MAJORITY')return {0:'预先指定的核心伙伴中至多一半启用',1:'预先指定的核心伙伴中超过一半启用'}[state]||'同伴状态待明确';
 if(kind==='STRICT_MAJORITY_TIES_LOW')return {0:'相邻对象中至多一半接受处理',1:'相邻对象中超过一半接受处理'}[state]||'同伴状态待明确';
 if(kind==='ANY_TREATED_NEIGHBOR')return {0:'没有相邻对象接受处理',1:'至少一名相邻对象接受处理'}[state]||'同伴状态待明确';
 if(kind==='EXACT_TREATED_NEIGHBOR_COUNT')return `恰好 ${state} 名相邻对象接受处理`;
 return '同伴状态 '+state;
}
function expectation(own,peer,policy){const condition=policy!==undefined?`T = (${policy.join(', ')})`:`Tᵢ = ${own}, Sᵢ = ${peer}`;return `<mi mathvariant="double-struck">E</mi><mo>[</mo><msubsup><mi>Y</mi><mi>i</mi><mtext>obs</mtext></msubsup><mo>∣</mo>${mathText(condition+', W')}<mo>]</mo>`;}
function numberMath(x){const s=String(x);return /^-?\d+\/\d+$/.test(s)?'<mfrac>'+s.split('/').map(v=>'<mn>'+esc(v)+'</mn>').join('')+'</mfrac>':mathText(s);}
function dagSymbols(f){
 if(f.operation==='CLASSICAL_FRONTDOOR')return [
  {variable:f.free_values.intervention_value.variable,symbol:'X',value:'x',role:'处理'},
  {variable:f.free_values.outcome_value.variable,symbol:'Y',value:'y',role:'结果'},
  {variable:f.expression.bind.variable,symbol:'M',value:'m',role:'中介'}];
 if(['BACKDOOR_ADJUSTMENT','COVARIATE_ADJUSTMENT'].includes(f.operation))return [
  {variable:f.treatment,symbol:'X',value:'x',role:'处理'},
  {variable:f.outcome,symbol:'Y',value:'y',role:'结果'},
  ...f.sum_over.map((variable,i)=>({variable,symbol:f.sum_over.length===1?'Z':'Z'+(i+1),value:f.sum_over.length===1?'z':'z'+(i+1),role:'调整变量'}))];
 return [];
}
function symbolLegend(f){
 const rows=dagSymbols(f);
 return rows.length?'<dl class="formula-symbols">'+rows.map(x=>`<div><dt>${esc(x.symbol)}</dt><dd>${esc(x.variable)} <small>${esc(x.role)}</small></dd></div>`).join('')+'</dl><p class="muted">小写字母表示对应变量的取值'+(f.operation==='CLASSICAL_FRONTDOOR'?'；x′ 是内层求和的处理取值，与干预值 x 区分':'')+'。</p>':'';
}
function dagFormula(f){
 const symbols=dagSymbols(f),alias=new Map(symbols.map(s=>[s.variable,s.value]));
 const variable=x=>{if(!alias.has(x))throw Error('Unbound certified variable');return alias.get(x);};
 const P=(out,given=[])=>'<mrow><mi>P</mi><mo stretchy="false">(</mo>'+mathText(out.join(', '))+(given.length?'<mo stretchy="false">∣</mo>'+mathText(given.join(', ')):'')+'<mo stretchy="false">)</mo></mrow>';
 const sum=(v,body)=>'<munder><mo>∑</mo>'+mathText(v)+'</munder>'+body;
 if(['BACKDOOR_ADJUSTMENT','COVARIATE_ADJUSTMENT'].includes(f.operation)){
  const body=P(f.conditional.outcomes.map(variable),f.conditional.given.map(variable))+(f.sum_over.length?P(f.marginal.variables.map(variable)):'');
  return P([variable(f.outcome)],['do('+variable(f.treatment)+')'])+'<mo>=</mo>'+(f.sum_over.length?sum(f.sum_over.map(variable).join(', '),body):body);
 }
 if(f.operation==='CLASSICAL_FRONTDOOR'){
  const roles={intervention_value:'x',outcome_value:'y',mediator_value:'m',treatment_marginal_value:'x′'};
  const val=x=>{variable(x.variable);if(!roles[x.value_role])throw Error('Unbound certified value role');return roles[x.value_role];};
  function expr(e){
   if(e.operation==='SUM'){variable(e.bind.variable);return sum(roles[e.bind.role],'<mo>[</mo>'+expr(e.summand)+'<mo>]</mo>');}
   if(e.operation==='PRODUCT')return e.factors.map(expr).join('<mo>·</mo>');
   if(['CONDITIONAL_PROBABILITY','PROBABILITY'].includes(e.operation))return P(e.outcomes.map(val),(e.given||[]).map(val));
   throw Error('Unsupported certified expression');
  }
  return P([variable(f.free_values.outcome_value.variable)],['do('+variable(f.free_values.intervention_value.variable)+')'])+'<mo>=</mo>'+expr(f.expression);
 }
 return '';
}
function boundSymbol(s){return /^b[1-9][0-9]*$/.test(s)?'<msub><mi>b</mi><mn>'+s.slice(1)+'</mn></msub>':mathText(s);}
function boundAffine(e){
 const pieces=[];
 for(const [s,coef] of Object.entries(e.terms||{})){
  if(coef==='0')continue;
  const negative=coef.startsWith('-'),abs=negative?coef.slice(1):coef;
  pieces.push((negative?'<mo>−</mo>':pieces.length?'<mo>+</mo>':'')+(abs==='1'?'':numberMath(abs)+'<mo>·</mo>')+boundSymbol(s));
 }
 if(e.constant!=='0'||!pieces.length){const negative=e.constant.startsWith('-'),abs=negative?e.constant.slice(1):e.constant;pieces.push((negative?'<mo>−</mo>':pieces.length?'<mo>+</mo>':'')+numberMath(abs));}
 return pieces.join('');
}
function boundFormulaHTML(c){
 const f=c.bound_formula,t=c.target||{},symbol=t.kind?.includes('CONTRAST')?'Δ':'θ';
 const interval=(lower,upper)=>'<mi>'+symbol+'</mi>'+(c.kind==='POINT'?'<mo>=</mo>'+lower:'<mo>∈</mo><mo>[</mo><mrow>'+lower+'</mrow><mo>,</mo><mrow>'+upper+'</mrow><mo>]</mo>');
 const math=body=>'<div class="formula"><math display="block"><mrow>'+body+'</mrow></math></div>';
 const row=(label,expression)=>'<mtr><mtd columnalign="right"><mi>'+label+'</mi><mo>(</mo><mi>b</mi><mo>)</mo><mo>=</mo></mtd><mtd columnalign="left"><mrow>'+expression+'</mrow></mtd></mtr>';
 const bounds='<mtable rowspacing="0.7em">'+row('L',boundAffine(f.lower))+row('U',boundAffine(f.upper))+'</mtable>';
 let html=c.kind==='POINT'?math(interval(boundAffine(f.lower),boundAffine(f.upper))):math(bounds)+'<p>识别范围为 <math><mi>'+symbol+'</mi><mo>∈</mo><mo>[</mo><mi>L</mi><mo>(</mo><mi>b</mi><mo>)</mo><mo>,</mo><mi>U</mi><mo>(</mo><mi>b</mi><mo>)</mo><mo>]</mo></math>。</p>';
 const used=new Set([...Object.keys(f.lower.terms||{}),...Object.keys(f.upper.terms||{})]);
 const parameters=(f.parameters||[]).filter(p=>used.has(p.symbol));
 if(parameters.length)html+='<p class="muted">b 的下标对应已声明的总体均值，不是样本平均值。</p>';
 if(Array.isArray(c.interval))html+='<p>代入本次提供的总体数值：</p>'+math(interval(numberMath(c.interval[0]),numberMath(c.interval[1])));
 else html+='<p class="muted">此处给出计算公式；尚未代入总体数值。公式对下列允许范围内的总体均值成立。</p>';
 if(f.parameters?.length){html+='<details class="bound-parameters"><summary>查看总体均值的定义'+(Array.isArray(c.interval)?'与代入值':'与公式适用范围')+'</summary><p>以下状态都沿用本次研究的处理编码、同伴状态定义及共同背景。未出现在公式中的已声明均值，也须符合模型范围。</p><table><thead><tr><th>符号</th><th>对象</th><th>本人状态</th><th>同伴状态</th><th>值或允许范围</th></tr></thead><tbody>'+(f.parameters||[]).map(p=>'<tr><td><math>'+boundSymbol(p.symbol)+'</math></td><td>'+esc(p.cell[0])+'</td><td>'+esc(p.cell[1])+'</td><td>'+esc(p.cell[2])+'</td><td>'+(p.value!==undefined?'<math>'+numberMath(p.value)+'</math>':'<math><mo>[</mo>'+numberMath(p.lower)+'<mo>,</mo>'+numberMath(p.upper)+'<mo>]</mo></math>')+'</td></tr>').join('')+'</tbody></table></details>';}
 return html+'<details class="formula-origin muted"><summary>公式来源</summary><p>由识别库根据本次目标、总体信息与均值界限生成，证书已独立重放。数值代入不会替代对数据来源和科学条件的审核。</p></details>';
}
function formulaHTML(result){const c=result.mathematical_claim||{},t=c.target||{};let content='';
 if(c.bound_formula)return boundFormulaHTML(c);
 const cert=result.certificate||{},sum='<munder><mo>∑</mo><mrow><mi>i</mi><mo>∈</mo><mi>V</mi></mrow></munder><msub><mi>w</mi><mi>i</mi></msub>';
 if(c.functional)content=dagFormula(c.functional);
 if(c.representation==='EXACT_IDENTIFIED_INTERVAL'&&Array.isArray(c.interval)&&c.interval.length===2)content='<mi>'+ (t.kind?.includes('CONTRAST')?'Δ':'θ') +'</mi><mo>∈</mo><mo>[</mo>'+numberMath(c.interval[0])+'<mo>,</mo>'+numberMath(c.interval[1])+'<mo>]</mo>';
 else if(c.kind==='POINT'&&['R2','R3_MEAN_SIGNATURE'].includes(cert.route)&&t.assignment)content='<mi>θ</mi><mo>=</mo>'+sum+expectation('aᵢ','gᵢ(a)');
 else if(c.kind==='POINT'&&cert.route==='R3_FULL_ASSIGNMENT'&&t.assignment)content='<mi>θ</mi><mo>=</mo>'+sum+expectation(null,null,t.assignment);
 else if(c.kind==='POINT'&&t.kind==='FIXED_FULL_ASSIGNMENT_POLICY_MEAN'&&result.certificate?.route?.startsWith('R1B_'))content='<mi>θ</mi><mo>=</mo><munder><mo>∑</mo><mrow><mi>i</mi><mo>∈</mo><mi>V</mi></mrow></munder><msub><mi>w</mi><mi>i</mi></msub>'+expectation(null,null,t.assignment);
 else if(c.kind==='POINT'&&t.kind==='FIXED_FULL_ASSIGNMENT_POLICY_CONTRAST'&&cert.terms?.length)content='<mi>Δ</mi><mo>=</mo>'+cert.terms.map(x=>'<mo>(</mo>'+numberMath(x.coefficient)+'<mo>)</mo>'+mathText(x.observable)).join('<mo>+</mo>');
 else if(c.kind==='POINT'&&['R3_EXPOSURE_ADJUSTED_EFFECTS','R3_NODEWISE_EXPOSURE_ADJUSTED_EFFECTS'].includes(cert.route)){
  const variable=cert.route==='R3_EXPOSURE_ADJUSTED_EFFECTS'?'B':'Cᵢ';
  const mean=a=>'<mi mathvariant="double-struck">E</mi><mo>[</mo>'+mathText('Yᵢ obs')+'<mo>∣</mo>'+mathText(`Tᵢ=${a[0]}, Sᵢ=${a[1]}, ${variable}=c, W`)+'<mo>]</mo>';
  content='<mi>τ</mi><mo>=</mo>'+sum+'<munder><mo>∑</mo><mi>c</mi></munder>'+mathText(`P(${variable}=c ∣ W)`)+'<mo>[</mo>'+mean(t.first)+'<mo>−</mo>'+mean(t.second)+'<mo>]</mo>';
 }
 else if(c.kind==='POINT'&&t.kind==='SINGLE_ARM_MEAN')content='<mi>θ</mi><mo>=</mo>'+expectation(t.first[0],t.first[1]);
 else if(c.kind==='POINT'&&t.kind==='FINITE_POLICY_MEAN')content='<mi>θ</mi><mo>=</mo>'+t.policies.map(p=>numberMath(p.weight)+'<mo>·</mo><mo>(</mo>'+sum+expectation(null,null,p.assignment)+'<mo>)</mo>').join('<mo>+</mo>');
 else if(c.kind==='POINT'&&['DIRECT_EFFECT','SPILLOVER_EFFECT','LOCAL_TOTAL_EFFECT'].includes(t.kind)&&t.first&&t.second)content='<mi>τ</mi><mo>=</mo><munder><mo>∑</mo><mrow><mi>i</mi><mo>∈</mo><mi>V</mi></mrow></munder><msub><mi>w</mi><mi>i</mi></msub><mo>(</mo>'+'<mtable columnalign="left"><mtr><mtd>'+expectation(t.first[0],t.first[1])+'</mtd></mtr><mtr><mtd><mo>−</mo>'+expectation(t.second[0],t.second[1])+'</mtd></mtr></mtable><mo>)</mo>';
 else if(!content&&typeof c.expression==='string')content=mathText(c.expression);
 const f=c.functional,legend=f?symbolLegend(f):'';
 return content?`<div class="formula"><math display="block"><mrow>${content}</mrow></math></div>${legend}<details class="formula-origin muted"><summary>公式来源</summary><p>按本次识别库返回的目标、公式和证书展示。</p></details>`:'';
}
function populationHTML(t){const nodes=t.evaluation_population||t.population||(t.unit_weights?(t.node_order||[]).filter((n,i)=>!['0','0/1'].includes(String(t.unit_weights[i]))):t.node_order)||[];const names=esc(nodes.join('、'));return nodes.length>8?`<details><summary>${nodes.length} 个评价对象（展开名单）</summary><p>${names}</p></details>`:`<p>${names}</p>`;}
function comparisonText(t){
 if(t.kind==='SINGLE_ARM_MEAN')return `本人${t.first[0]?'接受':'不接受'}处理，${peerText(t.exposure,t.first[1])}时的平均结果。其余安排按原设计条件概率平均。`;
 if(t.kind==='FINITE_POLICY_MEAN')return t.policies.map(p=>'以概率 '+p.weight+' 采用 '+policyText(Object.fromEntries(t.node_order.map((n,i)=>[n,p.assignment[i]])))).join('；');
 if(t.kind==='INTERVENTIONAL_DISTRIBUTION')return '设定“'+t.treatment+'”，其余机制保持不变，求“'+t.outcome+'”的干预分布。';
 if(['DIRECT_EFFECT','SPILLOVER_EFFECT','LOCAL_TOTAL_EFFECT'].includes(t.kind)&&t.first&&t.second){
  const arm=a=>({0:'本人不接受处理',1:'本人接受处理'}[a[0]]||'本人状态 '+a[0])+'，'+peerText(t.exposure,a[1]);
  return arm(t.first)+'；减去：'+arm(t.second)+'。';
 }
 const policy=a=>policyText(Object.fromEntries((t.node_order||[]).map((n,i)=>[n,a[i]])));
 if(t.first&&t.second)return '第一方案：'+policy(t.first)+'；减去第二方案：'+policy(t.second)+'。';
 return t.assignment?'评价以下安排下的平均结果：'+policy(t.assignment)+'。':'以本次目标定义为准。';
}
function formulaGuide(t,c={}){
 if(['EXACT_IDENTIFIED_INTERVAL','PARAMETRIC_IDENTIFIED_INTERVAL'].includes(c.representation))return '<p class="muted">'+(t.kind?.includes('CONTRAST')?'Δ 表示第一方案减去第二方案的平均结果差。':'θ 表示所指定政策下的平均结果。')+'</p>';
 if(t.kind==='SINGLE_ARM_MEAN')return '<p class="muted">i 是选定对象，Sᵢ 是所述同伴状态。此均值按原设计在该状态下的条件分配律平均其余安排，不把其余人逐一固定。</p>';
 if(t.kind==='FINITE_POLICY_MEAN')return '<p class="muted">外层权重是未来选择完整方案的概率，内层 wᵢ 是评价对象权重；两者均不同于历史试点的分配概率。</p>';
 if(t.averaging==='SHARED_PRETREATMENT_STRATUM'||t.averaging==='OWN_AND_NEIGHBOR_BINARY_FEATURE')return '<p class="muted">wᵢ 是评价对象权重；B 是共同处理前分层，Cᵢ 是本人二元特征与全部邻居中特征为1的人数。按各自总体分布求和；分层权重不是历史处理概率。</p>';
 if(!['DIRECT_EFFECT','SPILLOVER_EFFECT','LOCAL_TOTAL_EFFECT','FIXED_FULL_ASSIGNMENT_POLICY_MEAN','FIXED_FULL_ASSIGNMENT_POLICY_CONTRAST'].includes(t.kind))return '';
 const local=['DIRECT_EFFECT','SPILLOVER_EFFECT','LOCAL_TOTAL_EFFECT'].includes(t.kind);
 const weights=t.unit_weights||[];
 return '<p class="muted">'+esc('V 是评价名单，wᵢ 是本次采用的对象权重'+(weights.length&&new Set(weights).size===1?'（本次每个对象为 '+weights[0]+'）':'')+'；Yᵢ 是该对象的结果，T 是处理安排，W 是本次固定背景。'+(local?'Tᵢ 是本人状态，Sᵢ 是同伴状态。':'')+(t.exposure==='STRICT_MAJORITY_TIES_LOW'?'同伴状态 1 表示相邻对象中超过一半接受处理，0 表示至多一半。':t.exposure==='ANY_TREATED_NEIGHBOR'?'同伴状态 1 表示至少一名邻居接受处理，0 表示无人接受处理。':t.exposure==='EXACT_TREATED_NEIGHBOR_COUNT'?'同伴状态就是接受处理的邻居人数。':''))+'</p>'+(t.remaining_assignment==='ORIGINAL_DESIGN_CONDITIONAL'?'<p class="muted">未指定的其余安排按原随机设计在对应条件下平均；这不是把每位同伴的安排逐一固定。</p>':'');
}
function certifiedAssumptions(result){
 const used=new Set();
 function visit(c){
  if(!c||typeof c!=='object')return;
  for(const x of c.assumptions_used||[])if(typeof x==='string')used.add(x);
  for(const child of c.results||[])visit(child);
  if(c.certificate)visit(c.certificate);
 }
 visit(result.certificate);
 const record=result.condition_record;
 if(result.independent_replay===true&&record?.origin==='EXECUTED_CERTIFICATES'&&record.source_batch_sha256&&record.source_batch_sha256===result.certificate?.source_batch_sha256)
  for(const key of record.keys||[])if(typeof key==='string')used.add(key);
 for(const answer of result.answers||[]){
  visit(answer.certificate);
  // Composition summaries list common assumptions. The replayed native
  // anchor also owns design-specific conditions, e.g. the first-stage exclusion.
  if(result.independent_replay===true&&answer.independent_replay===true)
   visit(answer.native_evidence?.result?.source_batch?.anchor?.result);
 }
 return [...used];
}
function resultConditions(result){
 const summary=result.independent_replay===true?result.web_review_summary:null;
 const lines=summary?.contract==='registered-web-review-1'?summary.cards?.[1]?.lines:[];
 if(lines?.length)return lines.map((text,i)=>{
  const item=summary.condition_items?.[i];
  return item?.text===text?item:conditionEntry(text);
 });
 // Older results use only the requirements actually recorded by their certificates.
 // An example author's prose is never a substitute for executed evidence.
 return certifiedAssumptions(result).map(key=>conditionTerms[key]||{key,label:labels[key]||key,text:labels[key]||key,category:'science'});
}
function resultConditionsHTML(result){
 const items=resultConditions(result);if(!items.length)return '';
 const groups=[['science','采用的研究假设'],['information','本次使用的信息与范围'],['other','其他已记录条件']];
 const t=result.mathematical_claim?.target||{};
 const context=[t.treatment?'本题的处理：'+t.treatment:'',t.outcome?'关注的结果：'+t.outcome:''].filter(Boolean);
 return '<section class="adopted-conditions"><h4>本次结论依赖的条件</h4><div class="condition-groups">'+groups.map(([kind,title])=>{
  const rows=items.filter(x=>(x.category||'information')===kind);
  return rows.length?`<div><h5>${title}</h5><ul>${rows.map(x=>`<li>${conditionHeading(x)}</li>`).join('')}</ul></div>`:'';
 }).join('')+'</div><details class="condition-definitions"><summary>这些假设在本题中是什么意思？</summary>'+
 (context.length?'<p class="condition-context">'+context.map(esc).join('<br>')+'</p>':'')+
 '<ul>'+items.map(x=>`<li class="condition-explanation">${conditionDetailHTML(x)}</li>`).join('')+'</ul></details><p class="muted">结论以这些条件成立为前提。证书验证不证明现实中的假设一定成立。</p></section>';
}
function estimateNumber(value){return typeof value==='number'&&Number.isFinite(value)?value.toPrecision(5):null;}
function estimationTargetHTML(t={}){
 const describe=arm=>`本人${arm[0]?'采取措施':'未采取措施'}，${peerText(t.exposure,arm[1])}`;
 const arms=Array.isArray(t.first)&&Array.isArray(t.second)?`${describe(t.first)}，与${describe(t.second)}相比`:'';
 const population=Array.isArray(t.population)?t.population:[];
 return `<div class="estimation-target"><p><b>本次比较：${esc(arms||'以所选目标为准')}</b></p>${populationHTML({population})}</div>`;
}
function paperReferenceHTML(reference){
 const paths={accuracy_svg:'/assets/paper-reference/matched84_accuracy_highlights.svg',runtime_svg:'/assets/paper-reference/matched_runtime_highlights.svg',metrics_csv:'/assets/paper-reference/matched_pilot.csv',runtime_csv:'/assets/paper-reference/runtime_current.csv',manifest:'/assets/paper-reference/manifest.json'};
 if(reference?.version!=='ipfn-paper-reference-1'||reference.scope!=='historical_paper_experiment'||reference.population_size!==200||reference.contexts!==84||reference.independent_mechanisms!==14||!Object.entries(paths).every(([key,path])=>reference[key]===path))return '';
 return `<details class="paper-reference"><summary>查看原论文历史实验图与数据</summary><p>以下为原论文历史实验：N = 200，84 个上下文，14 种独立机制；不是本次输入的估计结果。</p><figure><figcaption>原论文图3 · 估计误差（RMSE）</figcaption><img src="${paths.accuracy_svg.replace(/^\//,'')}" alt="原论文图3：历史实验中六种方法的估计误差" loading="lazy"><a href="${paths.accuracy_svg.replace(/^\//,'')}" download>下载图3 SVG</a></figure><figure><figcaption>原论文图4 · 在线计算耗时（中位数与 IQR）</figcaption><img src="${paths.runtime_svg.replace(/^\//,'')}" alt="原论文图4：历史实验中六种方法的重复测量耗时" loading="lazy"><a href="${paths.runtime_svg.replace(/^\//,'')}" download>下载图4 SVG</a></figure><div class="download-links"><a href="${paths.metrics_csv.replace(/^\//,'')}" download>下载原论文误差数据 CSV</a><a href="${paths.runtime_csv.replace(/^\//,'')}" download>下载原论文耗时数据 CSV</a><a href="${paths.manifest.replace(/^\//,'')}" download>下载图表来源记录</a></div></details>`;
}
function estimationComparisonHTML(e){
 const comparison=e.comparison;
 if(comparison?.version!=='estimation-comparison-1'||comparison.scope!=='same_input_same_estimand'||!Array.isArray(comparison.rows)||!comparison.rows.length)
  return '<p class="muted">本次记录未提供同一数据、同一目标的基线对比。旧记录可重新运行后查看。</p>';
 const rows=comparison.rows.filter(r=>r&&typeof r==='object').map(r=>{
  const value=r.state==='ESTIMATED'?estimateNumber(r.estimate):null;
  const state=value!==null?'已估计':r.state==='NOT_APPLICABLE'?'不适用':'不可用';
  const seconds=typeof r.seconds==='number'&&Number.isFinite(r.seconds)&&r.seconds>=0?r.seconds.toFixed(3)+' s':'—';
  const reason=r.reason||(value===null?'未返回有效点估计':'点估计');
  return `<tr><th scope="row">${esc(r.label||r.method_id||'未命名方法')}</th><td class="estimate-number">${value??'—'}</td><td>${state}</td><td class="estimate-number">${seconds}</td><td>${esc(reason)}</td></tr>`;
 }).join('');
 return `<section class="estimation-comparison"><h4>本次方法对比</h4><p class="muted">同一输入数据、同一所选目标，沿用上方评价名单、权重、比较方向和原始结果尺度。各方法的适用条件与可用性见表。</p><div class="estimate-table-scroll" tabindex="0" role="region" aria-label="本次估计方法对比"><table class="estimate-table"><caption>当前运行的点估计</caption><thead><tr><th scope="col">方法</th><th scope="col">点估计</th><th scope="col">状态</th><th scope="col">耗时</th><th scope="col">说明</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
}
function estimationHTML(estimate){
 if(!estimate)return '';
 let html=`<article class="result-card ${estimate.state==='ESTIMATED'?'':'blocked'}"><h3>${esc(names[estimate.state]||estimate.state)} · Estimation</h3>`;
 const e=estimate.estimate;
 if(e&&typeof e==='object'){
  const value=estimateNumber(e.estimate);
  html+=value!==null?`<div class="estimate-value">${value}</div>`:'<p>本次点估计未返回有效数值。</p>';
  html+=`<p>本次所选目标的模型估计</p>${estimationTargetHTML(e.estimand)}`;
  html+='<p class="muted">按本次评价名单和比较方向计算。点估计不验证模型准确性，预测评分不等于真实业务收益。</p>';
  html+=estimationComparisonHTML(e)+paperReferenceHTML(e.paper_reference);
 }else html+=`<p>${esc(estimate.reason_code||'当前数据或估计器不满足准入条件')}</p>`;
 return html+`<details><summary>估计详情</summary><pre>${esc(JSON.stringify(estimate,null,2))}</pre></details></article>`;
}
function resultHTML(result,estimate,options={}){
 if(result.direct_verification)return DirectIDView.render(result)+estimationHTML(estimate);
 const state=result.state||result.kind,good=['POINT','PARTIAL'].includes(state),claimData=result.mathematical_claim;
 const stop=good?null:stopExplanation(result),title=stop?.title||names[state]||state;
 let html=`<article class="result-card ${good?'':'blocked'}" data-verdict="${result.independent_replay===true?esc(state):''}"><div class="result-header"><h3>${esc(title)}</h3><span class="tag">${esc(result.independent_replay?'证书独立重放通过':good?'请核对验证记录':'未生成认证结论')}</span></div>`;
 if(options.inComparison&&good&&!options.showOutcome)html=`<article class="result-card" data-state="${esc(state)}">`;
 else if(result.independent_replay===true&&state==='POINT')html+='<p class="identification-conclusion">在下列假设下，本题目标可以由可用的总体信息唯一确定。下面的公式供后续估计使用。</p>';
 if(claimData){const t=claimData.target||{};html+=`<h4>识别公式</h4>${formulaHTML(result)}${formulaHelpHTML(t,claimData)}<details class="result-background"><summary>本题的比较、结果和研究范围</summary><div class="result-facts"><div><b>关注的结果与背景</b><p>${esc(t.outcome||t.kind||'见数学目标')}</p><p class="muted">${esc(t.context||'')}</p>${t.treatment?`<p class="muted">处理含义：${esc(t.treatment)}</p>`:''}</div><div><b>评价对象与比较</b>${populationHTML(t)}<p>${esc(comparisonText(t))}</p></div></div></details>`;if(state==='POINT'&&!claimData.bound_formula)html+='<p class="muted">估计阶段再用数据计算效果大小。</p>';}
 if(['EXACT_IDENTIFIED_INTERVAL','PARAMETRIC_IDENTIFIED_INTERVAL'].includes(claimData?.representation))html+=`<p>${claimData.sharp===true?'在所列假设下，这是最紧的上下界（sharp bounds）。':'是否为最紧的上下界，请查看验证记录。'}${claimData.informative===false?'现有信息没有进一步缩小预先给定的范围。':''}</p>`;
 if(stop)html+=`<p><b>当前情况：</b>${esc(stop.message)}</p><p class="stop-next"><b>接下来：</b>${esc(stop.next)}</p>`;
 if(stop && result.preview_declined?.length)html+='<p><b>本次不采用</b>　'+esc(result.preview_declined.join('、'))+'</p>';
 if(stop)html+=`<p><b>当前情况：</b>${esc(stop.message)}</p><p class="stop-next"><b>接下来：</b>${esc(stop.next)}</p>`;
 html+=methodScopeHTML(result);
 const choices=(result.assumption_choices_review?.retained||[]).filter(c=>c.required===false);
 const choiceLabels={MEAN_EXPOSURE_SUFFICIENCY:'同伴分组的均值充分性',OUTCOME_EXPOSURE_SUFFICIENCY:'同伴分组确定每个潜在结果的假设'};
 if(choices.length)html+='<p class="muted">'+choices.map(c=>esc(choiceLabels[c.condition]?('本次'+(c.status==='NOT_ADOPTED'?'不采用':'尚未决定是否采用')+choiceLabels[c.condition]+'；所用方法不需要这项假设。'):c.condition)).join('；')+'</p>';
 const questions=stop?.kind==='reading'||options.questionsInForm?[]:result.clarification_questions||[];if(questions.length)html+='<div class="stop-questions"><b>读取记录中还需核对</b><ul>'+[...new Set(questions.map(q=>clarificationText(q,result)))].map(q=>`<li>${esc(q)}</li>`).join('')+'</ul></div>';
 html+=restrictionDetailsHTML(result);
 const conditions=resultConditionsHTML(result);
 html+=options.inComparison&&conditions?`<details class="saved-conditions"><summary>本次采用的条件</summary>${conditions}</details>`:conditions;
 if(!good)html+='<p class="muted">'+(state==='NEEDS_INPUT'?'不清楚或尚未决定的内容，请注明。':'本次停止不代表已证明不可识别。')+'</p>';
 html+=`<details><summary>${good?'查看公式与验证记录':'查看停止原因与原始记录'}</summary><pre>${esc(JSON.stringify(result,null,2))}</pre></details></article>`;
 if(!options.inComparison&&result.original_model_answer)html=DirectIDView.comparisonHTML(result.original_model_answer,html,result);
 return html+estimationHTML(estimate);
}
function clarificationPracticeHTML(x){const p=x.clarification_practice;return p?`<details class="optional"><summary>${esc(p.title)}</summary><p>${esc(p.answer)}</p><p class="muted">${esc(p.note)}</p></details>`:'';}
function formulaHelpHTML(t,c){
 const guide=formulaGuide(t,c);
 if(!guide)return '';
 // A short explanation of Δ/θ belongs next to the bounds. Long notation
 // and averaging definitions stay available without filling the result card.
 if(['EXACT_IDENTIFIED_INTERVAL','PARAMETRIC_IDENTIFIED_INTERVAL'].includes(c.representation))return guide;
 return `<details class="formula-guide"><summary>符号含义与平均方式</summary>${guide}</details>`;
}
function resultFacts(r){return r?.facts||r?.reading_candidate||r?.endpoint_readings?.first?.facts||{};}
function methodScopeHTML(r){
 if(!r)return '';
 const code=r.reason_code||'',f=resultFacts(r),n=f.study?.nodes?.length,limits=coverageInfo?.finite_partial;
 // Show a limit only when it actually stopped this request. Successful or
 // pending cases do not need a tutorial about all other method boundaries.
 const extended=code==='EXTENDED_DESIGN_EXACT_ENUMERATION_LIMIT_8';
 const exceeded=extended||code==='FINITE_REPLAY_NODE_LIMIT_EXCEEDED'||
  (code==='BOUNDED_D1_D8_E1_E5_FINITE_DOMAIN_REQUIRED'&&limits&&n>limits.max_nodes);
 if(!exceeded)return '';
 const max=limits?(extended?limits.extended_design_max_nodes:limits.max_nodes):null;
 return `<p class="method-scope">${n?`本次完整研究名单有 ${n} 个对象；`:''}${max?`当前求界方法最多支持 ${max} 个对象。`:'本题超过当前求界方法的规模上限。'}这里按完整名单计数，不按回访人数计数。</p>`;
}
function stopExplanation(r){
 const state=r.state||r.kind,code=r.reason_code||'',f=resultFacts(r),n=f.study?.nodes?.length;
 const row=(kind,title,message,next)=>({kind,title,message,next});
 if(['MATERIAL_COUNT_MODEL_FAILED','MATERIAL_COUNT_READING_INVALID'].includes(code))
  return row('reading','记录数量核对未完成','尚未进入识别计算。','查看上方错误说明，处理后点击“按原材料重试”。');
 const reread='请先重新核对读取结果；原文已经写清楚的条件无需重写。本轮无法继续时，可以用原材料重新开始。原始回复保留在下方记录中。';
 if(code==='TARGET_FIELD_CONTRACT_CONFLICT_AFTER_REREAD')
  return row('reading','读取到的问题与比较方式不一致','模型填写的目标类别和比较两端相互冲突，重读后仍未解决，尚未开始识别。','这是读取解释的问题，不表示你的材料缺少研究条件。原文无需为此补条件，可保留原材料重试。');
 if(state==='READING_RECHECK_REQUIRED'||['TARGET_FIRST_CONTRACT_REJECTED','COMBINED_OR_AMBIGUOUS_GRAPH_REPRESENTATIONS','TARGET_AVERAGING_AND_POPULATION_OPERATOR_MISMATCH','MEAN_ORDER_AND_COUPLING_DECLARATION_CONFLICT','DUPLICATE_A4_CELL_ACROSS_ENTRIES'].includes(code))
  return row('reading','读取或核对未通过',({TARGET_FIRST_CONTRACT_REJECTED:'模型回复漏填或错填了必要字段。',COMBINED_OR_AMBIGUOUS_GRAPH_REPRESENTATIONS:'读取结果混用了对象之间的联系与变量之间的因果图。',TARGET_AVERAGING_AND_POPULATION_OPERATOR_MISMATCH:'读取到的评价方式与信息范围不一致。',MEAN_ORDER_AND_COUPLING_DECLARATION_CONFLICT:'同一项顺序条件被写成了互相矛盾的声明。',DUPLICATE_A4_CELL_ACROSS_ENTRIES:'同一对象、本人状态和同伴状态的总体均值被重复列出。'})[code]||'模型的读取或复核结果仍有冲突，暂未完成识别。',reread);
 if(code==='EXTENDED_DESIGN_EXACT_ENUMERATION_LIMIT_8'||code==='FINITE_REPLAY_NODE_LIMIT_EXCEEDED'||(code==='BOUNDED_D1_D8_E1_E5_FINITE_DOMAIN_REQUIRED'&&n>(coverageInfo?.finite_partial?.max_nodes??12)))
  return row('coverage','超过当前求界的规模上限','当前有限网络求界器需要枚举处理安排，本题超出了它已实现的规模范围。','保留原研究范围，改用支持该规模的方法。不要只删减名单或更改人数来绕过限制。');
 if(['ADDITIONAL_INFORMATION_OR_RESTRICTIONS_REQUIRE_SEPARATE_ADAPTER','ADDITIONAL_EFFECT_MODEL_REQUIRES_SEPARATE_ADAPTER','ADDITIONAL_INFORMATION_OR_COUPLING_REQUIRES_OTHER_MODEL','FULL_INFORMATION_CANNOT_BE_DOWNGRADED_TO_MEAN_BOX'].includes(code))
  return row('coverage','当前求解方法不能处理全部已读条件','读取记录中还有额外的信息或限制，当前方法不能把它们全部纳入计算，因此没有给出认证结论。','请核对下方保留的声明：若读取有误，应重读；若确实是本题条件，应保留，由维护者接入相应方法。');
 if(code==='SCIENTIFIC_CONDITION_DECLINED'||code.startsWith('DECLARED_MODEL_EXCLUDES:')||code.startsWith('REQUIRED_ASSUMPTION_NOT_ADOPTED:')||code==='BOUNDED_MEAN_SIGNATURE_MODEL_NOT_ADOPTED')
  return row('declined','本次未采用该方法所需的假设','当前方法依赖一项本次不采用的条件，程序没有代你接受它。','可以保留这一决定，寻找适用于当前条件的方法；只有研究判断发生变化时才修改假设。');
 if(code==='ALL_MODEL_NODES_REQUIRE_MEAN_SUFFICIENCY')
  return row('missing','一项求界假设尚未确认','当前读取记录尚未确认：全部对象在所有安排下，平均结果能否只用本人处理和已定义的同伴状态来描述。','请说明本次是否采用这项假设，以及适用于哪些对象和安排；可以回答“不采用”或“尚未决定”。若原文已明确，请先核对是否漏读。');
 if(['POPULATION_INFORMATION_NOT_DECLARED','EXACT_POPULATION_SIGNATURE_MEANS_REQUIRED'].includes(code))
  return row('missing','可用于识别的信息尚未明确','当前记录没有明确本方法可使用的总体信息。一次试点的样本均值不能直接当作精确总体均值。','请说明已有资料的来源和覆盖范围。没有总体数值时，也可说明允许使用哪些总体分布或均值；系统再检查能否给出符号公式。只有样本时请如实保留。');
 const scopes={COUNT_BOUNDED_MODEL_NOT_CONNECTED:'当前求界接口尚不支持次数型结果。',MIXED_SYMBOLIC_NUMERIC_A4_NOT_CONNECTED:'当前接口尚不能联合使用符号和数值两类总体均值。',MEAN_ORDER_D2_E1_DOMAIN_REQUIRED:'当前均值顺序求界仅接入固定名额、过半分组（D2/E1）。',BOUNDED_D1_D8_E1_E5_FINITE_DOMAIN_REQUIRED:'当前求界要求已接入的分配设计和同伴分组，并满足有限网络规模限制。',FINITE_MODEL_EXPOSURE_UNDEFINED_FOR_ISOLATE:'当前同伴比例分组没有为无邻居的对象定义状态。'};
 if(scopes[code])return row('coverage','本题超出当前方法的适用范围',scopes[code],'保留本题目标与条件，使用相应的研究接口或扩展方法；这不是不可识别证明。');
 if(state==='NEEDS_INPUT')return row('missing','还有信息需要核对','读取记录中仍有必要内容未明确；这可能是原材料缺项，也可能是模型遗漏。','请核对需要补充的信息。原文已经说明的内容应重读；确实未说明的再补充，不知道时可直接注明。');
 if(['ADAPTER_NOT_CONNECTED','UNSUPPORTED'].includes(state))return row('coverage','当前方法尚不能完成本题','本次目标或条件未通过当前入口的适用范围检查。','请保留当前问题和材料，查看下方具体原因；不要把停止理解为数学上已证明不可识别。');
 if(state==='REVIEW_REQUIRED')return row('review','研究条件等待确认','所列条件尚未完成独立审核。','确认你实际愿意采用的条件；不采用或未决定的条件不会自动通过。');
 return row('check','本次检查未通过','读取、条件或程序检查没有完成，暂不能给出认证结论。','查看下方原始记录定位失败环节；当前信息不足以断定是材料缺失或方法未覆盖。');
}
function restrictionDetailsHTML(r){
 const f=resultFacts(r),entries=[...(f.additional_restrictions||[])];
 if(f.bounded_model?.no_additional_coupling_constraints?.value===false)entries.push({text:'读取记录表示，已列基础条件之外仍有其他限制。'});
 if(f.bounded_model?.listed_means_are_complete_information?.value===false)entries.push({text:'读取记录表示，已列总体均值之外仍有其他可用信息。'});
 const text=[...new Set(entries.map(x=>typeof x==='string'?x:x.text||x.claim||'').filter(Boolean))];
 return text.length?'<details class="retained-restrictions"><summary>查看读取中保留的额外声明</summary><p class="muted">以下是本次读取内容，尚不表示这些声明已被证明或接受。</p>'+text.map(t=>`<blockquote>${esc(t)}</blockquote>`).join('')+'</details>':'';
}
function finiteClarification(raw){
 if(raw==='请说明理论识别可以使用的总体观测信息及覆盖范围；有限样本不能代替。')
  return '请核对研究方案：推导公式可以依据哪些对象、哪些处理安排下的平均结果或结果分布？若附件已有说明，请指出位置；没有或不清楚可直接注明。不必编造数值，也不要把这次样本的平均值当成精确的总体平均值。';
 if(raw==='请补充原文中的分配或科学条件字段：assignment.treated_sets/set_probabilities or unit_weights')
  return '读取中缺少抽签概率的说明：固定选出若干对象时，各个名单的中签机会如何确定？可以提供完整名单及概率，或原方案使用的权重规则。若附件已经写明，应重新读取。';
 const pairs=[
 ['该有限模型需另行确认全部对象、全部完整二元安排上的均值暴露充分性及明确的同伴状态定义。','在任何完整使用安排下，如果某个对象自己的使用状态、同伴分组都相同，你是否愿意假设它的平均结果也相同？此方法要求这项假设覆盖全部对象；不采用或未决定请注明。'],
 ['请核对精确总体签名均值的来源、格子和数值；不能使用样本估计替代。','已知哪些对象在哪种本人和同伴状态下的总体平均结果？请说明来源；可以只给出要使用的均值名称和范围，不必编造数值。样本平均值请注明是估计值。'],
 ['请核对总体均值覆盖的对象、自身状态与同伴状态；符号信息不填数值，已声明精确数值的信息不能漏值。','请核对每项总体均值对应的对象、本人使用状态和同伴状态。已有精确数值的请保留；只声明总体均值而没有数值的，可以保持符号形式。'],
 ['请明确科学界限及其含义，并单独说明总体信息和模型限制是否完整。','你愿意采用的结果或平均结果范围是多少，适用于哪些对象和时期？已列资料是否包括本次全部可用的总体信息？还有没有其他假设？不清楚可注明。'],
 ['请核对逐对象界限、均值界或结果界、期间单位、全部安排范围，以及信息完整性和无额外耦合限制声明。','请核对各对象的范围及单位、时期：限制的是每次结果还是平均结果，是否适用于所有使用安排？另外还有未列出的总体信息或其他约束吗？'],
 ];
 const found=pairs.find(([key])=>key===raw);if(found)return found[1];
 // Unknown internal diagnostics stay in the raw record. Never invent their meaning.
 if(/\b(assignment|scientific_statements|bounded_model|mean_sufficiency|study|target)\.[a-z_]+|\b[A-Z][A-Z_]{5,}\b/.test(raw))return '有一项读取内容尚未明确，具体字段保留在原始记录中。请先核对材料是否已经说明；系统不会自动补齐。';
 return null;
}
async function restoreEstimationExample(){
 const entry=history.state?.previewStudy;
 if(!entry || inputTouched || window.WorkbenchRouter.page!=='estimation' ||
    new URL(location.href).searchParams.has('estimation'))return;
 const example=examples.find(item=>item.id===entry.id);
 if(!example || (!entry.runId&&!history.state.skippedIdentification))return;
 // Restoring an estimation tab only reattaches its data. It never starts identification.
 await populateStudy(example);
 if(selected!==example || window.WorkbenchRouter.page!=='estimation')return;
 if(!entry.runId){renderEstimationAction(null);return;}
 // An approved example must still match a completed review in this server.
 const generation=exampleLoadGeneration;
 const run=await api('/api/run?id='+encodeURIComponent(entry.runId)).catch(()=>null);
 if(generation!==exampleLoadGeneration || window.WorkbenchRouter.page!=='estimation')return;
 if(!run || run.id!==entry.runId || window.IDPanel.previewExample(run)?.id!==entry.id ||
    window.EstimationExample.routeEntry()?.id!==entry.id){
  $('#estimation-empty').textContent='未找到匹配的识别记录。示例数据已保留，请返回因果识别重新确认。';
  return;
 }
 runId=run.id;
 window.AutoCFMProject.started('#run='+runId,window.AutoCFMProject.inputs());
 current=normalizeRun(run);
 $('#workspace').hidden=false;
 renderRun(current);
}
async function init(){
 try{
  const h=await health();
  examples=await api('/api/examples');renderExamples();
  if(h.preview_example){
   window.EstimationExample?.init(Object.fromEntries(examples.filter(x=>x.preview_estimation).map(x=>[x.id,x])));
   await restoreEstimationExample();
  }
  if(new URL(location.href).searchParams.get('estimation')==='synthetic')await selectEstimationView('synthetic');
 }catch(e){$('#connection').textContent='本地服务未连接';message('请启动 web_demo 服务，或检查已配置的 API 地址。'+e.message,true);}
}
document.addEventListener('workbench-pagechange',event=>{
 const run=window.AutoCFMProject?.run||current;
 renderEstimationAction(run);
 renderPolicyReadiness(run);
 if(event.detail.page==='estimation' && (window.EstimationExample?.forRun(run)||history.state?.skippedIdentification) && !location.hash){
  selectEstimationView('real');
  $('#estimation-page').scrollTop=0;
 }
});
document.addEventListener('DOMContentLoaded',init,{once:true});


let directedBusy=false;document.addEventListener('directed-busy',e=>{directedBusy=!!e.detail;syncAnalysisStart();});
