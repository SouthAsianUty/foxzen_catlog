(function () {
  let products = [];
  let settings = {};
  let selectedProduct = null;
  let qty = 1;
  let payMethod = 'upi';
  let qrSvgCache = '';
  let qrAmountKey = '';

  function getUnitPrice(p, quantity, cur) {
    let price = cur === 'USD' ? p.priceUsd : p.priceInr;
    if (Array.isArray(p.bulkTiers)) {
      for (const t of p.bulkTiers) {
        if (quantity >= t.minQty && (t.maxQty === null || quantity <= t.maxQty)) {
          price = cur === 'USD' ? t.priceUsd : t.priceInr;
        }
      }
    }
    return Number(price) || 0;
  }

  async function refreshUpiQr(inrTotal, productName) {
    const key = `${inrTotal.toFixed(2)}:${productName}`;
    if (key === qrAmountKey && qrSvgCache) return qrSvgCache;
    if (!settings.upiId) return '';
    try {
      const res = await fetch(
        `/api/upi-qr?am=${encodeURIComponent(inrTotal.toFixed(2))}&tn=${encodeURIComponent(`Foxzen ${productName}`.slice(0, 50))}`
      );
      const json = await res.json();
      if (json.success && json.data?.svg) {
        qrSvgCache = json.data.svg;
        qrAmountKey = key;
        return qrSvgCache;
      }
    } catch {}
    return '';
  }

  function saveLocalOrderCode(code) {
    try {
      const list = JSON.parse(localStorage.getItem('foxzen_my_orders') || '[]');
      const next = [code, ...list.filter((c) => c !== code)].slice(0, 12);
      localStorage.setItem('foxzen_my_orders', JSON.stringify(next));
    } catch {}
  }

  function bindCopyButtons() {
    document.querySelectorAll('[data-copy]').forEach((btn) => {
      btn.onclick = () => {
        navigator.clipboard?.writeText(btn.dataset.copy || '');
        const orig = btn.textContent;
        btn.textContent = 'Copied!';
        setTimeout(() => (btn.textContent = orig), 1400);
      };
    });
  }

  async function render() {
    const root = document.getElementById('checkoutRoot');
    if (!root) return;

    const inStockProducts = products.filter((p) => p.inStock);
    if (!selectedProduct) {
      selectedProduct = inStockProducts[0] || products[0] || null;
    }

    if (!selectedProduct) {
      root.innerHTML = `<div class="co-card" style="text-align:center;padding:56px"><h2>No products available</h2><p style="color:#64748b">Please check back shortly.</p><a href="/" class="dv-btn-ink">Back to Home</a></div>`;
      return;
    }

    const p = selectedProduct;
    const cur = Foxzen.getCurrency();
    const unitPrice = getUnitPrice(p, qty, cur);
    const total = unitPrice * qty;
    const unitInr = getUnitPrice(p, qty, 'INR');
    const totalInr = unitInr * qty;
    const maxAllowed = p.inStock ? Math.min(p.stock, p.maxQty || 100) : 1;

    // Preserve user input values across re-renders
    const prevName = document.getElementById('coName')?.value || '';
    const prevEmail = document.getElementById('coEmail')?.value || '';
    const prevContact = document.getElementById('coContact')?.value || '';
    const prevDelivery = document.getElementById('coDeliveryInput')?.value || '';
    const prevRef = document.getElementById('coPayRef')?.value || '';

    let qrHtml = '<div style="color:#64748b;font-size:13px">Loading UPI QR...</div>';
    if (payMethod === 'upi') {
      if (settings.upiQrImage) {
        qrHtml = `
          <img src="${Foxzen.escapeHtml(settings.upiQrImage)}" alt="UPI Payment QR" style="width:100%;max-width:250px;border-radius:14px;border:1px solid #e2e8f0;box-shadow:0 8px 20px -8px rgba(15,23,42,0.16);display:block" />
          <a href="${Foxzen.escapeHtml(settings.upiQrImage)}" download="foxzen-payment-qr.png" style="font-size:12px;font-weight:700;color:#2563eb;text-decoration:underline;margin-top:2px">Download QR for GPay / PhonePe / Paytm</a>
        `;
      } else if (settings.upiId) {
        const svg = await refreshUpiQr(totalInr, p.name);
        qrHtml = svg || '<div style="color:#64748b;font-size:13px">Scan using your UPI ID below</div>';
      } else {
        qrHtml = '<div style="color:#b45309;font-size:13px">UPI ID not configured yet in Admin Settings.</div>';
      }
    }

    const waNum = (settings.whatsappNumber || '').replace(/[^0-9]/g, '');
    const tgHandle = (settings.supportTelegram || 'foxzendigital_support').replace(/^@/, '');

    root.innerHTML = `
      <nav class="pd-breadcrumb">
        <a href="/">Home</a><span>/</span>
        <a href="${Foxzen.escapeHtml(p.url)}">${Foxzen.escapeHtml(p.name)}</a><span>/</span>
        <span class="curr">Checkout</span>
      </nav>

      <div class="co-grid">
        <!-- Left Checkout Form -->
        <div class="co-card">
          <h2>Complete your order</h2>
          <p style="margin:0 0 20px;font-size:13.5px;color:#64748b">
            Enter your delivery details and choose your preferred payment method.
          </p>

          <form id="checkoutForm">
            <div class="co-field">
              <label for="coProductSelect">Product</label>
              <select id="coProductSelect" class="co-input">
                ${inStockProducts
                  .map(
                    (item) =>
                      `<option value="${item.id}" ${item.id === p.id ? 'selected' : ''}>${Foxzen.escapeHtml(item.name)} — ${Foxzen.escapeHtml(Foxzen.formatPrice(item))} (${item.stock} left)</option>`
                  )
                  .join('')}
              </select>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
              <div class="co-field">
                <label for="coName">Your Name *</label>
                <input id="coName" class="co-input" required placeholder="e.g. Rahul Sharma" value="${Foxzen.escapeHtml(prevName)}" />
              </div>
              <div class="co-field">
                <label for="coContact">WhatsApp / Telegram *</label>
                <input id="coContact" class="co-input" required placeholder="@username or +91 98..." value="${Foxzen.escapeHtml(prevContact)}" />
              </div>
            </div>

            <div class="co-field">
              <label for="coEmail">Email Address (optional, for receipts)</label>
              <input id="coEmail" type="email" class="co-input" placeholder="you@example.com" value="${Foxzen.escapeHtml(prevEmail)}" />
            </div>

            ${
              p.delivery === 'manual'
                ? `
                <div class="co-field">
                  <label for="coDeliveryInput">Activation Mobile Number (+91 Indian) / Email *</label>
                  <textarea id="coDeliveryInput" rows="2" class="co-textarea" placeholder="Enter your Indian Mobile Number (+91) for OTT plans or Email for Canva — after payment also share on WhatsApp (+${Foxzen.escapeHtml(waNum || '918081031163')}) for instant activation">${Foxzen.escapeHtml(prevDelivery)}</textarea>
                </div>
              `
                : `<input type="hidden" id="coDeliveryInput" value="${Foxzen.escapeHtml(prevDelivery)}" />`
            }

            <div style="margin:20px 0 10px;font-size:13.5px;font-weight:700">Payment Method</div>
            <div class="co-pay-tabs">
              <button type="button" class="co-pay-tab ${payMethod === 'upi' ? 'active' : ''}" data-pay="upi">UPI Instant QR</button>
              <button type="button" class="co-pay-tab ${payMethod === 'crypto' ? 'active' : ''}" data-pay="crypto">Crypto / Binance</button>
              <button type="button" class="co-pay-tab ${payMethod === 'chat' ? 'active' : ''}" data-pay="chat">WhatsApp / TG</button>
            </div>

            <div class="co-pay-panel">
              ${
                payMethod === 'upi'
                  ? `
                  <div class="co-qr-box">
                    ${qrHtml}
                    <div style="font-size:13px;font-weight:700">Pay ${Foxzen.escapeHtml(Foxzen.formatPrice(totalInr, 'INR'))} via any UPI App</div>
                    <div style="font-size:12px;color:#64748b">GPay · PhonePe · Paytm · BHIM</div>
                  </div>
                  ${
                    settings.upiId
                      ? `<div class="co-copy-row"><span>UPI: <strong>${Foxzen.escapeHtml(settings.upiId)}</strong></span><button type="button" class="co-copy-btn" data-copy="${Foxzen.escapeHtml(settings.upiId)}">Copy</button></div>`
                      : ''
                  }
                  <div class="co-field" style="margin-top:12px;margin-bottom:0">
                    <label for="coPayRef">UTR / UPI Transaction Reference (after paying)</label>
                    <input id="coPayRef" class="co-input" placeholder="e.g. 4219XXXXXXXX (or leave blank to confirm on chat)" value="${Foxzen.escapeHtml(prevRef)}" />
                  </div>
                `
                  : payMethod === 'crypto'
                    ? `
                    <div style="font-size:13px;color:#334155;margin-bottom:10px">
                      Send <strong>${Foxzen.escapeHtml(Foxzen.formatPrice(getUnitPrice(p, qty, 'USD') * qty, 'USD'))}</strong> to any address below and enter your Transaction Hash / Pay ID:
                    </div>
                    ${
                      settings.binancePayId
                        ? `<div class="co-copy-row"><span>Binance Pay ID: <strong>${Foxzen.escapeHtml(settings.binancePayId)}</strong>${settings.binancePayName ? ` <span style="color:#64748b;font-family:var(--font-sans)">(${Foxzen.escapeHtml(settings.binancePayName)})</span>` : ''}</span><button type="button" class="co-copy-btn" data-copy="${Foxzen.escapeHtml(settings.binancePayId)}">Copy</button></div>`
                        : ''
                    }
                    ${
                      settings.usdtTrc20
                        ? `<div class="co-copy-row"><span>USDT (TRC20): <strong style="word-break:break-all">${Foxzen.escapeHtml(settings.usdtTrc20)}</strong></span><button type="button" class="co-copy-btn" data-copy="${Foxzen.escapeHtml(settings.usdtTrc20)}">Copy</button></div>`
                        : ''
                    }
                    ${
                      settings.btcAddress
                        ? `<div class="co-copy-row"><span>BTC: <strong style="word-break:break-all">${Foxzen.escapeHtml(settings.btcAddress)}</strong></span><button type="button" class="co-copy-btn" data-copy="${Foxzen.escapeHtml(settings.btcAddress)}">Copy</button></div>`
                        : ''
                    }
                    ${
                      settings.solAddress
                        ? `<div class="co-copy-row"><span>SOL: <strong style="word-break:break-all">${Foxzen.escapeHtml(settings.solAddress)}</strong></span><button type="button" class="co-copy-btn" data-copy="${Foxzen.escapeHtml(settings.solAddress)}">Copy</button></div>`
                        : ''
                    }
                    ${
                      !settings.binancePayId && !settings.usdtTrc20 && !settings.btcAddress && !settings.solAddress
                        ? `<div style="font-size:13px;color:#64748b">Contact <strong>@${Foxzen.escapeHtml(tgHandle)}</strong> for live Binance Pay / USDT details, or configure wallet addresses in Admin Settings.</div>`
                        : ''
                    }
                    <div class="co-field" style="margin-top:12px;margin-bottom:0">
                      <label for="coPayRef">Transaction Hash / Binance Order ID</label>
                      <input id="coPayRef" class="co-input" placeholder="Paste TxID or Binance Pay ID" value="${Foxzen.escapeHtml(prevRef)}" />
                    </div>
                  `
                    : `
                    <div style="font-size:13.5px;color:#334155;line-height:1.6">
                      Place your order right here and instantly open a pre-filled <strong>WhatsApp</strong> or <strong>Telegram</strong> message with our team to complete payment &amp; get instant delivery.
                    </div>
                    <input type="hidden" id="coPayRef" value="Quick Chat Order" />
                  `
              }
            </div>

            <div id="coError" style="display:none;margin-bottom:14px;padding:11px 14px;border-radius:11px;background:#fef2f2;color:#b91c1c;font-size:13px;font-weight:600"></div>

            ${
              payMethod === 'chat'
                ? `
                <div style="display:grid;grid-template-columns:${waNum ? '1fr 1fr' : '1fr'};gap:10px">
                  ${
                    waNum
                      ? `<button type="submit" data-channel="whatsapp" class="dv-btn-ink" style="height:48px;font-size:14.5px;background:#047857">Order on WhatsApp</button>`
                      : ''
                  }
                  <button type="submit" data-channel="telegram" class="dv-btn-ink" style="height:48px;font-size:14.5px">Order on Telegram</button>
                </div>
              `
                : `
                <button type="submit" id="coSubmitBtn" class="dv-btn-ink" style="width:100%;height:48px;font-size:15px">
                  Place Order · ${Foxzen.escapeHtml(Foxzen.formatPrice(total))}
                </button>
              `
            }
          </form>
        </div>

        <!-- Right Order Summary -->
        <aside class="co-card" style="position:sticky;top:90px">
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#64748b;margin-bottom:14px">Order Summary</div>
          <div style="display:flex;gap:14px;align-items:center;padding-bottom:16px;border-bottom:1px solid #e2e8f0;margin-bottom:16px">
            <div class="mc-card-logo" style="background:${Foxzen.escapeHtml(p.categorySoft)};width:52px;height:52px">
              <img src="${Foxzen.escapeHtml(p.logoSrc || '')}" alt="" />
            </div>
            <div style="min-width:0">
              <div style="font-weight:800;font-size:15px;line-height:1.3">${Foxzen.escapeHtml(p.name)}</div>
              <div style="font-size:12.5px;color:#047857;font-weight:600;margin-top:3px">● Live stock: ${p.stock} available</div>
            </div>
          </div>

          <div class="pd-qty-row">
            <span style="font-weight:600;font-size:14px;color:#334155">Quantity</span>
            <div class="pd-stepper">
              <button type="button" id="coQtyDec">−</button>
              <input type="number" id="coQtyVal" value="${qty}" min="${p.minQty || 1}" max="${maxAllowed}" />
              <button type="button" id="coQtyInc">+</button>
            </div>
          </div>

          <div class="pd-glance-row"><span>Unit price</span><span style="font-family:var(--font-mono)">${Foxzen.escapeHtml(Foxzen.formatPrice(unitPrice))}</span></div>
          <div class="pd-glance-row"><span>Delivery</span><span>${p.delivery === 'auto' ? 'Instant digital' : 'Team activated'}</span></div>
          <div class="pd-glance-row" style="font-size:16px;padding-top:14px">
            <span style="color:#0f172a;font-weight:800">Total payable</span>
            <span style="font-family:var(--font-mono);font-size:20px;font-weight:800;color:#0f172a">${Foxzen.escapeHtml(Foxzen.formatPrice(total))}</span>
          </div>
          ${
            cur === 'USD'
              ? `<div style="font-size:12px;color:#64748b;text-align:right;margin-top:-8px;margin-bottom:10px">≈ ${Foxzen.escapeHtml(Foxzen.formatPrice(totalInr, 'INR'))} INR</div>`
              : `<div style="font-size:12px;color:#64748b;text-align:right;margin-top:-8px;margin-bottom:10px">≈ ${Foxzen.escapeHtml(Foxzen.formatPrice(getUnitPrice(p, qty, 'USD') * qty, 'USD'))} USD</div>`
          }
          <div style="margin-top:12px;padding:12px;border-radius:12px;background:#ecfdf5;color:#047857;font-size:12.5px;line-height:1.5">
            ✓ Your order code is generated immediately so you can track delivery &amp; reveal credentials anytime on <strong>My Orders</strong>.
          </div>
        </aside>
      </div>
    `;

    bindCopyButtons();

    document.getElementById('coProductSelect')?.addEventListener('change', (e) => {
      const found = products.find((x) => String(x.id) === String(e.target.value));
      if (found) {
        selectedProduct = found;
        qty = found.minQty || 1;
        render();
      }
    });

    document.querySelectorAll('.co-pay-tab').forEach((tab) => {
      tab.onclick = () => {
        payMethod = tab.dataset.pay;
        render();
      };
    });

    document.getElementById('coQtyDec')?.addEventListener('click', () => {
      qty = Math.max(p.minQty || 1, qty - 1);
      render();
    });
    document.getElementById('coQtyInc')?.addEventListener('click', () => {
      qty = Math.min(maxAllowed, qty + 1);
      render();
    });
    document.getElementById('coQtyVal')?.addEventListener('change', (e) => {
      qty = Math.max(p.minQty || 1, Math.min(maxAllowed, Number(e.target.value) || 1));
      render();
    });

    let clickedChannel = null;
    document.querySelectorAll('#checkoutForm button[type="submit"]').forEach((b) => {
      b.addEventListener('click', () => {
        clickedChannel = b.dataset.channel || null;
      });
    });

    document.getElementById('checkoutForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('coError');
      if (errBox) errBox.style.display = 'none';

      const payload = {
        productId: p.id,
        qty,
        currency: cur,
        customerName: document.getElementById('coName')?.value?.trim(),
        customerEmail: document.getElementById('coEmail')?.value?.trim(),
        customerContact: document.getElementById('coContact')?.value?.trim(),
        deliveryInput: document.getElementById('coDeliveryInput')?.value?.trim() || '',
        paymentMethod: payMethod === 'chat' ? clickedChannel || 'telegram' : payMethod,
        paymentRef: document.getElementById('coPayRef')?.value?.trim() || ''
      };

      try {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Could not place order');

        const order = json.data;
        saveLocalOrderCode(order.code);

        if (payMethod === 'chat') {
          const msg = encodeURIComponent(
            `Hi ${settings.brandName || 'Foxzen Digital'}! I placed Order #${order.code}\nProduct: ${order.productName}\nQty: ${order.qty}\nTotal: ${Foxzen.formatPrice(order.totalAmount, order.currency)}\nName: ${order.customerName}`
          );
          if (clickedChannel === 'whatsapp' && waNum) {
            window.open(`https://wa.me/${waNum}?text=${msg}`, '_blank');
          } else {
            window.open(`https://t.me/${tgHandle}?text=${msg}`, '_blank');
          }
        }

        window.location.href = `/orders?code=${encodeURIComponent(order.code)}&new=1`;
      } catch (err) {
        if (errBox) {
          errBox.textContent = err.message;
          errBox.style.display = 'block';
        }
      }
    });
  }

  async function init() {
    const data = await Foxzen.loadStorefront('products');
    products = data.products || [];
    settings = data.settings || {};

    const params = new URLSearchParams(window.location.search);
    const idParam = params.get('id');
    const qtyParam = Number(params.get('qty'));
    if (idParam) {
      selectedProduct = products.find((p) => String(p.id) === idParam || p.slug === idParam) || null;
    }
    if (qtyParam > 0) qty = qtyParam;

    render();
    window.addEventListener('foxzen:currency', render);
  }

  init();
})();
