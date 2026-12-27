/* Display adapters copied from the maintained personal ID page. No browser solving. */
const DirectIDView = (() => {
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
function hasOriginal(raw){
 return typeof raw==='string'?!!raw.trim():!!raw&&Object.keys(raw).length>0;
}
// Proof replay can succeed even if the reviewer declined a prerequisite.
// Keep the proof available for inspection without presenting it as approval.
function isVerified(result){
 return result?.independent_replay===true && result.state!=='BLOCKED';
}
// A workflow status or a model's proposal cannot establish an identification
// result. Only classify the mathematical library's independently replayed answer.
const outcomes = {
 POINT:{category:'point',title:'可点识别'},
 PARTIAL:{category:'partial',title:'部分识别'},
 NONIDENTIFIABLE:{category:'nonidentifiable',title:'不可识别'}
};
function conclusion(result){
 if(!isVerified(result))return null;
 let state=result.state||result.kind;
 if(state==='BUNDLE_COMPLETE'){
  const r=result.direct_verification;
  const parts=(r?.joint_entry||r?.population_ate||r?.local_targets)?.parts;
  if(!parts?.length||!parts.every(p=>p.state===parts[0].state))return null;
  state=parts[0].state;
 }
 if(state==='NOT_IDENTIFIED')state='NONIDENTIFIABLE';
 return Object.hasOwn(outcomes,state)?outcomes[state]:null;
}
function modelOriginalHTML(raw){
 if(!hasOriginal(raw))return '<p class="muted model-unavailable">本次没有保存模型原答。</p>';
 const answer=raw.answer??raw;
 // Some unvalidated original replies nest answers beside the network facts.
 // Display them only as model text; never turn this wrapper into approval.
 const answers=Array.isArray(answer)?answer:Array.isArray(answer.answers)?answer.answers:
  Array.isArray(answer.network_facts?.answers)?answer.network_facts.answers:[answer];
 const text=v=>typeof v==='string'||typeof v==='number'?String(v):v&&typeof v==='object'?(v.statement||v.description||v.label||v.name||''):'';
 const status={POINT:'模型认为可点识别',PARTIAL:'模型认为部分识别',INCOMPATIBLE:'模型认为资料与条件不能同时成立',NO_USEFUL_ID:'模型认为不能给出有效界限',NEEDS_INPUT:'模型认为需要补充信息',NOT_IDENTIFIED:'模型认为不可识别',NOT_COVERED:'模型认为当前方法未覆盖'};
 const mathTextHTML=value=>typeof ModelMath==='object'?ModelMath.render(value):esc(value);
 const displayValue=(value,depth=0)=>{
  if(value==null)return '';
  if(typeof value!=='object')return '<div class="model-formula-text">'+mathTextHTML(String(value))+'</div>';
  if(depth>=6)return '<pre>'+esc(JSON.stringify(value,null,2))+'</pre>';
  if(Array.isArray(value))return value.map(item=>displayValue(item,depth+1)).join('');
  const labels={conditional_identification:'识别表达式',identification_formula:'识别表达式',identified_functional:'识别表达式',formula:'公式',expression:'表达式',notation:'符号说明',definitions:'符号说明',qualification:'适用条件',target_definition:'目标定义',support:'所需情况能否出现',conditional_estimator:'模型补充的估计表达式',estimator:'模型补充的估计表达式',derivation:'推导说明'};
  return Object.entries(value).map(([key,item])=>'<div class="model-answer-part"><h5>'+esc(labels[key]||key)+'</h5>'+displayValue(item,depth+1)+'</div>').join('');
 };
 const functionalHTML=value=>{
  if(typeof value!=='object'||value===null||Array.isArray(value))return '<div class="model-main-formula">'+displayValue(value)+'</div>';
  const mainKeys=new Set(['conditional_identification','identification_formula','identified_functional','formula','expression']);
  const entries=Object.entries(value),main=Object.fromEntries(entries.filter(([k])=>mainKeys.has(k)));
  const rest=Object.fromEntries(entries.filter(([k])=>!mainKeys.has(k)));
  // Presentation grouping only. Preserve every supplied field and the raw
  // answer; do not infer a formula from prose or alter the model's conclusion.
  if(!Object.keys(main).length)return '<div class="model-main-formula">'+displayValue(value)+'</div>';
  return '<div class="model-main-formula">'+displayValue(main)+'</div>'+(Object.keys(rest).length?'<details class="model-supporting"><summary>符号、推导与其他说明</summary>'+displayValue(rest)+'</details>':'');
 };
 const body=answers.map((a,i)=>{
  if(typeof a==='string')return '<div class="model-formula-text">'+mathTextHTML(a)+'</div>';
  if(!a||typeof a!=='object')return '';
  const t=a.target||{};
  const comparison=text(t.intervention)&&text(t.reference)?(t.quantity==='difference'?text(t.intervention)+' 减去 '+text(t.reference):'情形：'+text(t.intervention)+'；参照：'+text(t.reference)):'';
  const goal=[text(t.population),text(t.outcome),text(t.time),comparison].filter(Boolean).join('；');
  const assumptionText=v=>{
   const label=({ADOPTED:'采用',NOT_ADOPTED:'不采用',UNDECIDED:'尚未决定',UNKNOWN:'未说明'})[v?.status];
   return (label?label+'：':'')+text(v);
  };
  const assumptions=Array.isArray(a.assumptions)?a.assumptions.map(assumptionText).filter(Boolean):[text(a.assumptions)].filter(Boolean);
  return '<div class="model-main-answer">'+(answers.length>1?'<h4>'+esc(a.question_part||('子问题 '+(i+1)))+'</h4>':'')+
   (a.status?'<p class="model-answer-status">'+esc(status[a.status]||('模型判断：'+a.status))+'</p>':'')+
   (a.functional?functionalHTML(a.functional):'')+
   (a.value!=null?'<p>模型给出的数值：'+esc(typeof a.value==='object'?JSON.stringify(a.value):a.value)+'</p>':'')+
   (goal?'<details><summary>模型理解的问题</summary><p>'+esc(goal)+'</p></details>':'')+
   (assumptions.length?'<details><summary>模型列出的条件</summary><ul>'+assumptions.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul></details>':'')+
   (a.reason?'<details><summary>模型的解释</summary><div class="model-formula-text">'+mathTextHTML(text(a.reason))+'</div></details>':'')+'</div>';
 }).join('');
 return body+'<details class="model-draft"><summary>查看模型原答（供对照）</summary><pre>'+esc(JSON.stringify(raw,null,2))+'</pre></details>';
}
function jointCertificateHTML(c,problem=null,policyTarget=null){
 const uiText=zh=>zh;
 const math=tex=>ModelMath.render('\\['+tex+'\\]');
 const fraction=x=>{if(!/^-?\d+(?:\/\d+)?$/.test(x))throw Error('Invalid rational');const [a,b]=x.split('/');return b?'\\frac{'+a+'}{'+b+'}':a;};
  const linear=terms=>terms.map(([v,symbol],i)=>{const negative=v.startsWith('-'),absolute=negative?v.slice(1):v;return (negative?'-':i?'+':'')+(absolute==='1'?'':fraction(absolute))+symbol;}).join('');
 try{
  if(c.kind==='RANDOMIZED_WHOLE_ASSIGNMENT'){
   const n=c.node_order.length, weights=c.node_order.map(id=>c.target.weights[id]);
   const equal=weights.every(v=>v===weights[0]);
   const prefix=equal?'\\frac{1}{'+n+'}\\sum_{i=1}^{'+n+'}':'\\sum_{i=1}^{'+n+'} w_i';
   const contrast=c.target.quantity==='DIFFERENCE';
   const terms=c.plans.map((p,i)=>[p.coefficient,'\\mu_i(a_{'+(i+1)+'})']);
   const formula=(contrast?'\\Delta':'V')+'='+(terms.length?prefix+'\\left['+linear(terms)+'\\right]':'0');
   const plans=c.plans.map((p,i)=>{
    const active=c.node_order.filter((_,j)=>p.assignment[j]===1);
    const chosen=active.length===n?uiText('全部','All units'):active.length?active.map(esc).join(', '):uiText('无','None');
    const label=active.length>8&&active.length<n?'<details><summary>'+active.length+uiText(' 个对象',' units')+'</summary>'+chosen+'</details>':chosen;
    return '<tr><td>a<sub>'+(i+1)+'</sub></td><td>'+label+'</td><td>'+esc(p.draw_probability)+'</td></tr>';
   }).join('');
   const roster=equal?'':'<details><summary>'+uiText('对象权重','Unit weights')+'</summary><p>'+c.node_order.map((v,i)=>esc(v)+' · '+esc(weights[i])).join(', ')+'</p></details>';
   return math(formula)+'<p>'+uiText('比较完整安排，保留抽签后自然发生的相互影响，不按事后关系分组。',
     'The comparison includes interactions that follow the draw. It does not group units by those later links.')+'</p>'+
    (plans?'<p>'+uiText('μᵢ(a) 表示抽中安排 a 时，对象 i 的平均结果。','μᵢ(a) is the mean outcome for unit i when plan a is drawn.')+'</p>'+
    '<table class="whole-plan-coverage"><thead><tr><th>'+uiText('安排','Plan')+'</th><th>'+uiText('分配到的对象','Assigned units')+'</th><th>'+uiText('原抽签概率','Chance in the original draw')+'</th></tr></thead><tbody>'+plans+'</tbody></table>'+roster:'');
  }
  const policyBounds=policyTarget && (c.kind==='NETWORK_MEAN_OUTER_BOUND'||c.version==='finite-mean-joint-1');
  if(c.kind==='RESPONSIVE_POLICY_OUTER_BOUND'||policyBounds){
   if(c.status==='INCOMPATIBLE')return policyBounds?'<p>'+uiText('已列条件没有共同解，未生成效果区间。','The stated conditions conflict. No range was calculated.')+'</p>':'';
   const scale=value=>{
    const [a,b='1']=value.split('/');
    const v=BigInt(a)*10000n, d=BigInt(b);
    return v%d===0n?String(Number(v/d)/100):null;
   };
   const contrast=(policyTarget||c.target).quantity==='DIFFERENCE', point=c.lower===c.upper;
   const unit=contrast?uiText(' 个百分点',' percentage points'):'%';
   const lo=scale(c.lower), hi=scale(c.upper);
   const binary=policyBounds?problem?.outcome_domain==='BINARY':c.outcome_kind==='binary';
   const readable=binary&&lo!==null&&hi!==null?
    '<p><strong>'+esc((point?lo:(lo+(contrast?'':'%')+uiText(' 至 ',' to ')+hi))+unit)+'</strong></p>':'';
   const range=readable+math(point?'\\theta='+fraction(c.lower):'\\theta\\in ['+fraction(c.lower)+','+fraction(c.upper)+']');
   if(policyBounds){
    if(point)return range;
    const note=c.kind==='NETWORK_MEAN_OUTER_BOUND'?
     uiText('其他限制可能使范围更窄。要判断两端能否达到，请说明还有哪些限制，或确认已全部列出。',
       'Other limits could narrow this range. To check whether both endpoints are possible, list any other restrictions or confirm the list is complete.'):
     uiText('在已确认的条件下，上下限都能达到。','Both endpoints are possible under the confirmed conditions.');
    return range+'<p>'+note+'</p>';
   }
   return range+
    '<p>'+uiText('所有对象共用一次方案选择。计算使用每套方案的总体占比，允许被选中时的结果与平时不同。','Each decision applies to all units. Outcomes when a plan is chosen may differ from its overall average.')+'</p>'+
    (point?'':'<p class="muted">'+uiText('这是保守范围，实际范围可能更窄。','These bounds may be wider than necessary.')+'</p>');
  }
  if(c.kind==='NETWORK_MEAN_OUTER_BOUND'){
   if(c.status==='INCOMPATIBLE')return '<p>已列条件没有共同解，未生成效果区间。</p>';
   return math('\\theta\\in ['+fraction(c.lower)+','+fraction(c.upper)+']')+
    '<p>这是当前已列条件能保证的范围。尚未确认是否还有其他限制，因此不声称上下界最紧。</p>'+
    '<p class="muted">θ 对应原问题的目标；评价对象、权重和全部已采用的均值限制保持不变。</p>';
  }
  if(c.kind==='OBSERVATIONAL_SAMPLE_SYMBOLIC'){
   const a=c.target.first,b=c.target.second;
   return math('\\tau=\\sum_{i\\in V}w_i\\left(\\mathbb E[Y_i^{obs}\\mid T_i='+a.own+',S_i='+a.exposure+',W]-\\mathbb E[Y_i^{obs}\\mid T_i='+b.own+',S_i='+b.exposure+',W]\\right)')+
    '<p>V：'+esc(c.target.population.join('、'))+'；'+(c.target.aggregation==='WEIGHTED_MEAN'?'权重：'+esc(c.target.population.map(n=>n+'='+c.target.aggregation_weights[n]).join('、')):'各对象等权')+'。Y：'+esc(c.study.outcome)+'。</p><p>固定背景 W：'+esc(c.conditioning.definition)+
    '。其余安排按这一背景下的实际采用规律平均。</p><p>总体规律保留为未知符号；正支持是本次采用的条件，没有用样本频率代替，也尚未计算估计值。</p>';
  }
  if(c.kind==='DAG_EVENT_CONTRAST'){
   const values=x=>Object.entries(x).map(([n,v])=>esc(n)+' = '+esc(v)).join('，');
   return math('\\Delta=F(x^{(1)},y^*)-F(x^{(0)},y^*)')+
    '<p>两种安排下，同一个结果事件的概率之差。</p><table><tbody><tr><th>第一份安排</th><td>'+values(c.target.first)+
    '</td></tr><tr><th>减去第二份安排</th><td>'+values(c.target.second)+'</td></tr><tr><th>两端的结果事件</th><td>'+values(c.target.event)+
    '</td></tr></tbody></table><p>F 是下方数学库核验的干预分布公式，分别代入上述两份安排和结果事件。</p>'+jointCertificateHTML(c.distribution_certificate,c.native_problem);
  }
  if(c.kind==='POLICY_CHOICE_RANGE'){
   return math('\\Delta\\in['+fraction(c.lower)+','+fraction(c.upper)+']')+
    '<p>每份政策的均值均已核验。这里的范围来自尚未选定的方案比例；比例确定后，对应的政策效果是一个确定值。</p>'+
    '<table><thead><tr><th>政策</th><th>平均结果</th><th>选择比例</th></tr></thead><tbody>'+c.components.map((x,i)=>'<tr><td>'+esc(Object.entries(x.assignment).map(([k,v])=>k+'='+v).join('，'))+'</td><td>'+esc(x.mean)+'</td><td>'+esc(x.bounds.join(' 至 '))+'</td></tr>').join('')+'</tbody></table>';
  }
  if(c.version==='symbolic-mean-joint-1')return SymbolicBounds.html(c,problem);
  if(['OBSERVED_LOCAL_OUTER_BOUNDS','ADJUSTED_LOCAL_OUTER_BOUNDS','ADJUSTED_IDENTIFIED_MEAN_CONSTRAINTS'].includes(c.kind)){
   const relations=c.projection?.mean_relations?.relations||[];
   const restrictions=relations.length?'<details><summary>本次保留的均值条件</summary>'+relations.map(x=>'<p>'+esc(x.declaration.description)+'；'+esc(x.declaration.role==='POPULATION_INFORMATION'?'已知总体资料':'研究假设')+'</p>').join('')+'</details>':'';
   if(c.projection?.mean_relations?.incompatibility_from_declared_conditions_alone)return '<p>已采用的均值条件不能同时成立。数学库已核验冲突，未给出效果区间。</p>'+restrictions;
   const p=c.problem;
   const hasMeans=p.parameters.length>0, lower=hasMeans?'L(m)':'L', upper=hasMeans?'U(m)':'U';
   const identified=c.kind==='ADJUSTED_IDENTIFIED_MEAN_CONSTRAINTS';
   const formula=identified?math(c.formula):c.endpoint_formulas?math(lower+'\\le\\tau\\le '+upper)+math(lower+'='+c.endpoint_formulas[0])+math(upper+'='+c.endpoint_formulas[1]):math(c.formula);
   const compatibility=identified&&c.parameter_conditions?.length?'<details><summary>总体均值须满足的关系</summary>'+c.parameter_conditions.map(x=>math(x.latex)).join('')+'</details>':'';
   return formula+restrictions+compatibility+(relations.length?'<p>公式以所给总体资料与这些条件相容为前提；代入具体总体均值后，还需检查相容性。</p>':'')+
    (hasMeans?'<p>'+p.parameters.map((x,i)=>'m'+(i+1)+'：'+esc(x.description)+'，范围 ['+esc(x.lower)+', '+esc(x.upper)+']').join('；')+'。</p>':'')+
    (c.projection?.unobserved_target_cells?.length?'<p>部分目标状态在实际使用规律下出现概率为零。这些状态只使用原结果的取值范围，不填写观测均值，也不从评价人群中删除。</p>':'')+
    (identified?'<p>保留本次采用的分层均值可比性，按原总体占比平均；额外均值限制也参与核验。</p>':c.kind==='ADJUSTED_LOCAL_OUTER_BOUNDS'?'<p>按原处理前特征的总体占比平均。保留“本人和同伴状态相同则结果相同”的前提，不采用分层后的均值可比性；这里给出外界，不保证最紧。</p>':'<p>其余安排仍按原实际使用规律平均；没有假设同伴汇总状态足以决定结果。</p>');
  }
  if(c.kind==='DAG_SINGLE_SOURCE'){
   if(c.native.nonidentification_proved)return '<p>在所给因果图和总体信息下，该干预分布不能唯一确定。数学库已构造并验证反例，详情见证书。</p>';
   const original=c.native.certificate;
   return jointCertificateHTML({...original,target:{...original.target,treatments:[original.target.treatment]}});
  }
  if(c.kind==='IV_SAMPLE_SYMBOLIC'){
   const st=c.study,t=c.target;
   const formula=t.kind==='LATE'?math('\\tau_C='+(t.treated===0?'-':'')+'\\frac{\\mathbb E[Y\\mid Z=1]-\\mathbb E[Y\\mid Z=0]}{\\mathbb E[D\\mid Z=1]-\\mathbb E[D\\mid Z=0]}'):
    math('\\tau\\in[\\min_{q\\geq0,\\;\\mathbf1^Tq=1,\\;Aq=p}c^Tq,\\;\\max_{q\\geq0,\\;\\mathbf1^Tq=1,\\;Aq=p}c^Tq]');
   return formula+'<p>Z：'+esc(st.instrument)+'；D：'+esc(st.treatment)+'；Y：'+esc(st.outcome)+'。</p><p>'+
    (t.kind==='LATE'?'分母是总体参加率之差，须为正。':'p 是总体八格条件概率，q 是现有二元 IV 模型的潜在类型比例；A 与 c 保留在证书中。这里给出求界式，没有计算样本区间。')+
    '</p><p>公式以本次采用的研究条件成立为前提。样本比例未代入；尚未检查未知总体概率的数值相容性。</p>';
  }
  if(c.kind==='BINARY_IV_SOURCE'){
   const a=c.answer,t=c.target,st=c.study;
   const formula=a.status==='POINT'&&t.kind==='LATE'?math('\\tau_C='+(t.treated===0?'-':'')+'\\frac{\\mathbb E[Y\\mid Z=1]-\\mathbb E[Y\\mid Z=0]}{\\mathbb E[D\\mid Z=1]-\\mathbb E[D\\mid Z=0]}='+fraction(a.value)):
    Array.isArray(a.value)?math('\\tau\\in['+fraction(a.value[0])+','+fraction(a.value[1])+']'):a.value!==null?math('\\tau='+fraction(a.value)):'<p>'+esc(a.reason)+'</p>';
   return formula+'<p>Z：'+esc(st.instrument)+'；D：'+esc(st.treatment)+'；Y：'+esc(st.outcome)+'。</p><p>'+esc(a.reason)+'</p><details><summary>查看识别库原始公式</summary><pre>'+esc(a.functional)+'</pre></details>';
  }
   if(c.kind==='EXISTING_NETWORK_POLICY_COMPOSITION')return math('\\theta='+linear(c.coefficients.map((v,i)=>[v,'\\theta_{'+(i+1)+'}'])))+c.components.map((x,i)=>'<h4>θ'+(i+1)+' 对应的政策均值</h4>'+jointCertificateHTML(x)).join('');
  if(c.kind==='EXISTING_OBSERVATIONAL_EFFECT'){
   const r=c.native_outcome.result,proof=c.contrast_orientation?.ordered_proof||r.proofs[0],nodes=r.study.node_order;
    const terms=linear(proof.terms.map(t=>[t.coefficient,'\\,m_{'+(nodes.indexOf(t.node_id)+1)+'}('+t.own_treatment+','+t.exposure_state+')']));
   const avg=c.target.averaging,base='\\mathbb E[Y_i^{\\rm obs}\\mid T_i=a,S_i=s';
   let definition,guide;
   if(avg==='OBSERVED_ALLOCATION_CONDITIONAL'){definition='m_i(a,s)='+base+',W]';guide='其余安排按固定背景下实际采用规律平均。';}
   else if(avg==='SHARED_PRETREATMENT_STRATUM'){definition='m_i(a,s)=\\sum_b P(B=b\\mid W)'+base+',B=b,W]';guide='B：'+r.source.adjustment_variable+'；按其总体占比平均。';}
   else if(avg==='OWN_AND_NEIGHBOR_BINARY_FEATURE'){definition='m_i(a,s)=\\sum_c P(C_i=c\\mid W)'+base+',C_i=c,W]';guide='Cᵢ 由本人特征和全部关系邻居中该特征为1的人数组成；特征：'+r.source.feature_name+'。';}
   else throw Error('Unknown averaging');
   return math('\\tau='+terms)+math(definition)+'<p>'+esc(guide)+' Y 是结果，T 是本人使用状态，S 是材料定义的同伴状态，W 是固定背景。</p><p>'+nodes.map((n,i)=>(i+1)+'：'+esc(n)).join('；')+'。</p><details><summary>查看识别库原始公式</summary><pre>'+esc(c.identified_functional)+'</pre></details>';
  }
  if(c.kind==='EXISTING_NETWORK_POLICY'){
   const r=c.native_outcome.result,parts=r.components||[r];
   const origin='<details><summary>查看识别库原始公式</summary><pre>'+esc(c.identified_functional)+'</pre></details>';
   if(c.native_outcome.route==='R2_MEAN_SIGNATURE'){
    const terms=r.policy_node_classes.map(([node,a,s],i)=>[r.node_weights[i],'\\,\\mathbb E[Y_{'+(r.study.node_order.indexOf(node)+1)+'}^{\\rm obs}\\mid T_{'+(r.study.node_order.indexOf(node)+1)+'}='+a+',S_{'+(r.study.node_order.indexOf(node)+1)+'}='+s+',W]']);
    return math('\\theta='+linear(terms))+'<p>θ 是本题政策的平均结果；Tᵢ 是本人状态，Sᵢ 是原文定义的同伴状态，W 是固定背景。各项状态和权重见证书。</p><p>'+r.study.node_order.map((n,i)=>(i+1)+'：'+esc(n)).join('；')+'。</p>'+origin;
   }
   if(!r.components&&!['R3_FULL_ASSIGNMENT','R1B_FULL_ASSIGNMENT'].includes(c.native_outcome.route))return '<pre class="formula">'+esc(c.identified_functional)+'</pre>'+origin;
   const body=parts.map((p,k)=>{
    const t=p.target;
    const terms=t.unit_weights.map((w,i)=>fraction(w)+'\\,\\mathbb E[Y_{'+(i+1)+'}^{\\rm obs}\\mid \\mathbf T=('+t.policy_assignment.join(',')+'),W]').join('+');
    return r.components?fraction(r.policy_probabilities[k])+'\\left('+terms+'\\right)':terms;
   }).join('+');
   return math('\\theta='+body)+'<p>θ 是本题政策下的平均结果；Y 是结果，T 是完整使用名单，W 是本次固定背景。公式使用政策选择概率；它与原试点的分配概率分别定义。</p><p>'+parts[0].study.node_order.map((n,i)=>(i+1)+'：'+esc(n)).join('；')+'。</p>'+origin;
  }
  if(c.version==='finite-mean-joint-1'){
   if(c.status==='INCOMPATIBLE')return '<p>没有同时满足这些条件的均值，未生成区间。</p>';
   return math('\\theta '+(c.status==='POINT'?'='+fraction(c.lower):'\\in ['+fraction(c.lower)+','+fraction(c.upper)+']'))+'<p>θ 表示上面业务问题的目标值。</p>';
  }
  const names=new Map(c.graph.nodes.map((n,i)=>[n,'x_{'+(i+1)+'}'])),defs=[],memo=new Map();
  const list=xs=>xs.map(x=>{if(!names.has(x))throw Error('Unknown variable');return names.get(x);}).join(',');
  function expr(e,depth=0){
   if(depth>50)throw Error('Formula depth');
   if(e.operation==='OBSERVED_JOINT')return 'P('+list(c.graph.nodes)+')';
   if(e.operation==='SUM')return e.over.length?'\\sum_{'+list(e.over)+'}\\left('+expr(e.operand,depth+1)+'\\right)':expr(e.operand,depth+1);
   if(e.operation==='MARGINAL'){if(e.of.operation==='OBSERVED_JOINT')return 'P('+list(e.keep)+')';const over=e.scope.filter(x=>!e.keep.includes(x));return over.length?'\\sum_{'+list(over)+'}\\left('+expr(e.of,depth+1)+'\\right)':expr(e.of,depth+1);}
   if(e.operation==='PRODUCT')return e.operands.length===1?expr(e.operands[0],depth+1):e.operands.map(x=>'\\left('+expr(x,depth+1)+'\\right)').join('\\,')||'1';
   if(e.operation==='CONDITIONAL'){
    let law='P';if(e.of.operation!=='OBSERVED_JOINT'){const key=JSON.stringify(e.of);if(!memo.has(key)){const body=expr(e.of,depth+1),name='Q_{'+(memo.size+1)+'}';memo.set(key,name);defs.push(name+'='+body);}law=memo.get(key);}
    return law+'('+list(e.outcome)+(e.given.length?'\\mid '+list(e.given):'')+')';
   }throw Error('Unsupported formula node');
  }
  const formula='P('+list(c.target.outcome)+'\\mid \\operatorname{do}('+list(c.target.treatments)+'))='+expr(c.functional);
   return math(formula)+defs.map(math).join('')+'<p>'+c.graph.nodes.map((n,i)=>'X'+(i+1)+'：'+esc(n)).join('；')+'。</p>'+
    (c.information_basis?.output_kind==='SYMBOLIC_FUNCTIONAL_ONLY'?'<p>这里给出基于总体分布的识别公式。现有记录是有限样本，效果数值需另行估计。</p>':'');
 }catch{return '<p>请展开证书查看完整公式结构。</p>';}
}

function populationFormulaHTML(answer){
 // A strict display tokenizer: preserve operators and parentheses, with no
 // symbolic simplification or interpretation of arbitrary model prose/HTML.
 const source=String(answer.functional||'');
 const token=/^(\s+|E\[Y\s*\|\s*T=[01]\]|P\(Y=[01],T=[01]\)|(?:inf|∞)|\d+(?:\.\d+)?(?:\/[1-9]\d*)?|[+−\-()[\],])/;
 function expression(text){let rest=text,body='';
 while(rest){
  const m=rest.match(token);if(!m)return null;
  const s=m[0];rest=rest.slice(s.length);if(/^\s+$/.test(s))continue;
  if(s.startsWith('E['))body+='<mi mathvariant="double-struck">E</mi><mo>[</mo><mi>Y</mi><mo>∣</mo><mi>T</mi><mo>=</mo><mn>'+s.match(/T=([01])/)[1]+'</mn><mo>]</mo>';
  else if(s.startsWith('P(')){const v=s.match(/Y=([01]),T=([01])/);body+='<mi>P</mi><mo>(</mo><mi>Y</mi><mo>=</mo><mn>'+v[1]+'</mn><mo>,</mo><mi>T</mi><mo>=</mo><mn>'+v[2]+'</mn><mo>)</mo>';}
  else if(s==='inf'||s==='∞')body+='<mi>∞</mi>';
  else if(/^\d/.test(s))body+=numberMath(s);
  else body+='<mo>'+esc(s==='-'?'−':s)+'</mo>';
 }
 return body;
 }
 const body=expression(source);
 if(body===null)return '<pre class="formula">'+esc(source)+'</pre>';
 if(!body)return '';
 let content='<mrow><mi>τ</mi><mo>'+(answer.status==='POINT'?'=':'∈')+'</mo>'+body+'</mrow>';
 if(answer.status!=='POINT'&&'[('.includes(source[0])&&'])'.includes(source.at(-1))){
  const inner=source.slice(1,-1);let depth=0,split=-1;
  for(let i=0;i<inner.length;i++){if('(['.includes(inner[i]))depth++;else if(')]'.includes(inner[i]))depth--;else if(inner[i]===','&&depth===0){split=i;break;}}
  if(split>0){
   const row=(name,value)=>'<mtr><mtd columnalign="right"><mi>'+name+'</mi><mo>=</mo></mtd><mtd columnalign="left"><mrow>'+expression(value)+'</mrow></mtd></mtr>';
   content='<mrow><mi>τ</mi><mo>∈</mo><mo>'+source[0]+'</mo><mi>L</mi><mo>,</mo><mi>U</mi><mo>'+source.at(-1)+'</mo></mrow></math></div><div class="formula"><math display="block"><mtable rowspacing="0.7em">'+row('L',inner.slice(0,split))+row('U',inner.slice(split+1))+'</mtable>';
  }
 }
 return '<div class="formula"><math display="block">'+content+'</math></div><p class="muted">τ 表示本次指定方向的平均结果差。</p><details class="formula-origin"><summary>查看识别库原始公式</summary><pre>'+esc(source)+'</pre></details>';
}

function localFormulaLegend(count,{weighted=false,commonWeight}={}) {
 const row=(symbol,meaning)=>'<div><dt>'+ModelMath.render('\\('+symbol+'\\)')+'</dt><dd>'+meaning+'</dd></div>';
 const weight=commonWeight==null?'本次采用的对象权重。':
   '各对象权重相同，<span class="math-label">wᵢ = '+esc(commonWeight)+'</span>。';
 return '<dl class="local-formula-legend">'+row('V','本次评价的 '+esc(count)+' 个对象。')+
  (weighted?row('w_i',weight):'')+
  row('\\mu_i(a,s)','本人状态为 a、同伴状态为 s 时的总体条件均值。其余安排按原分配规则平均。')+'</dl>';
}
function localFormula(part) {
 const summary=part.summary||part.native?.summary, terms=summary?.constituent_arms;
 if(!Array.isArray(terms)||!terms.length)return ModelMath.render(summary?.identified_functional||'');
 const nodes=[...new Set(terms.map(t=>t.node_id))];
 if(terms.some(t=>!/^[-]?\d+(?:\/[1-9]\d*)?$/.test(String(t.coefficient))||!Number.isInteger(t.own_treatment)||!Number.isInteger(t.exposure_state)))return '<pre>'+esc(summary.identified_functional||'')+'</pre>';
 const rational=c=>{const [a,b='1']=String(c).split('/');return [BigInt(a),BigInt(b)];};
 const groups=nodes.map(n=>terms.filter(t=>t.node_id===n));
 const positive=groups.map(g=>g.find(t=>rational(t.coefficient)[0]>0n));
 const negative=groups.map(g=>g.find(t=>rational(t.coefficient)[0]<0n));
 const state=t=>t.own_treatment+','+t.exposure_state;
 // Factor only an exact repeated two-arm contrast. Different states, signs or
 // magnitudes fall back to the unchanged expansion; no estimand is inferred.
 const factored=nodes.length>1&&groups.every((g,i)=>{
  if(g.length!==2||!positive[i]||!negative[i])return false;
  const [a,b]=rational(positive[i].coefficient),[c,d]=rational(negative[i].coefficient);
  return a*d===-c*b&&state(positive[i])===state(positive[0])&&state(negative[i])===state(negative[0]);
 });
 const symbol=part.target?.kind==='MEAN'?'\\theta':'\\tau';
 // Render complete signed terms independently. A long expansion can then
 // flow across lines and does not exceed the per-expression TeX limit.
 const expansion='<div class="formula formula-sum">'+terms.map((t,i)=>{
  const c=String(t.coefficient),negative=c.startsWith('-'),v=negative?c.slice(1):c,[a,b]=v.split('/');
  const sign=negative?'-':i?'+':'';
  const weight=v==='1'?'':b?'\\frac{'+a+'}{'+b+'}':a;
  const term=sign+weight+'\\mu_{'+(nodes.indexOf(t.node_id)+1)+'}('+state(t)+')';
  return ModelMath.render('\\(\\displaystyle '+(i?'':symbol+'=')+term+'\\)');
 }).join('')+'</div>';
 let formula=expansion, commonWeight;
 if(factored){
  formula=ModelMath.render('\\['+symbol+'=\\sum_{i\\in V} w_i\\left[\\mu_i('+state(positive[0])+')-\\mu_i('+state(negative[0])+')\\right]\\]');
  const [a,b]=rational(positive[0].coefficient);
  const equal=positive.every(t=>{const [c,d]=rational(t.coefficient);return a*d===c*b;});
  if(equal)commonWeight=positive[0].coefficient;
 }
 return formula+localFormulaLegend(nodes.length,{weighted:factored,commonWeight})+
  '<details class="local-formula-detail"><summary>查看展开公式与对象编号</summary>'+expansion+'<p>'+nodes.map((n,i)=>(i+1)+'：'+esc(n)).join('；')+'</p></details>';
}

function render(result) {
 const r=result.direct_verification, e=r.joint_entry||r.population_ate||r.local_targets||{}, a=r.effective_answer||{};
 const labels={INCOMPATIBLE:'资料与条件不能同时成立',BUNDLE_COMPLETE:'请分项查看核验记录',BLOCKED:'本次未继续计算',NEEDS_INPUT:'需要补充信息',UNSUPPORTED:'当前入口尚未核验',READING_RECHECK_REQUIRED:'模型读取仍有分歧'};
 const parts=e.parts||[];
 const target=e.reading?.dag_target?.value||e.reading?.network_target?.value||e.reading?.target?.value;
 const policyTarget=['randomized-full-assignment-means/1','observed-mean-binding/1'].includes(e.projection?.version)?target:null;
 const cert=e.native_result?.certificate;
 const outer=['NETWORK_MEAN_OUTER_BOUND','RESPONSIVE_POLICY_OUTER_BOUND'].includes(cert?.kind);
 const outcome=conclusion(result);
 const verdict=outcome?.title||labels[result.state]||'暂未完成核验';
 const original=[result.original_model_answer,r.original_model_answer,r.draft].find(hasOriginal);
 // Compare the displayed first response only. The public replay gate is also required.
 const blocked=result.state==='BLOCKED';
 const comparison={...r,draft:original,independent_replay:isVerified(result)&&r.independent_replay===true};
 const difference=blocked||!original||typeof AnswerDifference==='undefined'?'':AnswerDifference.html(comparison,zh=>zh,esc);
 let html='<article class="result-card direct-id-result">'+(original?difference||phaseNote(result):'')+'<div class="direct-id-comparison">';
 html+='<section class="direct-id-model" aria-label="模型原答"><h3>LLM 原答</h3>';
 if(original)html+='<p class="muted">'+(r.network_update?'这是补充材料前的初答。数学库已按补充内容重新核验。':r.coding_update?'这是补充编码前的初答。数学库已按补充后的材料重新核验。':'模型的首次回答，保留作对照。')+'</p>';
 html+=modelOriginalHTML(original);
 if(result.reading_recovery_count)html+='<details><summary>重新读取后的回答</summary>'+modelOriginalHTML(r.draft)+'</details>';
 html+='</section>';
 const category=outcome?.category||(blocked?'missing':'other');
 html+='<section class="direct-id-verified" data-category="'+category+'" aria-label="数学库核验"><h3>数学库核验</h3><p class="'+(outcome?'direct-id-verdict':'muted')+(category==='point'?' verified-point':'')+'">'+esc(verdict)+'</p>';
 if(category==='partial'&&outer)html+='<p>已核验保守范围。</p>';
 if(category==='nonidentifiable')html+='<p>在当前研究条件下，目标效应无法唯一确定。</p>';
 if(outcome&&result.state==='BUNDLE_COMPLETE'&&parts.length>1)html+='<p>各问已分别核验。</p>';
 html+=recordTimingNote(r.network_update);
 const code=r.coding_update?.reading?.event_code;
 if(['0','1'].includes(code))html+='<p>按补充说明，所问事件对应编码 <strong>'+code+'</strong>。</p>';
 html+='<p>'+esc(e.message||a.reason||'')+'</p>';
 if(result.reason_code==='SCIENTIFIC_CONDITION_DECLINED'){
  const declined=(r.condition_review?.items||[]).filter(i=>r.review_record?.decisions?.[i.code]==='DECLINED');
  html+='<p>本次不采用该方法所需的条件。这个决定已保留，不会自动改为采用。</p>';
  if(declined.length)html+='<ul>'+declined.map(i=>'<li>'+esc(i.label)+'</li>').join('')+'</ul>';
 }
 if(e.reason_code==='RECORDED_TREATMENT_DIFFERS'){
  const evidence=[...new Set((e.input_diagnostics?.[0]?.evidence||[]).map(x=>x.quote).filter(Boolean))];
  if(evidence.length)html+='<details><summary>查看记录依据</summary>'+
   evidence.map(text=>'<blockquote>'+esc(text)+'</blockquote>').join('')+'</details>';
 }
 if(blocked && result.independent_replay)html+='<details><summary>查看核验记录与公式</summary>';
 if(result.independent_replay){
  html+='<p class="tag">证书独立重放通过</p>';
  if(r.population_ate)html+='<h4>识别公式或界限</h4>'+populationFormulaHTML(a);
  else if(e.native_result?.certificate)html+='<h4>'+(result.state==='INCOMPATIBLE'?'条件核验':'识别公式或界限')+'</h4>'+jointCertificateHTML(cert,e.problem,policyTarget);
  else if(a.functional)html+='<h4>识别公式或界限</h4>'+ModelMath.render(a.functional);
  if(a.value!=null)html+='<p>根据已知总体信息计算：'+esc(typeof a.value==='object'?JSON.stringify(a.value):a.value)+'</p>';
 }
 if(e.operation==='NETWORK_LOCAL_BUNDLE'||r.local_targets)html+=parts.map((p,i)=>'<section class="local-target-result"><h4>'+(parts.length===1?'本次问题':'问题 '+(i+1))+'</h4><p class="local-target-question">'+esc(p.question)+'</p>'+(parts.length>1?'<p class="local-target-verdict">'+esc(labels[p.state]||p.state)+'</p>':'')+(p.independent_replay||(result.independent_replay&&p.state==='POINT'&&p.native)?localFormula(p):'')+'<p>'+esc(p.message||'')+'</p></section>').join('');
 if(blocked && result.independent_replay)html+='</details>';
 const adopted=r.review_record?.decisions||{}, items=(r.condition_review?.items||[]).filter(i=>adopted[i.code]==='ADOPTED');
 if(items.length)html+='<details><summary>本次采用的条件</summary><ul>'+items.map(i=>'<li><b>'+esc(i.label)+'</b><p>'+esc(i.quote||i.explanation||'')+'</p></li>').join('')+'</ul><p>结论以这些条件成立为前提；证书不证明现实中的假设成立。</p></details>';
 if(!result.independent_replay)html+='<p>模型回答尚未通过数学库核验，暂不能作为识别结论。</p>';
 html+='</section></div><details class="direct-id-evidence"><summary>查看核对记录与证书</summary><pre>'+esc(JSON.stringify(r,null,2))+'</pre></details></article>';
 return html;
}
function phaseNote(result){
 return isVerified(result)?'<p class="comparison-phase">模型原答保留作对照。请以核对研究材料、确认必要条件后的数学库结论为准。</p>':'';
}
function comparisonHTML(original,verified,result={},question) {
 const context=question&&!hasOriginal(original)?'<h4>研究问题</h4><p>'+esc(question)+'</p>':'';
 const category=conclusion(result)?.category||(result.state==='BLOCKED'?'missing':'other');
 return '<article class="direct-id-result">'+(hasOriginal(original)?phaseNote(result):'')+'<div class="direct-id-comparison">'+
  '<section class="direct-id-model" aria-label="模型原答"><h3>LLM 原答</h3>'+(hasOriginal(original)?'<p class="muted">首次回答</p>':'')+modelOriginalHTML(original)+context+'</section>'+
  '<section class="direct-id-verified" data-category="'+category+'" aria-label="数学库核验"><h3>数学库核验</h3>'+verified+'</section></div></article>';
}
return {render,modelOriginalHTML,jointCertificateHTML,comparisonHTML,isVerified,conclusion,localFormulaLegend};
})();

function recordTimingNote(update){
 if(!update)return '';
 if(update.record_timing==='PLANNED')return '<p class="muted">记录尚待收集。这里给出计算方法，未代入结果数据。</p>';
 if(update.record_timing==='RECORDED')return '<p class="muted">已按补充说明核对记录范围。</p>';
 return '';
}
