/* Navigation only: the companion never calls an API or starts a research run. */
(() => {
  'use strict';
  const guide = document.getElementById('research-guide');
  const dock = document.getElementById('home-guide-dock');
  if (!guide || !dock) return;
  const trigger = document.getElementById('guide-trigger');
  const panel = document.getElementById('guide-panel');
  const close = document.getElementById('guide-close');
  const minimize = document.getElementById('guide-minimize');
  const policyLink = document.getElementById('guide-policy-link');
  const policyCopy = document.getElementById('guide-policy-copy');
  const compactKey = 'autocfm.guide.compact.v1';

  function positionPanel() {
    if (panel.hidden || window.innerWidth <= 760) return;
    const anchor = trigger.getBoundingClientRect();
    const box = panel.getBoundingClientRect();
    const headerBottom = document.querySelector('.site-header')?.getBoundingClientRect().bottom || 0;
    const top = Math.min(Math.max(headerBottom + 12, anchor.top - box.height - 12), innerHeight - box.height - 16);
    const left = Math.max(16, Math.min(anchor.right - box.width, innerWidth - box.width - 16));
    panel.style.setProperty('--guide-panel-top', `${top}px`);
    panel.style.setProperty('--guide-panel-left', `${left}px`);
  }
  function setCompact(value) {
    guide.classList.toggle('is-compact', value);
    minimize.hidden = value;
    try { sessionStorage.setItem(compactKey, value ? '1' : '0'); } catch { /* Optional preference. */ }
  }
  function updatePolicy() {
    const controls = document.getElementById('policy-controls');
    const available = controls && !controls.hidden;
    const anchor = 'policy-workspace';
    policyLink.dataset.siteAnchor = anchor;
    policyLink.dataset.workbenchRoute='policy';
    window.WorkbenchRouter?.updateLinks();
    policyCopy.textContent = available ? '制定本次方案，或体验逐轮反馈决策。' : '选择单次分配或连续决策；序贯仿真可直接开始。';
  }
  function setOpen(value, focus = true) {
    panel.hidden = !value;
    trigger.setAttribute('aria-expanded', String(value));
    trigger.setAttribute('aria-label', value ? '关闭小因研究向导' : '打开小因研究向导');
    guide.classList.toggle('is-open', value);
    if (value) {
      setCompact(false);
      updatePolicy();
      positionPanel();
      if (focus) panel.querySelector('a').focus({preventScroll:true});
    } else if (focus) trigger.focus({preventScroll:true});
  }
  function mount() {
    const target = document.body.dataset.sitePage === 'home' ? dock : document.body;
    if (guide.parentElement !== target) {
      setOpen(false, false);
      target.appendChild(guide);
    }
  }

  trigger.addEventListener('click', () => setOpen(panel.hidden));
  close.addEventListener('click', () => setOpen(false));
  minimize.addEventListener('click', () => { setOpen(false, false); setCompact(true); trigger.focus({preventScroll:true}); });
  guide.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) { event.preventDefault(); setOpen(false); }
  });
  guide.addEventListener('click', event => {
    const link = event.target.closest('a[data-site-view]');
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const destination = document.getElementById(link.dataset.siteAnchor);
    if (destination && destination.tagName === 'DETAILS') destination.open = true;
    setOpen(false, false);
    // The existing site-shell listener handles the route and keeps #run and inputs.
  });
  document.addEventListener('pointerdown', event => {
    if (!panel.hidden && !guide.contains(event.target)) setOpen(false, false);
  });
  window.addEventListener('resize', positionPanel, {passive:true});
  window.addEventListener('scroll', positionPanel, {passive:true, capture:true});
  new MutationObserver(mount).observe(document.body, {attributes:true, attributeFilter:['data-site-page']});
  const url = new URL(window.location.href);
  const restore = url.searchParams.get('guide') === 'show';
  try { setCompact(!restore && sessionStorage.getItem(compactKey) === '1'); } catch { setCompact(false); }
  if (restore) {
    url.searchParams.delete('guide');
    history.replaceState(history.state, '', url);
  }
  mount();
})();
