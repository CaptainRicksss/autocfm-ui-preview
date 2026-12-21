/* ==========================================================================
   Auto Causal Inference · Luminous UI Enhancements
   Pure progressive presentation & ergonomics layer.
   Never alters scientific logic, review contracts, or backend API payloads.
   ========================================================================== */
(() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ------------------------------------------------------------------------
     1. Interactive Hero Network-Interference Particle Canvas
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
        const count = Math.max(24, Math.min(44, Math.floor((width * height) / 17000)));
        for (let i = 0; i < count; i++) {
          nodes.push({
            x: Math.random() * width,
            y: Math.random() * height,
            vx: (Math.random() - 0.5) * 0.32,
            vy: (Math.random() - 0.5) * 0.32,
            r: 2.2 + Math.random() * 2.4,
            spill: 0,
            kind: i % 5 === 0 ? 'accent' : i % 7 === 0 ? 'emerald' : 'slate'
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

      // Update ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += 3.6;
        rp.alpha *= 0.96;
        if (rp.alpha < 0.02 || rp.r > 260) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(5, 150, 105, ${rp.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Move nodes
      for (const n of nodes) {
        if (step && !reducedMotion.matches) {
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < 12 || n.x > width - 12) n.vx *= -1;
          if (n.y < 12 || n.y > height - 12) n.vy *= -1;
          n.x = Math.max(8, Math.min(width - 8, n.x));
          n.y = Math.max(8, Math.min(height - 8, n.y));
        }
        n.spill *= 0.965;
        for (const rp of ripples) {
          const dist = Math.hypot(n.x - rp.x, n.y - rp.y);
          if (Math.abs(dist - rp.r) < 18) {
            n.spill = Math.min(1, n.spill + 0.65);
          }
        }
      }

      // Draw edges
      const linkDist = 148;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d > linkDist) continue;
          const alpha = (1 - d / linkDist) * 0.22;
          const spillMix = Math.max(a.spill, b.spill);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = spillMix > 0.2
            ? `rgba(5, 150, 105, ${(alpha + spillMix * 0.35).toFixed(3)})`
            : `rgba(91, 91, 240, ${alpha.toFixed(3)})`;
          ctx.lineWidth = spillMix > 0.2 ? 1.3 : 1;
          ctx.stroke();
        }
        if (pointer.active) {
          const dp = Math.hypot(a.x - pointer.x, a.y - pointer.y);
          if (dp < 155) {
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.strokeStyle = `rgba(91, 91, 240, ${((1 - dp / 155) * 0.34).toFixed(3)})`;
            ctx.lineWidth = 1.1;
            ctx.stroke();
          }
        }
      }

      // Draw nodes
      for (const n of nodes) {
        const isSpill = n.spill > 0.15;
        if (isSpill || n.kind === 'accent') {
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r + (isSpill ? 6 * n.spill : 4), 0, Math.PI * 2);
          ctx.fillStyle = isSpill
            ? `rgba(5, 150, 105, ${(0.22 * n.spill).toFixed(3)})`
            : 'rgba(91, 91, 240, 0.10)';
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + (isSpill ? 1.4 * n.spill : 0), 0, Math.PI * 2);
        ctx.fillStyle = isSpill
          ? '#059669'
          : n.kind === 'accent'
            ? 'rgba(91, 91, 240, 0.72)'
            : n.kind === 'emerald'
              ? 'rgba(5, 150, 105, 0.55)'
              : 'rgba(148, 163, 184, 0.52)';
        ctx.fill();
      }

      if (!reducedMotion.matches) {
        rafId = window.requestAnimationFrame(() => drawFrame(true));
      }
    }

    function start() {
      resize();
      if (!width || !height || home.hidden) return;
      if (reducedMotion.matches) {
        drawFrame(false);
      } else if (!rafId) {
        rafId = window.requestAnimationFrame(() => drawFrame(true));
      }
    }

    canvas.addEventListener('pointermove', event => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      pointer.active = true;
    });

    canvas.addEventListener('pointerleave', () => {
      pointer.active = false;
    });

    canvas.addEventListener('click', event => {
      const rect = canvas.getBoundingClientRect();
      ripples.push({
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
        r: 6,
        alpha: 0.65
      });
    });

    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && !home.hidden) start();
    });
    document.addEventListener('workbench-pagechange', () => {
      if (!home.hidden) start();
    });

    start();
  }

  /* ------------------------------------------------------------------------
     2. Clickable Pipeline Ribbon + Live Step State Badges + View Transitions
     ------------------------------------------------------------------------ */
  function initPipelineRibbon() {
    const ribbon = byId('project-progress');
    if (!ribbon) return;

    const items = Array.from(ribbon.querySelectorAll('li[data-progress]'));
    items.forEach(item => {
      item.setAttribute('role', 'button');
      item.tabIndex = 0;
      const go = () => {
        const route = item.dataset.progress;
        if (route && window.WorkbenchRouter) {
          window.WorkbenchRouter.navigate(route);
        }
      };
      item.addEventListener('click', go);
      item.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          go();
        }
      });
    });

    function syncStates() {
      items.forEach(item => {
        const text = (item.querySelector('span')?.textContent || '').trim();
        if (/已完成/.test(text)) {
          item.dataset.stepState = 'done';
        } else if (/修改|重算|重新/.test(text)) {
          item.dataset.stepState = 'stale';
        } else {
          delete item.dataset.stepState;
        }
      });
    }

    new MutationObserver(syncStates).observe(ribbon, {
      subtree: true,
      characterData: true,
      childList: true
    });
    syncStates();

    // Smooth view entrance & mobile bar sync on page change
    const pageLabels = {
      identification: '01 因果识别',
      estimation: '02 效应估计',
      policy: '03 策略决策'
    };

    document.addEventListener('workbench-pagechange', event => {
      const page = event.detail?.page;
      const mobilePill = byId('wb-mobile-step-pill');
      const railToggle = byId('toggle-examples-rail');
      const wb = byId('site-workbench');
      if (mobilePill && pageLabels[page]) {
        mobilePill.textContent = pageLabels[page];
      }
      if (railToggle) {
        railToggle.hidden = page !== 'identification';
      }
      if (wb) {
        wb.classList.remove('mobile-menu-open');
        const btn = byId('wb-mobile-menu-btn');
        if (btn) btn.setAttribute('aria-expanded', 'false');
      }
      const section = document.querySelector(`section[data-workbench-page="${page}"]`);
      if (section && !reducedMotion.matches) {
        section.classList.remove('lum-view-enter');
        void section.offsetWidth;
        section.classList.add('lum-view-enter');
      }
    });
  }

  /* ------------------------------------------------------------------------
     3. Mobile Workbench Menu Toggle & Collapsible Example Rail
     ------------------------------------------------------------------------ */
  function initShellControls() {
    const mobileBtn = byId('wb-mobile-menu-btn');
    const wb = byId('site-workbench');
    if (mobileBtn && wb) {
      mobileBtn.addEventListener('click', () => {
        const open = wb.classList.toggle('mobile-menu-open');
        mobileBtn.setAttribute('aria-expanded', String(open));
      });
    }

    const railBtn = byId('toggle-examples-rail');
    const layout = document.querySelector('#identification-page .layout');
    if (railBtn && layout) {
      railBtn.addEventListener('click', () => {
        const collapsed = layout.classList.toggle('rail-collapsed');
        railBtn.textContent = collapsed ? '展开示例栏' : '收起示例栏';
        railBtn.setAttribute('aria-expanded', String(!collapsed));
      });
    }

    // Live sidebar connection dot sync
    const keyStatus = byId('key-status');
    const connStatus = byId('connection');
    const dot = byId('sidebar-conn-dot');
    function syncConnectionDot() {
      if (!dot) return;
      const keyText = keyStatus?.textContent || '';
      const connText = connStatus?.textContent || '';
      if (/已保存/.test(keyText)) {
        dot.dataset.connected = 'true';
        dot.title = keyText;
      } else if (/已连接/.test(connText)) {
        dot.dataset.connected = 'pending';
        dot.title = '本地服务已连接（尚未配置 LLM API Key）';
      } else {
        dot.dataset.connected = 'false';
        dot.title = connText || '未连接';
      }
    }
    if (keyStatus) new MutationObserver(syncConnectionDot).observe(keyStatus, { childList: true, characterData: true, subtree: true });
    if (connStatus) new MutationObserver(syncConnectionDot).observe(connStatus, { childList: true, characterData: true, subtree: true });
    syncConnectionDot();
  }

  /* ------------------------------------------------------------------------
     4. Real-time Example Search, Category Filter & Home Quickstart Cards
     ------------------------------------------------------------------------ */
  function classifyExample(card) {
    const text = (card.textContent || '').toLowerCase();
    const tags = ['all'];
    if (/门店|网络|朋友|同事|同伴|接种|培训/.test(text)) tags.push('network');
    if (/文献|jasa|pnas|aoas|aer|biometrika/.test(text)) tags.push('literature');
    if (/partial|上下限|范围/.test(text)) tags.push('partial');
    if (/dag|病情|吸烟|后门|前门/.test(text)) tags.push('dag');
    if (/追问|澄清|邀请名单/.test(text)) tags.push('clarification');
    return tags;
  }

  function initExampleEnhancements() {
    const examplesContainer = byId('examples');
    const library = byId('example-library');
    if (!examplesContainer || !library) return;

    // Create search & category filter bar right before #examples
    const filterBox = document.createElement('div');
    filterBox.className = 'example-filter-box';
    filterBox.innerHTML = `
      <input id="example-search-input" class="example-search-input" type="search" placeholder="搜索研究示例或关键词..." aria-label="搜索研究示例">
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
    let activeFilter = 'all';

    function applyFilter() {
      const q = (searchInput.value || '').trim().toLowerCase();
      const cards = examplesContainer.querySelectorAll('article.example');
      let visibleCount = 0;
      cards.forEach(card => {
        const categories = classifyExample(card);
        const matchesCat = activeFilter === 'all' || categories.includes(activeFilter);
        const matchesText = !q || (card.textContent || '').toLowerCase().includes(q);
        const show = matchesCat && matchesText;
        card.hidden = !show;
        if (show) visibleCount++;
      });
      const extraDetails = examplesContainer.querySelector('.examples-extra');
      if (extraDetails && (q || activeFilter !== 'all')) {
        extraDetails.open = true;
      }
      const badge = byId('sidebar-example-count');
      if (badge && cards.length) {
        badge.textContent = String(cards.length);
      }
      const countEl = byId('example-count');
      if (countEl && cards.length) {
        countEl.textContent = q || activeFilter !== 'all'
          ? `显示 ${visibleCount} / ${cards.length} 个示例`
          : `${cards.length} 个示例 · 栏内滚动`;
      }
    }

    searchInput.addEventListener('input', applyFilter);
    filterBox.addEventListener('click', event => {
      const chip = event.target.closest('.example-filter-chip');
      if (!chip) return;
      activeFilter = chip.dataset.filter || 'all';
      filterBox.querySelectorAll('.example-filter-chip').forEach(btn => {
        btn.setAttribute('aria-pressed', String(btn === chip));
      });
      applyFilter();
    });

    // Populate Home Quickstart Cards when examples render
    function syncHomeQuickstart() {
      const grid = byId('home-quickstart-grid');
      const section = byId('home-quickstart');
      const cards = Array.from(examplesContainer.querySelectorAll('article.example'));
      if (!grid || !section || !cards.length) return;

      const picks = cards.slice(0, 3);
      grid.innerHTML = '';
      picks.forEach(card => {
        const badgeText = card.querySelector('.tag')?.textContent || '研究示例';
        const titleText = card.querySelector('h3')?.textContent || '';
        const descText = card.querySelector('p')?.textContent || '';
        const loadBtn = card.querySelector('button[data-load]');
        const loadIndex = loadBtn?.dataset.load;

        const article = document.createElement('article');
        article.className = 'home-quickstart-card';
        const badge = document.createElement('span');
        badge.className = 'home-quickstart-badge';
        badge.textContent = badgeText;
        const h3 = document.createElement('h3');
        h3.textContent = titleText;
        const p = document.createElement('p');
        p.textContent = descText;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = '载入工作台演示 →';
        btn.addEventListener('click', () => {
          window.WorkbenchRouter?.navigate('identification');
          const target = examplesContainer.querySelector(`button[data-load="${loadIndex}"]`);
          if (target) target.click();
        });
        article.append(badge, h3, p, btn);
        grid.append(article);
      });
      section.hidden = false;
    }

    new MutationObserver(() => {
      applyFilter();
      syncHomeQuickstart();
    }).observe(examplesContainer, { childList: true });

    applyFilter();
    syncHomeQuickstart();
  }

  /* ------------------------------------------------------------------------
     5. Tactile A-B-C Policy Spillover Badge Annotation
     ------------------------------------------------------------------------ */
  function initPolicySimulatorPolish() {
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
          delete li.dataset.spillLeft;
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
          subtitle: '查看 Auto Causal Inference 整体流程与架构图',
          tag: '首页',
          run: () => window.WorkbenchRouter?.navigate('home')
        },
        {
          group: '研究流程',
          title: '01 因果识别',
          subtitle: '输入研究问题、上传数据/网络材料并执行识别验证',
          tag: 'ID',
          run: () => window.WorkbenchRouter?.navigate('identification')
        },
        {
          group: '研究流程',
          title: '02 效应估计 · 真实数据',
          subtitle: '使用 iPFN 估计直接效应、溢出效应与局部总效应',
          tag: 'Estimation',
          run: () => {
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
            window.WorkbenchRouter?.navigate('estimation');
            byId('estimation-synthetic-button')?.click();
          }
        },
        {
          group: '研究流程',
          title: '03 策略决策 · Offline Policy（真实数据）',
          subtitle: '基于估计结果在预算内生成最优干预名单',
          tag: 'Offline',
          run: () => {
            window.WorkbenchRouter?.navigate('policy');
            byId('policy-tab-offline')?.click();
            byId('policy-real-button')?.click();
          }
        },
        {
          group: '研究流程',
          title: '03 策略决策 · Offline Policy（仿真合成）',
          subtitle: '无需 API Key，调节网络环境与预算运行 64 轮仿真对照',
          tag: 'Simulation',
          run: () => {
            window.WorkbenchRouter?.navigate('policy');
            byId('policy-tab-offline')?.click();
            byId('policy-synthetic-button')?.click();
          }
        },
        {
          group: '研究流程',
          title: '03 策略决策 · Online / Sequential Policy',
          subtitle: '逐轮交互决策、实时网络反馈与 RL 策略对照',
          tag: 'Online',
          run: () => {
            window.WorkbenchRouter?.navigate('policy');
            byId('policy-tab-sequential')?.click();
          }
        },
        {
          group: '快捷操作',
          title: '新建研究问题',
          subtitle: '清空当前表单并开始一项新的因果识别研究',
          tag: '操作',
          run: () => {
            window.WorkbenchRouter?.navigate('identification');
            byId('clear-input')?.click();
          }
        },
        {
          group: '快捷操作',
          title: '模型连接设置（API Key）',
          subtitle: '配置或切换 OpenAI 兼容模型与密钥',
          tag: '设置',
          run: () => {
            window.WorkbenchRouter?.navigate('identification', { anchor: 'api-settings' });
            const det = byId('api-settings');
            if (det) det.open = true;
          }
        },
        {
          group: '快捷操作',
          title: '查看因果识别交互流程图',
          subtitle: '从提问到识别结果与数学库内部流程',
          tag: '说明',
          run: () => {
            window.WorkbenchRouter?.navigate('home');
            setTimeout(() => byId('open-identification-intro')?.click(), 60);
          }
        }
      ];

      // Dynamically append all loaded bundled examples
      const exampleCards = document.querySelectorAll('#examples article.example');
      exampleCards.forEach(card => {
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
      backdrop.hidden = false;
      input.value = '';
      selectedIdx = 0;
      renderList();
      input.focus();
    }

    function close() {
      backdrop.hidden = true;
    }

    if (trigger) trigger.addEventListener('click', open);
    backdrop.addEventListener('click', event => {
      if (event.target === backdrop) close();
    });

    input.addEventListener('input', () => {
      selectedIdx = 0;
      renderList();
    });

    input.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        if (currentItems.length) {
          selectedIdx = (selectedIdx + 1) % currentItems.length;
          updateSelection();
        }
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (currentItems.length) {
          selectedIdx = (selectedIdx - 1 + currentItems.length) % currentItems.length;
          updateSelection();
        }
      } else if (event.key === 'Enter') {
        event.preventDefault();
        if (currentItems.length) execute(selectedIdx);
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
      }
    });
  }

  /* ------------------------------------------------------------------------
     Initialize all enhancements once DOM is ready
     ------------------------------------------------------------------------ */
  initHeroCanvas();
  initPipelineRibbon();
  initShellControls();
  initExampleEnhancements();
  initPolicySimulatorPolish();
  initCommandPalette();
})();
