/* Read-only views of the completed benchmark and historical paper results. */
(() => {
  'use strict';
  const BASE = 'assets/synthetic-paper/';
  const COHORT = 'assets/synthetic-benchmark/';
  const EFFECTS = [['direct','直接效应'],['spillover','溢出效应'],['total','局部总效应']];
  const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const asset = file => BASE + file;
  let pending;

  function validate(data) {
    if (data?.version !== 'ipfn-synthetic-paper-1' || data.scope !== 'archived_paper_results' ||
        data.design?.nodes !== 200 || data.design?.mechanisms !== 56 || data.design?.repeats !== 12 ||
        data.design?.observed_outcomes !== 100) throw new Error('Invalid paper source');
    if (data.original_tables?.length !== 13 || data.original_tables.some((table,index) =>
      table.rows?.length !== [16,3,7,4,11,15,10,15,11,15,10,14,4][index] || table.columns !== [10,5,7,5,10,10,10,10,10,10,6,6,5][index] ||
      !table.caption_html || table.rows.some(row=>row.cells.reduce((n,c)=>n+c.colspan,0)!==table.columns))) {
      throw new Error('Incomplete original paper tables');
    }
    if (data.original_tables.some(table => !table.render ||
        table.render.id !== table.id ||
        table.render.svg !== 'tables/' + table.id + '.svg' ||
        table.render.pdf !== 'tables/' + table.id + '.pdf' ||
        !(table.render.width > 0 && table.render.height > 0))) {
      throw new Error('Missing original table artwork');
    }
    const figureIDs=['network-accuracy','network-runtime','no-interference-accuracy'];
    if(data.figures?.length!==3 || !figureIDs.every(id=>data.figures.some(f=>f.id===id)) ||
       data.figures.some(f=>!/^(figures\/[a-z-]+)\.svg$/.test(f.svg)||!/^(figures\/[a-z-]+)\.pdf$/.test(f.pdf)) ||
       data.original_tables.some(t=>/ood|legacy/i.test(t.id+' '+t.source_file)))throw new Error('Invalid exhibit inventory');
    for(const level of ['ITE','ATE']) {
      if(!data.original_tables[0].render.panels?.[level])throw new Error('Missing table panel');
      for(const figure of data.figures.filter(f=>f.id!=='network-runtime')) {
        if(figure.panels?.[level]?.svg!=='figures/'+figure.id+'-'+level.toLowerCase()+'.svg')throw new Error('Missing figure panel');
      }
    }
    if(data.figures.find(f=>f.id==='network-runtime').panels?.plot?.svg!=='figures/network-runtime-plot.svg')throw new Error('Missing timing plot');
    if(data.runtime_complete?.length!==52 || new Set(data.runtime_complete.map(r=>r.method)).size!==52 ||
       data.runtime_complete.some(row=>row.values?.length!==3 || ![20,50,100].every(m=>row.values.filter(v=>v.m===m).length===1) ||
         row.values.some(v=>![v.q25_ms,v.median_ms,v.q75_ms].every(Number.isFinite)||!(0<v.q25_ms&&v.q25_ms<=v.median_ms&&v.median_ms<=v.q75_ms))))throw new Error('Incomplete timing table');
    for (const [level, size] of [['ITE',5],['ATE',7]]) {
      if (data.panels?.[level]?.length !== size) throw new Error('Incomplete paper table');
      for (const row of data.panels[level]) {
        if (!/^#[0-9a-f]{6}$/i.test(row.color)) throw new Error('Invalid color');
        for (const [effect] of EFFECTS) {
          const v = row.effects?.[effect];
          if (v === null && row.id === 'causalpfn' && effect !== 'direct') continue;
          if (!v || !['bias','variance','rmse'].every(k => Number.isFinite(v[k]) && v[k] >= 0) ||
              ![55,56].includes(v.mechanisms) || v.repeats !== 12) throw new Error('Missing paper score');
        }
      }
    }
    if (data.runtime?.length !== 10) throw new Error('Incomplete timing records');
    for (const row of data.runtime) {
      if (!/^#[0-9a-f]{6}$/i.test(row.color) || row.values?.length !== 3 ||
          ![20,50,100].every(m => row.values.filter(v => v.m === m).length === 1)) throw new Error('Invalid timing inputs');
      for (const v of row.values) {
        if (![v.q25_ms,v.median_ms,v.q75_ms].every(Number.isFinite) ||
            !(0 < v.q25_ms && v.q25_ms <= v.median_ms && v.median_ms <= v.q75_ms)) throw new Error('Invalid timing interval');
      }
    }
    return data;
  }

  function originalTables(data, base = BASE) {
    return data.original_tables.map(table => {
      const headers=table.rows.filter(row=>row.header), body=table.rows.filter(row=>!row.header);
      const metricNote=headers.some(row=>row.cells.some(cell=>cell.html.includes('Bias')))
        ? '|Bias|：绝对偏差 · Variance：重复模拟得到的经验方差 · RMSE：均方根误差'
        : '';
      const renderRow=row=>`<tr${row.section?' class="sp-paper-section"':''}>${row.cells.map((cell,index)=>{
        const tag=row.header||row.section||index===0?'th':'td';
        const scope=row.header?(cell.colspan>1?'colgroup':'col'):index===0&&!row.section?'row':null;
        // The visible SVG carries the heatmap. Its screen-reader table only needs the cell semantics.
        return `<${tag}${scope?` scope="${scope}"`:''}${cell.colspan>1?` colspan="${cell.colspan}"`:''}>${cell.html}</${tag}>`;
      }).join('')}</tr>`;
      const rankingNote=table.rows.some(row=>row.cells.some(cell=>cell.color==='blue'))
        ? '<p class="sp-metric-key"><span class="sp-rank-swatch" aria-hidden="true"></span>蓝色越深，数值越小。<strong class="sp-best-key">黑色粗体</strong>表示同列最小值（含并列）。</p><p class="sp-metric-key">方差越小，重复估计的波动越小。判断估计是否准确，请看 RMSE。</p>' : '';
      const structuralNote=table.rows.some(row=>row.cells.some(cell=>cell.color==='red'))
        ? '<p class="sp-metric-key sp-structural-note"><span class="sp-structural-swatch" aria-hidden="true"></span>红色标记：OLS 假定无干扰，将溢出效应固定为 0，因此该项方差为 0；这不代表估计更准确。</p>' : '';
      return `<section class="sp-original-table" id="${escape(table.id)}">
        <div class="sp-table-viewport" tabindex="0" role="region" aria-label="合成实验结果表">
          <img class="sp-native-table" src="${base+table.render.svg}" width="${table.render.width}" height="${table.render.height}" alt="" loading="lazy">
        </div>
        ${metricNote?`<p class="sp-metric-key">${metricNote}</p>`:''}${rankingNote}${structuralNote}
        <div class="sp-accessible-table"><table class="sp-paper-table">
        <caption>${table.caption_html}</caption><thead>${headers.map(renderRow).join('')}</thead><tbody>${body.map(renderRow).join('')}</tbody></table>${table.notes_html?`<p>${table.notes_html}</p>`:''}</div>
        </section>`;
    }).join('');
  }

  function originalFigures(data) {
    return data.figures.map(figure=>`<section class="sp-original-figure" id="${escape(figure.id)}">
      <figure><img src="${asset(figure.svg)}" alt="${escape(figure.title)}" loading="lazy"><figcaption>${figure.caption_html}</figcaption></figure>
      <div class="sp-links"><a href="${asset(figure.pdf)}" target="_blank" rel="noopener">查看原图 PDF</a><a href="${asset(figure.svg)}" download>下载原图 SVG</a></div></section>`).join('');
  }

  function effectTables(data, level) {
    const main=data.original_tables[0];
    let selected=false;
    const rows=main.rows.filter(row=>{
      if(row.header)return true;
      if(row.section)selected=row.cells.some(cell=>cell.html.includes('('+level+')'));
      return selected;
    });
    const panel={...main,id:main.id+'-'+level.toLowerCase(),rows,notes_html:'',render:main.render.panels[level]};
    return [panel];
  }

  function contents(data) {
    const runtime=data.figures.find(f=>f.id==='network-runtime');
    const sections=['ITE','ATE'].map((level,index)=>{
      const tables=effectTables(data,level);
      const primary=originalTables({original_tables:tables.slice(0,1)});
      return `<section id="synthetic-${level.toLowerCase()}" class="effect-baseline-panel">
        <h4>${index?'B. 平均效应（ATE）':'A. 个体效应（ITE）'}</h4>
        ${primary}</section>`;
    }).join('');
    return `<article class="result-card progressive-estimation sp-results">${sections}
      <section class="effect-baseline-panel"><h4>预热后计算耗时</h4>
        <div class="sp-original-figure" id="network-runtime"><figure>
          <img src="${asset(runtime.panels.plot.svg)}" alt="各方法预热后计算耗时" loading="lazy">
        </figure></div></section></article>`;
  }

  function validateCohort(data) {
    const p = data?.protocol;
    if (data?.version !== 'ipfn-synthetic-1000-v1' || p?.contexts !== 1000 || p.nodes !== 200 ||
        p.observed !== 100 || !Number.isSafeInteger(p.seed) || p.seed < 0 || p.families !== 7 ||
        !Array.isArray(p.methods) || p.methods.length !== 10 || new Set(p.methods).size !== 10 ||
        !p.methods.every(m => typeof data.labels?.[m] === 'string')) throw new Error('Invalid benchmark design');
    if (p.spillover_scale !== undefined && (!Number.isFinite(p.spillover_scale) || p.spillover_scale < 0)) {
      throw new Error('Invalid neighbor-treatment strength');
    }
    const effects = new Set(EFFECTS.map(([key]) => key));
    function checkRow(row) {
      return row && p.methods.includes(row.method) && effects.has(row.effect) &&
        Number.isInteger(row.n) && row.n > 0 && row.n <= p.contexts && Number.isFinite(row.rmse) && row.rmse >= 0;
    }
    for (const level of ['ITE', 'ATE']) {
      const rows = data.tables?.[level];
      if (!Array.isArray(rows) || !rows.length || new Set(rows.map(r=>r.method+'-'+r.effect)).size!==rows.length ||
          !rows.every(r => checkRow(r) && [r.bias,r.variance].every(v=>Number.isFinite(v)&&v>=0)) ||
          !EFFECTS.every(([key]) => rows.some(r => r.method==='j' && r.effect===key && r.n===p.contexts))) {
        throw new Error('Incomplete benchmark table');
      }
    }
    const tableMethods = {
      ITE: ['iPFN','Kernel prior','Calibrated kernel','HINet','HyperSCI*','Stabilized TNet'],
      ATE: ['iPFN','F-z2','Lin-z2','CausalPFN (S0)','Non-interference OLS','Kernel prior','Calibrated kernel']
    };
    for (const [level, methods] of Object.entries(tableMethods)) {
      const panel=data.display_tables?.[level];
      if (panel?.columns!==10 || panel.render?.svg!==level.toLowerCase()+'-table.svg' ||
          !Array.isArray(panel.rows) || panel.rows.length!==methods.length+3 ||
          !(panel.render.width>0 && panel.render.height>0)) throw new Error('Incomplete paper-style table');
      const displayed=panel.rows.filter(row=>!row.header&&!row.section).map(row=>row.cells?.[0]?.html);
      if (displayed.length!==methods.length || displayed.some((method,index)=>method!==methods[index])) {
        throw new Error('Benchmark methods differ from the Estimation comparison');
      }
    }
    // The archived seven-method plot mirrored the ATE table. The current
    // figure also includes the three per-network fits from the ITE table.
    const plotted = data.pareto_methods ?? ['j','f-z2','lin-z2','causalpfn','non-interference','kernel-old','kernel-new'];
    if (!Array.isArray(plotted) || !plotted.includes('j') || new Set(plotted).size !== plotted.length ||
        !plotted.every(method => p.methods.includes(method))) throw new Error('Invalid timing methods');
    const namedMethods = new Set(plotted);
    const expected = data.tables.ATE.filter(row => namedMethods.has(row.method));
    const timingCount = p.timing === 'per-worker-warmup' ? data.post_warmup_indices?.length : 904;
    if (!Number.isInteger(timingCount) || timingCount <= 0 || timingCount >= p.contexts) {
      throw new Error('Invalid post-warmup sample count');
    }
    if (!Array.isArray(data.pareto) || data.pareto.length !== expected.length ||
        !expected.every(cell => data.pareto.some(row =>
          checkRow(row) && row.method === cell.method && row.effect === cell.effect &&
          row.n === cell.n && row.rmse === cell.rmse && row.timing_n === timingCount &&
          Number.isFinite(row.ms) && row.ms > 0))) {
      throw new Error('Incomplete post-warmup timing or ATE coordinates');
    }
    return data;
  }

  function metricGuide() {
    const math = typeof module !== 'undefined' && module.exports ? require('./model-math.js') : window.ModelMath;
    const formula = tex => math ? math.render('\\[' + tex + '\\]') : escape(tex);
    return `<details class="sp-metric-guide">
      <summary>评价指标与计算公式</summary>
      <p>以 ATE 为例。每组实验固定网络和效应真值，重复随机分配处理并生成观测结果。共 G 组，第 g 组有 R<sub>g</sub> 次有效重复。</p>
      <p>第 g 组第 r 次的误差等于估计值减去真值。对组内误差取平均，得到该组的偏差。</p>
      ${formula(String.raw`e_{gr}=\hat\tau_{gr}-\tau_g,\qquad \bar e_g=\frac{1}{R_g}\sum_{r=1}^{R_g}e_{gr}`)}
      <dl>
        <dt>绝对偏差（|Bias|）</dt>
        <dd>衡量系统性偏差。先对每组的平均误差取绝对值，再对各组等权平均。
          ${formula(String.raw`|\mathrm{Bias}|=\frac{1}{G}\sum_{g=1}^{G}\left|\bar e_g\right|`)}
        </dd>
        <dt>经验方差（Variance）</dt>
        <dd>衡量估计结果在重复实验中的波动。先计算每组的样本方差，再对各组等权平均。
          ${formula(String.raw`\mathrm{Variance}=\frac{1}{G}\sum_{g=1}^{G}\frac{\sum_{r=1}^{R_g}(e_{gr}-\bar e_g)^2}{R_g-1}`)}
        </dd>
        <dt>均方根误差（RMSE）</dt>
        <dd>衡量估计值与真值的整体差距。汇总所有有效重复的平方误差，取平均后开方。
          ${formula(String.raw`\mathrm{RMSE}=\sqrt{\frac{\sum_{g=1}^{G}\sum_{r=1}^{R_g}e_{gr}^2}{\sum_{g=1}^{G}R_g}}`)}
        </dd>
      </dl>
      <p><strong>ITE 如何计算？</strong> 每个节点的估计值都与该节点的真值比较。绝对偏差和方差先逐节点计算，再对节点和组取平均。RMSE 汇总所有节点和有效重复的平方误差，取平均后开方。</p>
    </details>`;
  }

  // Match the markers in ate-pareto.svg. Only neural models have comparable counts.
  const cross = 'M-2 -7H2V-2H7V2H2V7H-2V2H-7V-2H-2Z';
  const modelView = {width:502, angle:52};
  const modelStyles = {
    j: ['#2463b4', 'M0 -9L9 0L0 9L-9 0Z'],
    causalpfn: ['#8054a1', cross],
    hinet: ['#b3384a', cross],
    hypersci: ['#a33f82', 'M0 -9L2 -3L9 -3L3 1L5 8L0 4L-5 8L-3 1L-9 -3L-2 -3Z'],
    tnet: ['#53509b', 'M0 -8L8 -2L5 7L-5 7L-8 -2Z']
  };

  function modelPlot(data, width, angle) {
    const points = data.pareto.filter(p => p.effect === 'direct' && Object.hasOwn(modelStyles,p.method));
    const counts = data.parameter_counts;
    if (points.length !== 5 || !points.every(p => Number.isSafeInteger(counts?.[p.method]) && counts[p.method]>0)) return '';
    const narrow = width<500, left = narrow ? 38 : 52;
    const span = width-left-(narrow ? 44 : 64);
    const depth = Math.max(175,Math.min(234,span*.39));
    const height = Math.max(170,Math.min(244,span*.36));
    const base = height+depth+28;
    // Oblique projection. The two horizontal axes share a corner and rotate together.
    const tan = Math.tan(angle*Math.PI/180);
    const dx = span/(1+.8*tan), dy = depth/(1+tan/.8);
    const project = (x,y,z) => [left+x*dx+y*(span-dx),base-(1-x)*(depth-dy)-y*dy-z*height];
    const line = ([x,y],[u,v],color='#dfe5ec',opacity=1) =>
      `<line x1="${x}" y1="${y}" x2="${u}" y2="${v}" stroke="${color}" opacity="${opacity}"/>`;
    const text = (x,y,value,anchor='middle',role='tick') =>
      `<text x="${x}" y="${y}" text-anchor="${anchor}" class="sp-${role}">${escape(value)}</text>`;
    const floor = [project(0,0,0),project(1,0,0),project(1,1,0),project(0,1,0)];
    let grid = `<polygon points="${floor.join(' ')}" fill="#f6f9fc"/>`;
    let labels = text(3,16,'直接 ATE 的 RMSE','start','axis');
    const times = ['1 ms','10 ms','100 ms','1 s','10 s','100 s'];
    const sizes = ['1千','1万','10万','100万','1000万','1亿'];
    for (let i=0;i<=5;i++) {
      const t=i/5, a=project(t,0,0), b=project(1,t,0);
      grid+=line(a,project(t,1,0))+line(project(0,t,0),b);
      grid+=line(project(t,1,0),project(t,1,1))+line(project(0,t,0),project(0,t,1));
      if (!narrow || [0,2,5].includes(i)) {
        labels+=text(a[0]-5,a[1]+18,times[i]);
        labels+=text(b[0]+9,b[1]+(i===5?4:10),sizes[i],'start');
      }
    }
    for(let i=0;i<=4;i++){
      const t=i/4, p=project(0,0,t), q=project(0,1,t);
      grid+=line(p,q)+line(q,project(1,1,t));
      labels+=text(p[0]-7,p[1]+4,(.2+.2*t).toFixed(2),'end');
    }
    const ink='#738399';
    grid+=line(floor[0],floor[1],ink)+line(floor[1],floor[2],ink)+line(floor[0],project(0,0,1),ink);
    labels+=text(left-15,base+45,narrow?'耗时中位数（对数）':'预热后耗时中位数（对数刻度）','start','axis');
    labels+=text(width-4,base+45,narrow?'参数量（对数）':'参数量（对数刻度）','end','axis');
    let guides='', marks='';
    for(const {method,ms,rmse} of points){
      const count=counts[method], name=data.labels[method];
      const [color,shape]=modelStyles[method];
      const t=Math.log10(ms)/5, s=Math.log10(count/1000)/5;
      const [x,y]=project(t,s,(rmse-.2)/.2), foot=project(t,s,0);
      guides+=line([x,y],foot,color,.55)+`<ellipse cx="${foot[0]}" cy="${foot[1]}" rx="4" ry="2" fill="${color}" opacity=".55"/>`;
      const side=method==='causalpfn'||method==='hinet' ? -1 : 1;
      const detail=`${name} · ${ms.toLocaleString('en-US',{maximumFractionDigits:2})} ms · ${count.toLocaleString('en-US')} 个参数 · RMSE ${rmse.toFixed(4)}`;
      const tight=method==='tnet' && width-x<(narrow?101:119);
      const nameLabel=tight ? text(width-4,y-14,name,'end','name') :
        text(x+side*12,y+(method==='causalpfn'?-6:4),name,side<0?'end':'start','name');
      marks+=`<g class="sp-model-dot" data-model="${method}" role="img" tabindex="0" aria-label="${escape(detail)}">
        <circle cx="${x}" cy="${y}" r="11" fill="transparent"/>
        <path d="${shape}" transform="translate(${x} ${y}) rotate(${method==='hinet'?45:0})" fill="${color}"/>
        ${nameLabel}</g>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${base+58}" role="group" aria-label="五种模型的直接 ATE 均方根误差、耗时中位数和参数量">${grid}${guides}${labels}${marks}</svg>`;
  }

  function modelFigure(data) {
    const plot=modelPlot(data,modelView.width,modelView.angle);
    return plot ? `<figure class="sp-effect-figure sp-model-figure" id="model-comparison" aria-labelledby="sp-model-title">
      <div class="sp-model-heading"><h5 id="sp-model-title" class="sp-figure-title">直接 ATE 的精度、耗时与参数量</h5>
      <label>旋转视角<input type="range" min="23" max="56" value="${modelView.angle}" step="1"></label></div>
      <div class="sp-model-plot">${plot}</div>
      <output aria-live="polite"></output>
      <figcaption>点到底面的竖线越短，直接 ATE 的 RMSE 越小，估计越准确。<br>
        对照底面网格看落点，耗时越短表示计算越快，参数量越少表示模型越小。</figcaption>
    </figure>` : '';
  }

  function bindModelPlot(figure,data){
    if(!figure)return;
    const slider=figure.querySelector('input'), plot=figure.querySelector('.sp-model-plot');
    const details=figure.querySelector('output');
    const draw=()=>{
      if(!plot.clientWidth)return;
      details.textContent='';
      const width=Math.max(280,Math.min(modelView.width,plot.clientWidth));
      plot.innerHTML=modelPlot(data,width,Number(slider.value));
    };
    slider.oninput=draw;
    let drag;
    plot.onpointerdown=e=>{
      drag={x:e.clientX,start:Number(slider.value)};
      if(e.target.closest('[data-model]'))inspect(e);
      else plot.setPointerCapture(e.pointerId);
    };
    plot.onpointermove=e=>{
      if(!drag || Math.abs(e.clientX-drag.x)<3)return;
      if(!plot.hasPointerCapture(e.pointerId))plot.setPointerCapture(e.pointerId);
      slider.value=drag.start+(e.clientX-drag.x)*60/plot.clientWidth;
      draw();
    };
    plot.onpointerup=plot.onpointercancel=plot.onlostpointercapture=()=>{drag=null;};
    const inspect=e=>{details.textContent=e.target.closest('[data-model]')?.getAttribute('aria-label')||'';};
    plot.onpointerover=inspect;
    plot.addEventListener('focusin',inspect);
    plot.onpointerleave=e=>{
      if(!plot.hasPointerCapture(e.pointerId))drag=null;
      if(e.pointerType!=='touch')details.textContent='';
    };
    plot.addEventListener('focusout',()=>{details.textContent='';});
    draw();
    if(typeof ResizeObserver!=='undefined')new ResizeObserver(draw).observe(plot);
  }

  function cohortContents(data) {
    const levels = [['ITE', '个体效应'], ['ATE', '平均效应']];
    const strength = data.protocol.spillover_scale;
    const setting = data.protocol.cohort_label === '高低干扰 70/30' ?
      '1,000 份合成数据，按邻居处理比例对溢出效应的贡献绝对值分组。高干扰占 70%，低干扰占 30%。' :
      data.protocol.cohort_label === '原分布强干扰子集' ?
      '1,000 份强干扰合成数据，按邻居处理比例对溢出效应的贡献绝对值筛选。' :
      strength === 0 ? '合成设定中无邻居干扰。' :
      strength !== undefined && strength !== 1 ? '合成数据的邻居处理项使用原强度的 ' + strength + ' 倍。' : '';
    const pareto = `<figure class="sp-effect-figure" id="network-runtime" aria-labelledby="synthetic-ate-runtime-title">
          <h5 class="sp-figure-title" id="synthetic-ate-runtime-title">ATE 的精度和耗时</h5>
          <div class="sp-table-viewport" tabindex="0" role="region" aria-labelledby="synthetic-ate-runtime-title">
            <img src="${COHORT}ate-pareto.svg" alt="各方法的直接、溢出和局部总效应 ATE RMSE 与预热后耗时中位数。横轴为毫秒，对数刻度。">
          </div>
          <figcaption>横轴为预热后的耗时中位数（毫秒），纵轴为 ATE 的均方根误差（RMSE）。CausalPFN (S0) 仅估计直接效应。</figcaption>
        </figure>`;
    const sections = levels.map(([level, title], index) =>
      `<section id="synthetic-${level.toLowerCase()}" class="effect-baseline-panel">
        <h4>${index ? 'B' : 'A'}. ${title}（${level}）</h4>
        ${originalTables({original_tables: [data.display_tables[level]]}, COHORT)}
        <p class="sp-metric-key">Kernel prior 与 Calibrated kernel 相关文献 · <a href="https://arxiv.org/abs/2402.12710" target="_blank" rel="noopener noreferrer">Zhu et al. (2024)</a></p>
        ${level === 'ATE' ? pareto+modelFigure(data) : ''}
      </section>`).join('');
    return `<article class="result-card progressive-estimation sp-results">${setting ? '<p class="sp-reading-note">' + setting + '</p>' : ''}${metricGuide()}${sections}</article>`;
  }

  function layout(data) {
    if (data?.version==='ipfn-synthetic-1000-v1') return '<div data-paper-content></div>';
    return `<div class="sp-intro"><p>这里展示 iPFN 论文中已完成的合成实验结果。模拟数据的效应真值已知，可用于比较各方法的估计误差与计算耗时。</p></div><div data-paper-content></div>`;
  }

  async function mount(root) {
    if (root.dataset.paperReady === 'true' || root.dataset.paperLoading === 'true') return;
    root.dataset.paperLoading = 'true';
    root.innerHTML = '<p class="sp-loading" role="status">正在读取合成实验结果…</p>';
    try {
      pending ||= fetch(new URL(COHORT+'results.json', document.baseURI)).then(response => {
        if (!response.ok) throw new Error('Paper results unavailable');
        return response.json();
      }).then(validateCohort).catch(error => {pending = null; throw error;});
      const data = await pending;
      root.innerHTML = layout(data);
      const content = root.querySelector('[data-paper-content]');
      content.innerHTML=cohortContents(data);
      const figure = content.querySelector?.('#model-comparison');
      bindModelPlot(figure,data);
      if (figure && window.location.hash === '#model-comparison') figure.scrollIntoView({block:'center'});
      root.dataset.paperReady='true';
    } catch (_) {
      root.innerHTML='<p class="sp-loading" role="status">合成实验结果暂时未能载入。</p><button class="secondary" type="button" data-paper-retry>重新载入</button>';
      root.querySelector('[data-paper-retry]').onclick = () => mount(root);
    } finally {root.dataset.paperLoading='false';}
  }
  const api={mount,validate,validateCohort,cohortContents,originalTables,originalFigures,effectTables,layout,contents};
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  else window.SyntheticPaper=api;
})();
