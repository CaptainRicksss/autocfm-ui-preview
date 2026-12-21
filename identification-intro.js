/* Static introduction only. No research state, model calls or solver execution. */
(() => {
  "use strict";

function mountDiagram(root, data) {
  const svg = root.querySelector(".network-chart");
  const heading = root.querySelector("h3");
  const caption = root.querySelector(".caption");
  const back = root.querySelector(".back");
  const position = root.querySelector(".position");
  const readout = root.querySelector(".readout");
  const label = readout.querySelector("strong");
  const content = readout.querySelector("span");
  const NS = "http://www.w3.org/2000/svg";
  let view = "main", selected = null, lastWidth = 0;
  function el(tag, attrs = {}, parent = svg) {
    const item = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([key, value]) => item.setAttribute(key, String(value)));
    parent.appendChild(item);
    return item;
  }
  function word(parent, str, x, y, cls, anchor) {
    const text = el("text", {x, y, class:cls}, parent);
    if (anchor) text.style.textAnchor = anchor;
    text.textContent = str;
    return text;
  }
  function state(save) {
    const active = selected && data.nodes[selected];
    label.textContent = active?.label || "";
    content.textContent = active?.note || "";
    readout.hidden = !active?.note;
    svg.querySelectorAll("a[data-node]").forEach(a => {
      if (a.dataset.node === selected) a.setAttribute("data-selected","yes");
      else a.removeAttribute("data-selected");
    });
  }
  function move(next, key, save) {
    if (!Object.hasOwn(data.views,next)) return;
    view = next;
    selected = key && Object.hasOwn(data.nodes,key) ? key : null;
    draw(); state(save);
  }
  function draw() {
    const width = Math.max(1, Math.round(svg.getBoundingClientRect().width || root.getBoundingClientRect().width));
    lastWidth = width;
    if (!root.getClientRects().length) return;
    const mobile = width < 675;
    const base = mobile ? 320 : 704;
    const x = value => value * width / base;
    const v = data.views[view];
    const layout = mobile ? v.small : v.large;
    let height = layout?.height || 300;
    let scale = Number.parseFloat(getComputedStyle(root).getPropertyValue("--font-size-base")) || 14;
    // Coordinates are physical chart units. Increase vertical space when the host enlarges its type.
    const sy = Math.max(1, scale / 16);
    svg.replaceChildren();
    const t = el("title", {id:root.id+"-st"}); t.textContent=v.title;
    const d = el("desc", {id:root.id+"-sd"}); d.textContent=v.description || v.caption;
    svg.setAttribute("aria-labelledby",t.id+" "+d.id);
    const defs = el("defs");
    for (const [tone,color] of [["normal","var(--wire)"],["cert","var(--viz-series-1)"]]) {
      const marker = el("marker",{id:root.id+"-a-"+tone,viewBox:"0 0 9 10",markerWidth:9,markerHeight:10,refX:7,refY:5,orient:"auto",markerUnits:"userSpaceOnUse"},defs);
      el("path",{d:"M1.2 1.6 7 5 1.2 8.4",fill:"none",stroke:color,"stroke-width":1.5,"stroke-linecap":"round","stroke-linejoin":"round"},marker);
    }
    const wires=el("g",{"aria-hidden":"true"}), tags=el("g",{"aria-hidden":"true"}), nodes=el("g");
    function line(points,tone = "normal", arrow = true) {
      const coords = points.map(([a,b]) => [x(a),b*sy]);
      const path = ["M"+coords[0].join(" ")];
      for (let i=1;i<coords.length-1;i++) {
        const prev=coords[i-1], curr=coords[i], next=coords[i+1];
        const a=Math.hypot(curr[0]-prev[0],curr[1]-prev[1]), b=Math.hypot(next[0]-curr[0],next[1]-curr[1]);
        if (a<1 || b<1) continue;
        const r=Math.min(4,a/2,b/2);
        const before=curr.map((value,j)=>value+(prev[j]-value)*r/a);
        const after=curr.map((value,j)=>value+(next[j]-value)*r/b);
        path.push("L"+before.join(" ")+" Q"+curr.join(" ")+" "+after.join(" "));
      }
      path.push("L"+coords[coords.length-1].join(" "));
      const attrs={d:path.join(" "),class:"wire "+(tone==="cert"?"cert-wire":tone==="loop"?"loop-wire":"")};
      if (arrow) attrs["marker-end"]="url(#"+root.id+"-a-"+(tone==="cert"?"cert":"normal")+")";
      el("path",attrs,wires);
    }
    function tag(str,xx,yy,anchor) { word(tags,str,x(xx),yy*sy,"edge-text text-small",anchor || "middle"); }
    function node(key,box,override) {
      const [xx,yy,ww,hh,alt,altSub]=box;
      const a=override || data.nodes[key];
      const cx=x(xx), cy=yy*sy, w=x(ww), h=hh*sy, l=cx-w/2, top=cy-h/2;
      const action=Boolean(!override && (a.to || a.note));
      const shape = a.shape || "rect";
      const name=alt ?? a.label, sub=altSub ?? a.sub;
      const attrs={class:(a.tone||"")+" "+shape+(action?" cursor-interaction":"" )};
      if (action) Object.assign(attrs, {href:"#"+(a.to ? heading.id : readout.id), "data-node":key, "aria-label":name+(sub ? "，"+sub:"")+(a.to?"，展开":"，查看说明")});
      const g = el(action?"a":"g",attrs,nodes);
      if (shape==="diamond") {
        el("polygon",{class:"node-plate",points:[[cx,top],[l+w,cy],[cx,top+h],[l,cy]].map(p=>p.join(",")).join(" ")},g);
      } else if (shape==="paper") {
        const f=Math.min(11,w/9);
        el("path",{class:"node-plate",d:"M"+(l+4)+" "+top+"H"+(l+w-f)+"l"+f+" "+f+"V"+(top+h-3)+"q0 3 -3 3H"+(l+3)+"q-3 0 -3 -3V"+(top+4)+"q0 -4 4 -4Z"},g);
        el("path",{class:"doc-fold",d:"M"+(l+w-f)+" "+top+"v"+f+"h"+f},g);
      } else {
        el("rect",{class:"node-plate",x:l,y:top,width:w,height:h,rx:shape==="end"?Math.min(h*.38,21):8},g);
      }
      word(g,name,cx,cy+(sub?-9*sy:0),"node-name");
      if(sub) word(g,sub,cx,cy+9.5*sy,"minor text-small");
    }
    if(v.kind==="layout"){
      for(const [pts,tone,arrow] of layout.edges) line(pts,tone,arrow);
      for(const [str,xx,yy,align] of layout.tags || []) tag(str,xx,yy,align);
      for(const [key,box] of Object.entries(layout.boxes)) node(key,box);
    } else if(v.kind==="fan"){
      const names=v.children;
      if(mobile){
        height=90+names.length*60;
        node(null,[160,30,194,48],{label:v.hub,sub:v.hubSub,shape:"end",tone:"cert"});
        const ys=names.map((_,i)=>91+i*60);
        line([[160,55],[160,62],[24,62],[24,ys[ys.length-1]]],"normal",false);
        names.forEach((key,i)=>{line([[24,ys[i]],[44,ys[i]]]);node(key,[171,ys[i],245,46]);});
      } else {
        const split=Math.ceil(names.length/2), left=names.slice(0,split), right=names.slice(split);
        height=split*77+14;
        const middle=height/2;
        for(const [side,keys] of [[-1,left],[1,right]]){
          if(!keys.length) continue;
          const cx=side<0?112:592, bus=side<0?240:464;
          const ys=keys.map((_,i)=>middle+(i-(keys.length-1)/2)*77);
          line([[352+side*85,middle],[bus,middle]],"normal",false);
          if(ys.length>1) line([[bus,ys[0]],[bus,ys[ys.length-1]]],"normal",false);
          keys.forEach((key,i)=>{line([[bus,ys[i]],[cx-side*100,ys[i]]]);node(key,[cx,ys[i],190,54]);});
        }
        node(null,[352,middle,168,56],{label:v.hub,sub:v.hubSub,shape:"end",tone:"cert"});
      }
    } else if(v.kind==="sequence"){
      const keys=v.children;
      const boxes=keys.map((_,i)=> mobile ? [160,34+i*80,220,50] : [(Math.floor(i/2)%2===0 ? i%2 : 1-i%2) ? 521:183,43+Math.floor(i/2)*91,234,54]);
      height=boxes[boxes.length-1][1]+38;
      for(let i=1;i<boxes.length;i++){
        const [a,b,w,h]=boxes[i-1], [c,d,m,n]=boxes[i];
        if (b===d) {const sign=Math.sign(c-a);line([[a+sign*(w/2+3),b],[c-sign*(m/2+6),d]],"cert");}
        else line([[a,b+h/2+3],[c,d-n/2-6]],"cert");
      }
      keys.forEach((key,i)=>node(key,boxes[i]));
    } else if(v.kind==="network"){
      height=mobile?339:286;
      const xs=mobile?[53,160,267]:[111,352,593], spread=mobile?31:48, yy=mobile?76:74, rr=mobile?10:14;
      ["A","B","C"].forEach((chosen,i)=>{
        const xx=xs[i];
        word(nodes,"抽中 "+chosen,x(xx),25*sy,"node-name");
        const agents=["B","A","C"];
        for(let j=0;j<2;j++) line([[xx+(j-1)*spread,yy],[xx+j*spread,yy]],"normal",false);
        agents.forEach((person,j)=>{
          const px=x(xx+(j-1)*spread), selected=person===chosen;
          el("circle",{cx:px,cy:yy*sy,r:rr,fill:selected?"var(--viz-series-1)":"var(--background)",stroke:selected?"var(--viz-series-1)":"var(--wire)","stroke-width":1.35},nodes);
          word(nodes,person,px,(yy+26)*sy,"text-small");
        });
        word(nodes,i===0?"本人中签":"本人未中签",x(xx),(yy+50)*sy,"text-small");
      });
      const join=mobile?152:151, pos=mobile?162:443;
      line([[xs[1],yy+65],[xs[1],join],[xs[2],join],[xs[2],yy+65]],"normal",false);
      if(mobile) line([[pos,join],[pos,173]],"cert");
      else line([[pos,join],[pos,170],[184,170],[184,191]],"cert");
      if(mobile) {
        node("positive",[160,204,266,48]); node("zero",[160,297,266,48]); tag("没有任何一张名单满足另一端",160,253);
      } else {
        node("positive",[184,225,298,54]); node("zero",[525,225,298,54]); tag("没有名单满足这一端",525,188);
      }
    }
    svg.setAttribute("viewBox","0 0 "+width+" "+height*sy);
    svg.style.height=height*sy+"px";
    heading.textContent=v.title; caption.textContent=v.caption;
    back.hidden=!v.parent; position.hidden=true;
    if(v.parent) back.textContent=v.parent==="main" ? "← 返回总图" : "← 返回"+(data.views[v.parent].navigationLabel || data.views[v.parent].hub || "上层图");
    state(false);
  }
  svg.addEventListener("click", e=>{
    const a=e.target.closest("a[data-node]");
    if(!a) return;
    e.preventDefault();
    const key=a.dataset.node, n=data.nodes[key];
    if(n.to) {move(n.to,null,true);back.focus({preventScroll:true});}
    else {
      selected=key;state(true);
      if(readout.getBoundingClientRect().bottom>window.innerHeight && typeof readout.scrollIntoView==="function") readout.scrollIntoView({block:"nearest"});
    }
  });
  function goBack(){
    const parent=data.views[view].parent;
    if(!parent)return;
    const old=view;move(parent,null,true);
    const match=Array.from(svg.querySelectorAll("a[data-node]")).find(a=>data.nodes[a.dataset.node].to===old);
    match?.focus({preventScroll:true});
  }
  back.addEventListener("click",goBack);
  draw();
  new ResizeObserver(()=>{if(Math.round(svg.getBoundingClientRect().width)!==lastWidth)draw();}).observe(svg);
}

  const dialog = document.getElementById('identification-intro');
  const opener = document.getElementById('open-identification-intro');
  if (!dialog || !opener) return;
  const tabs = [...dialog.querySelectorAll('[role="tab"]')];
  const loaded = new Map();
  let returnFocus, previousOverflow;

  function diagramMarkup(id) {
    return `<section class="id-flow-chart" id="${id}" aria-labelledby="${id}-h">
      <div class="navrow"><button type="button" class="back" hidden>← 返回上层图</button><span class="position" hidden></span></div>
      <h3 id="${id}-h"></h3><p class="caption"></p>
      <figure><svg class="network-chart" role="group" xmlns="http://www.w3.org/2000/svg"></svg></figure>
      <p class="readout" id="${id}-note" aria-live="polite" hidden><strong></strong><span></span></p>
    </section>`;
  }

  async function loadPanel(panel) {
    if (loaded.has(panel.id)) return loaded.get(panel.id);
    const pending = (async () => {
      panel.setAttribute('aria-busy', 'true');
      panel.textContent = '正在载入流程图…';
      try {
        const response = await fetch(`assets/identification/flow-${panel.dataset.diagram}.json`);
        if (!response.ok) throw new Error('Diagram unavailable');
        const data = await response.json();
        panel.innerHTML = diagramMarkup(`${panel.id}-chart`);
        mountDiagram(panel.firstElementChild, data);
      } catch {
        loaded.delete(panel.id);
        panel.textContent = '流程图暂时无法载入。';
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'id-flow-retry';
        retry.textContent = '重新载入';
        retry.addEventListener('click', () => loadPanel(panel));
        panel.append(retry);
      } finally {
        panel.removeAttribute('aria-busy');
      }
    })();
    loaded.set(panel.id, pending);
    return pending;
  }

  function selectTab(tab, focus = false) {
    tabs.forEach(item => {
      const selected = item === tab;
      item.setAttribute('aria-selected', String(selected));
      item.tabIndex = selected ? 0 : -1;
      document.getElementById(item.getAttribute('aria-controls')).hidden = !selected;
    });
    if (focus) tab.focus();
    loadPanel(document.getElementById(tab.getAttribute('aria-controls')));
  }

  opener.addEventListener('click', () => {
    if (dialog.open) return;
    returnFocus = document.activeElement;
    previousOverflow = document.documentElement.style.overflow;
    dialog.showModal();
    document.documentElement.style.overflow = 'hidden';
    selectTab(tabs.find(tab => tab.getAttribute('aria-selected') === 'true') || tabs[0]);
  });
  dialog.querySelector('[data-id-intro-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    document.documentElement.style.overflow = previousOverflow;
    returnFocus?.focus({preventScroll: true});
  });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', event => {
      const next = {ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1}[event.key];
      if (next === undefined) return;
      event.preventDefault();
      selectTab(tabs[next], true);
    });
  });
})();
