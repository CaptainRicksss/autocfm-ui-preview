/* Homepage only. A gently orbiting network with four directed causal paths. */
(() => {
  'use strict';
  const graph = document.getElementById('causal-graph');
  const home = document.getElementById('site-home');
  if (!graph || !home) return;
  const hero = graph.closest('.home-hero');
  const copy = hero.querySelector('.hero-copy');
  const canvas = hero.querySelector('.home-network');
  const ctx = canvas.getContext('2d');
  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = motionQuery.matches;
  const controls = [...graph.querySelectorAll('[data-effect]')];

  // x, y, depth toward the viewer, radius. Keep the four causal variables
  // separate from the decorative field and its proximity-based links.
  const X = 0, T = 1, SELF = 2, PEER = 3;
  const nodes = [
    [299,126,37,17], [354,272,115,29], [561,159,79,23], [569,346,82,19]
  ];
  const ink = '#8594ac', blue = '#438cff', indigo = '#796fee', teal = '#23b3a3';
  // The inner branches continue the tangents of the causal paths. Their
  // last two values give the anchor and bend, not another causal edge.
  const satellites = [
    [77,192,-29,3.1,blue], [176,140,54,4.4,ink,X,.05], [204,296,83,5,indigo,T,.08],
    [147,344,35,2.7,ink], [173,38,-91,2.3,ink], [288,378,65,3.6,blue,T,.22],
    [84,70,35,2.3,ink], [65,343,60,2.8,ink], [157,191,-74,2.2,teal], [-44,178,-63,2,ink],
    [425,390,-28,3,ink], [295,39,47,3,ink,X,-.055], [497,444,70,2,ink],
    [630,82,55,3.6,indigo,SELF,.04], [675,272,87,4.1,teal,PEER,-.12],
    [713,176,62,4.8,blue,SELF,-.13], [793,299,34,3.1,ink], [690,398,72,4,ink,PEER,.16],
    [818,192,43,2.3,ink], [842,410,-68,2.3,ink], [952,311,12,2.5,blue],
    [729,14,-48,2,ink], [526,68,38,2.1,ink], [921,182,60,2.4,blue], [210,4,51,2,ink]
  ];
  // The sign of v selects the space above or below the desktop headline.
  const margins = [
    [.02,.7,2.2,ink], [.13,.35,3.4,blue], [.25,.49,2.6,ink],
    [.78,.36,2.5,teal], [.98,.51,3,ink],
    [.05,-.52,2.5,ink], [.2,-.3,3.3,indigo],
    [.62,-.4,2.5,ink], [.76,-.27,3.6,blue], [.89,-.6,2.3,ink]
  ];
  const period = 8, traceDuration = 1.25;
  const routes = [
    {from:X, to:T, bend:-.105, effect:'common', start:.42, duration:1.65, color:'#939de7'},
    {from:X, to:SELF, bend:-.145, effect:'common', start:.81, duration:2.05, color:'#939de7'},
    {from:T, to:SELF, bend:.115, effect:'direct', start:2.22, duration:2.15, color:'#557df0'},
    {from:T, to:PEER, bend:.155, effect:'spill', start:3.42, duration:2.05, color:'#30b6b6'}
  ].map(route => ({...route, focus:0, trace:0}));
  const layout = [...nodes,...satellites];
  const projected = layout.map(() => ({}));
  const field = satellites.map(([,,,radius,color,link,bend],i) => ({
    radius, color, link, bend, node:projected[nodes.length+i]
  }));
  for (const [u,v,radius,color] of margins) field.push({u,v,radius,color});
  const pointer = { x:0, y:0, targetX:0, targetY:0, strength:0, active:false };
  let pulse = null, copyBox, area, originX, originY;
  const clamp = v => Math.max(0, Math.min(1, v));
  const ease = v => { const t = clamp(v); return t * t * (3 - 2 * t); };
  const focusStep = (value,active,step) => clamp(value + (active ? step/.25 : -step/.46));

  // Render the satin finish once per material, entirely inside the silhouette.
  function sphere(colors) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 144;
    const pen = tile.getContext('2d');
    const fill = pen.createRadialGradient(46, 36, 0, 64, 59, 86);
    const stops = [0, .38, .72, .89, 1];
    colors.forEach((color,i) => fill.addColorStop(stops[i], color));
    pen.fillStyle = fill;
    pen.beginPath();
    pen.arc(72, 72, 71, 0, Math.PI * 2);
    pen.fill();
    return tile;
  }
  const pearl = sphere(['#ffffff','#f4f7ff','#c9d6ed','#a4b8d8','#bccfea']);
  const finishes = [
    sphere(['#e2ebff','#b2c1fb','#8695e8','#707ed3','#92a2ea']),
    sphere(['#c9d5ff','#959bff','#625df1','#4e47ce','#6e66e7']),
    sphere(['#d8efff','#96c7ff','#538ff4','#3974d7','#64a0ee']),
    sphere(['#d6f8f8','#89e0dc','#3bb9bc','#209da3','#55c4c3'])
  ];
  const tints = ['#8995df', '#776fee', '#548ef0', '#38b4b8'];

  let scale, width, height, frame, last, projectedOrbit, orbit = 0, cycle = 2;
  let previewEffect, timer, visible = false, holding = false, blend = 0, replay = 0;
  function project(turn) {
    const yaw = .34 * Math.sin(turn);
    const pitch = .2 * Math.cos(turn);
    const roll = -.225 + .045 * Math.sin(turn * 2);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cx = Math.cos(pitch), sx = Math.sin(pitch);
    const cr = Math.cos(roll), sr = Math.sin(roll);
    layout.forEach(([u,v,w,r], i) => {
      // A shared, low-amplitude drift, loosening towards the outer edges.
      const wave = turn*2 - u*.005 + w*.003;
      const drift = i <= PEER ? .25 : (field[i-nodes.length].link == null ? 1 : .55);
      u += 8 * drift * Math.cos(wave);
      v += 10 * drift * Math.sin(wave + v*.005);
      const x = (u-450)*cy + w*sy;
      const z = w*cy - (u-450)*sy;
      const y = (v-240)*cx - z*sx;
      const p = projected[i];
      p.z = z*cx + (v-240)*sx;
      const perspective = 990 / (990 - p.z);
      p.x = (x*cr - y*sr) * perspective;
      p.y = (x*sr + y*cr) * perspective;
      p.r = r * perspective;
      p.depth = clamp((p.z + 215) / 365);
      if (i < controls.length) {
        const style = controls[i].style;
        style.translate = (width/2+p.x*scale) + 'px ' + (height/2+p.y*scale) + 'px';
        const diameter = Math.round(2*p.r*scale);
        if (diameter !== p.diameter) {
          style.setProperty('--diameter', diameter + 'px');
          p.diameter = diameter;
        }
      }
    });
  }

  // The control point is offset perpendicular to the chord. A partial
  // stroke uses the first segment of the very same quadratic as its track.
  function curve(a,b,bend,stroke,weight,opacity,t = 1) {
    const dx = b.x-a.x, dy = b.y-a.y;
    const cx = dx*.5 - dy*bend, cy = dy*.5 + dx*bend;
    const x = a.x + t*(2*(1-t)*cx + t*dx);
    const y = a.y + t*(2*(1-t)*cy + t*dy);
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = weight;
    ctx.beginPath();
    ctx.moveTo(a.x,a.y);
    ctx.quadraticCurveTo(a.x + t*cx, a.y + t*cy, x, y);
    ctx.stroke();
    if (t < 1) return {x,y};
  }

  // A cue may be part of the ambient sequence or a replay requested by the user.
  function reveal(route, progress, intensity, directed) {
    if (progress <= 0 || intensity <= 0) return;
    const {from, to, color, effect, bend} = route;
    const a = projected[from], b = projected[to];
    const dx = b.x-a.x, dy = b.y-a.y;
    // Match the start and end to the node rims along the endpoint tangents.
    const speed = Math.hypot(dx,dy) * Math.hypot(1,2*bend);
    const travel = .65*progress + .35*ease(progress);
    const t = (a.r + travel * (speed-a.r-b.r)) / speed;
    const alpha = intensity * (effect === 'common' ? .7 : 1);
    const stroke = ctx.createLinearGradient(a.x,a.y,b.x,b.y);
    stroke.addColorStop(0, from === T ? '#746bea' : color);
    stroke.addColorStop(1, color);
    const head = curve(a,b,bend,stroke,2.4,alpha,t);
    if (progress < 1) {
      ctx.globalAlpha = intensity * ease(Math.min(progress, 1-progress)*12);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(head.x,head.y,3.7,0,Math.PI*2);
      ctx.fill();
    }
    if (directed && progress > .7) {
      ctx.save();
      ctx.globalAlpha = alpha * ease((progress-.7)/.18);
      // At the midpoint, the tangent is parallel to the chord.
      ctx.translate(a.x + (dx-dy*bend)/2, a.y + (dy+dx*bend)/2);
      ctx.rotate(Math.atan2(dy,dx));
      ctx.beginPath();
      ctx.moveTo(-6,-5);
      ctx.lineTo(0,0);
      ctx.lineTo(-6,5);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Sample each signal once for both the causal graph and its surroundings.
  const matches = effect => effect === previewEffect || (previewEffect === 'both' && effect !== 'common');
  function sampleSignals(mix,step) {
    const ambient = [0,0,0,0], inspected = [0,0,0,0];
    for (const route of routes) {
      const {from,to,effect,start,duration} = route;
      // Wrap each path in its own quiet interval. The next cause can start
      // while the last spillover is still gently receding.
      const time = (cycle - start + .65 + period) % period - .65;
      route.progress = reduced ? 1 : clamp(time/duration);
      const linger = from === X ? 2.25 : 1.7;
      const fade = reduced ? 1 : 1-ease((time-duration-linger)/2.35);
      route.opacity = (1-mix)*fade;
      const source = reduced ? 1 : ease((time+.65)/.92);
      const arrival = ease((route.progress-.62)/.38);
      ambient[from] = Math.max(ambient[from],fade*source);
      ambient[to] = Math.max(ambient[to],fade*arrival*(from === X && to === SELF ? .3 : 1));

      // Fade paths independently so moving between nodes keeps shared edges.
      const active = holding && matches(effect);
      if (active && !route.focus) {
        // Pick up a visible signal where it is, rather than erase it on hover.
        route.trace = route.progress * ease((route.opacity-.12)/.68);
      }
      route.focus = reduced ? Number(active) : focusStep(route.focus,active,step);
      if (!route.focus) route.trace = 0;
      else if (active) route.trace = reduced ? 1 : clamp(route.trace + step/traceDuration);
      const weight = ease(route.focus);
      inspected[from] = Math.max(inspected[from],weight);
      inspected[to] = Math.max(inspected[to],weight*ease((route.trace-.55)/.45));
    }
    const follow = reduced ? 1 : 1-Math.exp(-step/.24);
    controls.forEach((_,i) => {
      const p = projected[i];
      p.level = ambient[i]*(1-mix) + inspected[i];
      p.echo = p.echo == null ? p.level : p.echo + (p.level-p.echo)*follow;
    });
  }

  function drawPaths(mix) {
    for (const route of routes) {
      const {from,to,bend,color,progress,opacity,trace,focus} = route;
      curve(projected[from],projected[to],bend,color,1.6,.36 - mix*.24);
      reveal(route,progress,opacity,reduced);
      reveal(route,trace,ease(focus),true);
    }
    controls.forEach((_,i) => {
      const {x,y,r,level} = projected[i];
      ctx.globalAlpha = 1;
      ctx.drawImage(pearl,x-r,y-r,2*r,2*r);
      const base = i === T ? .51 : .19;
      ctx.globalAlpha = base + (1-base)*level;
      ctx.drawImage(finishes[i],x-r,y-r,2*r,2*r);
    });
  }

  // Let each existing branch pick up the colour of its anchor, weakening
  // towards the mesh. Only the four causal paths carry directional cues.
  function drawBranch(p,mix) {
    const anchor = projected[p.link];
    const end = {x:originX + anchor.x*scale, y:originY + anchor.y*scale};
    const tint = ctx.createLinearGradient(end.x,end.y,p.x,p.y);
    tint.addColorStop(0,tints[p.link]);
    tint.addColorStop(1,'#9cb4de');
    const response = .5*(anchor.level + p.echo);
    const opacity = p.light * (.29 + .26*response + .3*p.hit) * (1-mix*.46);
    curve(p,end,p.bend,tint,1.15*scale,opacity);
  }

  // Use CSS pixels for hit distances and the copy's clear space, regardless
  // of device pixel ratio or whether the graph sits beside or below the text.
  function drawField(turn,mix) {
    const unit = Math.max(.65,Math.min(1,scale*1.17));
    const reach = 169*scale;
    const compact = copyBox.bottom < originY-height/2;
    const count = compact ? satellites.length : field.length;
    const gap = Math.max(0,originX - width/2 - copyBox.right);
    for (let i = 0; i < count; i++) {
      const p = field[i];
      p.echo = p.link == null ? 0 : projected[p.link].echo;
      if (p.node) {
        p.x = originX + p.node.x*scale;
        p.y = originY + p.node.y*scale;
        p.light = .3 + p.node.depth*.4;
      } else {
        const space = p.v > 0 ? copyBox.top : area.height-copyBox.bottom;
        const wave = turn*2 + (1-p.u)*2.6;
        const bridge = gap * ease((p.u-.58)/.42);
        p.x = copyBox.left*.3 + p.u*(copyBox.right-copyBox.left*.3) + bridge + 8*Math.cos(wave);
        p.y = (p.v > 0 ? 0 : area.height) + p.v*space + 7*Math.sin(wave+p.v);
        p.light = .5;
      }
      const dx = Math.max(0,copyBox.left-p.x,p.x-copyBox.right);
      const dy = Math.max(0,copyBox.top-p.y,p.y-copyBox.bottom);
      const edge = Math.min(p.x,p.y,area.width-p.x,area.height-p.y);
      p.light *= ease((Math.hypot(dx,dy)-20)/43) * ease((edge-6)/33);
      p.hit = pointer.strength * ease(1-Math.hypot(p.x-pointer.x,p.y-pointer.y)/(136*unit));
      if (pulse) {
        const d = Math.hypot(p.x-pulse.x,p.y-pulse.y);
        p.hit = clamp(p.hit + ease(1-Math.abs(d/unit-pulse.age*235)/65) * (1-pulse.age));
      }
    }

    // Nearby particles drift in and out of range. Fade each edge to zero
    // before dropping it so the mesh never snaps between configurations.
    for (let i = 0; i < count; i++) {
      const a = field[i];
      if (!a.light) continue;
      for (let j = 0; j < i; j++) {
        const b = field[j];
        const dx = a.x-b.x, dy = a.y-b.y;
        const distanceSquared = dx*dx + dy*dy;
        if (!b.light || distanceSquared >= reach*reach) continue;
        const weight = (1-Math.sqrt(distanceSquared)/reach) * Math.min(a.light,b.light);
        const accent = Math.max(a.hit,b.hit);
        const echo = Math.max(a.echo,b.echo);
        curve(a,b,.035,'#7999d5',1,weight*(.53+accent*.65+echo*.22)*(1-mix*.52));
      }
      if (a.link != null) drawBranch(a,mix);
    }
    for (let i = 0; i < count; i++) {
      const p = field[i];
      if (!p.light) continue;
      const r = (p.radius + p.hit*1.1 + p.echo*.45)*unit;
      ctx.globalAlpha = clamp(p.light*(1+p.hit*.6+p.echo*.28))*(1-mix*.36);
      if (p.link != null) {
        ctx.drawImage(pearl,p.x-r,p.y-r,2*r,2*r);
        ctx.globalAlpha *= .48 + .52*p.echo;
        ctx.drawImage(finishes[p.link],p.x-r,p.y-r,2*r,2*r);
        continue;
      }
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x,p.y,r,0,Math.PI*2);
      ctx.fill();
      if (p.hit > .01) {
        ctx.globalAlpha *= p.hit;
        ctx.fillStyle = blue;
        ctx.fill();
      }
    }
  }

  function draw(step = 0) {
    if (!width || !height) return;
    const turn = orbit * 2 * Math.PI / 30;
    // While tracing, only the paths change. Leave the hit targets in place.
    if (projectedOrbit !== orbit) {
      project(turn);
      projectedOrbit = orbit;
    }
    const mix = ease(blend);
    sampleSignals(mix,step);
    ctx.clearRect(0,0,area.width,area.height);
    drawField(turn,mix);
    ctx.save();
    ctx.translate(originX,originY);
    ctx.scale(scale,scale);
    drawPaths(mix);
    ctx.restore();
  }

  function resize() {
    width = graph.clientWidth;
    height = graph.clientHeight;
    if (!width || !height) return;
    area = hero.getBoundingClientRect();
    const box = graph.getBoundingClientRect();
    const text = copy.getBoundingClientRect();
    copyBox = { left:text.left-area.left, right:text.right-area.left,
      top:text.top-area.top, bottom:text.bottom-area.top };
    originX = box.left-area.left + width/2;
    originY = box.top-area.top + height/2;
    const ratio = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
    canvas.width = Math.round(area.width*ratio);
    canvas.height = Math.round(area.height*ratio);
    scale = Math.max(width/900,height/480);
    projectedOrbit = undefined;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.lineCap = ctx.lineJoin = 'round';
    draw();
  }

  function tick(now) {
    const step = Math.max(0, Math.min(.05, (now-last)/1000));
    last = now;
    if (pointer.active) {
      const follow = 1-Math.exp(-step/.08);
      pointer.x += (pointer.targetX-pointer.x)*follow;
      pointer.y += (pointer.targetY-pointer.y)*follow;
    }
    pointer.strength += ((pointer.active ? 1 : 0)-pointer.strength)*(1-Math.exp(-step*10));
    if (pulse) {
      pulse.age += step;
      if (pulse.age > 1) pulse = null;
    }
    if (holding) replay += step;
    blend = focusStep(blend,holding,step);
    const drift = step * (1-ease(blend));
    orbit += drift;
    cycle = (cycle + drift) % period;
    draw(step);
    frame = holding && replay >= traceDuration + .75 ? null : requestAnimationFrame(tick);
  }

  function sync() {
    const run = visible && !home.hidden && !home.inert && !document.hidden && !reduced;
    graph.classList.toggle('is-running',run);
    if (run && !frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    } else if (!run) {
      cancelAnimationFrame(frame);
      frame = null;
      pointer.active = false;
      pointer.strength = 0;
      pulse = null;
      if (reduced) blend = holding ? 1 : 0;
      if (!home.hidden) draw();
    }
  }
  const observer = new ResizeObserver(resize);
  for (const el of [hero,graph,copy]) observer.observe(el);
  hero.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' || reduced || e.target.closest('a, button, .hero-copy')) {
      pointer.active = false;
      return;
    }
    const box = hero.getBoundingClientRect();
    pointer.targetX = e.clientX-box.left;
    pointer.targetY = e.clientY-box.top;
    if (pointer.strength < .01) {
      pointer.x = pointer.targetX;
      pointer.y = pointer.targetY;
    }
    pointer.active = true;
  });
  hero.addEventListener('pointerleave', () => { pointer.active = false; });
  hero.addEventListener('click', e => {
    if (reduced || holding || e.target.closest('a, button, .hero-copy')) return;
    const box = hero.getBoundingClientRect();
    pulse = {x:e.clientX-box.left, y:e.clientY-box.top, age:0};
  });
  new IntersectionObserver(entries => {
    visible = entries[entries.length-1].intersectionRatio >= .2;
    sync();
  },{threshold:.2}).observe(hero);
  new MutationObserver(sync).observe(home,{attributes:true,attributeFilter:['inert','hidden']});
  document.addEventListener('visibilitychange',sync);
  motionQuery.addEventListener('change', event => {
    reduced = event.matches;
    sync();
  });

  function select(effect, temporary = false) {
    clearTimeout(timer);
    if (temporary) timer = setTimeout(() => select(null), 2300);
    // Focus, hover and click may all describe the same continuous preview.
    if (holding && effect === previewEffect) return;
    holding = !!effect;
    if (holding) {
      replay = 0;
      pointer.active = false;
      pulse = null;
      previewEffect = effect;
    }
    for (const el of controls) el.classList.toggle('is-tracing', holding && matches(el.dataset.effect));
    sync();
  }
  // Once per visit, and only on actual pointer motion. Finishing the intro
  // or rotating a node under a stationary cursor must not start a preview.
  function onHover(el, enter) {
    let inside = false;
    el.addEventListener('pointermove', e => {
      if (inside || e.pointerType === 'touch' || !(e.movementX || e.movementY)) return;
      if (holding && graph.querySelector('button:focus-visible')) return;
      inside = true;
      enter();
    });
    el.addEventListener('pointerleave', () => { inside = false; });
  }
  for (const el of controls) {
    const effect = el.dataset.effect;
    onHover(el, () => select(effect));
    el.addEventListener('pointerleave', e => {
      if (holding && previewEffect === effect && e.pointerType !== 'touch' && !el.matches(':focus-visible')) select(null);
    });
    el.addEventListener('focus', () => { if (el.matches(':focus-visible')) select(effect); });
    el.addEventListener('blur', () => { if (previewEffect === effect) select(null); });
    el.addEventListener('click', e => select(effect, e.pointerType === 'touch' || !el.matches(':hover,:focus-visible')));
    el.addEventListener('keydown', e => { if (e.key === 'Escape') select(null); });
  }
  home.querySelectorAll('.process-columns article').forEach((entry,index) => {
    const preview = () => select(['common','direct','both'][index],true);
    onHover(entry, () => { if (visible) preview(); });
    entry.addEventListener('focusin', e => {
      if (visible && !entry.contains(e.relatedTarget)) preview();
    });
  });
  resize();
})();
