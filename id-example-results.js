/* Read-only example cards. These records never enter the active run, history,
   estimation or certificate APIs. Keep illustrated and archived results distinct. */
const IDExampleResults = (() => {
  'use strict';
  const question = x => x.form_question || x.case?.business_question || x.title;
  const detail = (title, body) => `<details><summary>${esc(title)}</summary>${body}</details>`;
  const text = s => `<p>${esc(s)}</p>`;
  const displayMath = tex => ModelMath.render('\\[' + tex + '\\]');
  const shopQuestion = '当一家店的合作门店中有超过一半启用了助手，这家店自己也启用，相比自己不启用，经营表现评分平均会高多少？';

  // Transcription of the supplied 100-store illustration, not a model response
  // for the current draft. No synthetic certificate or run object is created.
function localFormulaLegend(count,{weighted=false,commonWeight}={}) {
 const row=(symbol,meaning)=>'<div><dt>'+ModelMath.render('\\('+symbol+'\\)')+'</dt><dd>'+meaning+'</dd></div>';
 const weight=commonWeight==null?'本次采用的对象权重。':
   '各对象权重相同，<span class="math-label">wᵢ = '+esc(commonWeight)+'</span>。';
 return '<dl class="local-formula-legend">'+row('V','本次评价的 '+esc(count)+' 个对象。')+
  (weighted?row('w_i',weight):'')+
  row('\\mu_i(a,s)','本人状态为 a、同伴状态为 s 时的总体条件均值。其余安排按原分配规则平均。')+'</dl>';
}
  function shopIllustration(conditions) {
    const intro = [
      '令 \\(A_i\\) 为本店启用指标，',
      '\\(G_i\\) 为合作门店过半启用指标，',
      '\\(Y_i\\) 为评分。所求为'
    ];
    const weight = String.raw`\frac{1}{100}`;
    const sum = String.raw`\sum_{i=0}^{99}`;
    const first = String.raw`E[Y_i\mid A_i=1,G_i=1]`;
    const second = String.raw`-\,E[Y_i\mid A_i=0,G_i=1]`;
    const explanation = String.raw`期望均指原抽签机制下的总体期望。该式要求每家店的 \(P(G_i=1)>0\)，应从上传关系表核验。若某店没有合作店，\(G_i\) 恒为 0，其对应比较不能按所述条件抽签定义，全部 100 家等权目标也随之未定义。`;
    const answer = intro.join('')+' \\(('+weight+')'+sum+'\\) \\(\\{'+first+'\\) \\('+second+'\\}\\)，'+explanation;
    // The two terms share braces even when the column needs two lines.
    // The expandable raw reply retains its original TeX.
    const contrast = displayMath('\\left('+weight+'\\right)'+sum+
      '\\left\\{\\begin{gathered}'+first+'\\\\'+second+'\\end{gathered}\\right\\}');
    const formula = String.raw`\tau=\sum_{i\in V}w_i\left[\mu_i(1,1)-\mu_i(0,1)\right]`;
    const expanded = String.raw`\tau=\frac{1}{100}\sum_{i=0}^{99}\left[\mu_i(1,1)-\mu_i(0,1)\right]`;
    const rules = '<ul><li>100 家门店各自独立抽签，启用概率为 1/2。</li><li>按试点前的合作关系判断是否严格过半，试点期间关系保持不变。</li><li>每家店在两种比较情形下均有正概率被观察到。</li></ul>';
    const model = '<p class="muted">模型的首次回答，保留作对照。</p>' +
      '<p class="model-answer-status">模型认为可点识别</p>' +
      '<div class="model-main-formula shop-contrast"><div class="model-formula-text">' +
      '<span class="math-intro">'+intro.map(part=>'<span>'+ModelMath.render(part)+'</span>').join('')+'</span>' +
      contrast + ModelMath.render(explanation) + '</div></div>' +
      detail('模型理解的问题', text(shopQuestion)) +
      detail('模型列出的条件', rules) +
      detail('模型的解释', text('比较合作门店过半启用时，本店启用和不启用的条件均值。每家门店的差值按相同权重计入总体平均。')) +
      detail('查看模型原答（供对照）', '<pre>' + esc(answer) + '</pre>');
    const adopted=conditions?.length
      ? '<ul>'+conditions.map(item=>'<li><b>'+esc(item.label)+'</b>'+text(item.quote)+'</li>').join('')+'</ul>'
      : rules;
    const verified =
      '<section class="local-target-result"><h4>本次问题</h4>' + text(shopQuestion) + displayMath(formula) +
      localFormulaLegend(100,{weighted:true,commonWeight:'1/100'}) +
      detail('查看展开公式与对象编号', displayMath(expanded) + text('i 对应门店名单中的编号 0 至 99，每家门店的权重均为 1/100。')) +
      '</section>' + detail('本次采用的条件', adopted);
    return {category:'point', title:'可点识别', model, verified,
      summary:'识别公式与本次目标已核验，样本估计是否完成另行显示。',
      source:'示例包含原问题与附件、模型原答和识别结果。本次未调用模型或重新核验。'};
  }

  // These examples have only a historical note, not a machine-readable replay.
  const notes = {
    lit_seed_alternative: '原材料第二次运行时通过核验。未来两份培训名单各占一半，两份名单在历史抽签中都有机会出现。',
    lit_training_adjustment: '确认研究条件后通过核验。按资历调整，分别计算参训和未参训两种情形下的业绩分布。',
    lit_school_clarification: '原问题缺少抽签规则。补充两组各自抽签的办法并确认研究条件后，目标可点识别。',
    customer_support_clarification: '原问题缺少邀请办法和考核记录范围。补充这两项信息并确认研究条件后，目标可点识别。'
  };
  function recordFor(x, runs) {
    const answer = x.clarification_practice?.answer;
    const noted = !runs.length && !!x.verification_note && Object.hasOwn(notes,x.id);
    const certified = runs.length>0 && runs.every(r=>r.result.independent_replay===true);
    const outcomes = runs.map(r=>DirectIDView.conclusion(r.result));
    const same = outcomes.length && outcomes.every(item=>item?.category===outcomes[0]?.category);
    const outcome = same ? outcomes[0] : null;
    const title = noted ? '可点识别' : outcome?.title;
    const category = noted ? 'point' : outcome?.category;
    const summary = noted ? notes[x.id] : category==='partial' ? '在所列研究条件下，可以确定目标的上下界。' :
      category==='nonidentifiable' ? '在当前研究条件下，目标效应无法唯一确定。' :
      category==='point' ? (runs.length>1?'各问已分别核验。':'识别公式与本次目标已核验。')+'样本估计是否完成另行显示。' :
      outcomes.some(Boolean) ? '请分项查看核验记录。' : '示例材料中没有可展示的核验结论。';
    const source = noted ? '依据示例附带的历史运行说明，仅保留结论摘要。' :
      certified ? '已保留原问题、研究材料和核验记录。本次未重新运行。' : '仅展示已保存的示例材料。';
    const model = runs.some(run=>run.result.original_model_answer)
      ? runs.map(({result,title},i)=>`<div data-saved-answer="${i}">
          ${runs.length>1 && title ? '<h4>'+esc(title)+'</h4>' : ''}
          ${DirectIDView.modelOriginalHTML(result.original_model_answer)}
        </div>`).join('')
      : DirectIDView.modelOriginalHTML(null)+'<h4>研究问题</h4>'+text(question(x))+
        (x.scope_note ? detail('研究范围',text(x.scope_note)) : '');
    let verified = '';
    if (noted) {
      verified += '<p class="tag">历史运行说明 · 独立重放通过</p>' + text(summary);
      if (answer) verified += '<h4>历史运行采用的补充说明</h4><p class="example-answer">' + esc(answer) + '</p>';
      const checks=x.literature_comparison?.checks;
      if (checks?.length) verified += '<h4>本次采用的条件</h4><ul>' + checks.map(s=>'<li>'+esc(s)+'</li>').join('') + '</ul>';
    }
    verified += runs.map(({result,title},i) => '<section data-saved-analysis="'+i+'">' +
      (runs.length>1 ? '<h4>'+esc(title)+'</h4>' : title ? '<p class="report-footnote">'+esc(title)+'</p>' : '') +
      resultHTML(result,null,{inComparison:true,showOutcome:!category}) + '</section>').join('');
    return {category,title,summary,source,model,verified,certified};
  }

  function render(x,{showMetadata=true,conditions}={}) {
    const runs = x.saved_runs?.length ? x.saved_runs : x.saved ? [{result:x.saved}] : [];
    const note = x.verification_note ? detail('历史运行说明',text(x.verification_note)) : '';
    if (runs.some(run=>run.result.direct_verification)) {
      return runs.map(({result,title},i)=>`<section data-saved-analysis="${i}">${title?text(title):''}${resultHTML(result,null)}</section>`).join('')+note;
    }
    const illustrated = !runs.length && x.id==='n100' && question(x).includes(shopQuestion);
    const r = illustrated ? shopIllustration(conditions) : recordFor(x,runs);
    const data=x.data_summary||x;
    const info = [data.nodes && data.nodes+' 个节点',Number.isInteger(data.observed)&&data.observed+' 个结果记录',
      data.features && data.features+' 项特征'].filter(Boolean).join(' · ') || x.description;
    const comparison = illustrated ? `<div class="report-match">
      <strong>识别类型一致</strong><span>模型直答与数学库均为可点识别，仅对照识别类型，未判断公式是否等价。</span>
    </div>` : '';
    return `${verdict(r.category,r.title,r.summary,illustrated?'示例演示':r.certified?'证书独立重放通过':'历史说明')}
      ${showMetadata?`<p class="report-metadata">${esc(info)}${x.synthetic===false?'':' · 合成示例'}</p>`:''}
      ${comparison}
      <article class="direct-id-result">
        <div class="direct-id-comparison">
          <section class="direct-id-model" aria-label="模型原答"><h3>LLM 原答</h3>${r.model}</section>
          <section class="direct-id-verified" data-category="${r.category||'other'}" aria-label="数学库核验">
            <h3>数学库核验</h3>${illustrated?'<p class="report-footnote">示例记录显示证书独立重放通过。</p>':''}${r.verified}
          </section>
        </div>
      </article>
      <p class="report-footnote">${esc(r.source)} 结论以所列研究假设成立为前提。</p>${note}`;
  }
  function verdictIcon(category) {
    const paths = {
      point:'M5 12l4 4L19 6',
      partial:'M4 8v8m16-8v8M4 12h16',
      nonidentifiable:'M6 6l12 12M18 6L6 18'
    };
    if (!Object.hasOwn(paths,category)) return '';
    return `<svg class="verdict-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[category]}"/></svg>`;
  }
  function verdict(category,title,summary,badge) {
    if(!category)return '<p class="report-metadata">'+esc(summary)+'</p>';
    return `<div class="report-verdict" data-category="${esc(category)}">
      ${verdictIcon(category)}
      <div><h3>${esc(title)}</h3><p>${esc(summary)}</p></div>
      ${badge?`<span>${esc(badge)}</span>`:''}
    </div>`;
  }
  return {render,verdict,verdictIcon};
})();
