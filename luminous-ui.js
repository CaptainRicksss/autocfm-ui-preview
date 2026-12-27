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
     2. Dedicated Workbench Sub-Views (Examples Gallery & Model Connections)
     ------------------------------------------------------------------------ */
  function setSubview(name) {
    if (name==='connections' && window.IDWorkspace) {
      window.IDWorkspace.openDialog('model');
      return;
    }
    if (name==='examples' && window.IDWorkspace && document.body.dataset.sitePage==='workbench') {
      window.IDWorkspace.openPanel();
      return;
    }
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
    // Sync expandable secondary chart cue labels & One-Click Expand/Collapse All Charts in Online Policy
    const secondaryChartCards = Array.from(document.querySelectorAll('.online-secondary-charts > details.online-expand-card'));
    const toggleAllChartsBtn = byId('online-toggle-all-charts');
    const syncToggleAllBtn = () => {
      if (!toggleAllChartsBtn || !secondaryChartCards.length) return;
      const anyOpen = secondaryChartCards.some(c => c.open);
      toggleAllChartsBtn.textContent = anyOpen ? '收起全部图表' : '展开全部图表';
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
      });
      syncToggleAllBtn();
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

    // The router has already emitted its first page change before this script runs.
    // A direct workbench URL needs the same step label as in-app navigation.
    if (document.body.dataset.sitePage === 'workbench') setSubview(null);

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

  }

  /* ------------------------------------------------------------------------
     3. Pipeline Ribbon + Composer Status & Progressive Disclosure
     ------------------------------------------------------------------------ */
  function initPipelineAndComposer() {
    // Mobile workbench menu toggle
    const mobileBtn = byId('wb-mobile-menu-btn');
    const wb = byId('site-workbench');
    if (mobileBtn && wb) {
      mobileBtn.addEventListener('click', () => {
        const open = wb.classList.toggle('mobile-menu-open');
        mobileBtn.setAttribute('aria-expanded', String(open));
      });
    }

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

    // Gallery subview filtering
    const galleryGrid = byId('gallery-examples-grid');
    const gallerySearch = byId('gallery-search-input');
    const galleryChips = byId('gallery-filter-chips');
    let galleryFilter = 'all';

    function renderGalleryAndHome() {
      const cards = Array.from(examplesContainer.querySelectorAll('article.example'));
      if (!cards.length) return;


      // Home uses the original example buttons as its data source.
      const homeGrid = byId('home-quickstart-grid');
      const homeSection = byId('home-quickstart');
      if (homeGrid && homeSection) {
        homeGrid.replaceChildren();
        function exampleAction(label, className) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = className;
          button.textContent = label;
          button.insertAdjacentHTML('beforeend', '<svg class="id-icon" aria-hidden="true"><use href="assets/brand/home-icons.svg#arrow"/></svg>');
          return button;
        }
        const makeAction = idx => () => {
          window.WorkbenchRouter?.navigate('identification');
          setSubview(null);
          examplesContainer.querySelector(`button[data-load="${idx}"]`)?.click();
        };

        const featuredCard = cards[0];
        if (featuredCard) {
          const titleText = featuredCard.querySelector('h3')?.textContent?.trim() || '';
          const descText = featuredCard.querySelector('p')?.textContent?.trim() || '';
          const loadIdx = featuredCard.querySelector('button[data-load]')?.dataset.load;
          const viewIdx = featuredCard.querySelector('button[data-view]')?.dataset.view;

          const spotlight = document.createElement('article');
          spotlight.className = 'home-featured-card';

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
          const btn = exampleAction('载入旗舰示例', 'home-featured-btn');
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
          spotlight.append(h3, p, specs, actions);
          homeGrid.append(spotlight);
        }

        const feed = document.createElement('div');
        feed.className = 'home-examples-feed';
        cards.slice(1, 4).forEach(card => {
          const titleText = card.querySelector('h3')?.textContent?.trim() || '';
          const descText = card.querySelector('p')?.textContent?.trim() || '';
          const loadIdx = card.querySelector('button[data-load]')?.dataset.load;

          const row = document.createElement('article');
          row.className = 'home-feed-row';

          const info = document.createElement('div');
          info.className = 'home-feed-info';
          const h3 = document.createElement('h3');
          h3.textContent = titleText;
          const p = document.createElement('p');
          p.textContent = descText;
          info.append(h3, p);

          const btn = exampleAction('载入', 'home-feed-btn');
          btn.setAttribute('aria-label', '载入' + titleText);
          const loadExample = makeAction(loadIdx);
          btn.addEventListener('click', loadExample);

          row.append(info, btn);
          row.addEventListener('click', event => {
            if (event.target.closest('button')) return;
            const selection = window.getSelection();
            if (selection && !selection.isCollapsed && row.contains(selection.anchorNode)) return;
            loadExample();
          });
          feed.append(row);
        });

        const feedFooter = document.createElement('div');
        feedFooter.className = 'home-feed-footer';
        const summary = document.createElement('span');
        const scope = document.createElement('span');
        scope.className = 'home-feed-scope';
        scope.textContent = '（涵盖网络干扰、文献改编、部分识别与 DAG）';
        summary.append(`共 ${cards.length} 个内置场景`, scope);
        const allBtn = exampleAction('浏览全部示例库', 'text-button');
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
        // The preview may deliver the 100-store case separately from the file library.
        // Include it here as in the sidebar, without changing any file-library indexes.
        const entries = cards.map(card => {
          const load = card.querySelector('button[data-load]');
          const view = card.querySelector('button[data-view]');
          return {
            rawText: card.textContent,
            badgeText: card.querySelector('.tag')?.textContent?.trim() || '研究示例',
            titleText: card.querySelector('h3')?.textContent?.trim(),
            descText: card.querySelector('p')?.textContent?.trim(),
            viewLabel: view?.textContent?.trim() || '查看详情',
            load: () => load?.click(),
            view: () => view?.click()
          };
        });
        const featured = window.IDFeatured;
        if (featured && !examples.some(item => item.id === featured.id)) {
          entries.unshift({
            rawText: [featured.title, featured.badge, featured.description].join(' '),
            titleText: featured.title, badgeText: featured.badge, descText: featured.description,
            viewLabel: '查看历史结果',
            load: () => loadExample(featured),
            view: () => showExample(featured)
          });
        }
        entries.forEach(({rawText,badgeText,titleText,descText,viewLabel,load,view}) => {
          if (galleryFilter !== 'all' && !classifyExample(rawText).includes(galleryFilter)) return;
          if (q && !rawText.toLowerCase().includes(q)) return;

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
            load();
          });

          const viewAction = document.createElement('button');
          viewAction.type = 'button';
          viewAction.className = 'text-button';
          viewAction.textContent = viewLabel;
          viewAction.addEventListener('click', () => {
            setSubview(null);
            window.WorkbenchRouter?.navigate('identification');
            view();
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
     5. Policy example spillover indicators
     ------------------------------------------------------------------------ */
  function initPolicyEnhancements() {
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
      const identify = (action, shared=false) => () => {
        const page = window.WorkbenchRouter.page;
        if (page!=='identification' && !(shared && ['estimation','policy'].includes(page))) window.WorkbenchRouter.navigate('identification');
        action();
      };
      const featured = window.IDFeatured || examples.find(item=>item.id==='n100');
      const commands = [
        ...Object.entries({data:'上传数据',network:'对象与关系',docs:'研究说明与附件',model:'模型连接'}).map(([key,title])=>({
          group:'因果识别',title,subtitle:'打开配置',tag:'设置',dialog:key,run:identify(()=>window.IDWorkspace.openDialog(key),key==='model')
        })),
        {group:'因果识别',title:'示例',subtitle:['estimation','policy'].includes(window.WorkbenchRouter.page)?'检索示例与历史结果':'展开示例栏',tag:'工作台',run:identify(()=>window.IDWorkspace.openPanel(),true)},
        {group:'因果识别',title:'分析记录',subtitle:'查看本项目的分析记录',tag:'工作台',run:identify(()=>window.IDWorkspace.openDialog('history'),true)},
        {group:'因果识别',title:'识别结果与审阅',subtitle:'定位到主区结果',tag:'工作台',run:identify(()=>window.IDPanel.reveal())},
        ...(featured?[{group:'内置研究示例',title:'100 家门店 AI 助手试点',subtitle:'载入试点材料与网络数据',tag:'示例',run:identify(()=>loadExample(featured))}]:[]),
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
            if (window.WorkbenchRouter?.navigate('estimation') === false) return;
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
            if (window.WorkbenchRouter?.navigate('estimation') === false) return;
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
      if (item) {
        // Dismissing the palette preserves an open drawer and its unsaved fields.
        if (!item.dialog) window.IDWorkspace?.closeDialog();
        item.run();
      }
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
      backdrop.showModal();
      input.focus();
    }

    function close() {
      backdrop.close();
      backdrop.hidden = true;
    }

    trigger?.addEventListener('click', open);
    backdrop.addEventListener('cancel', event => { event.preventDefault(); close(); });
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
      if (event.defaultPrevented) return;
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
    const goToEstimation = async () => {
      if (pendingExampleFiles) {
        const generation = exampleLoadGeneration;
        showToast('正在载入示例数据，完成后将进入效应估计');
        try { await pendingExampleFiles; } catch { return; } // loadExample shows the error.
        if (generation !== exampleLoadGeneration || window.WorkbenchRouter.page !== 'identification') return;
      }
      setSubview(null);
      if (window.WorkbenchRouter?.navigate('estimation',{skipIdentification:true}) === false) return;
      byId('estimation-real-button')?.click();
      if (byId('estimation-id-status').textContent==='已跳过') window.IDWorkspace.toast('已跳过因果识别，直接进入效应估计');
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

  initDedicatedSubviews();
  initPipelineAndComposer();
  initExampleEnhancements();
  initPolicyEnhancements();
  initCommandPalette();
  initDirectBypassAndDgp();
})();
