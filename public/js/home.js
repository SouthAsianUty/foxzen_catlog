(function () {
  const CATEGORIES = [
    { key: 'all', label: 'All', color: '#0F172A', icon: '✦' },
    { key: 'ai', label: 'AI Tools', color: '#7C3AED', icon: '⚡' },
    { key: 'creative', label: 'Design & Video', color: '#EC4899', icon: '◆' },
    { key: 'productivity', label: 'Productivity', color: '#0EA5E9', icon: '❖' },
    { key: 'streaming', label: 'Streaming', color: '#F97316', icon: '▶' },
    { key: 'vpn', label: 'VPN', color: '#10B981', icon: '⛨' }
  ];

  let allProducts = [];
  let activeCat = new URLSearchParams(window.location.search).get('cat') || 'all';
  let searchQuery = '';
  let sortBy = 'featured';
  let inStockOnly = true;
  let orbitProducts = [];
  let orbitIndex = 0;
  let orbitTimer = null;

  function renderHeroOrbit(products) {
    const ring = document.getElementById('heroOrbitRing');
    const center = document.getElementById('heroOrbitCenter');
    if (!ring || !center) return;

    orbitProducts = products.filter((p) => p.inStock).slice(0, 12);
    if (orbitProducts.length === 0) orbitProducts = products.slice(0, 12);
    if (orbitProducts.length === 0) return;

    ring.querySelectorAll('.fx-orbit-node').forEach((n) => n.remove());

    const radius = 168;
    const count = orbitProducts.length;

    orbitProducts.forEach((p, idx) => {
      const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
      const x = 170 + Math.cos(angle) * radius;
      const y = 170 + Math.sin(angle) * radius;

      const node = document.createElement('button');
      node.type = 'button';
      node.className = 'fx-orbit-node';
      node.style.left = `${x}px`;
      node.style.top = `${y}px`;
      node.title = p.name;
      node.innerHTML = `<img src="${Foxzen.escapeHtml(p.logoSrc || '')}" alt="${Foxzen.escapeHtml(p.name)}" />`;
      node.onclick = () => {
        orbitIndex = idx;
        updateOrbitActive();
      };
      ring.appendChild(node);
    });

    function updateOrbitActive() {
      const p = orbitProducts[orbitIndex % orbitProducts.length];
      if (!p) return;
      const nodes = ring.querySelectorAll('.fx-orbit-node');
      nodes.forEach((n, i) => n.classList.toggle('active', i === orbitIndex % orbitProducts.length));

      center.innerHTML = `
        <a href="${Foxzen.escapeHtml(p.url)}" style="display:block">
          <div class="fx-orbit-title">${Foxzen.escapeHtml(p.name)}</div>
          <div class="fx-orbit-cat">${Foxzen.escapeHtml(p.categoryShortLabel)}</div>
          <div class="fx-orbit-price">${Foxzen.escapeHtml(Foxzen.formatPrice(p))}</div>
          <span class="fx-orbit-badge">⚡ ${p.delivery === 'auto' ? 'Instant delivery' : 'Fast delivery'}</span>
        </a>
      `;
    }

    updateOrbitActive();
    if (orbitTimer) clearInterval(orbitTimer);
    orbitTimer = setInterval(() => {
      orbitIndex = (orbitIndex + 1) % orbitProducts.length;
      updateOrbitActive();
    }, 3400);

    window.addEventListener('foxzen:currency', updateOrbitActive);
  }

  function renderTabs() {
    const tabsEl = document.getElementById('categoryTabs');
    if (!tabsEl) return;

    const baseList = inStockOnly ? allProducts.filter((p) => p.inStock) : allProducts;
    const counts = { all: baseList.length };
    for (const p of baseList) {
      counts[p.category] = (counts[p.category] || 0) + 1;
    }

    tabsEl.innerHTML = CATEGORIES.map((c) => {
      const count = counts[c.key] || 0;
      const isActive = activeCat === c.key;
      return `
        <button type="button" class="cx-tab ${isActive ? 'active' : ''}" data-cat="${c.key}">
          <span class="cx-tab-ico" style="background:${c.color}">${c.icon}</span>
          <span>${Foxzen.escapeHtml(c.label)}</span>
          <span class="cx-tab-count">${count}</span>
        </button>
      `;
    }).join('');

    tabsEl.querySelectorAll('.cx-tab').forEach((btn) => {
      btn.onclick = () => {
        activeCat = btn.dataset.cat;
        const url = new URL(window.location.href);
        if (activeCat === 'all') url.searchParams.delete('cat');
        else url.searchParams.set('cat', activeCat);
        window.history.replaceState({}, '', url);
        renderTabs();
        renderGrid();
      };
    });
  }

  function renderCard(p) {
    let stockBadge = `<span class="mc-stock-badge mc-stock-in"><span class="mc-stock-dot"></span>In stock</span>`;
    if (!p.inStock) {
      stockBadge = `<span class="mc-stock-badge mc-stock-out"><span class="mc-stock-dot"></span>Sold out</span>`;
    } else if (p.lowStock) {
      stockBadge = `<span class="mc-stock-badge mc-stock-low"><span class="mc-stock-dot"></span>Only ${p.stock} left</span>`;
    }

    const buyHref = `/checkout?id=${encodeURIComponent(p.id)}&qty=${p.minQty || 1}`;
    const buyBtn = p.inStock
      ? `<a href="${buyHref}" class="mc-buy-btn">Buy</a>`
      : `<span class="mc-buy-btn disabled">Sold out</span>`;

    return `
      <article class="mc-card ${p.inStock ? '' : 'sold-out'}">
        <div class="mc-card-top">
          <div class="mc-card-logo" style="background:${Foxzen.escapeHtml(p.categorySoft)}">
            <img src="${Foxzen.escapeHtml(p.logoSrc || '')}" alt="${Foxzen.escapeHtml(p.name)}" loading="lazy" />
          </div>
          ${stockBadge}
        </div>
        <div class="mc-card-cat" style="color:${Foxzen.escapeHtml(p.categoryColor)}">${Foxzen.escapeHtml(p.categoryShortLabel)}</div>
        <h3 class="mc-card-title">
          <a href="${Foxzen.escapeHtml(p.url)}" class="mc-card-link">${Foxzen.escapeHtml(p.name)}</a>
        </h3>
        <p class="mc-card-desc">${Foxzen.escapeHtml(p.shortDescription || p.overview || 'Instant digital access.')}</p>
        <div class="mc-card-meta">
          <span>⚡ ${p.delivery === 'auto' ? 'Instant delivery' : 'Team delivery'}</span>
          <span>🛍 ${Foxzen.escapeHtml(Foxzen.formatSold(p.soldCount))}</span>
        </div>
        <div class="mc-card-foot">
          <div class="mc-card-price">${Foxzen.escapeHtml(Foxzen.formatPrice(p))}</div>
          ${buyBtn}
        </div>
      </article>
    `;
  }

  function renderGrid() {
    const grid = document.getElementById('productsGrid');
    const resultEl = document.getElementById('cxResult');
    if (!grid) return;

    const q = searchQuery.trim().toLowerCase();
    const cur = Foxzen.getCurrency();

    let list = allProducts.filter((p) => {
      if (activeCat !== 'all' && p.category !== activeCat) return false;
      if (inStockOnly && !p.inStock) return false;
      if (q) {
        const hay = `${p.name} ${p.shortDescription} ${p.categoryLabel} ${p.overview}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const getPrice = (p) => (cur === 'USD' ? p.priceUsd : p.priceInr);

    if (sortBy === 'best') {
      list = [...list].sort((a, b) => b.soldCount - a.soldCount);
    } else if (sortBy === 'price-asc') {
      list = [...list].sort((a, b) => getPrice(a) - getPrice(b));
    } else if (sortBy === 'price-desc') {
      list = [...list].sort((a, b) => getPrice(b) - getPrice(a));
    } else if (sortBy === 'name') {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    }

    if (resultEl) {
      resultEl.textContent = `Showing ${list.length} product${list.length === 1 ? '' : 's'}`;
    }

    if (list.length === 0) {
      grid.innerHTML = `
        <div style="grid-column:1/-1;text-align:center;padding:56px 20px;border:1px dashed #cbd5e1;border-radius:18px;color:#64748b">
          <div style="font-size:17px;font-weight:700;color:#0f172a;margin-bottom:6px">No products found</div>
          <div>Try clearing your search filter or switching category.</div>
        </div>
      `;
      return;
    }

    grid.innerHTML = list.map(renderCard).join('');
  }

  async function init() {
    try {
      const data = await Foxzen.loadStorefront('home');
      allProducts = data.products || [];
      const stats = data.stats || {};
      const s = data.settings || {};

      if (s.brandName) {
        document.title = `${s.brandName} — ${s.brandTagline || 'Smart Tools for Your Digital Life'}`;
      }
      const eyebrow = document.getElementById('heroEyebrow');
      const title = document.getElementById('heroTitle');
      const sub = document.getElementById('heroSubtitle');
      if (eyebrow && s.heroEyebrow) eyebrow.textContent = s.heroEyebrow;
      if (title && s.brandTagline) title.textContent = s.brandTagline;
      if (sub && s.heroSubtitle) sub.textContent = s.heroSubtitle;

      const statP = document.getElementById('statProducts');
      const statIn = document.getElementById('statInStock');
      const statSold = document.getElementById('statSold');
      if (statP) statP.textContent = String(stats.totalProducts ?? allProducts.length);
      if (statIn) statIn.textContent = `Products, ${stats.inStockProducts ?? 0} in stock`;
      if (statSold) statSold.textContent = Number(stats.unitsSold || 0).toLocaleString();

      const syncEl = document.getElementById('cxLastSync');
      if (syncEl && data.syncedAt) {
        const dt = new Date(data.syncedAt);
        syncEl.textContent = `Live stock updated ${dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      }

      renderHeroOrbit(allProducts);
      renderTabs();
      renderGrid();

      // Seamless live background auto-refresh every 30s (and when returning to tab)
      async function refreshLiveStock() {
        if (document.hidden) return;
        try {
          const res = await fetch('/api/storefront', { cache: 'no-store' });
          const json = await res.json();
          if (!json.success || !json.data) return;
          allProducts = json.data.products || [];
          const st = json.data.stats || {};
          if (statP) statP.textContent = String(st.totalProducts ?? allProducts.length);
          if (statIn) statIn.textContent = `Products, ${st.inStockProducts ?? 0} in stock`;
          if (statSold) statSold.textContent = Number(st.unitsSold || 0).toLocaleString();
          if (syncEl && json.data.syncedAt) {
            const dt = new Date(json.data.syncedAt);
            syncEl.textContent = `Live stock updated ${dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
          }
          renderTabs();
          renderGrid();
        } catch {}
      }

      setInterval(refreshLiveStock, 30000);
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) refreshLiveStock();
      });
    } catch (err) {
      const grid = document.getElementById('productsGrid');
      if (grid) {
        grid.innerHTML = `<div style="grid-column:1/-1;padding:32px;text-align:center;color:#b91c1c">Unable to load live catalog right now. Please refresh.</div>`;
      }
    }

    // Bind filters
    const searchInput = document.getElementById('catalogSearch');
    const sortSelect = document.getElementById('catalogSort');
    const stockBtn = document.getElementById('inStockToggle');

    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value;
        renderGrid();
      });
    }
    if (sortSelect) {
      sortSelect.addEventListener('change', (e) => {
        sortBy = e.target.value;
        renderGrid();
      });
    }
    if (stockBtn) {
      stockBtn.classList.toggle('on', inStockOnly);
      stockBtn.setAttribute('aria-checked', String(inStockOnly));
      stockBtn.addEventListener('click', () => {
        inStockOnly = !inStockOnly;
        stockBtn.classList.toggle('on', inStockOnly);
        stockBtn.setAttribute('aria-checked', String(inStockOnly));
        renderTabs();
        renderGrid();
      });
    }

    window.addEventListener('foxzen:currency', () => {
      renderGrid();
    });
  }

  init();
})();
