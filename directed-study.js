/* Ordinary-table and explicit-study results, using only public pipeline APIs. */
(function () {
  'use strict';
  const root = document.getElementById('directed-study');
  if (!root) return;
  const content = root.querySelector('.directed-body');
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const api = window.AutoCFMAPI;
  const key = 'autocfm-directed-study';
  let current = null, timer = null, comparisonTimer = null, loaded = false;
  const meanings = {
    full_vector_randomization: '采用研究原有的抽签安排；完整分配与可能出现的结果独立。',
    consistency: '实际记录的结果，对应试验中真正发生的完整邀请安排。',
    fixed_pretreatment_references: '提名关系和评价名单在邀请前确定，不因邀请结果而更改。',
    finite_conditional_first_moments: '本次比较的平均结果有定义，且不是无穷大。',
    declared_event_assignment_marginals: '抽签分层、各层名额和邀请资格与文件一致，按这些规则计算事件概率。'
  };
  const statuses = {READING:'正在读取研究说明并核对文件',NEEDS_INPUT:'需要补充信息',READING_ERROR:'读取尚未通过核对',READY:'读取已完成',PREPARING:'正在核对研究文件',NEEDS_CONFIRMATION:'等待确认研究条件',RUNNING:'正在核验证书并计算估计值',
    POINT:'识别与估计已完成',BLOCKED:'本次不采用所需条件，分析已停止',FAILED:'未完成',INTERRUPTED:'计算已中断',UNSUPPORTED:'当前方法不适用'};
  function error(e) { content.querySelector('.directed-message').textContent = e.message || String(e); }
  function syncChooser() {
    const select = content.querySelector('#directed-preset');
    const loadBtn = content.querySelector('#directed-load');
    if (!select || !loadBtn) return;
    loadBtn.disabled = !select.value || Boolean(current?.busy);
  }
  function shell() {
    content.innerHTML = `<p>请先保存模型连接，再载入有向提名网络研究。研究规格由本地程序核验。</p>
      <div class="directed-chooser"><label>本地研究<select id="directed-preset"><option value="">正在载入本地研究…</option></select></label>
      <button id="directed-load" class="secondary" type="button" disabled>载入研究</button>
      <label class="directed-upload">或上传研究文件<input id="directed-upload" type="file" accept=".json"></label></div>
      <p class="muted">文件需包含问题、来源、研究规格和样本记录；普通 CSV 数据仍使用上方的数据与关系文件入口。文件只在本机处理。</p>
      <p class="directed-message" role="status"></p><div id="directed-run" aria-live="polite"></div>`;
    const select = content.querySelector('#directed-preset');
    select.onchange = () => {
      content.querySelector('.directed-message').textContent = '';
      syncChooser();
    };
    content.querySelector('#directed-load').onclick = () => {
      const preset = select.value;
      if (!preset) return error(new Error('请先从左侧列表选择一项研究，或在右侧上传 JSON 研究规格文件。'));
      start({preset});
    };
    content.querySelector('#directed-upload').onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        if (file.size > 20 * 1024 * 1024) throw new Error('研究文件不能超过 20 MB。');
        await start({bundle:JSON.parse(await file.text())});
      } catch (e) { error(e); }
      e.target.value = '';
    };
  }
  async function start(payload) {
    if (!window.IDSettings.requireModel()) return;
    content.querySelector('.directed-message').textContent = '';
    try {
      if (current?.busy) throw new Error('当前研究仍在计算，请等待完成。');
      const result = await api.request('/api/directed/start', payload);
      sessionStorage.setItem(key, result.id);
      window.AutoCFMProject?.beginAlternative('#directed-run='+result.id);
      await poll(result.id);
    } catch (e) { error(e); }
  }
  async function poll(id) {
    const hash='#directed-run='+id;
    if (window.AutoCFMProject?.isCurrent(hash)===false) return;
    clearTimeout(timer);
    try {
      const run = await api.request('/api/directed/run?id=' + encodeURIComponent(id));
      if (window.AutoCFMProject?.isCurrent(hash)===false) return;
      if(run.state==='CANCELLED')return analysisStopped();
      current=run;
      document.dispatchEvent(new CustomEvent('directed-busy',{detail:current.busy}));
      syncChooser();
      render(current);
      if (current.busy) timer = setTimeout(() => poll(id), 1500);
    } catch (e) { if(window.AutoCFMProject?.isCurrent(hash)!==false)error(e); }
  }
  function targetText(t) {
    const event = t.kind === 'OWN_INVITATION' ? '本人是否受邀' : '是否至少有一位被本人提名的同伴受邀';
    return `${event}：发生（${t.first}）与未发生（${t.second}）相比；对 ${t.population} 人等权平均，其余安排按原抽签设计平均。`;
  }
  function choices(items, changes = false) {
    return items.map(i => `<div class="directed-choice"><div><b>${esc(i.label)}</b>${meanings[i.key] ? `<p>${esc(meanings[i.key])}</p>` : ''}
      ${i.candidate ? `<details><summary>本研究的声明与出处</summary><p>${esc(i.candidate.explanation)}</p><p class="muted">${esc(i.candidate.source)}</p><p class="muted">材料状态：${esc({ASSUMED_FOR_THEOREM:'待本次研究决定是否采用',UNRESOLVED:'材料尚未确定',REJECTED:'材料已明确不采用'}[i.candidate.state] || i.candidate.state)}</p></details>` : ''}</div>
      ${changes ? `<label>本次决定<select data-directed-choice="${esc(i.id)}"><option value="ACCEPTED">采用 / 对应无误</option><option value="PENDING">暂未决定</option><option value="REJECTED">不采用 / 对应有误</option></select></label>` : ''}</div>`).join('');
  }
  function render(v) {
    clearTimeout(comparisonTimer);
    const box = content.querySelector('#directed-run');
    if (!v.title) { box.innerHTML = `<p>${esc(v.error || statuses[v.state] || v.state)}</p>`; return; }
    const scientific = v.items.filter(i => meanings[i.key]);
    const alignment = v.items.filter(i => !meanings[i.key]);
    const stopped = v.state !== 'POINT' && v.state !== 'NEEDS_CONFIRMATION' && v.state !== 'NEEDS_INPUT' && !v.busy;
    box.innerHTML = `<div class="directed-heading"><h3>${esc(v.title)}</h3><span class="tag">${esc(statuses[v.state] || v.state)}</span></div>
      <p class="directed-kind">${v.mode === 'synthetic_research' ? '合成测试 · 不作为真实研究批准' : '真实研究 · 条件由研究者决定'}</p>
      <p>${esc(v.question)}</p><p class="muted">${v.records.toLocaleString()} 条记录 · ${v.links.toLocaleString()} 条有向提名 · ${v.model_calls||0} 次模型请求</p>
      ${v.model_answer?`<details class="directed-model"><summary>模型直答 · 数学库另行核验</summary><p>${esc(v.model_answer.text)}</p><div class="directed-formula" id="directed-model-formula"></div></details>`:''}
      ${v.state==='NEEDS_INPUT'?`<section class="directed-clarification"><h4>需要补充的信息</h4><ul>${v.questions.map(q=>`<li>${esc(q)}</li>`).join('')}</ul><label>补充说明<textarea id="directed-clarification-text" rows="3" placeholder="按实际情况回答。不清楚或尚未决定时，也请直接说明。"></textarea></label><button id="directed-clarification-submit" class="primary" type="button">补充后继续</button></section>`:''}
      ${v.source_audit?.unmatched_nomination_slots !== undefined ? `<details class="directed-data-note"><summary>保留的原始数据限制</summary><p>${esc(v.source_audit.unmatched_nomination_slots)} 个提名未匹配到研究记录，不能理解为不存在影响；${esc(v.source_audit.self_nominations)} 个自身提名沿用原文件。</p><p>原问卷缺失数量按目标分别记录为 ${esc(JSON.stringify(v.source_audit.raw_response_missing))}。本页沿用作者发布的结果编码，没有解决测量或缺失问题；核验证书不证明数据没有偏差。</p></details>` : ''}
      <div class="directed-targets">${v.targets.map((t,n) => `<article><h4>目标 ${n+1} · ${t.kind === 'OWN_INVITATION' ? '本人受邀' : '同伴受邀'}</h4><p>${esc(targetText(t))}</p></article>`).join('')}</div>
      <details><summary>数据与原材料</summary><p>结果定义：${esc(v.outcome)}</p>${v.sources.map(s => `<details><summary>${esc(s.label)}</summary><pre>${esc(s.text)}</pre></details>`).join('')}<a href="${esc(api.url(v.download))}" download>下载本次输入、条件决定与计算记录（含对象编号）</a></details>
      ${v.state === 'NEEDS_CONFIRMATION' ? `<section class="directed-review"><h4>确认本次采用的条件</h4><p>请阅读下面五项条件，并核对材料与目标的对应关系。确认表示本次研究采用，不表示程序已经证明这些假设在现实中成立。</p>
        <div class="directed-premises">${choices(scientific)}</div><p class="muted">这些前提适用于文件声明的完整原试验；各目标的评价人数仍按上方名单。</p><details><summary>同时核对的四项材料对应</summary>${choices(alignment)}</details>
        <details id="directed-adjust"><summary>有条件不采用或暂未决定</summary>${choices(v.items, true)}</details>
        <button id="directed-confirm" type="button" class="primary">确认以上条件并计算</button><p class="muted">有不同选择时，将按修改后的决定继续；尚未决定或不采用所需条件时，不计算估计值。</p></section>` : ''}
      ${v.state === 'POINT' ? `<section class="directed-result"><h4>识别公式 · 证书重放通过</h4><p>按原抽签规则平均其余安排后，分别比较下面两种状态的结果均值，再对各自名单取平均。</p>
        ${v.targets.map((t,n) => `<h4>目标 ${n+1} · ${t.kind === 'OWN_INVITATION' ? '本人受邀' : '同伴受邀'}</h4><div class="directed-formula" data-formula="${n+1}"></div><p class="muted">V${n+1} 是本目标的 ${t.population} 人名单。${t.kind === 'OWN_INVITATION' ? 'Tᵢ 表示本人是否受邀。' : 'Sᵢ 表示被本人提名的同伴是否至少一人受邀。'} Q 是原试验分配规则，W 是固定研究背景。</p><details><summary>查看公式与证书的对应</summary><p>这是证书均值组合按同一 Q 合并后的简写；完整展开有 ${v.formula_terms[t.id]} 项条件均值。下载记录的 identified_formula 保留每个对象、状态和系数。</p></details>`).join('')}
        <p>公式中的均值是总体量。效应估计页面用本次样本计算数值，两者回答同一个目标。</p><details><summary>本次采用的条件</summary>${choices(scientific)}</details></section>` : ''}
      ${v.estimates ? `<section class="directed-estimation"><h4>对应估计结果</h4><p>使用已有 Horvitz–Thompson 估计器（非 PFN），未运行 Policy。</p><div class="directed-targets">${v.targets.map((t,n)=>`<article><h4>目标 ${n+1} · ${t.kind==='OWN_INVITATION'?'本人受邀':'同伴受邀'}</h4><p class="directed-number">${Number(v.estimates[t.id].ht).toFixed(6)}</p><p class="muted">样本估计 · 原结果单位 · ${v.estimates[t.id].population} 人</p></article>`).join('')}</div></section>` : ''}
      ${stopped ? `<p class="directed-error">${esc(v.error || v.reason || '本研究没有得到可交给估计的结果。')}</p>` : ''}
      ${v.busy ? '<p role="status">正在处理当前文件，请稍候。无需再次提交。</p>' : ''}`;
    for (const select of box.querySelectorAll('[data-directed-choice]')) {
      const item = v.items.find(i => i.id === select.dataset.directedChoice);
      select.value = v.decisions[item.key] || 'ACCEPTED';
    }
    if (Object.values(v.decisions).some(x => x !== 'ACCEPTED') && box.querySelector('#directed-adjust'))
      box.querySelector('#directed-adjust').open = true;
    for (const el of box.querySelectorAll('[data-formula]')) {
      const n = el.dataset.formula;
      const t = v.targets[Number(n)-1], event = t.kind === 'OWN_INVITATION' ? 'T_i' : 'S_i';
      const tex = String.raw`\tau_{${n}}=\frac{1}{${t.population}}\sum_{i\in V_{${n}}}\!\left\{\mathbb{E}_{Q}\!\left[Y_i^{\mathrm{obs}}\mid ${event}=${t.first},W\right]-\mathbb{E}_{Q}\!\left[Y_i^{\mathrm{obs}}\mid ${event}=${t.second},W\right]\right\}`;
      if (window.katex) window.katex.render(tex, el, {output:'mathml',displayMode:true,throwOnError:false,trust:false});
      else el.textContent = tex;
    }
    const draft=box.querySelector('#directed-model-formula');
    if(draft && v.model_answer.formula){
      const tex=v.model_answer.formula.replace(/^\s*\$\$?|\$\$?\s*$/g,'');
      if(window.katex)window.katex.render(tex,draft,{output:'mathml',displayMode:true,throwOnError:false,trust:false});
      else draft.textContent=tex;
    }
    const follow=box.querySelector('#directed-clarification-submit');
    if(follow)follow.onclick=async()=>{
      const text=box.querySelector('#directed-clarification-text').value.trim();
      if(!text)return error(new Error('请填写补充说明。'));
      if(!window.IDSettings.requireModel())return;
      follow.disabled=true;
      try{await api.request('/api/directed/clarify',{id:v.id,input_binding:v.input_binding,text});if(current===v)await poll(v.id);}
      catch(e){if(current===v){error(e);follow.disabled=false;}}
    };
    if (v.state === 'POINT' && v.replay && v.estimates) mountComparison(box, v);
    const estimation=document.getElementById('alternative-estimation');
    if(estimation){estimation.replaceChildren(...box.querySelectorAll('.directed-estimation,.directed-comparison'));window.AutoCFMProject?.alternative(v,'directed');}
    const button = box.querySelector('#directed-confirm');
    if (button) {
      const caption = () => {button.textContent = [...box.querySelectorAll('[data-directed-choice]')].some(el => el.value !== 'ACCEPTED')
        ? '保存本次条件决定' : '确认以上条件并计算';};
      box.querySelectorAll('[data-directed-choice]').forEach(el => el.addEventListener('change', caption));
      caption();
    }
    if (button) button.onclick = async () => {
      if (!window.IDSettings.requireModel()) return;
      const choices = Object.fromEntries([...box.querySelectorAll('[data-directed-choice]')].map(el => [el.dataset.directedChoice,el.value]));
      button.disabled = true;
      try {
        await api.request('/api/directed/review', {id:v.id,binding_digest:v.binding_digest,choices});
        if(current===v)await poll(v.id);
      } catch (e) { if(current===v){error(e);button.disabled=false;} }
    };
  }

  function mountComparison(box, v) {
    const section = document.createElement('details');
    section.className = 'directed-comparison';
    section.innerHTML = `<summary>另设均值偏差情境</summary>
      <p>${esc(v.condition_catalog?.summary||'另设均值对应允许偏差的情境；不能据此判断某一项原前提失效。')}</p>
      <p>原公式中两类总体均值精确对应。此处改为各自允许相差最多 δ；δ 由你设定，不是缺失比例或跨校影响大小。</p>
      ${window.ConditionCatalog?.html(v.condition_catalog)||''}
      <p class="muted">问题、评价名单、比较方向和数据不变。对照不会修改原分析或原条件的采用决定。</p>
      <form id="directed-comparison-form"><fieldset><legend>设定对照情境</legend>
        <div class="directed-range"><label>结果可能的最小值<input name="lower" required inputmode="decimal" placeholder="例如 0"></label>
        <label>结果可能的最大值<input name="upper" required inputmode="decimal" placeholder="例如 1"></label></div>
        <label>取值范围的依据<textarea name="source" required minlength="12" maxlength="2000" rows="2" placeholder="说明结果本身如何定义，以及为什么在不同处理安排下仍在这个范围。不要填写样本最小值、最大值。"></textarea></label>
        <label>各组允许的偏差 δ<input name="deltas" required value="0, 0.025, 0.05, 0.1"></label>
        <p class="muted">以逗号分隔，使用结果的原单位；二元结果中 0.025 是 2.5 个百分点。每个均值都允许这个偏差，均值之差的变化可能更大。会同时列出 δ=0 供比较。</p>
        <button class="secondary" type="submit">计算这组假设情境</button></fieldset></form>
      <p class="directed-comparison-message" role="status"></p><div class="directed-comparison-results"></div>`;
    box.querySelector('.directed-result').after(section);
    const form = section.querySelector('form');
    const message = section.querySelector('.directed-comparison-message');
    let requestVersion = 0;
    form.onsubmit = async e => {
      e.preventDefault();
      requestVersion += 1;
      clearTimeout(comparisonTimer);
      const f = new FormData(form);
      const payload = {id:v.id,binding_digest:v.binding_digest,
        outcome_range:{lower:f.get('lower').trim(),upper:f.get('upper').trim(),source:f.get('source').trim()},
        deltas:f.get('deltas').split(/[,，;；\s]+/).filter(Boolean)};
      form.querySelector('fieldset').disabled = true;
      message.textContent = '正在核对原目标和样本，并计算外界。原研究结果保持不变。';
      try { await api.request('/api/directed/compare',payload); await refresh(); }
      catch (e) {message.textContent = e.message;form.querySelector('fieldset').disabled=false;}
    };
    const number = value => {
      const bits=String(value).split('/');
      return (Number(bits[0])/(bits.length===2?Number(bits[1]):1)).toLocaleString(undefined,{maximumFractionDigits:6});
    };
    const name = t => t.kind === 'OWN_INVITATION' ? '本人受邀' : '同伴受邀';
    async function refresh() {
      clearTimeout(comparisonTimer);
      if (current?.id !== v.id || !section.isConnected) return;
      const version = requestVersion;
      try {
        const rows = await api.request('/api/directed/comparisons?id='+encodeURIComponent(v.id));
        // A previous history request must not erase a newer form error.
        if (version !== requestVersion || current?.id !== v.id || !section.isConnected) return;
        const busy=rows.some(r=>r.state==='RUNNING');
        form.querySelector('fieldset').disabled=busy;
        message.textContent=busy?'正在计算当前对照，无需再次提交。':'';
        section.querySelector('.directed-comparison-results').innerHTML=rows.map((r,index)=>{
          if(r.state!=='COMPLETE')return `<p>${esc(r.error || '对照 '+(index+1)+' 正在计算')}</p>`;
          const formulas=Object.values(r.formulas);
          const same=formulas.every(f=>JSON.stringify(f)===JSON.stringify(formulas[0]));
          return `<article class="directed-comparison-card" data-comparison-id="${esc(r.id)}"><h4>对照 ${index+1} · 原目标不变</h4>
            <p>结果取值范围：[${esc(number(r.outcome_range.lower))}, ${esc(number(r.outcome_range.upper))}]。${esc(r.outcome_range.source)}</p>
            <h4>总体界限公式</h4><p>r₁、r₀ 是对应两个状态的总体均值，当前并不知道它们的真值。下式保留这两个未知量，给出本次假设情境下的保守外界。</p>
            ${(same?[formulas[0]]:formulas).map((f,n)=>`<div class="directed-outer-formulas" data-outer-target="${n}">${!same?`<p>${esc(name(v.targets[n]))}</p>`:''}<div class="directed-formula" data-outer-tex="${esc(f.lower)}"></div><div class="directed-formula" data-outer-tex="${esc(f.upper)}"></div></div>`).join('')}
            <p class="muted">对照改用明确列出的均值偏差限制，不同时沿用足以推出精确对应的全部前提。外界计算的证书已核验；尚未证明每个端点都能在完整网络中达到。这不是论文新增结论或实际研究的采用决定。</p>
            <details class="directed-sample-comparison"><summary>用原样本估计这些端点</summary><p>仍使用原 HT 估计。以下数值是端点的样本代入估计，<strong>不是已知的总体界限，也不是置信区间</strong>。数值使用原结果单位。</p>
            <div class="directed-table-wrap"><table><thead><tr><th scope="col">允许的偏差 δ</th>${v.targets.map(t=>`<th scope="col">${esc(name(t))}<small>${t.population} 人</small></th>`).join('')}</tr></thead>
            <tbody><tr class="directed-original-row"><th scope="row">原 HT 点估计</th>${v.targets.map(t=>`<td>${esc(number(v.estimates[t.id].ht))}</td>`).join('')}</tr>
            ${r.rows.map(row=>`<tr><th scope="row">${esc(number(row.delta))}<small>${esc(window.ConditionCatalog?.changeLabel(r,row.delta)||'本组情境')}</small></th>${v.targets.map(t=>`<td>[${esc(number(row.estimates[t.id].lower))}, ${esc(number(row.estimates[t.id].upper))}]</td>`).join('')}</tr>`).join('')}</tbody></table></div>
            <details><summary>查看代入的均值和限制</summary>${v.targets.map(t=>`<p>${esc(name(t))}：r₁ 的 HT 估计为 ${esc(number(r.means[t.id].r1))}，r₀ 为 ${esc(number(r.means[t.id].r0))}。</p>`).join('')}<p>上表没有计入抽样误差，也没有解决缺失或测量问题。δ=0 只恢复均值的精确对应；它本身不证明随机化、一致性等前提。</p></details>
            ${window.DirectedMeanPlot?.render(r,v.targets,index)||''}</details>
            <a href="${esc(api.url(r.download))}" download>下载本次对照、符号证书与代入结果（含评价名单）</a></article>`;
        }).join('');
        window.DirectedMeanPlot?.attach(section,rows,v.targets);
        for(const el of section.querySelectorAll('[data-outer-tex]')) {
          if(window.katex) window.katex.render(el.dataset.outerTex,el,{output:'mathml',displayMode:true,throwOnError:false,trust:false});
          else el.textContent=el.dataset.outerTex;
        }
        if(busy) comparisonTimer=setTimeout(refresh,1500);
      } catch(e) {message.textContent=e.message;form.querySelector('fieldset').disabled=false;}
    }
    refresh();
  }
  async function initialize() {
    if (loaded) return;
    loaded = true;
    shell();
    const select = content.querySelector('#directed-preset');
    try {
      const list = await api.request('/api/directed/studies');
      if (Array.isArray(list) && list.length) {
        select.disabled = false;
        select.innerHTML = `<option value="">选择研究（共 ${list.length} 项）</option>` +
          list.map(s => `<option value="${esc(s.id)}">${esc(s.title)}</option>`).join('');
        if (list.length === 1) select.value = list[0].id;
      } else {
        select.innerHTML = '<option value="">暂无本地预设研究（请在右侧上传 JSON 规格文件）</option>';
        select.disabled = true;
      }
      syncChooser();
    } catch (e) {
      select.innerHTML = '<option value="">未能读取本地研究列表</option>';
      select.disabled = true;
      syncChooser();
      error(e);
    }
  }
  root.addEventListener('toggle', async () => {
    if (!root.open || loaded) return;
    await initialize();
  });
  window.AutoCFMDirected={hide:()=>{
    clearTimeout(timer);clearTimeout(comparisonTimer);current=null;
    document.getElementById('alternative-estimation')?.replaceChildren();
    const host=document.getElementById('directed-ordinary-result');if(host)host.hidden=true;
  },show:async id=>{
    await initialize();
    if(window.AutoCFMProject?.isCurrent('#directed-run='+id)===false)return;
    sessionStorage.setItem(key,id);
    let host=document.getElementById('directed-ordinary-result');
    if(!host){host=document.createElement('section');host.id='directed-ordinary-result';document.getElementById('workspace').before(host);}
    host.append(root);root.dataset.origin='ordinary';root.querySelector(':scope>summary').textContent='本次有向关系研究';
    root.open=true;host.hidden=false;await poll(id);if(current?.id===id&&!host.hidden)root.scrollIntoView({block:'start',behavior:'smooth'});
  }};
  if (location.hash === '#directed-study') root.open = true;
})();
