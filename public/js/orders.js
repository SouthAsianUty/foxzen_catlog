(function () {
  let settings = {};

  function getRecentCodes() {
    try {
      return JSON.parse(localStorage.getItem('foxzen_my_orders') || '[]');
    } catch {
      return [];
    }
  }

  function renderRecentChips(activeCode) {
    const el = document.getElementById('recentOrderChips');
    if (!el) return;
    const codes = getRecentCodes();
    if (!codes.length) {
      el.innerHTML = '';
      return;
    }
    el.innerHTML = `<span style="font-size:12px;color:#64748b;align-self:center;margin-right:4px">Recent on this device:</span>` +
      codes
        .map(
          (c) =>
            `<button type="button" class="dv-btn-outline" style="height:30px;padding:0 12px;font-family:var(--font-mono);font-size:12px;${
              c === activeCode ? 'border-color:#0f172a;background:#f1f5f9' : ''
            }" data-code="${Foxzen.escapeHtml(c)}">${Foxzen.escapeHtml(c)}</button>`
        )
        .join('');

    el.querySelectorAll('button[data-code]').forEach((btn) => {
      btn.onclick = () => lookupOrder(btn.dataset.code);
    });
  }

  async function lookupOrder(code, isNew = false) {
    const clean = String(code || '').trim().toUpperCase();
    const area = document.getElementById('orderResultArea');
    const input = document.getElementById('orderCodeInput');
    if (input) input.value = clean;
    renderRecentChips(clean);
    if (!clean || !area) return;

    area.innerHTML = `<div class="fx-skeleton" style="height:260px;border-radius:20px"></div>`;

    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(clean)}`);
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Order not found');
      const o = json.data;
      const tgHandle = (settings.supportTelegram || 'FOXZEN_DIGITAL').replace(/^@/, '');
      const waNum = (settings.whatsappNumber || '918081031163').replace(/[^0-9]/g, '');
      const activationWaText =
        `Hi ${settings.brandName || 'Foxzen Digital'}! I completed payment for Order ${o.code}\n` +
        `Product: ${o.productName} (Qty: ${o.qty})\n` +
        `Amount: ${Foxzen.formatPrice(o.totalAmount, o.currency)}\n` +
        (o.paymentRef ? `Payment Ref/UTR: ${o.paymentRef}\n` : '') +
        (o.deliveryInput ? `Activation Number / Email: ${o.deliveryInput}\n` : 'My Indian Mobile Number / Email for activation: ') +
        `Please activate my plan!`;
      const activationWaUrl = waNum
        ? `https://wa.me/${waNum}?text=${encodeURIComponent(activationWaText)}`
        : `https://t.me/${tgHandle}?text=${encodeURIComponent(activationWaText)}`;
      const helpUrl = waNum
        ? `https://wa.me/${waNum}?text=${encodeURIComponent(`Hi! I need help with Order ${o.code}`)}`
        : `https://t.me/${tgHandle}?text=${encodeURIComponent(`Hi! I need help with Order ${o.code}`)}`;

      const step1 = true;
      const step2 = ['paid', 'delivered'].includes(o.status);
      const step3 = o.status === 'delivered';

      area.innerHTML = `
        ${
          isNew
            ? `<div style="margin-bottom:16px;padding:14px 18px;border-radius:14px;background:#ecfdf5;border:1px solid #a7f3d0;color:#047857;font-size:14px;font-weight:600">✓ Order <strong>${Foxzen.escapeHtml(o.code)}</strong> placed! Save this code to track your delivery anytime.</div>`
            : ''
        }
        <div class="co-card">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding-bottom:18px;border-bottom:1px solid #e2e8f0;margin-bottom:20px">
            <div>
              <div style="font-size:12px;color:#64748b">Order Reference</div>
              <div style="font-family:var(--font-mono);font-size:22px;font-weight:800">${Foxzen.escapeHtml(o.code)}</div>
            </div>
            <span class="fx-status-pill fx-status-${Foxzen.escapeHtml(o.status)}">● ${Foxzen.escapeHtml(o.status)}</span>
          </div>

          ${
            o.status !== 'cancelled'
              ? `
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:22px">
                <div style="padding:12px;border-radius:12px;background:${step1 ? '#ecfdf5' : '#f8fafc'};border:1px solid ${step1 ? '#a7f3d0' : '#e2e8f0'}">
                  <div style="font-size:12px;font-weight:700;color:${step1 ? '#047857' : '#94a3b8'}">1. Order Placed</div>
                </div>
                <div style="padding:12px;border-radius:12px;background:${step2 ? '#ecfdf5' : '#f8fafc'};border:1px solid ${step2 ? '#a7f3d0' : '#e2e8f0'}">
                  <div style="font-size:12px;font-weight:700;color:${step2 ? '#047857' : '#94a3b8'}">2. Payment Confirmed</div>
                </div>
                <div style="padding:12px;border-radius:12px;background:${step3 ? '#ecfdf5' : '#f8fafc'};border:1px solid ${step3 ? '#a7f3d0' : '#e2e8f0'}">
                  <div style="font-size:12px;font-weight:700;color:${step3 ? '#047857' : '#94a3b8'}">3. Delivered</div>
                </div>
              </div>
            `
              : ''
          }

          ${
            !o.deliveredCredentials && o.status !== 'cancelled'
              ? `
              <div style="margin-bottom:18px;padding:16px 18px;border-radius:14px;background:#ecfdf5;border:1.5px solid #6ee7b7">
                <div style="font-size:14px;font-weight:800;color:#065f46;margin-bottom:4px">📱 Share Mobile Number / Email on WhatsApp for Fast Activation</div>
                <div style="font-size:13px;color:#047857;line-height:1.5;margin-bottom:12px">
                  After payment, click below to send your Order Code (<strong>${Foxzen.escapeHtml(o.code)}</strong>) and Indian Mobile Number / Email directly to our WhatsApp (<strong>+${Foxzen.escapeHtml(waNum)}</strong>) for quick activation!
                </div>
                <a href="${Foxzen.escapeHtml(activationWaUrl)}" target="_blank" rel="noopener" class="dv-btn-ink" style="background:#047857;height:42px;padding:0 20px">
                  Share Number on WhatsApp (+${Foxzen.escapeHtml(waNum)})
                </a>
              </div>
            `
              : ''
          }

          ${
            o.deliveredCredentials
              ? `
              <div style="margin-bottom:22px;padding:18px;border-radius:14px;background:#0f172a;color:#ffffff">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
                  <span style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#34d399">Delivered Credentials / Access</span>
                  <button type="button" id="copyCredsBtn" style="border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.1);color:#fff;padding:5px 12px;border-radius:8px;font-size:12px;font-weight:600;cursor:pointer">Copy</button>
                </div>
                <pre id="credsText" style="margin:0;white-space:pre-wrap;word-break:break-word;font-family:var(--font-mono);font-size:13px;line-height:1.6;color:#f8fafc">${Foxzen.escapeHtml(o.deliveredCredentials)}</pre>
              </div>
            `
              : `
              <div style="margin-bottom:22px;padding:14px 16px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;font-size:13.5px;color:#475569">
                Your order is currently <strong>${Foxzen.escapeHtml(o.status)}</strong>. Once verified and fulfilled, your account credentials or activation confirmation will appear right here.
              </div>
            `
          }

          <div class="pd-glance-row"><span>Product</span><span>${Foxzen.escapeHtml(o.productName)}</span></div>
          <div class="pd-glance-row"><span>Quantity</span><span>${o.qty}</span></div>
          <div class="pd-glance-row"><span>Total Paid</span><span style="font-family:var(--font-mono)">${Foxzen.escapeHtml(Foxzen.formatPrice(o.totalAmount, o.currency))}</span></div>
          <div class="pd-glance-row"><span>Payment Method</span><span style="text-transform:uppercase">${Foxzen.escapeHtml(o.paymentMethod)}</span></div>
          ${o.paymentRef ? `<div class="pd-glance-row"><span>Payment Ref</span><span style="font-family:var(--font-mono)">${Foxzen.escapeHtml(o.paymentRef)}</span></div>` : ''}
          <div class="pd-glance-row"><span>Customer</span><span>${Foxzen.escapeHtml(o.customerName)} (${Foxzen.escapeHtml(o.customerContact)})</span></div>
          <div class="pd-glance-row"><span>Created</span><span>${new Date(o.createdAt).toLocaleString()}</span></div>

          <div style="margin-top:18px;display:flex;gap:10px;flex-wrap:wrap">
            <a href="${Foxzen.escapeHtml(helpUrl)}" target="_blank" rel="noopener" class="dv-btn-ink">Need help? Message on WhatsApp</a>
            <a href="/#products" class="dv-btn-outline">Continue Shopping</a>
          </div>
        </div>
      `;

      document.getElementById('copyCredsBtn')?.addEventListener('click', () => {
        navigator.clipboard?.writeText(o.deliveredCredentials || '');
        const b = document.getElementById('copyCredsBtn');
        if (b) {
          b.textContent = 'Copied!';
          setTimeout(() => (b.textContent = 'Copy'), 1500);
        }
      });
    } catch (err) {
      area.innerHTML = `<div class="co-card" style="text-align:center;color:#b91c1c">${Foxzen.escapeHtml(err.message)}</div>`;
    }
  }

  async function init() {
    const data = await Foxzen.loadStorefront('orders');
    settings = data.settings || {};

    document.getElementById('orderLookupForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      lookupOrder(document.getElementById('orderCodeInput')?.value);
    });

    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const isNew = params.get('new') === '1';
    if (code) {
      lookupOrder(code, isNew);
    } else {
      const recent = getRecentCodes();
      renderRecentChips('');
      if (recent.length) lookupOrder(recent[0]);
    }
  }

  init();
})();
