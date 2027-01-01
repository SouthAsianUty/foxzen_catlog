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
  let heroSceneCleanup = null;
  let heroAutoCycleTimer = null;
  let currentHeroScene = 1;

  const TOTAL_HERO_SCENES = 12;

  function detectInitialHeroScene() {
    const pathMatch = window.location.pathname.match(/^\/([1-9]|1[0-2])\/?$/);
    if (pathMatch) return { scene: Number(pathMatch[1]), locked: true };
    const qHero = Number(new URLSearchParams(window.location.search).get('hero'));
    if (qHero >= 1 && qHero <= TOTAL_HERO_SCENES) return { scene: qHero, locked: true };
    return { scene: 1, locked: false };
  }

  function renderHeroStage(products, sceneNum) {
    const stage = document.getElementById('heroStage');
    if (!stage) return;

    if (typeof heroSceneCleanup === 'function') {
      heroSceneCleanup();
      heroSceneCleanup = null;
    }
    if (orbitTimer) {
      clearInterval(orbitTimer);
      orbitTimer = null;
    }

    currentHeroScene = sceneNum;
    orbitProducts = products.filter((p) => p.inStock && p.logoSrc).slice(0, 12);
    if (orbitProducts.length === 0) orbitProducts = products.slice(0, 12);
    if (orbitProducts.length === 0) return;

    stage.innerHTML = `
      <div class="fx-hero-scene" id="fxHeroSceneHost"></div>
      <div class="fx-hero-dots" aria-label="Switch hero animation">
        ${Array.from({ length: TOTAL_HERO_SCENES }, (_, i) => i + 1)
          .map(
            (n) =>
              `<button type="button" class="fx-hero-dot ${n === sceneNum ? 'active' : ''}" data-scene="${n}" title="Animation #${n}">${n}</button>`
          )
          .join('')}
      </div>
    `;

    stage.querySelectorAll('.fx-hero-dot').forEach((btn) => {
      btn.onclick = () => {
        if (heroAutoCycleTimer) {
          clearInterval(heroAutoCycleTimer);
          heroAutoCycleTimer = null;
        }
        renderHeroStage(products, Number(btn.dataset.scene));
      };
    });

    const host = document.getElementById('fxHeroSceneHost');
    if (!host) return;

    // Scene 1 & Scene 4: Orbital Ring (Scene 4 = Golden 2027 Festive Ring)
    if (sceneNum === 1 || sceneNum === 4) {
      const isNy = sceneNum === 4;
      host.innerHTML = `
        <div class="fx-orbit-ring ${isNy ? 'fx-ny-hero-ring' : ''}" id="heroOrbitRing">
          <div class="fx-orbit-center" id="heroOrbitCenter"></div>
        </div>
      `;
      const ring = document.getElementById('heroOrbitRing');
      const center = document.getElementById('heroOrbitCenter');
      const radius = 160;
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
        if (!p || !ring || !center) return;
        ring
          .querySelectorAll('.fx-orbit-node')
          .forEach((n, i) => n.classList.toggle('active', i === orbitIndex % orbitProducts.length));
        center.innerHTML = `
          <a href="${Foxzen.escapeHtml(p.url)}" style="display:block">
            ${isNy ? `<div class="fx-ny-hero-year">2027</div>` : ''}
            <div class="fx-orbit-title">${Foxzen.escapeHtml(p.name)}</div>
            <div class="fx-orbit-cat">${Foxzen.escapeHtml(isNy ? '🎉 New Year Deal' : p.categoryShortLabel)}</div>
            <div class="fx-orbit-price">${Foxzen.escapeHtml(Foxzen.formatPrice(p))}</div>
            <span class="fx-orbit-badge">⚡ ${p.delivery === 'auto' ? 'Instant delivery' : 'Fast activation'}</span>
          </a>
        `;
      }

      updateOrbitActive();
      orbitTimer = setInterval(() => {
        orbitIndex = (orbitIndex + 1) % orbitProducts.length;
        updateOrbitActive();
      }, 3200);

      window.addEventListener('foxzen:currency', updateOrbitActive);
      heroSceneCleanup = () => window.removeEventListener('foxzen:currency', updateOrbitActive);
      return;
    }

    // Scene 2: FOXZEN CHECKOUT Laser Scanner Conveyor Belt
    if (sceneNum === 2) {
      host.innerHTML = `
        <div class="fx-conv-wrap" id="fxConvWrap">
          <div class="fx-conv-receipt" id="fxConvReceipt"></div>
          <div class="fx-conv-gate">
            <div class="fx-conv-top"><i></i>FOXZEN CHECKOUT</div>
            <div class="fx-conv-post l"></div>
            <div class="fx-conv-post r"></div>
            <div class="fx-conv-glass"><div class="fx-conv-beam"></div></div>
          </div>
          <div class="fx-conv-belt"></div>
        </div>
      `;
      const wrap = document.getElementById('fxConvWrap');
      const receipt = document.getElementById('fxConvReceipt');
      const beltCount = Math.min(6, orbitProducts.length);
      const spacing = 104;
      const totalSpan = beltCount * spacing;
      let nextProdIdx = 0;

      const movers = Array.from({ length: beltCount }, (_, i) => {
        const p = orbitProducts[nextProdIdx++ % orbitProducts.length];
        const el = document.createElement('a');
        el.className = 'fx-conv-tile';
        el.href = p.url;
        el.title = p.name;
        el.innerHTML = `<img src="${Foxzen.escapeHtml(p.logoSrc || '')}" alt="" /><span class="fx-conv-ok">✓</span>`;
        wrap.appendChild(el);
        return { el, prod: p, x: i * spacing - 80, stamped: false };
      });

      function updateReceipt(p) {
        if (!receipt || !p) return;
        receipt.innerHTML = `
          <img src="${Foxzen.escapeHtml(p.logoSrc || '')}" alt="" />
          <div>
            <div style="font-size:12.5px;font-weight:800;color:#0f172a;line-height:1.2">${Foxzen.escapeHtml(p.name)}</div>
            <div style="font-size:11px;font-weight:700;color:#047857">✓ Verified · ${Foxzen.escapeHtml(Foxzen.formatPrice(p))}</div>
          </div>
        `;
      }
      updateReceipt(orbitProducts[0]);

      let rafId = null;
      let lastTs = performance.now();
      function stepBelt(now) {
        const dt = Math.min(40, now - lastTs) / 1000;
        lastTs = now;
        const gateCenter = (wrap.clientWidth || 480) / 2;

        for (const m of movers) {
          m.x += 62 * dt;
          if (!m.stamped && m.x + 33 >= gateCenter) {
            m.stamped = true;
            m.el.classList.add('paid');
            updateReceipt(m.prod);
          }
          if (m.x > totalSpan - 80) {
            m.x -= totalSpan;
            m.stamped = false;
            m.el.classList.remove('paid');
            m.prod = orbitProducts[nextProdIdx++ % orbitProducts.length];
            m.el.href = m.prod.url;
            m.el.title = m.prod.name;
            const img = m.el.querySelector('img');
            if (img) img.src = m.prod.logoSrc || '';
          }
          m.el.style.transform = `translate3d(${m.x}px, 0, 0)`;
        }
        rafId = requestAnimationFrame(stepBelt);
      }
      rafId = requestAnimationFrame(stepBelt);
      heroSceneCleanup = () => {
        if (rafId) cancelAnimationFrame(rafId);
      };
      return;
    }

    // Scene 3: 3D Floating Spotlight Constellation Grid
    if (sceneNum === 3) {
      const gridItems = orbitProducts.slice(0, 12);
      host.innerHTML = `
        <div class="fx-spot-caption" id="fxSpotCaption"></div>
        <div class="fx-spot-grid" id="fxSpotGrid">
          ${gridItems
            .map(
              (p, i) =>
                `<a href="${Foxzen.escapeHtml(p.url)}" class="fx-spot-tile ${i === 0 ? 'pick' : ''}" data-sidx="${i}" title="${Foxzen.escapeHtml(p.name)}"><img src="${Foxzen.escapeHtml(p.logoSrc || '')}" alt="" /></a>`
            )
            .join('')}
        </div>
      `;
      let sIdx = 0;
      const caption = document.getElementById('fxSpotCaption');
      const tileEls = Array.from(host.querySelectorAll('.fx-spot-tile'));

      function updateSpot() {
        const p = gridItems[sIdx % gridItems.length];
        if (!p) return;
        tileEls.forEach((el, i) => el.classList.toggle('pick', i === sIdx % gridItems.length));
        if (caption) {
          caption.innerHTML = `<span class="dv-live-dot"></span><span>${Foxzen.escapeHtml(p.name)}</span><span style="color:#fde047;font-family:var(--font-mono)">${Foxzen.escapeHtml(Foxzen.formatPrice(p))}</span>`;
        }
      }
      updateSpot();
      orbitTimer = setInterval(() => {
        sIdx = (sIdx + 1) % gridItems.length;
        updateSpot();
      }, 1900);
      window.addEventListener('foxzen:currency', updateSpot);
      heroSceneCleanup = () => window.removeEventListener('foxzen:currency', updateSpot);
      return;
    }

    // Scene 5: 3D Stacked Deal Card Deck
    if (sceneNum === 5) {
      let dIdx = 0;
      host.innerHTML = `<div class="fx-deck-stage" id="fxDeckStage"></div>`;
      const deckEl = document.getElementById('fxDeckStage');

      function drawDeck() {
        if (!deckEl) return;
        const cards = [0, 1, 2].map((off) => orbitProducts[(dIdx + off) % orbitProducts.length]);
        deckEl.innerHTML = cards
          .map(
            (p, pos) => `
            <a href="${Foxzen.escapeHtml(p.url)}" class="fx-deck-card pos-${pos}">
              <div style="display:flex;align-items:center;justify-content:space-between">
                <div class="mc-card-logo" style="background:${Foxzen.escapeHtml(p.categorySoft)};width:48px;height:48px">
                  <img src="${Foxzen.escapeHtml(p.logoSrc || '')}" alt="" />
                </div>
                <span class="fx-orbit-badge">⚡ ${p.delivery === 'auto' ? 'Instant' : 'Fast'}</span>
              </div>
              <div>
                <div style="font-size:11.5px;font-weight:700;color:${Foxzen.escapeHtml(p.categoryColor)};margin-bottom:3px">${Foxzen.escapeHtml(p.categoryShortLabel)}</div>
                <div style="font-size:18px;font-weight:800;color:#0f172a;line-height:1.2;margin-bottom:6px">${Foxzen.escapeHtml(p.name)}</div>
                <div style="display:flex;align-items:center;justify-content:space-between">
                  <span style="font-family:var(--font-mono);font-size:24px;font-weight:800;color:#0f172a">${Foxzen.escapeHtml(Foxzen.formatPrice(p))}</span>
                  <span style="font-size:12px;font-weight:700;color:#047857">● ${p.stock} in stock</span>
                </div>
              </div>
            </a>
          `
          )
          .join('');
      }
      drawDeck();
      orbitTimer = setInterval(() => {
        const topCard = deckEl?.querySelector('.fx-deck-card.pos-0');
        if (topCard) topCard.classList.add('pos-out');
        setTimeout(() => {
          dIdx = (dIdx + 1) % orbitProducts.length;
          drawDeck();
        }, 380);
      }, 2500);
      window.addEventListener('foxzen:currency', drawDeck);
      heroSceneCleanup = () => window.removeEventListener('foxzen:currency', drawDeck);
      return;
    }

    // Scene 6: 3-Row Infinite App Stream Marquee
    if (sceneNum === 6) {
      const makeRow = (shift) => {
        const seq = Array.from({ length: 10 }, (_, i) => orbitProducts[(i + shift) % orbitProducts.length]);
        const doubled = [...seq, ...seq];
        return doubled
          .map(
            (p) =>
              `<a href="${Foxzen.escapeHtml(p.url)}" class="fx-mq-tile" title="${Foxzen.escapeHtml(p.name)}"><img src="${Foxzen.escapeHtml(p.logoSrc || '')}" alt="" /></a>`
          )
          .join('');
      };
      host.innerHTML = `
        <div class="fx-mq-wrap">
          <div class="fx-mq-row">${makeRow(0)}</div>
          <div class="fx-mq-row rev">${makeRow(4)}</div>
          <div class="fx-mq-row">${makeRow(8)}</div>
          <div class="fx-mq-pill">⚡ Live Synced · Instant Delivery</div>
        </div>
      `;
      return;
    }

    // Scene 7: Instant Delivery Portal / Vault
    if (sceneNum === 7) {
      let vIdx = 0;
      host.innerHTML = `
        <div class="fx-vault-wrap">
          <div class="fx-vault-ring"></div>
          <div class="fx-vault-ring-inner"></div>
          <a id="fxVaultCore" class="fx-vault-core" href="/#products"></a>
        </div>
      `;
      const core = document.getElementById('fxVaultCore');
      function updateVault() {
        const p = orbitProducts[vIdx % orbitProducts.length];
        if (!core || !p) return;
        core.href = p.url;
        core.classList.remove('pop');
        void core.offsetWidth;
        core.classList.add('pop');
        core.innerHTML = `
          <div class="fx-vault-logo"><img src="${Foxzen.escapeHtml(p.logoSrc || '')}" alt="" /></div>
          <div style="font-size:15px;font-weight:800;color:#0f172a;max-width:170px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${Foxzen.escapeHtml(p.name)}</div>
          <div style="font-family:var(--font-mono);font-size:21px;font-weight:800;color:#0f172a;margin:3px 0">${Foxzen.escapeHtml(Foxzen.formatPrice(p))}</div>
          <span class="fx-orbit-badge">✓ UNLOCKED INSTANTLY</span>
        `;
      }
      updateVault();
      orbitTimer = setInterval(() => {
        vIdx = (vIdx + 1) % orbitProducts.length;
        updateVault();
      }, 2400);
      window.addEventListener('foxzen:currency', updateVault);
      heroSceneCleanup = () => window.removeEventListener('foxzen:currency', updateVault);
      return;
    }

    // Scene 8: Live Stock Radar Sweep
    if (sceneNum === 8) {
      const blips = orbitProducts.slice(0, 8);
      const coords = [
        [24, 30], [72, 24], [80, 56], [68, 76],
        [34, 78], [20, 58], [48, 22], [52, 62]
      ];
      host.innerHTML = `
        <div class="fx-radar-wrap" id="fxRadarWrap">
          <div class="fx-radar-circle" style="width:92px;height:92px"></div>
          <div class="fx-radar-circle" style="width:176px;height:176px"></div>
          <div class="fx-radar-circle" style="width:256px;height:256px"></div>
          <div class="fx-radar-sweep"></div>
          ${blips
            .map(
              (p, i) =>
                `<a href="${Foxzen.escapeHtml(p.url)}" class="fx-radar-blip" data-ridx="${i}" style="left:${coords[i][0]}%;top:${coords[i][1]}%" title="${Foxzen.escapeHtml(p.name)}"><img src="${Foxzen.escapeHtml(p.logoSrc || '')}" alt="" /></a>`
            )
            .join('')}
          <div class="fx-radar-readout" id="fxRadarReadout">● Scanning Live Stock...</div>
        </div>
      `;
      let rIdx = 0;
      const blipEls = Array.from(host.querySelectorAll('.fx-radar-blip'));
      const readout = document.getElementById('fxRadarReadout');
      function pingNext() {
        const p = blips[rIdx % blips.length];
        if (!p) return;
        blipEls.forEach((b, i) => b.classList.toggle('ping', i === rIdx % blips.length));
        if (readout) {
          readout.textContent = `● ${p.name.slice(0, 22)} · ${Foxzen.formatPrice(p)}`;
        }
      }
      pingNext();
      orbitTimer = setInterval(() => {
        rIdx = (rIdx + 1) % blips.length;
        pingNext();
      }, 1500);
      window.addEventListener('foxzen:currency', pingNext);
      heroSceneCleanup = () => window.removeEventListener('foxzen:currency', pingNext);
      return;
    }

    // Scene 9: 3-Reel Deal Spinner Jackpot
    if (sceneNum === 9) {
      let spIdx = 0;
      host.innerHTML = `
        <div class="fx-reel-box">
          <div style="font-family:var(--font-mono);font-size:11px;font-weight:800;letter-spacing:0.14em;color:#fde047">★ FOXZEN DEAL SPINNER ★</div>
          <div class="fx-reel-windows">
            <div class="fx-reel-win" id="fxReel0"><img src="" alt="" /></div>
            <div class="fx-reel-win" id="fxReel1"><img src="" alt="" /></div>
            <div class="fx-reel-win" id="fxReel2"><img src="" alt="" /></div>
          </div>
          <a id="fxReelInfo" href="/#products" style="display:block;color:#ffffff"></a>
        </div>
      `;
      const wins = [0, 1, 2].map((i) => document.getElementById(`fxReel${i}`));
      const info = document.getElementById('fxReelInfo');
      let timeouts = [];

      function spinJackpot() {
        const p = orbitProducts[spIdx % orbitProducts.length];
        if (!p) return;
        wins.forEach((w) => w?.classList.add('spinning'));
        wins.forEach((w, i) => {
          const t = setTimeout(() => {
            if (!w) return;
            w.classList.remove('spinning');
            const img = w.querySelector('img');
            if (img) img.src = p.logoSrc || '';
          }, 420 + i * 240);
          timeouts.push(t);
        });
        const tInfo = setTimeout(() => {
          if (!info) return;
          info.href = p.url;
          info.innerHTML = `
            <div style="font-size:15px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${Foxzen.escapeHtml(p.name)}</div>
            <div style="font-family:var(--font-mono);font-size:20px;font-weight:800;color:#34d399;margin-top:2px">${Foxzen.escapeHtml(Foxzen.formatPrice(p))} <span style="font-size:11px;color:#cbd5e1;font-family:var(--font-sans)">· Instant Buy →</span></div>
          `;
        }, 950);
        timeouts.push(tInfo);
      }

      spinJackpot();
      orbitTimer = setInterval(() => {
        spIdx = (spIdx + 1) % orbitProducts.length;
        spinJackpot();
      }, 3100);
      heroSceneCleanup = () => timeouts.forEach((t) => clearTimeout(t));
      return;
    }

    // Scene 10: Anti-Gravity Floating Orbs
    if (sceneNum === 10) {
      const orbs = orbitProducts.slice(0, 9);
      const layout = [
        { l: 10, t: 18, s: 64, d: 3.6 }, { l: 34, t: 8, s: 72, d: 4.2 }, { l: 62, t: 14, s: 62, d: 3.8 },
        { l: 82, t: 28, s: 58, d: 4.5 }, { l: 18, t: 54, s: 68, d: 4.1 }, { l: 46, t: 48, s: 78, d: 3.5 },
        { l: 74, t: 62, s: 66, d: 4.4 }, { l: 32, t: 74, s: 54, d: 3.9 }, { l: 60, t: 76, s: 56, d: 4.3 }
      ];
      host.innerHTML = `
        <div class="fx-spot-caption" id="fxOrbCaption"></div>
        <div class="fx-orb-stage">
          ${orbs
            .map((p, i) => {
              const cfg = layout[i];
              return `<a href="${Foxzen.escapeHtml(p.url)}" class="fx-float-orb" data-oidx="${i}" style="left:${cfg.l}%;top:${cfg.t}%;width:${cfg.s}px;height:${cfg.s}px;--dur:${cfg.d}s" title="${Foxzen.escapeHtml(p.name)}"><img src="${Foxzen.escapeHtml(p.logoSrc || '')}" alt="" /></a>`;
            })
            .join('')}
        </div>
      `;
      let oIdx = 0;
      const orbEls = Array.from(host.querySelectorAll('.fx-float-orb'));
      const cap = document.getElementById('fxOrbCaption');
      function pickOrb() {
        const p = orbs[oIdx % orbs.length];
        if (!p) return;
        orbEls.forEach((el, i) => el.classList.toggle('active', i === oIdx % orbs.length));
        if (cap) {
          cap.innerHTML = `<span>✨ ${Foxzen.escapeHtml(p.name)}</span><span style="color:#fde047;font-family:var(--font-mono)">${Foxzen.escapeHtml(Foxzen.formatPrice(p))}</span>`;
        }
      }
      pickOrb();
      orbitTimer = setInterval(() => {
        oIdx = (oIdx + 1) % orbs.length;
        pickOrb();
      }, 2000);
      window.addEventListener('foxzen:currency', pickOrb);
      heroSceneCleanup = () => window.removeEventListener('foxzen:currency', pickOrb);
      return;
    }

    // Scene 11: Sine-Wave Aurora Ribbon
    if (sceneNum === 11) {
      const waveItems = orbitProducts.slice(0, 9);
      host.innerHTML = `
        <div class="fx-spot-caption">⚡ Foxzen Live Digital Stream</div>
        <div class="fx-wave-stage" id="fxWaveStage">
          ${waveItems
            .map(
              (p) =>
                `<a href="${Foxzen.escapeHtml(p.url)}" class="fx-wave-node" title="${Foxzen.escapeHtml(p.name)}"><img src="${Foxzen.escapeHtml(p.logoSrc || '')}" alt="" /></a>`
            )
            .join('')}
        </div>
      `;
      const waveStage = document.getElementById('fxWaveStage');
      const nodes = Array.from(waveStage.querySelectorAll('.fx-wave-node'));
      let rafWave = null;
      function animWave(ts) {
        const w = waveStage.clientWidth || 440;
        const h = waveStage.clientHeight || 270;
        const t = ts * 0.0024;
        nodes.forEach((el, i) => {
          const frac = (i + 0.5) / nodes.length;
          const x = 24 + frac * (w - 48);
          const y = h * 0.54 + Math.sin(t + i * 0.72) * 58;
          const sc = 0.88 + 0.24 * Math.cos(t + i * 0.72);
          el.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${sc.toFixed(3)})`;
          el.style.zIndex = sc > 1 ? '5' : '2';
        });
        rafWave = requestAnimationFrame(animWave);
      }
      rafWave = requestAnimationFrame(animWave);
      heroSceneCleanup = () => {
        if (rafWave) cancelAnimationFrame(rafWave);
      };
      return;
    }

    // Scene 12: Foxzen 'F' Brand Logo Constellation
    if (sceneNum === 12) {
      const fGrid = [
        [1, 1, 1, 1, 1],
        [1, 0, 0, 0, 0],
        [1, 1, 1, 1, 0],
        [1, 0, 0, 0, 0],
        [1, 0, 0, 0, 0],
        [1, 0, 0, 0, 0]
      ];
      const pts = [];
      fGrid.forEach((row, r) => {
        row.forEach((v, c) => {
          if (v) pts.push({ x: 56 + c * 39, y: 26 + r * 39 });
        });
      });

      host.innerHTML = `<div class="fx-fconst-stage" id="fxFConst"></div>`;
      const box = document.getElementById('fxFConst');
      const tiles = pts.map((pt, i) => {
        const p = orbitProducts[i % orbitProducts.length];
        const el = document.createElement('a');
        el.className = 'fx-fconst-tile';
        el.href = p.url;
        el.title = p.name;
        el.innerHTML = `<img src="${Foxzen.escapeHtml(p.logoSrc || '')}" alt="" />`;
        box.appendChild(el);
        return { el, pt };
      });

      function formF() {
        tiles.forEach(({ el }) => {
          el.style.transition = 'none';
          el.style.opacity = '0.2';
          el.style.transform = `translate3d(${Math.random() * 260}px, ${Math.random() * 240}px, 0) scale(0.5)`;
        });
        void box.offsetWidth;
        tiles.forEach(({ el, pt }, i) => {
          const delay = i * 45;
          el.style.transition = `transform 0.9s cubic-bezier(0.22, 1, 0.36, 1) ${delay}ms, opacity 0.5s ease ${delay}ms`;
          el.style.opacity = '1';
          el.style.transform = `translate3d(${pt.x}px, ${pt.y}px, 0) scale(1)`;
        });
      }
      formF();
      orbitTimer = setInterval(formF, 5200);
    }
  }

  function renderHeroOrbit(products) {
    const initial = detectInitialHeroScene();
    renderHeroStage(products, initial.scene);

    if (!initial.locked) {
      if (heroAutoCycleTimer) clearInterval(heroAutoCycleTimer);
      heroAutoCycleTimer = setInterval(() => {
        if (document.hidden) return;
        const nextScene = (currentHeroScene % TOTAL_HERO_SCENES) + 1;
        renderHeroStage(products, nextScene);
      }, 10000);
    }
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
      if (eyebrow && s.heroEyebrow) {
        if (s.showNewYearTheme !== false) {
          eyebrow.textContent = `🎉 Happy New Year 2027 · ${s.heroEyebrow}`;
          eyebrow.classList.add('fx-ny-eyebrow-gold');
        } else {
          eyebrow.textContent = s.heroEyebrow;
        }
      }
      if (title && s.brandTagline) title.textContent = s.brandTagline;
      if (sub && s.heroSubtitle) sub.textContent = s.heroSubtitle;

      if (s.showNewYearTheme !== false) {
        initNewYear2027(allProducts);
      }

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

  function launchHeroConfetti() {
    const canvas = document.getElementById('fxConfettiCanvas');
    const wrap = document.getElementById('heroSection');
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = wrap.clientWidth;
    const h = wrap.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = ['#F59E0B', '#FDE047', '#FF2E8A', '#FF4F64', '#38BDF8', '#A855F7', '#10B981'];
    const pieces = Array.from({ length: 68 }, () => ({
      x: Math.random() * w,
      y: -20 - Math.random() * h * 0.65,
      size: 5 + Math.random() * 6,
      vx: (Math.random() - 0.5) * 1.6,
      vy: 1.4 + Math.random() * 2.2,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.14,
      color: colors[Math.floor(Math.random() * colors.length)],
      shape: Math.random() > 0.35 ? 'rect' : 'circle',
      alpha: 0.92
    }));

    const start = performance.now();
    const duration = 5200;

    function frame(now) {
      const elapsed = now - start;
      ctx.clearRect(0, 0, w, h);
      const fade = elapsed > 3800 ? Math.max(0, 1 - (elapsed - 3800) / (duration - 3800)) : 1;

      for (const p of pieces) {
        p.x += p.vx + Math.sin(elapsed * 0.002 + p.rot) * 0.35;
        p.y += p.vy;
        p.rot += p.vrot;
        if (p.y > h + 20) continue;

        ctx.save();
        ctx.globalAlpha = p.alpha * fade;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        if (p.shape === 'rect') {
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.55);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.36, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (elapsed < duration) {
        requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
    }

    requestAnimationFrame(frame);
  }

  const PIXEL_FONT = {
    H: ['1001', '1001', '1111', '1001', '1001'],
    A: ['0110', '1001', '1111', '1001', '1001'],
    P: ['1110', '1001', '1110', '1000', '1000'],
    Y: ['10001', '01010', '00100', '00100', '00100'],
    N: ['1001', '1101', '1011', '1001', '1001'],
    E: ['1111', '1000', '1110', '1000', '1111'],
    W: ['10001', '10001', '10101', '11011', '10001'],
    R: ['1110', '1001', '1110', '1010', '1001'],
    '2': ['1110', '0001', '0110', '1000', '1111'],
    '0': ['0110', '1001', '1001', '1001', '0110'],
    '7': ['1111', '0001', '0010', '0100', '0100'],
    ' ': ['00', '00', '00', '00', '00']
  };

  function buildWordGrid(lines) {
    const lineCoords = lines.map((line) => {
      const pts = [];
      let colCursor = 0;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        const glyph = PIXEL_FONT[ch] || PIXEL_FONT[' '];
        const width = glyph[0].length;
        for (let r = 0; r < glyph.length; r++) {
          for (let c = 0; c < width; c++) {
            if (glyph[r][c] === '1') {
              pts.push({ col: colCursor + c, row: r });
            }
          }
        }
        colCursor += width + (ch === ' ' ? 0 : 1);
      }
      return { pts, totalCols: Math.max(1, colCursor - 1) };
    });
    return lineCoords;
  }

  let mosaicController = null;

  function initLogoMosaic(products) {
    const stage = document.getElementById('fxLogoMosaicStage');
    if (!stage) return;

    const logoPool = (products || [])
      .filter((p) => p.logoSrc)
      .map((p) => ({ src: p.logoSrc, name: p.name, url: p.url }));
    if (logoPool.length === 0) {
      logoPool.push({ src: '/favicon.svg', name: 'Foxzen Digital', url: '/#products' });
    }

    const lines = buildWordGrid(['HAPPY', 'NEW YEAR']);
    const maxCols = Math.max(...lines.map((l) => l.totalCols));
    let tiles = [];
    let shimmerTimer = null;

    function layoutAndAnimate(scatterFirst = true) {
      const stageW = Math.max(280, stage.clientWidth || 960);
      const padX = stageW < 520 ? 14 : 28;
      const padY = stageW < 520 ? 18 : 26;
      const gap = stageW < 520 ? 2 : 3;
      const tileSize = Math.max(8, Math.min(24, Math.floor((stageW - padX * 2 - (maxCols - 1) * gap) / maxCols)));
      const step = tileSize + gap;
      const lineGap = Math.max(14, Math.round(tileSize * 1.15));
      const lineH = 5 * step - gap;
      const totalH = padY * 2 + lineH * 2 + lineGap;
      stage.style.height = `${totalH}px`;

      // Compute final (x, y) target for every pixel across both lines
      const targets = [];
      lines.forEach((lineObj, lineIdx) => {
        const lineW = lineObj.totalCols * step - gap;
        const offsetX = Math.round((stageW - lineW) / 2);
        const offsetY = padY + lineIdx * (lineH + lineGap);
        for (const pt of lineObj.pts) {
          targets.push({
            x: offsetX + pt.col * step,
            y: offsetY + pt.row * step,
            colNorm: (offsetX + pt.col * step) / stageW
          });
        }
      });

      // Build DOM tiles once
      if (tiles.length !== targets.length) {
        stage.innerHTML = '';
        tiles = targets.map((t, idx) => {
          const item = logoPool[idx % logoPool.length];
          const el = document.createElement('a');
          el.className = 'fx-ny-logo-tile';
          el.href = item.url || '/#products';
          el.title = item.name || 'Foxzen Digital';
          el.innerHTML = `<img src="${Foxzen.escapeHtml(item.src)}" alt="" loading="lazy" />`;
          stage.appendChild(el);
          return { el, target: t };
        });
      } else {
        tiles.forEach((tObj, i) => {
          tObj.target = targets[i];
        });
      }

      if (shimmerTimer) clearInterval(shimmerTimer);

      tiles.forEach(({ el, target }, i) => {
        el.style.width = `${tileSize}px`;
        el.style.height = `${tileSize}px`;
        el.style.borderRadius = `${Math.max(3, Math.round(tileSize * 0.28))}px`;
        el.classList.remove('formed', 'shimmer');

        if (scatterFirst) {
          const sx = Math.random() * (stageW - tileSize);
          const sy = Math.random() * (totalH - tileSize);
          const rot = Math.round((Math.random() - 0.5) * 90);
          el.style.transition = 'none';
          el.style.opacity = '0.25';
          el.style.transform = `translate3d(${sx}px, ${sy}px, 0) rotate(${rot}deg) scale(0.55)`;
        } else {
          el.style.transition = 'transform 0.35s ease';
          el.style.opacity = '1';
          el.style.transform = `translate3d(${target.x}px, ${target.y}px, 0) rotate(0deg) scale(1)`;
          el.classList.add('formed');
        }
      });

      if (scatterFirst) {
        // Force reflow, then fly every product logo smoothly into "HAPPY NEW YEAR"
        void stage.offsetWidth;
        tiles.forEach(({ el, target }, i) => {
          const delayMs = Math.round(target.colNorm * 700 + (i % 7) * 28);
          el.style.transition = `transform 1.15s cubic-bezier(0.22, 1, 0.36, 1) ${delayMs}ms, opacity 0.6s ease ${delayMs}ms, box-shadow 0.4s ease`;
          el.style.opacity = '1';
          el.style.transform = `translate3d(${target.x}px, ${target.y}px, 0) rotate(0deg) scale(1)`;
          setTimeout(() => el.classList.add('formed'), delayMs + 900);
        });
      }

      // Gentle periodic golden shimmer sweep across formed product logos
      shimmerTimer = setInterval(() => {
        if (document.hidden) return;
        tiles.forEach(({ el, target }) => {
          const d = Math.round(target.colNorm * 900);
          setTimeout(() => {
            el.classList.add('shimmer');
            setTimeout(() => el.classList.remove('shimmer'), 420);
          }, d);
        });
      }, 6000);
    }

    layoutAndAnimate(true);

    let resizeDeb = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeDeb);
      resizeDeb = setTimeout(() => layoutAndAnimate(false), 180);
    });

    mosaicController = {
      replay: () => layoutAndAnimate(true)
    };
  }

  function initNewYear2027(products) {
    const sec = document.getElementById('fxNewYearSection');
    if (sec) sec.style.display = 'block';

    // New Year Sale week countdown (through Jan 7, 2027 23:59:59 IST)
    const targetMs = new Date('2027-01-07T23:59:59+05:30').getTime();
    function tick() {
      const diff = Math.max(0, targetMs - Date.now());
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      const pad = (n) => String(n).padStart(2, '0');
      const elD = document.getElementById('nyDays');
      const elH = document.getElementById('nyHours');
      const elM = document.getElementById('nyMins');
      const elS = document.getElementById('nySecs');
      if (elD) elD.textContent = pad(d);
      if (elH) elH.textContent = pad(h);
      if (elM) elM.textContent = pad(m);
      if (elS) elS.textContent = pad(s);
    }
    tick();
    setInterval(tick, 1000);

    initLogoMosaic(products);

    // Gentle celebratory confetti burst on load + Replay button
    setTimeout(launchHeroConfetti, 350);
    document.getElementById('fxCelebrateBtn')?.addEventListener('click', () => {
      mosaicController?.replay();
      launchHeroConfetti();
    });
  }

  init();
})();
