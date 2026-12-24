/* Independent URL routes share the mounted research state and controls. */
(() => {
  'use strict';
  const home = document.getElementById('site-home');
  const workbench = document.getElementById('site-workbench');
  const pages = {
    identification: '因果识别',
    estimation: '效应估计',
    policy: '策略决策'
  };
  const order = Object.keys(pages), positions = {};
  const base = new URL('.', location.href).pathname;
  let currentPage;
  function pageForAnchor(anchor) {
    if (/^(estimation|ipfn|ate-|ite-|baseline)/.test(anchor || '')) return 'estimation';
    if (/^(policy|seq-)/.test(anchor || '')) return 'policy';
    return 'identification';
  }
  function route() {
    const url = new URL(location.href), path = url.pathname.split('/').pop();
    if (pages[path]) return path;
    if (url.searchParams.get('page') === 'home') return 'home';
    if (url.searchParams.get('page') === 'workbench' || url.hash) {
      if (url.hash === '#research-flow') return 'home';
      return pageForAnchor(url.hash.slice(1));
    }
    return 'home';
  }
  function urlFor(page, anchor) {
    const url = new URL(location.href);
    url.pathname = base + (page === 'home' ? '' : page);
    if(page==='home')url.searchParams.set('page','home');else url.searchParams.delete('page');
    url.hash = anchor || '';
    return url;
  }
  function updateLinks() {
    document.querySelectorAll('a[data-site-view]').forEach(link => {
      const page = link.dataset.siteView === 'home' ? 'home' : link.dataset.workbenchRoute || pageForAnchor(link.dataset.siteAnchor);
      link.href = urlFor(page, link.dataset.siteAnchor);
    });
  }
  function show(page, {navigate=false, anchor=null}={}) {
    if (currentPage) positions[currentPage] = window.scrollY;
    const isHome = page === 'home';
    home.hidden = !isHome; workbench.hidden = isHome;
    currentPage = page;
    document.body.dataset.sitePage = isHome ? 'home' : 'workbench';
    document.body.dataset.workbenchPage = isHome ? '' : page;
    document.querySelectorAll('section[data-workbench-page]').forEach(panel => {panel.hidden = panel.dataset.workbenchPage !== page;});
    document.title = (isHome ? 'Auto Network Causal Inference' : pages[page]) + ' · 网络因果推断工作台';
    document.querySelectorAll('.site-navigation [data-site-view], .sidebar-nav [data-workbench-route]').forEach(link => {
      const active = link.dataset.workbenchRoute ? link.dataset.workbenchRoute === page : link.dataset.siteView === (isHome ? 'home' : 'workbench');
      if (active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    });
    if (!isHome) {
      const index = order.indexOf(page);
      document.getElementById('page-title').textContent = pages[page];
      document.querySelectorAll('[data-progress]').forEach(item => {
        if (item.dataset.progress === page) item.setAttribute('aria-current','step'); else item.removeAttribute('aria-current');
      });
      const previous = document.getElementById('previous-module'), next = document.getElementById('next-module');
      previous.hidden = index === 0; next.hidden = index === order.length-1;
      if (index > 0) {previous.dataset.workbenchRoute = order[index-1]; previous.textContent = '← 返回' + pages[order[index-1]];}
      if (index < order.length-1) {next.dataset.workbenchRoute = order[index+1]; next.textContent = '下一步：进入' + pages[order[index+1]] + ' →';}
    }
    updateLinks();
    if (navigate) {
      const target = anchor && document.getElementById(anchor);
      if (target && !target.closest('[data-workbench-page][hidden]')) {
        for (let node=target;node;node=node.parentElement) if(node.tagName==='DETAILS') node.open=true;
        target.scrollIntoView({block:'start'});
      } else window.scrollTo({top:positions[page] || 0,behavior:'instant'});
      (isHome ? home : document.getElementById('page-title')).focus({preventScroll:true});
    }
    document.dispatchEvent(new CustomEvent('workbench-pagechange',{detail:{page}}));
  }
  function navigate(page, {anchor=null, replace=false}={}) {
    if (page !== 'home' && !pages[page]) return;
    history[replace ? 'replaceState' : 'pushState'](history.state, '', urlFor(page,anchor));
    show(page, {navigate:true,anchor});
  }
  document.addEventListener('click', event => {
    const link = event.target.closest('a[data-site-view]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const page = link.dataset.siteView === 'home' ? 'home' : link.dataset.workbenchRoute || pageForAnchor(link.dataset.siteAnchor);
    navigate(page, {anchor:link.dataset.siteAnchor});
  });
  window.addEventListener('popstate', () => show(route(), {navigate:true}));
  window.addEventListener('hashchange', updateLinks);
  window.WorkbenchRouter = {navigate, updateLinks, urlFor, get page() {return currentPage;}};
  const initial = route();
  if (initial !== 'home') history.replaceState(history.state, '', urlFor(initial,location.hash.slice(1)));
  show(initial);
})();

/* A short, optional brand introduction. It never starts or resets a research run. */
(() => {
  'use strict';
  const intro = document.getElementById('brand-intro');
  if (!intro) return;
  const skip = document.getElementById('intro-skip');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const seenKey = 'autocfm.brand-intro.v1';
  const panels = [document.querySelector('.site-header'), document.getElementById('site-home'), document.getElementById('site-workbench'), document.getElementById('research-guide')].filter(Boolean);
  let active = false, leaving = false, timer, exitTimer, revealTimer, returnFocus, inertStates = [];

  function hasSeen() {
    try { return window.sessionStorage.getItem(seenKey) === '1'; } catch { return false; }
  }
  function remember() {
    try { window.sessionStorage.setItem(seenKey,'1'); } catch { /* Storage is optional. */ }
  }
  function cleanup() {
    if (!active) return;
    clearTimeout(timer); clearTimeout(exitTimer);
    active = false; leaving = false;
    intro.hidden = true;
    intro.classList.remove('is-playing','is-leaving');
    document.body.classList.remove('intro-playing');
    panels.forEach((panel,index) => { panel.inert = inertStates[index]; });
    const destination = returnFocus && returnFocus !== document.body && returnFocus.getClientRects().length ? returnFocus :
      document.getElementById(document.body.dataset.sitePage === 'workbench' ? 'site-workbench' : 'site-home');
    destination.focus({preventScroll:true});
  }
  function finish(immediate=false) {
    if (!active) return;
    clearTimeout(timer);
    if (immediate || motion.matches) { cleanup(); return; }
    if (leaving) return;
    leaving = true;
    intro.classList.add('is-leaving');
    document.body.classList.add('intro-revealing');
    clearTimeout(revealTimer);
    revealTimer = setTimeout(() => document.body.classList.remove('intro-revealing'),1200);
    // A timer also unlocks the page if CSS animations are disabled or interrupted.
    exitTimer = setTimeout(cleanup,650);
  }
  function play() {
    if (active || motion.matches || document.body.dataset.sitePage !== 'home') return;
    clearTimeout(revealTimer);
    document.body.classList.remove('intro-revealing');
    active = true;
    returnFocus = document.activeElement;
    inertStates = panels.map(panel => panel.inert);
    panels.forEach(panel => { panel.inert = true; });
    document.body.classList.add('intro-playing');
    intro.hidden = false;
    intro.classList.add('is-playing');
    skip.focus({preventScroll:true});
    remember();
    timer = setTimeout(() => finish(),2300);
  }

  skip.addEventListener('click',() => finish(true));
  intro.addEventListener('keydown',event => {
    if (event.key === 'Escape') { event.preventDefault(); finish(true); }
    if (event.key === 'Tab') { event.preventDefault(); skip.focus(); }
  });
  document.querySelectorAll('[data-intro-replay]').forEach(button => button.addEventListener('click',play));
  motion.addEventListener('change',() => { if (motion.matches) finish(true); });
  document.addEventListener('visibilitychange',() => { if (document.hidden) finish(true); });
  window.addEventListener('popstate',() => finish(true));
  if (document.body.dataset.sitePage === 'home' && !window.location.hash && !hasSeen()) play();
})();

/* Reveal presentation sections once; scientific controls and results are untouched. */
(() => {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (motion.matches || !('IntersectionObserver' in window)) return;
  const elements = Array.from(document.querySelectorAll('#site-home [data-reveal]'));
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.remove('reveal-pending');
        observer.unobserve(entry.target);
      }
    });
  }, {threshold:0.08});
  elements.forEach(element => {
    const bounds = element.getBoundingClientRect();
    if (bounds.height && bounds.top > window.innerHeight * .9) {
      element.classList.add('reveal-pending');
      observer.observe(element);
    }
  });
  motion.addEventListener('change', () => {
    if (motion.matches) {
      elements.forEach(element => element.classList.remove('reveal-pending'));
      observer.disconnect();
    }
  });
})();
