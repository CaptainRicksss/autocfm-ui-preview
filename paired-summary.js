/* Display and actions only; the public pipeline retains all evidence and decisions. */
(function(){
 'use strict';const api=window.AutoCFMAPI;
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const math=s=>window.ModelMath.render('\\['+s+'\\]');
 const number=s=>{const p=String(s).split('/');return Number(p[0])/(p.length===2?Number(p[1]):1);};
 const fmt=s=>number(s).toFixed(6);
 let host=null,timer=null,current=null;
 const status={READING:'读取与核对中',READING_ERROR:'读取未通过核对',NEEDS_INPUT:'需要补充信息',NEEDS_CONFIRMATION:'确认本次条件',RUNNING:'计算中',POINT:'可点识别',PARTIAL:'部分识别',BLOCKED:'分析已停止',UNSUPPORTED:'当前入口不支持',FAILED:'未完成',INTERRUPTED:'已中断'};
 function create(){if(host)return;host=document.createElement('section');host.id='paired-summary-result';host.className='paired-summary-result';document.getElementById('workspace').before(host);}
 function msg(error){const el=document.body.dataset.workbenchPage==='estimation'?document.querySelector('#alternative-estimation .paired-message'):host.querySelector('.paired-message');if(el)el.textContent=error.message||String(error);}
 async function action(path,payload){
  const run=current;
  if(!run||run.id!==payload.id)return;
  try{
   await api.request('/api/paired/'+path,payload);
   if(current===run)await poll(run.id);
  }catch(e){if(current===run)msg(e);}
 }
 function render(v){const r=v.result,m=v.mapping;const choice=i=>v.decisions[i.key]||(i.candidate?.state==='REJECTED'?'REJECTED':'ACCEPTED');
  host.innerHTML=`<div class="paired-result-heading"><h2>${esc(v.title)}</h2><span class="tag">${esc(status[v.state]||v.state)}</span></div><p>${esc(v.question)}</p>
   <p class="muted">${v.pairs} 组配对 · ${v.networks} 张网络 · ${v.model_calls} 次模型请求 · ${v.mode==='external_research'?'真实研究':'模拟研究'}</p>
   <div class="paired-answer-grid"><article><h3>模型直答</h3>${v.model_answer?`<p>${window.ModelMath.render(v.model_answer.text)}</p>${v.model_answer.formula?math(v.model_answer.formula):''}`:'<p>正在读取本次材料。</p>'}</article>
   <article><h3>数学库核验</h3><p>${esc(r?.reason||v.error||status[v.state]||v.state)}</p>${r?.formula?`${math(r.formula)}<p class="muted">m₁、m₀ 是两种方案的总体平均结果；完整配对各占一半。证书重放通过。</p>`:''}
   ${r&&['POINT','PARTIAL'].includes(r.state)?'<p class="muted">公式使用总体均值；样本数值见效应估计页面。</p>':''}</article></div>
   ${r&&['POINT','PARTIAL'].includes(r.state)?`<section class="paired-estimation"><h3>对应估计结果</h3>
   ${r.state==='POINT'?`<p class="paired-value">${fmt(r.estimate_exact)}</p><p>样本估计：${esc(m.first_policy)} 减 ${esc(m.second_policy)}。每组等权，调用已有通用均值差估计器，非 PFN。</p>`:
   `<p class="paired-value">[${fmt(r.sample_bounds.lower)}, ${fmt(r.sample_bounds.upper)}]</p><p>端点的样本估计；总体识别界限见因果识别页面。这不是置信区间。</p>`}
   <p class="muted">使用表中网络汇总，不还原个人记录。</p></section>`:''}
   ${v.state==='NEEDS_INPUT'?`<section><h3>需要补充的信息</h3><ul>${v.questions.map(q=>`<li>${esc(q)}</li>`).join('')}</ul><textarea id="paired-reply" rows="3" placeholder="按实际方案回答，不确定也可以说明。"></textarea><button id="paired-clarify" class="primary">补充后继续</button></section>`:''}
   ${v.state==='NEEDS_CONFIRMATION'?`<section class="paired-review"><h3>确认本次采用的条件</h3><p>决定只适用于这份研究与当前目标；程序不证明现实中这些条件成立。</p>${v.items.map(i=>`<div class="paired-condition"><b>${esc(i.label)}</b>${i.candidate?`<p>${esc(i.candidate.explanation)}</p><details><summary>查看原文依据</summary>${i.candidate.evidence.map(e=>`<p>${esc(e.quote)}</p>`).join('')}</details>`:''}</div>`).join('')}
    <details><summary>有条件不采用或尚未决定</summary>${v.items.map(i=>`<label>${esc(i.label)}<select data-paired-choice="${esc(i.id)}"><option value="ACCEPTED" ${choice(i)==='ACCEPTED'?'selected':''}>采用 / 对应无误</option><option value="REJECTED" ${choice(i)==='REJECTED'?'selected':''}>不采用 / 对应有误</option><option value="PENDING" ${choice(i)==='PENDING'?'selected':''}>尚未决定</option></select></label>`).join('')}</details><button id="paired-confirm" class="primary">确认并计算</button></section>`:''}
   ${r&&['POINT','PARTIAL'].includes(r.state)?`<details class="paired-comparison"><summary>比较不同条件下的结论</summary><p>只改变均值可比性，原分析保留。</p><p>原分析${r.decisions.mean_comparability==='ACCEPTED'?'采用这项条件；δ=0保留它':'不采用这项条件；δ=0是在本次对照中新增它'}。</p>${window.ConditionCatalog?.html(r.condition_catalog)||''}<p>δ 表示同一种方案的潜在平均结果在原两组间最多相差多少，单位与比例结果一致；不是处理效应的大小，也不是数据估计出来的参数。</p><label>偏差上限 δ<input id="paired-delta" type="number" min="0" max="1" step="0.05" value="0.1"></label><button id="paired-compare" class="secondary">比较精确可比、允许偏差与不要求可比</button><div class="paired-comparison-rows">${v.comparisons.map((c,i)=>`${math(c.formula)}<details class="paired-sample-comparison"><summary>用原样本估计端点和对照曲线</summary>${window.PairedSummaryPlot.curve(c.curve,i)}<p>每行仅是条件情境；δ=0要求均值可比，δ=1不要求均值可比。与原分析的差别在每行标明，样本代入端点不是置信区间。</p><table><thead><tr><th>条件</th><th>样本代入下界</th><th>样本代入上界</th></tr></thead><tbody>${c.rows.map(x=>`<tr><td>${esc(window.ConditionCatalog?.changeLabel(c,x.parameters.delta)||('δ = '+x.parameters.delta))}${!['0','1'].includes(String(x.parameters.delta))?' · δ='+esc(x.parameters.delta):''}</td><td>${fmt(x.lower)}</td><td>${fmt(x.upper)}</td></tr>`).join('')}</tbody></table></details>`).join('')}</div></details>`:''}
   <details><summary>数据、研究说明与本次记录</summary><p>第一方案：${esc(m.first_policy)}；第二方案：${esc(m.second_policy)}。结果：${esc(m.outcome)}。</p>${v.sources.map(s=>`<details><summary>${esc(s.label)}</summary><pre>${esc(s.text)}</pre></details>`).join('')}${v.supplements.map(s=>`<p>${esc(s)}</p>`).join('')}<a href="${esc(api.url(v.download))}" download>下载来源、条件决定、证书与对照</a></details><p class="paired-message" role="status"></p>`;
  window.PairedSummaryPlot.attach(host,v.comparisons);
  host.querySelector('#paired-clarify')?.addEventListener('click',()=>{
   if(window.IDSettings.requireModel())action('clarify',{id:v.id,input_binding:v.input_binding,text:host.querySelector('#paired-reply').value});
  });
  host.querySelector('#paired-confirm')?.addEventListener('click',e=>{
   if(!window.IDSettings.requireModel())return;
   e.target.disabled=true;
   const choices=Object.fromEntries([...host.querySelectorAll('[data-paired-choice]')].map(s=>[s.dataset.pairedChoice,s.value]));
   action('review',{id:v.id,binding_digest:v.binding_digest,choices});
  });
  host.querySelector('#paired-compare')?.addEventListener('click',async e=>{e.target.disabled=true;await action('compare',{id:v.id,binding_digest:v.binding_digest,deltas:[...new Set(['0',document.getElementById('paired-delta').value,'1'])]});e.target.disabled=false;});
  const estimation=document.getElementById('alternative-estimation');
  if(estimation){estimation.replaceChildren(...host.querySelectorAll('.paired-estimation,.paired-comparison'));const note=document.createElement('p');note.className='paired-message';note.setAttribute('role','status');estimation.append(note);window.AutoCFMProject?.alternative(v,'paired');}
 }
 async function poll(id){
  const hash='#paired-run='+id;
  if(window.AutoCFMProject?.isCurrent(hash)===false)return;
  clearTimeout(timer);
  try{
   const run=await api.request('/api/paired/run?id='+encodeURIComponent(id));
   if(window.AutoCFMProject?.isCurrent(hash)===false)return;
   if(run.state==='CANCELLED')return analysisStopped();
   current=run;
   document.dispatchEvent(new CustomEvent('directed-busy',{detail:current.busy}));
   render(current);
   if(current.busy)timer=setTimeout(()=>poll(id),1500);
  }catch(e){if(window.AutoCFMProject?.isCurrent(hash)!==false)msg(e);}
 }
 window.AutoCFMPaired={hide(){clearTimeout(timer);current=null;document.getElementById('alternative-estimation')?.replaceChildren();if(host)host.hidden=true;},async show(id){create();host.hidden=false;await poll(id);if(current?.id===id&&!host.hidden)host.scrollIntoView({block:'start',behavior:'smooth'});}};
})();
