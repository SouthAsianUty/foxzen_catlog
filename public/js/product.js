(function () {
  let currentProduct = null;
  let relatedProducts = [];
  let storeSettings = {};
  let qty = 1;

  function splitVisualTitle(name) {
    const words = String(name || '').trim().split(/\s+/);
    if (words.length <= 2) return { main: name, sub: 'Official Access' };
    return {
      main: words.slice(0, 2).join(' '),
      sub: words.slice(2).join(' ')
    };
  }

  function getUnitPrice(p, quantity) {
    const cur = Foxzen.getCurrency();
    let price = cur === 'USD' ? p.priceUsd : p.priceInr;
    if (Array.isArray(p.bulkTiers)) {
      for (const tier of p.bulkTiers) {
        if (quantity >= tier.minQty && (tier.maxQty === null || quantity <= tier.maxQty)) {
          price = cur === 'USD' ? tier.priceUsd : tier.priceInr;
        }
      }
    }
    return Number(price) || 0;
  }

  function extractYouTubeId(url) {
    if (!url || typeof url !== 'string') return null;
    const match = url.match(
      /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
    );
    return match ? match[1] : null;
  }

  function parseSteps(setupGuide) {
    const fallback = [
      'Choose your quantity and complete checkout using UPI Instant QR, Binance Pay, USDT or WhatsApp/Telegram.',
      'Your credentials or activation details are delivered immediately to your My Orders page and contact handle.'
    ];
    if (!setupGuide) return fallback;
    const lines = setupGuide
      .split(/\r?\n/)
      .map((l) => l.replace(/^\d+[\.)]\s*/, '').trim())
      .filter(Boolean);
    return lines.length ? lines : fallback;
  }

  function render() {
    const root = document.getElementById('productPageRoot');
    if (!root || !currentProduct) return;

    const p = currentProduct;
    const brand = storeSettings.brandName || 'Foxzen Digital';
    const tgHandle = (storeSettings.supportTelegram || 'foxzendigital_support').replace(/^@/, '');
    const waNum = (storeSettings.whatsappNumber || '918081031163').replace(/[^0-9]/g, '');
    const supportUrl = waNum
      ? `https://wa.me/${waNum}?text=${encodeURIComponent(`Hi ${brand}! I have a question about ${p.name}`)}`
      : `https://t.me/${tgHandle}`;
    const supportLabel = waNum ? `WhatsApp +${waNum}` : `@${tgHandle}`;
    const visual = splitVisualTitle(p.name);
    const unitPrice = getUnitPrice(p, qty);
    const totalPrice = unitPrice * qty;
    const maxAllowed = p.inStock ? Math.min(p.stock, p.maxQty || 100) : 1;

    const availabilityHtml = !p.inStock
      ? `<span style="color:#b91c1c;font-weight:700">● Out of stock</span>`
      : p.lowStock
        ? `<span style="color:#b45309;font-weight:700">● In stock · ${p.stock} left</span>`
        : `<span style="color:#047857;font-weight:700">● In stock · ${p.stock} available</span>`;

    const steps = parseSteps(p.setupGuide);
    const ytId = extractYouTubeId(p.videoUrl);

    root.innerHTML = `
      <nav class="pd-breadcrumb">
        <a href="/">Home</a>
        <span>/</span>
        <a href="/?cat=${Foxzen.escapeHtml(p.category)}#products">${Foxzen.escapeHtml(p.categoryLabel)}</a>
        <span>/</span>
        <span class="curr">${Foxzen.escapeHtml(p.name)}</span>
      </nav>

      <section class="pd-hero">
        <!-- Left 3D Visual Showcase Card (or Custom Uploaded Banner Image) -->
        ${
          p.bannerSrc
            ? `
            <div class="pd-visual-card" style="padding:0;background:#ffffff;display:flex;align-items:center;justify-content:center;position:relative">
              <img src="${Foxzen.escapeHtml(p.bannerSrc)}" alt="${Foxzen.escapeHtml(p.name)}" style="width:100%;height:100%;object-fit:cover;display:block;border-radius:23px" />
              <div class="pd-visual-pills" style="position:absolute;left:18px;bottom:18px;right:18px">
                <span class="pd-visual-pill">⚡ ${p.delivery === 'auto' ? 'Instant delivery' : 'Team fulfillment'}</span>
                <span class="pd-visual-pill">✓ Verified stock</span>
                ${p.warrantyLabel ? `<span class="pd-visual-pill">🛡 ${Foxzen.escapeHtml(p.warrantyLabel)}</span>` : ''}
              </div>
            </div>
          `
            : `
            <div class="pd-visual-card">
              <div class="pd-visual-ring"></div>
              <div class="pd-visual-watermark">
                ${Foxzen.getLogoSvg(20)}
                <span>${Foxzen.escapeHtml(brand.toUpperCase())}</span>
              </div>

              <div class="pd-visual-content">
                <div>
                  <div class="pd-premium-pill">● PREMIUM ACCESS</div>
                  <div class="pd-visual-name">${Foxzen.escapeHtml(visual.main)}</div>
                  <div class="pd-visual-accent">${Foxzen.escapeHtml(visual.sub)}</div>
                  <div class="pd-visual-price">from <strong>${Foxzen.escapeHtml(Foxzen.formatPrice(p))}</strong></div>
                </div>
                <div class="pd-pedestal-wrap">
                  <div class="pd-floating-tile">
                    <img src="${Foxzen.escapeHtml(p.logoSrc || '')}" alt="${Foxzen.escapeHtml(p.name)}" />
                  </div>
                  <div class="pd-pedestal"></div>
                </div>
              </div>

              <div class="pd-visual-pills">
                <span class="pd-visual-pill">⚡ ${p.delivery === 'auto' ? 'Instant delivery' : 'Team fulfillment'}</span>
                <span class="pd-visual-pill">✓ Verified live stock</span>
                ${p.warrantyLabel ? `<span class="pd-visual-pill">🛡 ${Foxzen.escapeHtml(p.warrantyLabel)}</span>` : ''}
              </div>
            </div>
          `
        }

        <!-- Right Purchase Panel -->
        <div>
          <div class="pd-cat-tag" style="color:${Foxzen.escapeHtml(p.categoryColor)}">${Foxzen.escapeHtml(p.categoryShortLabel)}</div>
          <h1 class="pd-title">${Foxzen.escapeHtml(p.name)}</h1>
          <p class="pd-short-desc">${Foxzen.escapeHtml(p.shortDescription || p.overview || '')}</p>

          <div class="pd-price-row">
            <span class="pd-price-main">${Foxzen.escapeHtml(Foxzen.formatPrice(unitPrice))}</span>
            <span class="pd-price-unit">per unit</span>
          </div>

          <div class="pd-meta-table">
            <div class="pd-meta-row">
              <div class="pd-meta-key">Delivery</div>
              <div class="pd-meta-val">
                <strong>${p.delivery === 'auto' ? 'Instant auto-delivery' : 'Delivered by our team'}</strong>
                <small>${
                  p.delivery === 'auto'
                    ? 'Your login or key is delivered right after payment confirmation and saved in My Orders.'
                    : 'After payment our team activates/delivers it directly to your account & My Orders.'
                }</small>
              </div>
            </div>
            <div class="pd-meta-row">
              <div class="pd-meta-key">Availability</div>
              <div class="pd-meta-val">
                ${availabilityHtml}
                <small style="display:block;margin-top:2px">${Number(p.soldCount || 0).toLocaleString()} sold</small>
              </div>
            </div>
            ${
              p.warrantyLabel
                ? `
              <div class="pd-meta-row">
                <div class="pd-meta-key">Warranty</div>
                <div class="pd-meta-val"><strong>${Foxzen.escapeHtml(p.warrantyLabel)}</strong></div>
              </div>
            `
                : ''
            }
          </div>

          ${
            Array.isArray(p.bulkTiers) && p.bulkTiers.length > 0
              ? `
              <div style="margin-bottom:16px;padding:12px 14px;border-radius:12px;background:#f0f9ff;border:1px solid #bae6fd;font-size:12.5px;color:#0369a1">
                <strong>Bulk discount available:</strong>
                ${p.bulkTiers
                  .map(
                    (t) =>
                      `Buy ${t.minQty}${t.maxQty ? `–${t.maxQty}` : '+'} units at <strong>${Foxzen.escapeHtml(
                        Foxzen.formatPrice(Foxzen.getCurrency() === 'USD' ? t.priceUsd : t.priceInr)
                      )}</strong>/unit`
                  )
                  .join(' · ')}
              </div>
            `
              : ''
          }

          <div class="pd-buy-box">
            ${
              p.inStock
                ? `
                <div class="pd-qty-row">
                  <span style="font-weight:700;font-size:14px">Quantity</span>
                  <div class="pd-stepper">
                    <button type="button" id="qtyDec" aria-label="Decrease">−</button>
                    <input type="number" id="qtyInput" value="${qty}" min="${p.minQty || 1}" max="${maxAllowed}" />
                    <button type="button" id="qtyInc" aria-label="Increase">+</button>
                  </div>
                </div>
                <div class="pd-total-row">
                  <span>Total for ${qty} unit${qty === 1 ? '' : 's'}</span>
                  <strong>${Foxzen.escapeHtml(Foxzen.formatPrice(totalPrice))}</strong>
                </div>
                <a href="/checkout?id=${encodeURIComponent(p.id)}&qty=${qty}" class="dv-btn-ink pd-buy-cta">Buy now</a>
              `
                : `
                <button type="button" class="dv-btn-ink pd-buy-cta" disabled style="background:#e2e8f0;color:#94a3b8;cursor:not-allowed">Out of stock</button>
                <div style="text-align:center;margin-top:10px">
                  <a href="${Foxzen.escapeHtml(supportUrl)}" target="_blank" rel="noopener" style="font-size:13px;font-weight:600;text-decoration:underline;color:#0f172a">Ask about restock on WhatsApp</a>
                </div>
              `
            }
            <div class="pd-buy-note">
              Pay securely via UPI Instant QR, Binance Pay, USDT or WhatsApp. Questions?
              <a href="${Foxzen.escapeHtml(supportUrl)}" target="_blank" rel="noopener">Message ${Foxzen.escapeHtml(supportLabel)}</a>
            </div>
          </div>
        </div>
      </section>

      <!-- Details & Sidebar -->
      <section class="pd-body-grid">
        <div>
          <div class="pd-block">
            <h2>About this product</h2>
            <p style="margin:0;color:#334155;line-height:1.7;white-space:pre-line">${Foxzen.escapeHtml(p.overview || p.shortDescription)}</p>
            ${
              p.customNotes
                ? `<div style="margin-top:14px;padding:14px 16px;border-radius:12px;background:#fffbeb;border:1px solid #fde68a;color:#92400e;font-size:13.5px">${Foxzen.escapeHtml(p.customNotes)}</div>`
                : ''
            }
          </div>

          ${
            p.features && p.features.length > 0
              ? `
              <div class="pd-block">
                <h2>What's included</h2>
                <div class="pd-features-grid">
                  ${p.features
                    .map(
                      (f) => `
                      <div class="pd-feature-item">
                        <span class="pd-feature-check">✓</span>
                        <span>${Foxzen.escapeHtml(f)}</span>
                      </div>
                    `
                    )
                    .join('')}
                </div>
              </div>
            `
              : ''
          }

          ${
            ytId
              ? `
              <div class="pd-block">
                <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:14px">
                  <h2 style="margin:0">🎬 Setup Tutorial Video</h2>
                  <a href="https://www.youtube.com/watch?v=${Foxzen.escapeHtml(ytId)}" target="_blank" rel="noopener" style="font-size:13px;font-weight:700;color:#2563eb;text-decoration:underline">Watch on YouTube ↗</a>
                </div>
                <div class="pd-video-wrap">
                  <iframe
                    src="https://www.youtube-nocookie.com/embed/${Foxzen.escapeHtml(ytId)}?rel=0"
                    title="Tutorial Video"
                    loading="lazy"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowfullscreen
                  ></iframe>
                </div>
              </div>
            `
              : ''
          }

          <div class="pd-block">
            <h2>How it works</h2>
            <div class="pd-steps-list">
              ${steps
                .map(
                  (step, idx) => `
                  <div class="pd-step-card">
                    <span class="pd-step-num">${idx + 1}</span>
                    <div style="font-size:14px;color:#334155;line-height:1.55">${Foxzen.escapeHtml(step)}</div>
                  </div>
                `
                )
                .join('')}
            </div>
          </div>

          ${
            p.terms
              ? `
              <div class="pd-block">
                <h2>Activation &amp; Terms</h2>
                <div class="pd-terms-box">${Foxzen.escapeHtml(p.terms)}</div>
              </div>
            `
              : ''
          }
        </div>

        <aside>
          <div class="pd-glance-card">
            <h3>At a glance</h3>
            <div class="pd-glance-row"><span>Delivery</span><span>${p.delivery === 'auto' ? 'Instant digital' : 'Team activated'}</span></div>
            <div class="pd-glance-row"><span>Category</span><span>${Foxzen.escapeHtml(p.categoryLabel)}</span></div>
            <div class="pd-glance-row"><span>Availability</span><span>${p.inStock ? `${p.stock} in stock` : 'Sold out'}</span></div>
            <div class="pd-glance-row"><span>Payment</span><span>UPI, Binance Pay, Crypto</span></div>
            <div class="pd-glance-row"><span>Support</span><span>WhatsApp &amp; Community</span></div>
            <a href="${Foxzen.escapeHtml(supportUrl)}" target="_blank" rel="noopener" class="dv-btn-outline" style="width:100%">Questions? Chat on WhatsApp</a>
          </div>
        </aside>
      </section>

      ${
        relatedProducts.length > 0
          ? `
          <section style="margin-top:16px">
            <h2 style="margin:0 0 18px;font-size:22px;font-weight:800;letter-spacing:-0.02em">More in ${Foxzen.escapeHtml(p.categoryLabel)}</h2>
            <div class="mc-grid">
              ${relatedProducts
                .map(
                  (rp) => `
                  <article class="mc-card ${rp.inStock ? '' : 'sold-out'}">
                    <div class="mc-card-top">
                      <div class="mc-card-logo" style="background:${Foxzen.escapeHtml(rp.categorySoft)}">
                        <img src="${Foxzen.escapeHtml(rp.logoSrc || '')}" alt="${Foxzen.escapeHtml(rp.name)}" loading="lazy"/>
                      </div>
                      <span class="mc-stock-badge ${rp.inStock ? (rp.lowStock ? 'mc-stock-low' : 'mc-stock-in') : 'mc-stock-out'}">
                        <span class="mc-stock-dot"></span>${rp.inStock ? (rp.lowStock ? `Only ${rp.stock} left` : 'In stock') : 'Sold out'}
                      </span>
                    </div>
                    <div class="mc-card-cat" style="color:${Foxzen.escapeHtml(rp.categoryColor)}">${Foxzen.escapeHtml(rp.categoryShortLabel)}</div>
                    <h3 class="mc-card-title"><a href="${Foxzen.escapeHtml(rp.url)}" class="mc-card-link">${Foxzen.escapeHtml(rp.name)}</a></h3>
                    <p class="mc-card-desc">${Foxzen.escapeHtml(rp.shortDescription || '')}</p>
                    <div class="mc-card-meta">
                      <span>⚡ ${rp.delivery === 'auto' ? 'Instant delivery' : 'Team delivery'}</span>
                      <span>🛍 ${Foxzen.escapeHtml(Foxzen.formatSold(rp.soldCount))}</span>
                    </div>
                    <div class="mc-card-foot">
                      <div class="mc-card-price">${Foxzen.escapeHtml(Foxzen.formatPrice(rp))}</div>
                      ${rp.inStock ? `<a href="/checkout?id=${encodeURIComponent(rp.id)}&qty=1" class="mc-buy-btn">Buy</a>` : `<span class="mc-buy-btn disabled">Sold out</span>`}
                    </div>
                  </article>
                `
                )
                .join('')}
            </div>
          </section>
        `
          : ''
      }
    `;

    // Bind stepper
    const dec = document.getElementById('qtyDec');
    const inc = document.getElementById('qtyInc');
    const input = document.getElementById('qtyInput');
    const minQ = p.minQty || 1;

    if (dec) {
      dec.onclick = () => {
        qty = Math.max(minQ, qty - 1);
        render();
      };
    }
    if (inc) {
      inc.onclick = () => {
        qty = Math.min(maxAllowed, qty + 1);
        render();
      };
    }
    if (input) {
      input.onchange = () => {
        const v = Number(input.value) || minQ;
        qty = Math.max(minQ, Math.min(maxAllowed, v));
        render();
      };
    }
  }

  async function init() {
    const slug = decodeURIComponent(window.location.pathname.replace(/^\/product\//, '').replace(/\/$/, ''));
    try {
      // Load shell + catalog in background for search modal & ticker
      Foxzen.loadStorefront('products').catch(() => {});

      const res = await fetch(`/api/products/${encodeURIComponent(slug)}`);
      const json = await res.json();
      if (!json.success || !json.data?.product) {
        throw new Error(json.error || 'Product not found');
      }
      currentProduct = json.data.product;
      relatedProducts = json.data.related || [];
      storeSettings = json.data.settings || {};
      qty = currentProduct.minQty || 1;
      document.title = `${currentProduct.name} — ${storeSettings.brandName || 'Foxzen Digital'}`;
      render();

      window.addEventListener('foxzen:currency', render);

      // Auto-refresh live stock every 30s while tab is visible
      async function refreshProductStock() {
        if (document.hidden) return;
        try {
          const r = await fetch(`/api/products/${encodeURIComponent(slug)}`, { cache: 'no-store' });
          const j = await r.json();
          if (!j.success || !j.data?.product) return;
          currentProduct = j.data.product;
          relatedProducts = j.data.related || [];
          const maxA = currentProduct.inStock ? Math.min(currentProduct.stock, currentProduct.maxQty || 100) : 1;
          qty = Math.min(qty, Math.max(currentProduct.minQty || 1, maxA));
          render();
        } catch {}
      }
      setInterval(refreshProductStock, 30000);
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) refreshProductStock();
      });
    } catch (err) {
      const root = document.getElementById('productPageRoot');
      if (root) {
        root.innerHTML = `
          <div style="text-align:center;padding:80px 20px">
            <h1 style="margin:0 0 10px">Product not found</h1>
            <p style="color:#64748b;margin-bottom:20px">${Foxzen.escapeHtml(err.message)}</p>
            <a href="/" class="dv-btn-ink">Back to Foxzen Digital</a>
          </div>
        `;
      }
    }
  }

  init();
})();
