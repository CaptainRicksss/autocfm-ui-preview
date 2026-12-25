/* ==========================================================================
   Auto Causal Inference · Luminous UI Enhancements (Dec 22 Overhaul)
   Pure progressive presentation & interaction ergonomics layer.
   Never alters scientific logic, review contracts, or backend API payloads.
   ========================================================================== */
(() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let activeSubview = null; // null | 'examples' | 'connections'
  let toastTimer = 0;
  let apiSettingsHome = null;

  function showToast(text) {
    const el = byId('lum-toast');
    if (!el || !text) return;
    clearTimeout(toastTimer);
    el.textContent = text;
    el.hidden = false;
    el.classList.remove('is-visible');
    void el.offsetWidth;
    el.classList.add('is-visible');
    toastTimer = setTimeout(() => {
      el.classList.remove('is-visible');
      setTimeout(() => { el.hidden = true; }, 220);
    }, 2600);
  }

  /* ------------------------------------------------------------------------
     1. Peripheral Hero Network-Interference Canvas (center text clear-zone)
     ------------------------------------------------------------------------ */
  function initHeroCanvas() {
    const canvas = byId('hero-canvas');
    const home = byId('site-home');
    if (!canvas || !home) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    const pointer = { x: -9999, y: -9999, active: false };
    const ripples = [];
    const nodes = [];

    function centerAttenuation(x, y) {
      const dx = (x - width * 0.5) / Math.max(240, width * 0.34);
      const dy = (y - height * 0.44) / Math.max(130, height * 0.38);
      const dist = Math.hypot(dx, dy);
      return Math.max(0.06, Math.min(1, (dist - 0.58) / 0.55));
    }

    function resize() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!nodes.length) {
        const count = Math.max(22, Math.min(36, Math.floor((width * height) / 18000)));
        for (let i = 0; i < count; i++) {
          const leftSide = i % 2 === 0;
          const x = leftSide
            ? width * (0.04 + Math.random() * 0.28)
            : width * (0.68 + Math.random() * 0.28);
          nodes.push({
            x,
            y: height * (0.10 + Math.random() * 0.80),
            vx: (Math.random() - 0.5) * 0.24,
            vy: (Math.random() - 0.5) * 0.24,
            r: 2.0 + Math.random() * 2.1,
            spill: 0,
            kind: i % 5 === 0 ? 'cobalt' : i % 7 === 0 ? 'teal' : i % 11 === 0 ? 'amber' : 'ink'
          });
        }
      }
    }

    function drawFrame(step) {
      if (home.hidden || document.hidden) {
        rafId = 0;
        return;
      }
      ctx.clearRect(0, 0, width, height);

      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += 3.4;
        rp.alpha *= 0.955;
        if (rp.alpha < 0.02 || rp.r > 240) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(26, 115, 232, ${(rp.alpha * 0.36).toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      for (const n of nodes) {
        if (step && !reducedMotion.matches) {
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < 12 || n.x > width - 12) n.vx *= -1;
          if (n.y < 12 || n.y > height - 12) n.vy *= -1;
        }
        n.spill *= 0.96;
        for (const rp of ripples) {
          const dist = Math.hypot(n.x - rp.x, n.y - rp.y);
          if (Math.abs(dist - rp.r) < 18) n.spill = Math.min(1, n.spill + 0.65);
        }
      }

      const linkDist = 140;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        const attA = centerAttenuation(a.x, a.y);
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d > linkDist) continue;
          const att = Math.min(attA, centerAttenuation(b.x, b.y));
          if (att < 0.12) continue;
          const alpha = (1 - d / linkDist) * 0.14 * att;
          const spillMix = Math.max(a.spill, b.spill);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = spillMix > 0.2
            ? `rgba(26, 115, 232, ${((alpha + spillMix * 0.24) * att).toFixed(3)})`
            : `rgba(95, 99, 104, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
        if (pointer.active && attA > 0.15) {
          const dp = Math.hypot(a.x - pointer.x, a.y - pointer.y);
          if (dp < 145) {
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.strokeStyle = `rgba(26, 115, 232, ${((1 - dp / 145) * 0.20 * attA).toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }

      for (const n of nodes) {
        const att = centerAttenuation(n.x, n.y);
        if (att < 0.12) continue;
        const isSpill = n.spill > 0.15;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + (isSpill ? 1.1 * n.spill : 0), 0, Math.PI * 2);
        ctx.fillStyle = isSpill
          ? `rgba(26, 115, 232, ${(0.82 * att).toFixed(3)})`
          : n.kind === 'cobalt'
            ? `rgba(26, 115, 232, ${(0.56 * att).toFixed(3)})`
            : n.kind === 'teal'
              ? `rgba(24, 128, 56, ${(0.50 * att).toFixed(3)})`
              : n.kind === 'amber'
                ? `rgba(78, 91, 214, ${(0.48 * att).toFixed(3)})`
                : `rgba(95, 99, 104, ${(0.38 * att).toFixed(3)})`;
        ctx.fill();
      }

      if (!reducedMotion.matches) {
        rafId = window.requestAnimationFrame(() => drawFrame(true));
      }
    }

    function start() {
      resize();
      if (!width || !height || home.hidden) return;
      if (reducedMotion.matches) drawFrame(false);
      else if (!rafId) rafId = window.requestAnimationFrame(() => drawFrame(true));
    }

    canvas.addEventListener('pointermove', event => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      pointer.active = true;
    });
    canvas.addEventListener('pointerleave', () => { pointer.active = false; });
    canvas.addEventListener('click', event => {
      const rect = canvas.getBoundingClientRect();
      ripples.push({ x: event.clientX - rect.left, y: event.clientY - rect.top, r: 6, alpha: 0.65 });
    });

    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !home.hidden) start(); });
    document.addEventListener('workbench-pagechange', () => { if (!home.hidden) start(); });
    start();
  }

  /* ------------------------------------------------------------------------
     2. Dedicated Workbench Sub-Views (Examples Gallery & Model Connections)
     ------------------------------------------------------------------------ */
  function setSubview(name) {
    activeSubview = name || null;
    const wbPages = document.querySelectorAll('section[data-workbench-page]');
    const exView = byId('subview-examples');
    const connView = byId('subview-connections');
    const ribbon = byId('project-progress');
    const footerNav = document.querySelector('.workflow-footer');
    const railToggle = byId('toggle-examples-rail');
    const pageTitle = byId('page-title');
    const mobilePill = byId('wb-mobile-step-pill');
    const wb = byId('site-workbench');

    if (wb) {
      wb.classList.remove('mobile-menu-open');
      byId('wb-mobile-menu-btn')?.setAttribute('aria-expanded', 'false');
    }

    // Update sidebar active state
    document.querySelectorAll('.sidebar-nav a').forEach(link => {
      const sub = link.dataset.subviewLink;
      const route = link.dataset.workbenchRoute;
      if (activeSubview) {
        if (sub === activeSubview) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      } else {
        if (route && route === window.WorkbenchRouter?.page) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      }
    });

    if (exView) exView.hidden = activeSubview !== 'examples';
    if (connView) connView.hidden = activeSubview !== 'connections';

    if (activeSubview) {
      wbPages.forEach(p => { p.hidden = true; });
      if (ribbon) ribbon.hidden = true;
      if (footerNav) footerNav.hidden = true;
      const label = activeSubview === 'examples' ? '示例与历史结果' : '模型连接';
      if (pageTitle) pageTitle.textContent = label;
      if (mobilePill) mobilePill.textContent = label;
      if (activeSubview === 'connections') {
        const apiSettings = byId('api-settings');
        const mount = byId('connections-mount');
        if (apiSettings && mount) {
          mount.append(apiSettings);
          apiSettings.open = true;
        }
      } else if (apiSettingsHome && apiSettingsHome.parentNode) {
        const apiSettings = byId('api-settings');
        if (apiSettings && apiSettings.parentNode !== apiSettingsHome.parentNode) {
          apiSettingsHome.after(apiSettings);
        }
      }
      const targetView = activeSubview === 'examples' ? exView : connView;
      if (targetView && !reducedMotion.matches) {
        targetView.classList.remove('lum-view-enter');
        void targetView.offsetWidth;
        targetView.classList.add('lum-view-enter');
      }
      window.scrollTo({ top: 0, behavior: 'instant' });
    } else {
      const apiSettings = byId('api-settings');
      if (apiSettings && apiSettingsHome && apiSettingsHome.parentNode && apiSettings.parentNode !== apiSettingsHome.parentNode) {
        apiSettingsHome.after(apiSettings);
      }
      const current = window.WorkbenchRouter?.page || 'identification';
      wbPages.forEach(p => { p.hidden = p.dataset.workbenchPage !== current; });
      if (ribbon) ribbon.hidden = true;
      if (footerNav) footerNav.hidden = false;
      const labels = { identification: '因果识别', estimation: '效应估计', policy: '策略决策' };
      const mobileLabels = { identification: '01 因果识别', estimation: '02 效应估计', policy: '03 策略决策' };
      if (pageTitle && labels[current]) pageTitle.textContent = labels[current];
      if (mobilePill && mobileLabels[current]) mobilePill.textContent = mobileLabels[current];
    }
  }

  function initDedicatedSubviews() {
    // Keep #api-settings directly inside #research-input as a core config item,
    // and remember its home anchor so sidebar "模型连接" subview can borrow & return it cleanly.
    const apiSettings = byId('api-settings');
    if (apiSettings && apiSettings.parentNode) {
      apiSettingsHome = document.createComment('api-settings-home');
      apiSettings.before(apiSettingsHome);
    }

    // Auto-open secondary drawer when clicking network shortcut link & sync CTA text
    const secondaryDrawer = byId('secondary-study-options');
    if (secondaryDrawer) {
      const cta = secondaryDrawer.querySelector('.secondary-drawer-cta');
      const syncDrawerCta = () => {
        if (cta) cta.textContent = secondaryDrawer.open ? '收起配置' : '展开配置';
      };
      secondaryDrawer.addEventListener('toggle', syncDrawerCta);
      syncDrawerCta();
    }

    // Sync expandable secondary chart cue labels & One-Click Expand/Collapse All Charts in Online Policy
    const secondaryChartCards = Array.from(document.querySelectorAll('.online-secondary-charts > details.online-expand-card'));
    const toggleAllChartsBtn = byId('online-toggle-all-charts');
    const syncToggleAllBtn = () => {
      if (!toggleAllChartsBtn || !secondaryChartCards.length) return;
      const anyOpen = secondaryChartCards.some(c => c.open);
      toggleAllChartsBtn.textContent = anyOpen ? '一键收起扩展图表' : '一键展开全部图表';
      toggleAllChartsBtn.setAttribute('aria-expanded', String(anyOpen));
    };
    secondaryChartCards.forEach(card => {
      const cue = card.querySelector('.online-expand-cue');
      if (!cue) return;
      const raw = cue.textContent.trim();
      const suffix = raw.replace(/^(展开|收起)/, '');
      const openLabel = `收起${suffix}`;
      const closedLabel = `展开${suffix}`;
      const syncCue = () => {
        cue.textContent = card.open ? openLabel : closedLabel;
        syncToggleAllBtn();
      };
      card.addEventListener('toggle', syncCue);
      syncCue();
    });
    if (toggleAllChartsBtn && secondaryChartCards.length) {
      toggleAllChartsBtn.addEventListener('click', () => {
        const shouldOpen = !secondaryChartCards.some(c => c.open);
        secondaryChartCards.forEach(c => { c.open = shouldOpen; });
        syncToggleAllBtn();
        showToast(shouldOpen ? '已展开全部扩展图表' : '已收起扩展图表');
      });
      syncToggleAllBtn();
    }

    // Read-Only Causal Identification Guide Modal (#study-desc-modal)
    const studyModal = byId('study-desc-modal');
    const studyLauncher = byId('study-desc-launcher');
    const openStudyModal = () => {
      if (!studyModal) return;
      if (typeof studyModal.showModal === 'function') {
        if (!studyModal.open) studyModal.showModal();
      } else {
        studyModal.setAttribute('open', '');
      }
    };
    const closeStudyModal = () => {
      if (!studyModal) return;
      if (typeof studyModal.close === 'function') {
        if (studyModal.open) studyModal.close();
      } else {
        studyModal.removeAttribute('open');
      }
    };
    byId('open-study-desc-modal')?.addEventListener('click', event => {
      event.stopPropagation();
      openStudyModal();
    });
    byId('agent-panda-peek')?.addEventListener('click', openStudyModal);
    studyLauncher?.addEventListener('click', event => {
      if (event.target.closest('button')) return;
      openStudyModal();
    });
    studyLauncher?.addEventListener('keydown', event => {
      if (event.target.closest('button')) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openStudyModal();
      }
    });
    byId('close-study-desc-modal')?.addEventListener('click', closeStudyModal);
    byId('save-study-desc-modal')?.addEventListener('click', closeStudyModal);
    studyModal?.addEventListener('click', event => {
      if (event.target === studyModal) closeStudyModal();
    });

    // AI Agent Composer Quick Actions & Smooth ⌘+Enter Submit
    const questionInput = byId('question');
    const startBtn = byId('start');
    const agentSendBtn = byId('agent-send-trigger');
    const triggerAgentSubmit = () => {
      if (!startBtn || startBtn.disabled) return;
      const hasQuestion = Boolean(questionInput?.value.trim());
      const hasFiles = Boolean(
        byId('table-file')?.files?.length ||
        byId('data-file')?.files?.length ||
        byId('documents')?.files?.length
      );
      if (!hasQuestion && !hasFiles) {
        questionInput?.focus();
        const shell = byId('agent-composer-shell');
        if (shell) {
          shell.classList.remove('needs-question');
          void shell.offsetWidth;
          shell.classList.add('needs-question');
          setTimeout(() => shell.classList.remove('needs-question'), 1400);
        }
        showToast('请先输入想回答的问题，或从右侧载入一个研究示例');
        return;
      }
      const allowSend = byId('allow-send');
      if (allowSend && !allowSend.checked) {
        const submitCard = byId('composer-submit-card');
        const runOpts = submitCard?.querySelector('.run-options');
        startBtn.click();
        if (submitCard) submitCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (runOpts) {
          runOpts.classList.remove('needs-consent');
          void runOpts.offsetWidth;
          runOpts.classList.add('needs-consent');
          setTimeout(() => runOpts.classList.remove('needs-consent'), 1800);
        }
        allowSend.focus({ preventScroll: true });
        showToast('请先勾选下方数据发送确认后再开始分析');
        return;
      }
      startBtn.click();
    };
    const pulseCard = el => {
      if (!el) return;
      el.classList.remove('card-spotlight');
      void el.offsetWidth;
      el.classList.add('card-spotlight');
      setTimeout(() => el.classList.remove('card-spotlight'), 1200);
    };
    document.querySelectorAll('[data-agent-action]').forEach(btn => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.agentAction;
        if (action === 'open-study-desc') {
          openStudyModal();
        } else if (action === 'open-upload-data') {
          const d = byId('data-input');
          if (d) {
            d.open = true;
            d.scrollIntoView({ behavior: 'smooth', block: 'center' });
            pulseCard(d);
          }
        } else if (action === 'open-api-settings') {
          const a = byId('api-settings');
          if (a) {
            a.open = true;
            a.scrollIntoView({ behavior: 'smooth', block: 'center' });
            pulseCard(a);
            setTimeout(() => byId('api-key')?.focus({ preventScroll: true }), 260);
          }
        }
      });
    });
    if (agentSendBtn && startBtn) {
      agentSendBtn.addEventListener('click', triggerAgentSubmit);
      const syncAgentSend = () => { agentSendBtn.disabled = startBtn.disabled; };
      new MutationObserver(syncAgentSend).observe(startBtn, { attributes: true, attributeFilter: ['disabled'] });
      syncAgentSend();
    }
    questionInput?.addEventListener('keydown', event => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && startBtn && !startBtn.disabled) {
        event.preventDefault();
        triggerAgentSubmit();
      }
    });

    // Surface primary Online Policy quick-start action before a session begins
    const quickStartBar = byId('online-quick-start-bar');
    const quickStartBtn = byId('online-quick-start');
    const dgpForm = byId('seq-dgp-form');
    const dgpSubmit = byId('seq-dgp-generate');
    const seqResetBtn = byId('seq-reset');
    if (quickStartBar && quickStartBtn && dgpForm) {
      quickStartBtn.addEventListener('click', () => {
        if (typeof dgpForm.requestSubmit === 'function') dgpForm.requestSubmit();
        else dgpSubmit?.click();
      });
      const syncQuickStart = () => {
        const hasSession = Boolean(seqResetBtn && !seqResetBtn.hidden);
        quickStartBar.hidden = hasSession;
        if (dgpSubmit) {
          quickStartBtn.disabled = dgpSubmit.disabled;
          quickStartBtn.textContent = dgpSubmit.disabled ? '正在启动仿真实验…' : '开始仿真实验 →';
        }
      };
      const obs = new MutationObserver(syncQuickStart);
      if (seqResetBtn) obs.observe(seqResetBtn, { attributes: true, attributeFilter: ['hidden'] });
      if (dgpSubmit) obs.observe(dgpSubmit, { attributes: true, attributeFilter: ['disabled'] });
      syncQuickStart();
    }
    byId('go-to-network-files')?.addEventListener('click', () => {
      const drawer = byId('secondary-study-options');
      const net = byId('network-input');
      if (drawer) drawer.open = true;
      if (net) net.open = true;
    });

    // Intercept sidebar / link clicks carrying data-subview-link
    document.addEventListener('click', event => {
      const link = event.target.closest('[data-subview-link]');
      if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const target = link.dataset.subviewLink;
      if (document.body.dataset.sitePage !== 'workbench') {
        window.WorkbenchRouter?.navigate('identification');
      }
      setSubview(target);
    }, true);

    byId('open-connections-subview')?.addEventListener('click', () => setSubview('connections'));

    // Whenever WorkbenchRouter navigates to any page (including home), clean up resource subviews
    document.addEventListener('workbench-pagechange', event => {
      const page = event.detail?.page;
      if (page === 'home') {
        activeSubview = null;
        const exView = byId('subview-examples');
        const connView = byId('subview-connections');
        if (exView) exView.hidden = true;
        if (connView) connView.hidden = true;
        const apiSettings = byId('api-settings');
        if (apiSettings && apiSettingsHome && apiSettingsHome.parentNode && apiSettings.parentNode !== apiSettingsHome.parentNode) {
          apiSettingsHome.after(apiSettings);
        }
        const wb = byId('site-workbench');
        if (wb) {
          wb.classList.remove('mobile-menu-open');
          byId('wb-mobile-menu-btn')?.setAttribute('aria-expanded', 'false');
        }
      } else if (page) {
        setSubview(null);
        const section = document.querySelector(`section[data-workbench-page="${page}"]`);
        if (section && !reducedMotion.matches) {
          section.classList.remove('lum-view-enter');
          void section.offsetWidth;
          section.classList.add('lum-view-enter');
        }
      }
    });

    // Always close the mobile sidebar drawer when clicking any sidebar navigation link
    document.querySelectorAll('.sidebar-nav a').forEach(link => {
      link.addEventListener('click', () => {
        const wb = byId('site-workbench');
        if (wb && wb.classList.contains('mobile-menu-open')) {
          wb.classList.remove('mobile-menu-open');
          byId('wb-mobile-menu-btn')?.setAttribute('aria-expanded', 'false');
        }
      });
    });

    // Save-key toast feedback
    byId('save-key')?.addEventListener('click', () => {
      setTimeout(() => {
        const msg = byId('input-message')?.textContent || '';
        if (msg) showToast(msg);
      }, 150);
    });
  }

  /* ------------------------------------------------------------------------
     3. Pipeline Ribbon + Composer Status & Progressive Disclosure
     ------------------------------------------------------------------------ */
  function initPipelineAndComposer() {
    const ribbon = byId('project-progress');
    if (ribbon) {
      const items = Array.from(ribbon.querySelectorAll('li[data-progress]'));
      items.forEach(item => {
        item.setAttribute('role', 'button');
        item.tabIndex = 0;
        const go = () => {
          const route = item.dataset.progress;
          if (route && window.WorkbenchRouter) window.WorkbenchRouter.navigate(route);
        };
        item.addEventListener('click', go);
        item.addEventListener('keydown', event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            go();
          }
        });
      });

      const syncStates = () => {
        items.forEach(item => {
          const text = (item.querySelector('span')?.textContent || '').trim();
          if (/已完成/.test(text)) item.dataset.stepState = 'done';
          else if (/修改|重算|重新/.test(text)) item.dataset.stepState = 'stale';
          else delete item.dataset.stepState;
        });
      };
      new MutationObserver(syncStates).observe(ribbon, { subtree: true, characterData: true, childList: true });
      syncStates();
    }

    // Mobile workbench menu toggle
    const mobileBtn = byId('wb-mobile-menu-btn');
    const wb = byId('site-workbench');
    if (mobileBtn && wb) {
      mobileBtn.addEventListener('click', () => {
        const open = wb.classList.toggle('mobile-menu-open');
        mobileBtn.setAttribute('aria-expanded', String(open));
      });
    }

    // Collapsible example rail on 01 Identification (defaults to collapsed for focused Agent workspace)
    const railBtn = byId('toggle-examples-rail');
    const layout = document.querySelector('#identification-page .layout');
    const syncRailBtn = () => {
      if (!railBtn || !layout) return;
      const collapsed = layout.classList.contains('rail-collapsed');
      const total = document.querySelectorAll('#examples article.example').length;
      railBtn.textContent = collapsed
        ? (total ? `展开示例栏 (${total})` : '展开示例栏')
        : '收起示例栏';
      railBtn.setAttribute('aria-expanded', String(!collapsed));
    };
    if (railBtn && layout) {
      railBtn.addEventListener('click', () => {
        layout.classList.toggle('rail-collapsed');
        syncRailBtn();
      });
      syncRailBtn();
    }
    window.__syncRailBtn = syncRailBtn;
    window.__openExamplesRail = () => {
      if (layout && layout.classList.contains('rail-collapsed')) {
        layout.classList.remove('rail-collapsed');
        syncRailBtn();
      }
      const lib = byId('example-library');
      if (lib) {
        lib.open = true;
        if (window.innerWidth <= 960) {
          lib.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    };

    // Sync connection & data status across sidebar dot & Agent composer dock pills
    const keyStatus = byId('key-status');
    const connStatus = byId('connection');
    const dataStatus = byId('data-file-status');
    const sidebarDot = byId('sidebar-conn-dot');
    const agentConnDot = byId('agent-conn-dot');
    const agentDataDot = byId('agent-data-dot');
    const composerDot = byId('composer-conn-dot');
    const composerText = byId('composer-conn-text');

    function syncConnection() {
      const keyText = (keyStatus?.textContent || '').trim();
      const connText = (connStatus?.textContent || '').trim();
      const configured = /已保存/.test(keyText);
      const localOk = /已连接/.test(connText);
      const stateVal = configured ? 'true' : localOk ? 'pending' : 'false';
      if (sidebarDot) {
        sidebarDot.dataset.connected = stateVal;
        sidebarDot.title = configured ? keyText : (localOk ? '本地服务已连接（尚未配置 API Key）' : connText);
      }
      if (agentConnDot) agentConnDot.dataset.state = configured ? 'ready' : 'pending';
      if (composerDot) composerDot.dataset.connected = stateVal;
      if (composerText) {
        composerText.textContent = configured
          ? `模型已就绪 · ${keyText.replace(/^已保存\s*/, '')}`
          : '模型连接：尚未配置 API Key（估计与策略仿真可直接使用）';
      }
    }
    function syncDataDot() {
      if (!agentDataDot || !dataStatus) return;
      const txt = (dataStatus.textContent || '').trim();
      const hasData = Boolean(txt) && !/未选择|未添加/.test(txt);
      agentDataDot.dataset.state = hasData ? 'ready' : 'idle';
    }
    if (keyStatus) new MutationObserver(syncConnection).observe(keyStatus, { childList: true, characterData: true, subtree: true });
    if (connStatus) new MutationObserver(syncConnection).observe(connStatus, { childList: true, characterData: true, subtree: true });
    if (dataStatus) new MutationObserver(syncDataDot).observe(dataStatus, { childList: true, characterData: true, subtree: true });
    syncConnection();
    syncDataDot();

    // Update Study Description filled-fields & assumptions badge dynamically
    const descBadge = byId('study-desc-badge');
    const studyInputs = ['study-design', 'study-data', 'study-conditions'].map(byId).filter(Boolean);
    const assumptionInputs = ['assume-consistency', 'assume-finite-means'].map(byId).filter(Boolean);
    function syncStudyBadge() {
      if (!descBadge) return;
      const filled = studyInputs.filter(el => el.value.trim().length > 0).length;
      const checked = assumptionInputs.filter(el => el.checked).length;
      if (filled && checked) descBadge.textContent = `已填写 ${filled}/3 项 · ${checked} 项假设`;
      else if (filled) descBadge.textContent = `已填写 ${filled}/3 项`;
      else if (checked) descBadge.textContent = `已勾选 ${checked} 项假设`;
      else descBadge.textContent = '按需补充';
      descBadge.dataset.filled = (filled || checked) ? 'true' : 'false';
    }
    studyInputs.forEach(el => el.addEventListener('input', syncStudyBadge));
    assumptionInputs.forEach(el => el.addEventListener('change', syncStudyBadge));
    byId('study-desc-modal')?.addEventListener('close', syncStudyBadge);
    byId('clear-input')?.addEventListener('click', () => {
      document.querySelectorAll('#agent-quick-cases .agent-case-pill').forEach(btn => {
        btn.setAttribute('aria-pressed', 'false');
      });
      setTimeout(() => {
        syncStudyBadge();
        showToast('已新建空白研究问题');
      }, 40);
    });
    syncStudyBadge();
    window.__syncStudyBadge = syncStudyBadge;
  }

  /* ------------------------------------------------------------------------
     4. Example Search, Category Filter, Home Quickstart & Full Gallery Subview
     ------------------------------------------------------------------------ */
  function classifyExample(text) {
    const t = (text || '').toLowerCase();
    const tags = ['all'];
    if (/门店|网络|朋友|同事|同伴|接种|培训/.test(t)) tags.push('network');
    if (/文献|jasa|pnas|aoas|aer|biometrika/.test(t)) tags.push('literature');
    if (/partial|上下限|范围/.test(t)) tags.push('partial');
    if (/dag|病情|吸烟|后门|前门/.test(t)) tags.push('dag');
    return tags;
  }

  function initExampleEnhancements() {
    const examplesContainer = byId('examples');
    const library = byId('example-library');
    if (!examplesContainer || !library) return;

    // Lock the right Example Library drawer permanently open once the rail is expanded (no vertical collapse)
    library.open = true;
    const librarySummary = library.querySelector(':scope > summary');
    if (librarySummary) {
      librarySummary.tabIndex = -1;
      librarySummary.addEventListener('click', event => event.preventDefault());
    }
    library.addEventListener('toggle', () => {
      if (!library.open) library.open = true;
    });

    const filterBox = document.createElement('div');
    filterBox.className = 'example-filter-box';
    filterBox.innerHTML = `
      <input id="example-search-input" class="example-search-input" type="search" placeholder="搜索研究示例..." aria-label="搜索研究示例">
      <div class="example-filter-chips" role="group" aria-label="按类型筛选示例">
        <button type="button" class="example-filter-chip" data-filter="all" aria-pressed="true">全部</button>
        <button type="button" class="example-filter-chip" data-filter="network" aria-pressed="false">网络干扰</button>
        <button type="button" class="example-filter-chip" data-filter="literature" aria-pressed="false">文献改编</button>
        <button type="button" class="example-filter-chip" data-filter="partial" aria-pressed="false">部分识别</button>
        <button type="button" class="example-filter-chip" data-filter="dag" aria-pressed="false">DAG</button>
      </div>
    `;
    examplesContainer.before(filterBox);

    const searchInput = byId('example-search-input');
    let railFilter = 'all';

    function applyRailFilter() {
      const q = (searchInput.value || '').trim().toLowerCase();
      const cards = examplesContainer.querySelectorAll('article.example');
      let visibleCount = 0;
      cards.forEach(card => {
        const categories = classifyExample(card.textContent);
        const show = (railFilter === 'all' || categories.includes(railFilter)) &&
          (!q || (card.textContent || '').toLowerCase().includes(q));
        card.hidden = !show;
        if (show) visibleCount++;
      });
      const extraDetails = examplesContainer.querySelector('.examples-extra');
      if (extraDetails && (q || railFilter !== 'all')) extraDetails.open = true;
      const badge = byId('sidebar-example-count');
      if (badge && cards.length) badge.textContent = String(cards.length);
      const countEl = byId('example-count');
      if (countEl && cards.length) {
        countEl.textContent = q || railFilter !== 'all'
          ? `显示 ${visibleCount} / ${cards.length}`
          : `${cards.length} 个示例`;
      }
    }

    searchInput.addEventListener('input', applyRailFilter);
    filterBox.addEventListener('click', event => {
      const chip = event.target.closest('.example-filter-chip');
      if (!chip) return;
      railFilter = chip.dataset.filter || 'all';
      filterBox.querySelectorAll('.example-filter-chip').forEach(btn => {
        btn.setAttribute('aria-pressed', String(btn === chip));
      });
      applyRailFilter();
    });

    // Load toast & quick-case pill active sync when clicking rail examples
    examplesContainer.addEventListener('click', event => {
      const loadBtn = event.target.closest('button[data-load]');
      if (loadBtn) {
        const loadedIdx = loadBtn.dataset.load;
        document.querySelectorAll('#agent-quick-cases .agent-case-pill').forEach(btn => {
          btn.setAttribute('aria-pressed', String(btn.dataset.loadIndex === loadedIdx));
        });
        const title = loadBtn.closest('article.example')?.querySelector('h3')?.textContent?.trim();
        setTimeout(() => {
          window.__syncStudyBadge?.();
          if (title) showToast(`已载入「${title}」`);
        }, 80);
      }
    });

    // Curated complete reference cases bar directly above the Agent Composer
    const quickCasesBar = byId('agent-quick-cases');
    const quickCasePresets = [
      {
        match: /100\s*家门店/,
        label: '100家门店全流程',
        icon: '<svg viewBox="0 0 16 16" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="4" cy="4.5" r="1.8"/><circle cx="12" cy="5.5" r="1.8"/><circle cx="7.5" cy="12" r="1.8"/><path d="M5.8 4.8 10.2 5.3M4.7 6.1l2.1 4.2M11 7l-2.4 3.6"/></svg>'
      },
      {
        match: /60\s*家门店/,
        label: '60家门店三效应',
        icon: '<svg viewBox="0 0 16 16" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="4" cy="4.5" r="1.8"/><circle cx="12" cy="5.5" r="1.8"/><circle cx="7.5" cy="12" r="1.8"/><path d="M5.8 4.8 10.2 5.3M4.7 6.1l2.1 4.2M11 7l-2.4 3.6"/></svg>'
      },
      {
        match: /疫苗|接种/,
        label: '疫苗两阶段试验',
        icon: '<svg viewBox="0 0 16 16" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.2 13 4.2v3.7c0 3-2.1 5.1-5 6-2.9-.9-5-3-5-6V4.2L8 2.2Z"/><path d="M6.2 8.1 7.5 9.4 10 6.8"/></svg>'
      },
      {
        match: /朋友被邀请|校园/,
        label: '校园社交网络',
        icon: '<svg viewBox="0 0 16 16" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="5.8" cy="5.5" r="2"/><circle cx="11.2" cy="6.2" r="1.6"/><path d="M2.5 13c.4-2.1 1.7-3.2 3.3-3.2s2.9 1.1 3.3 3.2M10.2 10.2c1.4.2 2.5 1.1 3.1 2.8"/></svg>'
      },
      {
        match: /全用相对全不用|试点只开三家|PARTIAL/i,
        label: '网络部分识别界',
        icon: '<svg viewBox="0 0 16 16" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h10M3 12h10M8 4v8M5.8 6.2 8 4l2.2 2.2M5.8 9.8 8 12l2.2-2.2"/></svg>'
      },
      {
        match: /后门|不同病情/,
        label: '经典后门因果图',
        icon: '<svg viewBox="0 0 16 16" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="3.5" r="1.6"/><circle cx="3.5" cy="12" r="1.6"/><circle cx="12.5" cy="12" r="1.6"/><path d="M7.1 4.9 4.3 10.5M8.9 4.9l2.8 5.6M5.2 12h5.6"/></svg>'
      }
    ];

    function renderQuickCases(cards) {
      if (!quickCasesBar || !cards.length) return;
      const prevActive = quickCasesBar.querySelector('.agent-case-pill[aria-pressed="true"]')?.dataset.loadIndex || null;
      const railToggleBtn = byId('toggle-examples-rail');
      quickCasesBar.querySelectorAll('.agent-case-pill, .agent-case-more').forEach(el => el.remove());

      const picked = [];
      const usedIdx = new Set();
      for (const preset of quickCasePresets) {
        if (picked.length >= 5) break;
        const found = cards.find(card => {
          const idx = card.querySelector('button[data-load]')?.dataset.load;
          if (!idx || usedIdx.has(idx)) return false;
          return preset.match.test(card.textContent || '');
        });
        if (found) {
          const idx = found.querySelector('button[data-load]').dataset.load;
          usedIdx.add(idx);
          picked.push({
            idx,
            label: preset.label,
            icon: preset.icon,
            fullTitle: found.querySelector('h3')?.textContent?.trim() || preset.label,
            desc: found.querySelector('p')?.textContent?.trim() || ''
          });
        }
      }

      const frag = document.createDocumentFragment();
      picked.forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'agent-case-pill';
        btn.dataset.loadIndex = item.idx;
        btn.setAttribute('aria-pressed', String(prevActive === item.idx));
        btn.title = item.desc ? `${item.fullTitle} — ${item.desc}` : item.fullTitle;
        btn.innerHTML = `${item.icon}<span></span>`;
        btn.querySelector('span').textContent = item.label;
        btn.addEventListener('click', () => {
          examplesContainer.querySelector(`button[data-load="${item.idx}"]`)?.click();
        });
        frag.append(btn);
      });

      if (railToggleBtn && railToggleBtn.parentNode === quickCasesBar) {
        quickCasesBar.insertBefore(frag, railToggleBtn);
      } else {
        quickCasesBar.append(frag);
        if (railToggleBtn) quickCasesBar.append(railToggleBtn);
      }
      window.__syncRailBtn?.();
    }

    // Gallery subview filtering
    const galleryGrid = byId('gallery-examples-grid');
    const gallerySearch = byId('gallery-search-input');
    const galleryChips = byId('gallery-filter-chips');
    let galleryFilter = 'all';

    function renderGalleryAndHome() {
      const cards = Array.from(examplesContainer.querySelectorAll('article.example'));
      if (!cards.length) return;
      renderQuickCases(cards);

      // 1. Home Quickstart: Asymmetric Featured Spotlight (left) + Compact Research Feed List (right)
      const homeGrid = byId('home-quickstart-grid');
      const homeSection = byId('home-quickstart');
      if (homeGrid && homeSection) {
        homeGrid.innerHTML = '';
        const makeAction = idx => () => {
          window.WorkbenchRouter?.navigate('identification');
          setSubview(null);
          examplesContainer.querySelector(`button[data-load="${idx}"]`)?.click();
        };

        const featuredCard = cards[0];
        if (featuredCard) {
          const badgeText = featuredCard.querySelector('.tag')?.textContent?.trim() || '旗舰示例';
          const titleText = featuredCard.querySelector('h3')?.textContent?.trim() || '';
          const descText = featuredCard.querySelector('p')?.textContent?.trim() || '';
          const loadIdx = featuredCard.querySelector('button[data-load]')?.dataset.load;
          const viewIdx = featuredCard.querySelector('button[data-view]')?.dataset.view;

          const spotlight = document.createElement('article');
          spotlight.className = 'home-featured-card';

          const meta = document.createElement('div');
          meta.className = 'home-featured-meta';
          const eyebrow = document.createElement('span');
          eyebrow.className = 'home-featured-kicker';
          eyebrow.textContent = 'FEATURED · END-TO-END';
          const badge = document.createElement('span');
          badge.className = 'home-quickstart-badge';
          badge.textContent = badgeText;
          meta.append(eyebrow, badge);

          const h3 = document.createElement('h3');
          h3.textContent = titleText;
          const p = document.createElement('p');
          p.textContent = descText;

          const specs = document.createElement('div');
          specs.className = 'home-featured-specs';
          ['网络干扰', '直接 / 溢出 / 总效应', '含完整历史核验'].forEach(label => {
            const chip = document.createElement('span');
            chip.textContent = label;
            specs.append(chip);
          });

          const actions = document.createElement('div');
          actions.className = 'home-featured-actions';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'home-featured-btn';
          btn.textContent = '载入旗舰示例 →';
          btn.addEventListener('click', makeAction(loadIdx));

          const viewBtn = document.createElement('button');
          viewBtn.type = 'button';
          viewBtn.className = 'text-button';
          viewBtn.textContent = '查看历史核验结果';
          viewBtn.addEventListener('click', () => {
            window.WorkbenchRouter?.navigate('identification');
            setSubview(null);
            examplesContainer.querySelector(`button[data-view="${viewIdx}"]`)?.click();
          });

          actions.append(btn, viewBtn);
          spotlight.append(meta, h3, p, specs, actions);
          homeGrid.append(spotlight);
        }

        const feed = document.createElement('div');
        feed.className = 'home-examples-feed';
        cards.slice(1, 4).forEach(card => {
          const badgeText = card.querySelector('.tag')?.textContent?.trim() || '研究示例';
          const titleText = card.querySelector('h3')?.textContent?.trim() || '';
          const descText = card.querySelector('p')?.textContent?.trim() || '';
          const loadIdx = card.querySelector('button[data-load]')?.dataset.load;

          const row = document.createElement('article');
          row.className = 'home-feed-row';

          const info = document.createElement('div');
          info.className = 'home-feed-info';
          const badge = document.createElement('span');
          badge.className = 'home-feed-badge';
          badge.textContent = badgeText;
          const h3 = document.createElement('h3');
          h3.textContent = titleText;
          const p = document.createElement('p');
          p.textContent = descText;
          info.append(badge, h3, p);

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'home-feed-btn';
          btn.textContent = '载入 →';
          btn.addEventListener('click', makeAction(loadIdx));

          row.append(info, btn);
          row.addEventListener('click', event => {
            if (event.target.closest('button')) return;
            makeAction(loadIdx)();
          });
          feed.append(row);
        });

        const feedFooter = document.createElement('div');
        feedFooter.className = 'home-feed-footer';
        const summary = document.createElement('span');
        summary.textContent = `共 ${cards.length} 个内置场景（涵盖网络干扰、文献改编、部分识别与 DAG）`;
        const allBtn = document.createElement('button');
        allBtn.type = 'button';
        allBtn.className = 'text-button';
        allBtn.textContent = '浏览全部示例库 →';
        allBtn.addEventListener('click', () => {
          if (document.body.dataset.sitePage !== 'workbench') window.WorkbenchRouter?.navigate('identification');
          setSubview('examples');
        });
        feedFooter.append(summary, allBtn);
        feed.append(feedFooter);

        homeGrid.append(feed);
        homeSection.hidden = false;
      }

      // 2. Full 3-Column Gallery Subview
      if (galleryGrid) {
        const q = (gallerySearch?.value || '').trim().toLowerCase();
        galleryGrid.innerHTML = '';
        cards.forEach(card => {
          const rawText = card.textContent || '';
          const categories = classifyExample(rawText);
          if (galleryFilter !== 'all' && !categories.includes(galleryFilter)) return;
          if (q && !rawText.toLowerCase().includes(q)) return;

          const badgeText = card.querySelector('.tag')?.textContent?.trim() || '研究示例';
          const titleText = card.querySelector('h3')?.textContent?.trim() || '';
          const descText = card.querySelector('p')?.textContent?.trim() || '';
          const loadIdx = card.querySelector('button[data-load]')?.dataset.load;
          const viewBtn = card.querySelector('button[data-view]');
          const viewIdx = viewBtn?.dataset.view;
          const viewLabel = viewBtn?.textContent?.trim() || '查看详情';

          const el = document.createElement('article');
          el.className = 'gallery-card';

          const badge = document.createElement('span');
          badge.className = 'home-quickstart-badge';
          badge.textContent = badgeText;

          const h3 = document.createElement('h3');
          h3.textContent = titleText;

          const p = document.createElement('p');
          p.textContent = descText;

          const actions = document.createElement('div');
          actions.className = 'gallery-card-actions';

          const loadAction = document.createElement('button');
          loadAction.type = 'button';
          loadAction.className = 'gallery-load-btn';
          loadAction.textContent = '载入工作台 →';
          loadAction.addEventListener('click', () => {
            setSubview(null);
            window.WorkbenchRouter?.navigate('identification');
            examplesContainer.querySelector(`button[data-load="${loadIdx}"]`)?.click();
          });

          const viewAction = document.createElement('button');
          viewAction.type = 'button';
          viewAction.className = 'text-button';
          viewAction.textContent = viewLabel;
          viewAction.addEventListener('click', () => {
            setSubview(null);
            window.WorkbenchRouter?.navigate('identification');
            examplesContainer.querySelector(`button[data-view="${viewIdx}"]`)?.click();
          });

          actions.append(loadAction, viewAction);
          el.append(badge, h3, p, actions);
          galleryGrid.append(el);
        });

        if (!galleryGrid.children.length) {
          galleryGrid.innerHTML = '<p class="cmdk-empty">未找到匹配的研究示例</p>';
        }
      }
    }

    gallerySearch?.addEventListener('input', renderGalleryAndHome);
    galleryChips?.addEventListener('click', event => {
      const chip = event.target.closest('.example-filter-chip');
      if (!chip) return;
      galleryFilter = chip.dataset.filter || 'all';
      galleryChips.querySelectorAll('.example-filter-chip').forEach(btn => {
        btn.setAttribute('aria-pressed', String(btn === chip));
      });
      renderGalleryAndHome();
    });

    new MutationObserver(() => {
      applyRailFilter();
      renderGalleryAndHome();
    }).observe(examplesContainer, { childList: true });

    applyRailFilter();
    renderGalleryAndHome();
  }

  /* ------------------------------------------------------------------------
     5. Policy Tactile Simulator Polish + Click-Anywhere Mode Cards
     ------------------------------------------------------------------------ */
  function initPolicyEnhancements() {
    // Click anywhere on Offline / Online Policy mode choice cards to activate tab
    document.querySelectorAll('#policy-workspace .policy-mode-choice').forEach(card => {
      card.addEventListener('click', event => {
        if (event.target.closest('button')) return;
        card.querySelector('button[role="tab"]')?.click();
      });
    });

    const plansContainer = byId('policy-example-plans');
    const spilloverSwitch = byId('policy-example-spillover');
    if (!plansContainer || !spilloverSwitch) return;

    function annotatePlans() {
      const on = spilloverSwitch.checked;
      plansContainer.querySelectorAll('.policy-example-plan').forEach(plan => {
        plan.dataset.spilloverActive = String(on);
        const treated = plan.dataset.examplePlan;
        const items = Array.from(plan.querySelectorAll('.policy-example-graph li'));
        items.forEach((li, idx) => {
          li.querySelector('.policy-example-spill-tag')?.remove();
          delete li.dataset.spillRight;
          if (!on) return;
          if (treated === 'A' && idx === 0) li.dataset.spillRight = 'true';
          if (treated === 'B' && (idx === 0 || idx === 1)) li.dataset.spillRight = 'true';
          const spillSource = li.querySelector('.policy-example-spillover-source');
          const scoreEl = li.querySelector('.policy-example-node-score b');
          if (spillSource && scoreEl) {
            const tag = document.createElement('span');
            tag.className = 'policy-example-spill-tag';
            tag.textContent = `+${scoreEl.textContent} 溢出`;
            li.prepend(tag);
          }
        });
      });
    }

    new MutationObserver(annotatePlans).observe(plansContainer, { childList: true });
    annotatePlans();
  }

  /* ------------------------------------------------------------------------
     6. Global Command Palette (⌘K / Ctrl+K)
     ------------------------------------------------------------------------ */
  function initCommandPalette() {
    const trigger = byId('cmdk-trigger');
    const backdrop = byId('cmdk-modal');
    const input = byId('cmdk-input');
    const list = byId('cmdk-list');
    if (!backdrop || !input || !list) return;

    let selectedIdx = 0;
    let currentItems = [];

    function buildCommands() {
      const commands = [
        {
          group: '研究流程',
          title: '产品介绍（首页）',
          subtitle: '返回概览页查看核心三步流程与精选示例',
          tag: '首页',
          run: () => window.WorkbenchRouter?.navigate('home')
        },
        {
          group: '研究流程',
          title: '01 因果识别',
          subtitle: '描述研究问题、补充数据与网络关系并执行识别核验',
          tag: 'ID',
          run: () => { setSubview(null); window.WorkbenchRouter?.navigate('identification'); }
        },
        {
          group: '研究流程',
          title: '02 效应估计 · 真实数据',
          subtitle: '使用 iPFN 估计直接效应、溢出效应与局部总效应',
          tag: 'Estimation',
          run: () => {
            setSubview(null);
            window.WorkbenchRouter?.navigate('estimation');
            byId('estimation-real-button')?.click();
          }
        },
        {
          group: '研究流程',
          title: '02 效应估计 · 展示合成基准',
          subtitle: '查看论文合成对比表、耗时帕累托与交互式 3D 视图',
          tag: 'Benchmark',
          run: () => {
            setSubview(null);
            window.WorkbenchRouter?.navigate('estimation');
            byId('estimation-synthetic-button')?.click();
          }
        },
        {
          group: '研究流程',
          title: '03 策略决策 · Offline Policy（仿真合成）',
          subtitle: '无需 API Key，调节网络环境与预算运行 64 轮仿真对照',
          tag: 'Offline',
          run: () => {
            setSubview(null);
            window.WorkbenchRouter?.navigate('policy');
            byId('policy-tab-offline')?.click();
            byId('policy-synthetic-button')?.click();
          }
        },
        {
          group: '研究流程',
          title: '03 策略决策 · 查看模拟机制（得分公式与参数表）',
          subtitle: '展开仿真环境得分公式、符号说明与 6 项核心参数对照表',
          tag: 'Mechanism',
          run: () => {
            setSubview(null);
            window.WorkbenchRouter?.navigate('policy');
            byId('policy-tab-offline')?.click();
            byId('policy-synthetic-button')?.click();
            const mech = byId('policy-simulation-mechanism');
            if (mech) {
              mech.open = true;
              setTimeout(() => mech.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
            }
          }
        },
        {
          group: '研究流程',
          title: '03 策略决策 · Online / Sequential Policy',
          subtitle: '逐轮交互决策、实时网络反馈与 RL 策略对照',
          tag: 'Online',
          run: () => {
            setSubview(null);
            window.WorkbenchRouter?.navigate('policy');
            byId('policy-tab-sequential')?.click();
          }
        },
        {
          group: '研究资源与设置',
          title: '示例与历史结果库（全屏浏览）',
          subtitle: '按分类检索全部 13 个研究示例并一键载入工作台',
          tag: '资源',
          run: () => {
            if (document.body.dataset.sitePage !== 'workbench') window.WorkbenchRouter?.navigate('identification');
            setSubview('examples');
          }
        },
        {
          group: '研究资源与设置',
          title: '模型连接配置（API Key）',
          subtitle: '配置或切换 OpenAI 兼容模型与密钥',
          tag: '设置',
          run: () => {
            if (document.body.dataset.sitePage !== 'workbench') window.WorkbenchRouter?.navigate('identification');
            setSubview('connections');
          }
        },
        {
          group: '研究资源与设置',
          title: '新建空白研究问题',
          subtitle: '清空当前表单并开始一项新的因果识别研究',
          tag: '操作',
          run: () => {
            setSubview(null);
            window.WorkbenchRouter?.navigate('identification');
            byId('clear-input')?.click();
          }
        }
      ];

      document.querySelectorAll('#examples article.example').forEach(card => {
        const title = card.querySelector('h3')?.textContent?.trim();
        const badge = card.querySelector('.tag')?.textContent?.trim() || '示例';
        const loadBtn = card.querySelector('button[data-load]');
        if (!title || !loadBtn) return;
        commands.push({
          group: '内置研究示例',
          title,
          subtitle: card.querySelector('p')?.textContent?.trim() || '点击载入此研究示例',
          tag: badge.slice(0, 14),
          run: () => {
            setSubview(null);
            window.WorkbenchRouter?.navigate('identification');
            loadBtn.click();
          }
        });
      });

      return commands;
    }

    function renderList() {
      const q = (input.value || '').trim().toLowerCase();
      const all = buildCommands();
      currentItems = all.filter(item =>
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.tag.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
      );
      selectedIdx = Math.min(selectedIdx, Math.max(0, currentItems.length - 1));

      if (!currentItems.length) {
        list.innerHTML = '<div class="cmdk-empty">未找到匹配的功能或研究示例</div>';
        return;
      }

      list.innerHTML = '';
      let lastGroup = '';
      currentItems.forEach((item, index) => {
        if (item.group !== lastGroup) {
          lastGroup = item.group;
          const groupEl = document.createElement('div');
          groupEl.className = 'cmdk-group-label';
          groupEl.textContent = lastGroup;
          list.append(groupEl);
        }
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cmdk-item';
        btn.setAttribute('role', 'option');
        btn.setAttribute('aria-selected', String(index === selectedIdx));

        const main = document.createElement('span');
        main.className = 'cmdk-item-main';
        const strong = document.createElement('strong');
        strong.textContent = item.title;
        const small = document.createElement('small');
        small.textContent = item.subtitle;
        main.append(strong, small);

        const tag = document.createElement('span');
        tag.className = 'cmdk-item-tag';
        tag.textContent = item.tag;

        btn.append(main, tag);
        btn.addEventListener('mouseenter', () => {
          selectedIdx = index;
          updateSelection();
        });
        btn.addEventListener('click', () => execute(index));
        list.append(btn);
      });
    }

    function updateSelection() {
      const buttons = list.querySelectorAll('.cmdk-item');
      buttons.forEach((btn, idx) => {
        btn.setAttribute('aria-selected', String(idx === selectedIdx));
        if (idx === selectedIdx) btn.scrollIntoView({ block: 'nearest' });
      });
    }

    function execute(index) {
      const item = currentItems[index];
      close();
      if (item) item.run();
    }

    function open() {
      const wb = byId('site-workbench');
      if (wb && wb.classList.contains('mobile-menu-open')) {
        wb.classList.remove('mobile-menu-open');
        byId('wb-mobile-menu-btn')?.setAttribute('aria-expanded', 'false');
      }
      backdrop.hidden = false;
      input.value = '';
      selectedIdx = 0;
      renderList();
      input.focus();
    }

    function close() { backdrop.hidden = true; }

    trigger?.addEventListener('click', open);
    backdrop.addEventListener('click', event => { if (event.target === backdrop) close(); });
    input.addEventListener('input', () => { selectedIdx = 0; renderList(); });
    input.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); close(); }
      else if (event.key === 'ArrowDown' && currentItems.length) {
        event.preventDefault();
        selectedIdx = (selectedIdx + 1) % currentItems.length;
        updateSelection();
      } else if (event.key === 'ArrowUp' && currentItems.length) {
        event.preventDefault();
        selectedIdx = (selectedIdx - 1 + currentItems.length) % currentItems.length;
        updateSelection();
      } else if (event.key === 'Enter' && currentItems.length) {
        event.preventDefault();
        execute(selectedIdx);
      }
    });

    document.addEventListener('keydown', event => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (backdrop.hidden) open();
        else close();
      } else if (event.key === 'Escape' && !backdrop.hidden) {
        event.preventDefault();
        close();
      } else if (event.key === 'Escape') {
        const wb = byId('site-workbench');
        if (wb && wb.classList.contains('mobile-menu-open')) {
          wb.classList.remove('mobile-menu-open');
          byId('wb-mobile-menu-btn')?.setAttribute('aria-expanded', 'false');
        }
      }
    });
  }

  /* ------------------------------------------------------------------------
     7. Upload-Stage Estimation Jump & Detached Synthetic Metric Guide Card
     ------------------------------------------------------------------------ */
  function initDirectBypassAndDgp() {
    const goToEstimation = () => {
      setSubview(null);
      window.WorkbenchRouter?.navigate('estimation');
      byId('estimation-real-button')?.click();
      showToast('已跳过因果识别，直接进入效应估计');
    };

    byId('skip-to-estimation')?.addEventListener('click', goToEstimation);
    byId('skip-after-error')?.addEventListener('click', goToEstimation);

    // Reveal recovery skip button automatically if #run-error becomes visible
    const runError = byId('run-error');
    const skipAfterError = byId('skip-after-error');
    if (runError && skipAfterError) {
      const syncErr = () => {
        skipAfterError.hidden = runError.hidden || !runError.textContent.trim();
      };
      new MutationObserver(syncErr).observe(runError, { attributes: true, childList: true, characterData: true, subtree: true });
      syncErr();
    }

    // Detach "评价指标与计算公式" (.sp-metric-guide) out of synthetic charts into its own standalone card
    const estSynth = byId('estimation-synthetic');
    const metricSlot = byId('synthetic-metric-guide-slot');
    if (estSynth && metricSlot) {
      const syncMetricGuide = () => {
        const guide = estSynth.querySelector(':scope .sp-metric-guide');
        if (guide && guide.parentNode !== metricSlot) {
          guide.classList.add('sp-metric-guide-standalone');
          metricSlot.replaceChildren(guide);
        }
        metricSlot.hidden = estSynth.hidden || !metricSlot.children.length;
      };
      new MutationObserver(syncMetricGuide).observe(estSynth, {
        attributes: true,
        attributeFilter: ['hidden'],
        childList: true,
        subtree: true
      });
      syncMetricGuide();
    }
  }

  initHeroCanvas();
  initDedicatedSubviews();
  initPipelineAndComposer();
  initExampleEnhancements();
  initPolicyEnhancements();
  initCommandPalette();
  initDirectBypassAndDgp();
})();
