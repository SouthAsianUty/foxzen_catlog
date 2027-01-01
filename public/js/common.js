(function () {
  const DEFAULT_SETTINGS = {
    brandName: 'Foxzen Digital',
    supportTelegram: 'FOXZEN_DIGITAL',
    telegramChannel: 'FoxzenDigital',
    whatsappNumber: '918081031163',
    whatsappCommunityUrl: 'https://chat.whatsapp.com/EQwrdp89vHj9uGLPxG7I6w',
    defaultCurrency: 'INR',
    showLiveTicker: true,
    showSupportWidget: true,
    showNewYearTheme: true
  };

  let storeState = {
    settings: { ...DEFAULT_SETTINGS },
    products: [],
    stats: null,
    syncedAt: null,
    currency: localStorage.getItem('foxzen_currency') || null
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getCurrency() {
    return storeState.currency || storeState.settings.defaultCurrency || 'INR';
  }

  function setCurrency(cur) {
    const next = cur === 'USD' ? 'USD' : 'INR';
    storeState.currency = next;
    localStorage.setItem('foxzen_currency', next);
    document.querySelectorAll('.fx-cur-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.cur === next);
    });
    window.dispatchEvent(new CustomEvent('foxzen:currency', { detail: { currency: next } }));
  }

  function formatPrice(productOrAmount, currencyOverride) {
    const cur = currencyOverride || getCurrency();
    let amount = productOrAmount;
    if (productOrAmount && typeof productOrAmount === 'object') {
      amount = cur === 'USD' ? productOrAmount.priceUsd : productOrAmount.priceInr;
    }
    const num = Number(amount) || 0;
    if (cur === 'USD') {
      return `$${num.toFixed(2)}`;
    }
    // INR clean formatting
    const isWhole = Math.abs(num - Math.round(num)) < 0.005;
    return `₹${isWhole ? Math.round(num).toLocaleString('en-IN') : num.toFixed(2)}`;
  }

  function formatSold(count) {
    const n = Number(count) || 0;
    if (n >= 1000) {
      const k = n / 1000;
      return `${k >= 10 ? Math.round(k) : k.toFixed(1).replace(/\.0$/, '')}k sold`;
    }
    return `${n} sold`;
  }

  let svgCounter = 0;

  function getLogoSvg(size = 34) {
    const gid = `fxGrad_${++svgCounter}`;
    return `
      <svg width="${size}" height="${size}" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <linearGradient id="${gid}" x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#FF2E8A"/>
            <stop offset="50%" stop-color="#FF4F64"/>
            <stop offset="100%" stop-color="#FF9A3C"/>
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="36" height="36" rx="11" fill="url(#${gid})"/>
        <path d="M10.5 11.5L15.8 15.8H24.2L29.5 11.5L28.2 22.8L20 30L11.8 22.8L10.5 11.5Z" fill="#FFFFFF" fill-opacity="0.96"/>
        <path d="M16 19.5H24L20 25.5L16 19.5Z" fill="url(#${gid})"/>
        <circle cx="15.2" cy="17.2" r="1.2" fill="#0F172A"/>
        <circle cx="24.8" cy="17.2" r="1.2" fill="#0F172A"/>
      </svg>
    `;
  }

  function renderShell(activeNav = 'home') {
    const cur = getCurrency();
    const s = storeState.settings;
    const brand = s.brandName || 'Foxzen Digital';
    const [firstWord, ...restWords] = brand.split(' ');
    const subWord = restWords.join(' ') || 'DIGITAL';
    const tgHandle = (s.supportTelegram || 'FOXZEN_DIGITAL').replace(/^@/, '');
    const tgGroup = (s.telegramChannel || 'FoxzenDigital').replace(/^@/, '');
    const waNum = (s.whatsappNumber || '').replace(/[^0-9]/g, '');
    const waComm = (s.whatsappCommunityUrl || '').trim();
    const primarySupportUrl = waNum
      ? `https://wa.me/${waNum}`
      : `https://t.me/${tgHandle}`;

    const showNyRibbon =
      s.showNewYearTheme !== false && sessionStorage.getItem('fx_ny2027_dismissed') !== '1';

    const headerMount = document.getElementById('fx-shell-header');
    if (headerMount) {
      headerMount.innerHTML = `
        <div class="fx-top-accent"></div>
        ${
          showNyRibbon
            ? `
          <div class="fx-ny-ribbon" id="fxNyRibbon">
            <div class="fx-ny-ribbon-inner">
              <span class="fx-ny-pill">🎉 2027 Special</span>
              <span><strong>Happy New Year 2027</strong> from ${escapeHtml(brand)}! Kickstart your year with special prices on AI Tools, Streaming &amp; Pro Plans ✨</span>
              <a href="/#products" class="fx-ny-cta">Explore 2027 Deals →</a>
            </div>
            <button type="button" class="fx-ny-dismiss" id="fxNyDismiss" aria-label="Dismiss New Year banner">×</button>
          </div>
        `
            : ''
        }
        <div class="dv-ticker" id="dvTicker" style="${s.showLiveTicker === false ? 'display:none' : ''}">
          <div class="dv-ticker-inner">
            <div class="dv-ticker-left">
              <span class="dv-live-pill"><span class="dv-live-dot"></span> Live</span>
              <a href="/#products" class="dv-ticker-item" id="dvTickerLink">
                <span class="dv-ticker-avatar">F</span>
                <span>Live stock synced — Instant digital delivery</span>
              </a>
            </div>
            <div class="dv-ticker-right" id="dvTickerRight">Live stock, synced in real time</div>
          </div>
        </div>
        <header class="dv-header">
          <div class="dv-header-inner">
            <div class="dv-header-left">
              <a href="/" class="fx-brand">
                ${getLogoSvg(34)}
                <span class="fx-brand-wordmark">
                  <span class="fx-brand-main">${escapeHtml(firstWord.toUpperCase())}</span>
                  <span class="fx-brand-sub">${escapeHtml(subWord)}</span>
                </span>
              </a>
              <span class="dv-divider"></span>
              <nav class="dv-nav">
                <a href="/" class="dv-nav-link ${activeNav === 'home' ? 'active' : ''}">Home</a>
                <div class="dv-dropdown">
                  <a href="/#products" class="dv-nav-link ${activeNav === 'products' ? 'active' : ''}">
                    Products
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m6 9 6 6 6-6"/></svg>
                  </a>
                  <div class="dv-dropdown-menu">
                    <a class="dv-drop-item" href="/#products"><span><span class="dv-drop-dot" style="background:#0F172A"></span>All products</span></a>
                    <a class="dv-drop-item" href="/?cat=ai#products"><span><span class="dv-drop-dot" style="background:#7C3AED"></span>AI Tools</span></a>
                    <a class="dv-drop-item" href="/?cat=creative#products"><span><span class="dv-drop-dot" style="background:#EC4899"></span>Design &amp; Video</span></a>
                    <a class="dv-drop-item" href="/?cat=productivity#products"><span><span class="dv-drop-dot" style="background:#0EA5E9"></span>Productivity</span></a>
                    <a class="dv-drop-item" href="/?cat=streaming#products"><span><span class="dv-drop-dot" style="background:#F97316"></span>Streaming</span></a>
                    <a class="dv-drop-item" href="/?cat=vpn#products"><span><span class="dv-drop-dot" style="background:#10B981"></span>VPN &amp; Security</span></a>
                  </div>
                </div>
                <a href="/orders" class="dv-nav-link ${activeNav === 'orders' ? 'active' : ''}">My Orders</a>
                ${
                  waComm
                    ? `<a href="${escapeHtml(waComm)}" target="_blank" rel="noopener" class="dv-nav-link">WhatsApp Community</a>`
                    : ''
                }
                <a href="${escapeHtml(primarySupportUrl)}" target="_blank" rel="noopener" class="dv-nav-link">WhatsApp Support</a>
              </nav>
            </div>
            <div class="dv-header-right">
              <button type="button" class="dv-search-trigger" id="fxSearchOpenBtn">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
                <span>Search</span>
                <span class="dv-kbd">/</span>
              </button>
              <div class="fx-currency-toggle" title="Switch currency">
                <button type="button" class="fx-cur-btn ${cur === 'INR' ? 'active' : ''}" data-cur="INR">₹ INR</button>
                <button type="button" class="fx-cur-btn ${cur === 'USD' ? 'active' : ''}" data-cur="USD">$ USD</button>
              </div>
              <a href="/#products" class="dv-btn-ink">Explore</a>
              <button type="button" class="dv-mobile-menu-btn" id="fxMobileMenuBtn" aria-label="Menu">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
              </button>
            </div>
          </div>
          <div class="fx-mobile-nav" id="fxMobileNav">
            <a href="/" class="dv-nav-link ${activeNav === 'home' ? 'active' : ''}">Home</a>
            <a href="/#products" class="dv-nav-link">All Products</a>
            <a href="/orders" class="dv-nav-link ${activeNav === 'orders' ? 'active' : ''}">My Orders</a>
            ${
              waComm
                ? `<a href="${escapeHtml(waComm)}" target="_blank" rel="noopener" class="dv-nav-link">WhatsApp Community</a>`
                : ''
            }
            <a href="${escapeHtml(primarySupportUrl)}" target="_blank" rel="noopener" class="dv-nav-link">WhatsApp Support</a>
          </div>
        </header>
      `;
    }

    const footerMount = document.getElementById('fx-shell-footer');
    if (footerMount) {
      footerMount.innerHTML = `
        <footer class="dv-footer">
          <div class="dv-footer-inner">
            <div class="dv-footer-grid">
              <div>
                <a href="/" class="fx-brand">
                  ${getLogoSvg(32)}
                  <span class="fx-brand-wordmark">
                    <span class="fx-brand-main">${escapeHtml(firstWord.toUpperCase())}</span>
                    <span class="fx-brand-sub">${escapeHtml(subWord)}</span>
                  </span>
                </a>
                <p class="dv-footer-desc">
                  Premium AI tools and software subscriptions, delivered instantly. Live inventory synced in real time with dedicated WhatsApp &amp; Telegram support.
                </p>
                <div class="dv-footer-actions">
                  ${
                    waComm
                      ? `<a href="${escapeHtml(waComm)}" target="_blank" rel="noopener" class="dv-btn-ink">Join WhatsApp Community</a>`
                      : `<a href="${escapeHtml(primarySupportUrl)}" target="_blank" rel="noopener" class="dv-btn-ink">WhatsApp Support</a>`
                  }
                  ${
                    waNum
                      ? `<a href="https://wa.me/${escapeHtml(waNum)}" target="_blank" rel="noopener" class="dv-btn-outline">WhatsApp Chat</a>`
                      : `<button type="button" class="dv-btn-outline" id="fxFooterChatBtn">Chat with support</button>`
                  }
                </div>
              </div>
              <div class="dv-footer-col">
                <h4>Shop</h4>
                <a href="/#products">All products</a>
                <a href="/?cat=ai#products">AI Tools</a>
                <a href="/?cat=creative#products">Design &amp; Video</a>
                <a href="/?cat=productivity#products">Productivity</a>
                <a href="/?cat=streaming#products">Streaming</a>
                <a href="/?cat=vpn#products">VPN &amp; Security</a>
              </div>
              <div class="dv-footer-col">
                <h4>Account</h4>
                <a href="/orders">Track My Order</a>
                <a href="/checkout">Quick Checkout</a>
              </div>
              <div class="dv-footer-col">
                <h4>Help &amp; Community</h4>
                ${waNum ? `<a href="https://wa.me/${escapeHtml(waNum)}" target="_blank" rel="noopener">WhatsApp Support (+${escapeHtml(waNum)})</a>` : ''}
                ${waComm ? `<a href="${escapeHtml(waComm)}" target="_blank" rel="noopener">WhatsApp Community</a>` : ''}
                <a href="https://t.me/${escapeHtml(tgHandle)}" target="_blank" rel="noopener">Telegram (@${escapeHtml(tgHandle)})</a>
                ${tgGroup ? `<a href="https://t.me/${escapeHtml(tgGroup)}" target="_blank" rel="noopener">Telegram Group (@${escapeHtml(tgGroup)})</a>` : ''}
                <a href="/orders">Order Help</a>
              </div>
            </div>
            <div class="dv-footer-bottom">
              <div>© ${new Date().getFullYear()} ${escapeHtml(brand)}. Digital delivery, no shipping.</div>
              <div class="dv-pay-badges">
                <span class="dv-pay-badge">UPI Instant</span>
                <span class="dv-pay-badge">Binance Pay</span>
                <span class="dv-pay-badge">USDT</span>
                <span class="dv-pay-badge">BTC</span>
                <span class="dv-pay-badge">SOL</span>
              </div>
            </div>
          </div>
        </footer>
      `;
    }

    // Search modal + support drawer + live toast (once)
    if (!document.getElementById('fxSearchBackdrop')) {
      const overlay = document.createElement('div');
      overlay.innerHTML = `
        <div class="fx-modal-backdrop" id="fxSearchBackdrop">
          <div class="fx-search-modal" role="dialog" aria-modal="true" aria-label="Search products">
            <div class="fx-search-head">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
              <input type="text" id="fxSearchInput" placeholder="Search products, AI tools, plans..." autocomplete="off"/>
              <button type="button" class="fx-search-esc" id="fxSearchCloseBtn">Esc</button>
            </div>
            <div class="fx-search-results" id="fxSearchResults"></div>
            <div class="fx-search-foot">
              <span>↑ ↓ to move · ↵ to open · Esc to close</span>
              <span>${escapeHtml(brand)} Live Catalog</span>
            </div>
          </div>
        </div>

        <div class="fx-live-toast" id="fxLiveToast">
          <img id="fxToastImg" src="" alt=""/>
          <div style="min-width:0">
            <div style="font-size:11px;font-weight:700;color:#047857;display:flex;align-items:center;gap:5px">
              <span class="dv-live-dot" style="width:6px;height:6px"></span> New order
            </div>
            <div id="fxToastTitle" style="font-size:13px;font-weight:700;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:210px"></div>
            <div id="fxToastMeta" style="font-size:11.5px;color:#64748b"></div>
          </div>
          <button type="button" class="fx-live-toast-close" id="fxToastClose" aria-label="Dismiss">×</button>
        </div>

        <button type="button" class="fx-support-fab" id="fxSupportFab" title="Chat with support">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
          </svg>
        </button>

        <div class="fx-support-drawer" id="fxSupportDrawer">
          <div class="fx-support-head">
            <div>
              <div style="font-weight:800;font-size:15px">${escapeHtml(brand)} Support</div>
              <div style="font-size:12px;color:#cbd5e1">Usually replies within minutes</div>
            </div>
            <button type="button" id="fxSupportClose" style="border:none;background:transparent;color:#fff;font-size:20px;cursor:pointer">×</button>
          </div>
          <div class="fx-support-body">
            <p style="margin:0 0 6px;font-size:13px;color:#475569;line-height:1.5">
              Need help choosing a plan, bulk pricing, or checking an order? Reach us directly:
            </p>
            <a id="fxSupportWaLink" href="${waNum ? `https://wa.me/${escapeHtml(waNum)}` : '#'}" target="_blank" rel="noopener" class="dv-btn-ink" style="width:100%;background:#047857;${waNum ? '' : 'display:none'}">
              Chat on WhatsApp (+${escapeHtml(waNum)})
            </a>
            <a id="fxSupportCommLink" href="${escapeHtml(waComm || '#')}" target="_blank" rel="noopener" class="dv-btn-ink" style="width:100%;${waComm ? '' : 'display:none'}">
              Join WhatsApp Community
            </a>
            <a id="fxSupportTgLink" href="https://t.me/${escapeHtml(tgHandle)}" target="_blank" rel="noopener" class="dv-btn-outline" style="width:100%">
              Telegram Support (@${escapeHtml(tgHandle)})
            </a>
            <a id="fxSupportTgGroupLink" href="https://t.me/${escapeHtml(tgGroup)}" target="_blank" rel="noopener" class="dv-btn-outline" style="width:100%;${tgGroup ? '' : 'display:none'}">
              Join Telegram Group (@${escapeHtml(tgGroup)})
            </a>
            <a href="/orders" class="dv-btn-outline" style="width:100%">Track My Order</a>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);
      bindGlobalInteractions();
    } else {
      // Keep support drawer links synced after async settings load
      const waL = document.getElementById('fxSupportWaLink');
      const commL = document.getElementById('fxSupportCommLink');
      const tgL = document.getElementById('fxSupportTgLink');
      const tgGL = document.getElementById('fxSupportTgGroupLink');
      if (waL) {
        waL.href = waNum ? `https://wa.me/${waNum}` : '#';
        waL.style.display = waNum ? '' : 'none';
        waL.textContent = `Chat on WhatsApp (+${waNum})`;
      }
      if (commL) {
        commL.href = waComm || '#';
        commL.style.display = waComm ? '' : 'none';
      }
      if (tgL) {
        tgL.href = `https://t.me/${tgHandle}`;
        tgL.textContent = `Telegram Support (@${tgHandle})`;
      }
      if (tgGL) {
        tgGL.href = tgGroup ? `https://t.me/${tgGroup}` : '#';
        tgGL.style.display = tgGroup ? '' : 'none';
        tgGL.textContent = `Join Telegram Group (@${tgGroup})`;
      }
    }

    // Bind currency buttons & header buttons
    document.querySelectorAll('.fx-cur-btn').forEach((btn) => {
      btn.onclick = () => setCurrency(btn.dataset.cur);
    });
    const openBtn = document.getElementById('fxSearchOpenBtn');
    if (openBtn) openBtn.onclick = openSearchModal;
    const mobileBtn = document.getElementById('fxMobileMenuBtn');
    const mobileNav = document.getElementById('fxMobileNav');
    if (mobileBtn && mobileNav) {
      mobileBtn.onclick = () => mobileNav.classList.toggle('open');
    }
    const nyClose = document.getElementById('fxNyDismiss');
    if (nyClose) {
      nyClose.onclick = () => {
        sessionStorage.setItem('fx_ny2027_dismissed', '1');
        document.getElementById('fxNyRibbon')?.remove();
      };
    }
    const footerChat = document.getElementById('fxFooterChatBtn');
    if (footerChat) {
      footerChat.onclick = () => document.getElementById('fxSupportDrawer')?.classList.add('open');
    }
  }

  let searchSelectedIdx = 0;

  function openSearchModal() {
    const bd = document.getElementById('fxSearchBackdrop');
    const input = document.getElementById('fxSearchInput');
    if (!bd || !input) return;
    bd.classList.add('open');
    input.value = '';
    searchSelectedIdx = 0;
    renderSearchList('');
    setTimeout(() => input.focus(), 20);
  }

  function closeSearchModal() {
    document.getElementById('fxSearchBackdrop')?.classList.remove('open');
  }

  function renderSearchList(query) {
    const container = document.getElementById('fxSearchResults');
    if (!container) return;
    const q = String(query || '').trim().toLowerCase();
    const list = storeState.products || [];
    const matches = q
      ? list
          .filter(
            (p) =>
              p.name.toLowerCase().includes(q) ||
              p.shortDescription.toLowerCase().includes(q) ||
              p.categoryLabel.toLowerCase().includes(q)
          )
          .sort((a, b) => Number(b.inStock) - Number(a.inStock))
      : list
          .filter((p) => p.inStock)
          .sort((a, b) => b.soldCount - a.soldCount)
          .slice(0, 8);

    const shown = matches.slice(0, 10);
    if (shown.length === 0) {
      container.innerHTML = `<div style="padding:28px;text-align:center;color:#64748b;font-size:14px">No products matched "${escapeHtml(q)}"</div>`;
      return;
    }

    searchSelectedIdx = Math.min(searchSelectedIdx, shown.length - 1);
    const label = q ? `Results (${matches.length})` : 'Popular right now';

    container.innerHTML = `
      <div class="fx-search-section-label">${escapeHtml(label)}</div>
      ${shown
        .map(
          (p, i) => `
          <a href="${escapeHtml(p.url)}" class="fx-search-row ${i === searchSelectedIdx ? 'selected' : ''}" data-idx="${i}">
            <img src="${escapeHtml(p.logoSrc || '')}" alt="" loading="lazy"/>
            <div class="fx-search-row-info">
              <div class="fx-search-row-title">${escapeHtml(p.name)}</div>
              <div class="fx-search-row-meta">
                <span>${escapeHtml(p.categoryShortLabel)}</span>
                <span>•</span>
                <span style="color:${p.inStock ? '#047857' : '#94a3b8'}">${p.inStock ? (p.lowStock ? `Only ${p.stock} left` : 'In stock') : 'Sold out'}</span>
              </div>
            </div>
            <div class="fx-search-row-price">${escapeHtml(formatPrice(p))}</div>
          </a>
        `
        )
        .join('')}
    `;
  }

  function bindGlobalInteractions() {
    const bd = document.getElementById('fxSearchBackdrop');
    const input = document.getElementById('fxSearchInput');
    const closeBtn = document.getElementById('fxSearchCloseBtn');

    if (bd) {
      bd.addEventListener('click', (e) => {
        if (e.target === bd) closeSearchModal();
      });
    }
    if (closeBtn) closeBtn.addEventListener('click', closeSearchModal);
    if (input) {
      input.addEventListener('input', () => {
        searchSelectedIdx = 0;
        renderSearchList(input.value);
      });
      input.addEventListener('keydown', (e) => {
        const rows = document.querySelectorAll('#fxSearchResults .fx-search-row');
        if (!rows.length) return;
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          searchSelectedIdx = (searchSelectedIdx + 1) % rows.length;
          renderSearchList(input.value);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          searchSelectedIdx = (searchSelectedIdx - 1 + rows.length) % rows.length;
          renderSearchList(input.value);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          const active = rows[searchSelectedIdx];
          if (active) window.location.href = active.getAttribute('href');
        }
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeSearchModal();
        document.getElementById('fxSupportDrawer')?.classList.remove('open');
      }
      if (
        e.key === '/' &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
      ) {
        e.preventDefault();
        openSearchModal();
      }
    });

    const fab = document.getElementById('fxSupportFab');
    const drawer = document.getElementById('fxSupportDrawer');
    const sClose = document.getElementById('fxSupportClose');
    if (fab && drawer) fab.addEventListener('click', () => drawer.classList.toggle('open'));
    if (sClose && drawer) sClose.addEventListener('click', () => drawer.classList.remove('open'));
    document.getElementById('fxToastClose')?.addEventListener('click', () => {
      document.getElementById('fxLiveToast')?.classList.remove('show');
    });
  }

  let tickerStarted = false;
  function startLiveTickerAndToast(products) {
    if (tickerStarted || !products || products.length === 0) return;
    tickerStarted = true;
    const pool = products.filter((p) => p.inStock).slice(0, 15);
    if (!pool.length) return;

    const times = ['just now', '18 sec ago', '42 sec ago', '1 min ago', '2 min ago', '3 min ago'];
    const initials = ['A', 'R', 'M', 'K', 'S', 'D', 'V', 'N'];
    let idx = 0;

    function updateTicker() {
      const p = pool[idx % pool.length];
      const t = times[idx % times.length];
      const av = initials[idx % initials.length];
      const link = document.getElementById('dvTickerLink');
      if (link) {
        link.href = p.url;
        link.innerHTML = `
          <span class="dv-ticker-avatar">${av}</span>
          <span>Someone just bought</span>
          <img class="dv-ticker-prod-icon" src="${escapeHtml(p.logoSrc || '')}" alt=""/>
          <strong>${escapeHtml(p.name)}</strong>
          <span class="dv-ticker-time">· ${t}</span>
        `;
      }
      idx++;
    }

    updateTicker();
    setInterval(updateTicker, 5200);

    // Occasional subtle bottom-left verified order toast
    let toastIdx = 2;
    setTimeout(() => {
      function showToast() {
        const toast = document.getElementById('fxLiveToast');
        if (!toast || storeState.settings.showLiveTicker === false) return;
        const p = pool[toastIdx % pool.length];
        toastIdx++;
        const img = document.getElementById('fxToastImg');
        const title = document.getElementById('fxToastTitle');
        const meta = document.getElementById('fxToastMeta');
        if (img) img.src = p.logoSrc || '';
        if (title) title.textContent = p.name;
        if (meta) meta.textContent = `Verified purchase · ${times[toastIdx % times.length]}`;
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 4600);
      }
      showToast();
      setInterval(showToast, 22000);
    }, 6500);
  }

  async function loadStorefront(activeNav = 'home') {
    renderShell(activeNav);
    const res = await fetch('/api/storefront');
    const json = await res.json();
    if (!json.success) throw new Error(json.error || 'Failed to load catalog');
    storeState.products = json.data.products || [];
    storeState.stats = json.data.stats || {};
    storeState.syncedAt = json.data.syncedAt;
    storeState.settings = { ...DEFAULT_SETTINGS, ...(json.data.settings || {}) };
    if (!storeState.currency) {
      storeState.currency = storeState.settings.defaultCurrency || 'INR';
    }
    renderShell(activeNav);
    startLiveTickerAndToast(storeState.products);
    return json.data;
  }

  function updateSupportLinks(settings) {
    if (!settings) return;
    storeState.settings = { ...DEFAULT_SETTINGS, ...settings };
  }

  window.Foxzen = {
    escapeHtml,
    getCurrency,
    setCurrency,
    formatPrice,
    formatSold,
    getLogoSvg,
    renderShell,
    loadStorefront,
    updateSupportLinks,
    getState: () => storeState
  };
})();
