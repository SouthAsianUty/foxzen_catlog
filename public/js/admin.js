(function () {
  let adminProducts = [];
  let adminSettings = {};
  let adminOrders = [];
  let orderSummary = {};
  const dirtyMap = new Map(); // productId -> { customPriceInr, customPriceUsd, hidden }
  let isDraggingRow = false;

  async function saveNewOrder(newIdList, successMsg = 'Product order saved!') {
    try {
      const res = await fetch('/api/admin/product-order', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order: newIdList })
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Could not save order');
      adminProducts = json.data.products || adminProducts;
      renderProductsTable();
      showToast(successMsg);
    } catch (err) {
      showToast(err.message, true);
    }
  }

  function moveProductInMaster(sourceId, targetId, position = 'before') {
    const ids = adminProducts.map((p) => String(p.id));
    const fromIdx = ids.indexOf(String(sourceId));
    const toIdx = ids.indexOf(String(targetId));
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;
    ids.splice(fromIdx, 1);
    const updatedTargetIdx = ids.indexOf(String(targetId));
    const insertIdx = position === 'after' ? updatedTargetIdx + 1 : updatedTargetIdx;
    ids.splice(insertIdx, 0, String(sourceId));
    saveNewOrder(ids);
  }

  function moveProductToTop(sourceId) {
    const ids = adminProducts.map((p) => String(p.id));
    const fromIdx = ids.indexOf(String(sourceId));
    if (fromIdx <= 0) return;
    ids.splice(fromIdx, 1);
    ids.unshift(String(sourceId));
    saveNewOrder(ids, 'Moved to #1 Top!');
  }

  function showToast(msg, isErr = false) {
    const t = document.getElementById('admToast');
    if (!t) return;
    t.textContent = msg;
    t.style.background = isErr ? '#b91c1c' : '#0f172a';
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove('show'), 2800);
  }

  function renderBrandLogo() {
    const html = `
      ${Foxzen.getLogoSvg(32)}
      <span class="fx-brand-wordmark">
        <span class="fx-brand-main">FOXZEN</span>
        <span class="fx-brand-sub">DIGITAL</span>
      </span>
    `;
    const l = document.getElementById('admLoginBrand');
    const h = document.getElementById('admHeaderBrand');
    if (l) l.innerHTML = html;
    if (h) h.innerHTML = html;
  }

  function updateStickyBar() {
    const bar = document.getElementById('admStickySave');
    const lbl = document.getElementById('admDirtyCount');
    if (!bar || !lbl) return;
    const n = dirtyMap.size;
    lbl.textContent = `${n} unsaved change${n === 1 ? '' : 's'}`;
    bar.classList.toggle('show', n > 0);
  }

  function calcLivePreview(p, inrStr, usdStr) {
    const rate = Math.max(1, Number(adminSettings.usdToInrRate) || 88);
    const hasInr = inrStr !== '' && inrStr !== null && Number.isFinite(Number(inrStr));
    const hasUsd = usdStr !== '' && usdStr !== null && Number.isFinite(Number(usdStr));

    let finalInr = p.autoInr;
    let finalUsd = p.autoUsd;

    if (hasInr && hasUsd) {
      finalInr = Number(inrStr);
      finalUsd = Number(usdStr);
    } else if (hasInr) {
      finalInr = Number(inrStr);
      finalUsd = Math.round((finalInr / rate) * 100) / 100;
    } else if (hasUsd) {
      finalUsd = Number(usdStr);
      finalInr = adminSettings.roundInrPrices !== false ? Math.ceil(finalUsd * rate) : Math.round(finalUsd * rate * 100) / 100;
    }

    const profitInr = Math.round((finalInr - p.costInr) * 100) / 100;
    const marginPct = p.baseUsd > 0 ? Math.round(((finalUsd - p.baseUsd) / p.baseUsd) * 100) : 0;
    return { finalInr, finalUsd, profitInr, marginPct };
  }

  function renderProductKpis() {
    const el = document.getElementById('admProdKpis');
    if (!el) return;
    const total = adminProducts.length;
    const ownCount = adminProducts.filter((p) => p.isCustom).length;
    const inStock = adminProducts.filter((p) => p.inStock).length;
    const customCount = adminProducts.filter((p) => p.hasCustomPrice).length;
    const hiddenCount = adminProducts.filter((p) => p.hidden).length;

    el.innerHTML = `
      <div class="adm-kpi"><div class="adm-kpi-label">Total Products (${ownCount} Yours)</div><div class="adm-kpi-val">${total}</div></div>
      <div class="adm-kpi"><div class="adm-kpi-label">Live In Stock</div><div class="adm-kpi-val" style="color:#047857">${inStock}</div></div>
      <div class="adm-kpi"><div class="adm-kpi-label">Custom Priced by You</div><div class="adm-kpi-val" style="color:#2563eb">${customCount}</div></div>
      <div class="adm-kpi"><div class="adm-kpi-label">Hidden from Store</div><div class="adm-kpi-val" style="color:#64748b">${hiddenCount}</div></div>
    `;
  }

  function renderProductsTable() {
    const tbody = document.getElementById('admProdTbody');
    if (!tbody) return;

    const q = (document.getElementById('admProdSearch')?.value || '').trim().toLowerCase();
    const cat = document.getElementById('admCatFilter')?.value || 'all';
    const st = document.getElementById('admStockFilter')?.value || 'all';
    const pf = document.getElementById('admPriceFilter')?.value || 'all';

    const filtered = adminProducts.filter((p) => {
      if (cat !== 'all' && p.category !== cat) return false;
      if (st === 'in' && !p.inStock) return false;
      if (st === 'out' && p.inStock) return false;
      if (pf === 'own' && !p.isCustom) return false;
      if (pf === 'custom' && !p.hasCustomPrice) return false;
      if (pf === 'auto' && p.hasCustomPrice) return false;
      if (q) {
        const hay = `${p.name} ${p.originalName} ${p.categoryLabel} ${p.id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="10" style="text-align:center;padding:34px;color:#64748b">No matching products found.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((p, idx) => {
        const dirty = dirtyMap.get(String(p.id));
        const inrVal = dirty !== undefined ? dirty.customPriceInr : p.customPriceInr ?? '';
        const usdVal = dirty !== undefined ? dirty.customPriceUsd : p.customPriceUsd ?? '';
        const hiddenVal = dirty !== undefined ? dirty.hidden : p.hidden;
        const stockVal = dirty !== undefined && dirty.stock !== undefined ? dirty.stock : p.stock;
        const preview = calcLivePreview(p, inrVal, usdVal);
        const isPos = preview.profitInr >= 0;

        const stockHtml = p.isCustom
          ? `<input type="number" step="1" min="0" class="adm-price-input js-stock" style="width:74px" value="${stockVal}" title="Edit stock" />`
          : !p.inStock
            ? `<span class="mc-stock-badge mc-stock-out"><span class="mc-stock-dot"></span>Sold out</span>`
            : p.lowStock
              ? `<span class="mc-stock-badge mc-stock-low"><span class="mc-stock-dot"></span>${p.stock} left</span>`
              : `<span class="mc-stock-badge mc-stock-in"><span class="mc-stock-dot"></span>${p.stock} in stock</span>`;

        const ownPill = p.isCustom
          ? `<span style="display:inline-block;margin-left:6px;padding:1px 7px;border-radius:99px;background:#f5f3ff;color:#7c3aed;font-size:10px;font-weight:800;vertical-align:middle">MY PRODUCT</span>`
          : '';

        return `
          <tr data-pid="${p.id}" data-fidx="${idx}" draggable="true" class="${dirty ? 'dirty' : ''} ${hiddenVal ? 'row-hidden' : ''}">
            <td>
              <div class="adm-order-cell">
                <span class="adm-drag-handle" title="Drag to reorder">⋮⋮</span>
                <span class="adm-pos-num">#${p.sortPosition || idx + 1}</span>
                <div class="adm-move-btns">
                  <button type="button" class="adm-move-btn js-move-top" title="Move to #1 Top" ${idx === 0 && (p.sortPosition || 1) === 1 ? 'disabled' : ''}>⤒</button>
                  <button type="button" class="adm-move-btn js-move-up" title="Move Up" ${idx === 0 ? 'disabled' : ''}>↑</button>
                  <button type="button" class="adm-move-btn js-move-down" title="Move Down" ${idx === filtered.length - 1 ? 'disabled' : ''}>↓</button>
                </div>
              </div>
            </td>
            <td>
              <div class="adm-prod-cell">
                <img src="${Foxzen.escapeHtml(p.logoSrc || '')}" alt="" loading="lazy" />
                <div style="min-width:0">
                  <div style="font-weight:700;color:#0f172a;line-height:1.3">${p.featured ? '★ ' : ''}${Foxzen.escapeHtml(p.name)}${ownPill}</div>
                  <div style="font-size:11.5px;color:#64748b">${Foxzen.escapeHtml(p.categoryShortLabel)} · ${p.isCustom ? 'Custom' : `ID #${p.id}`} · ${Number(p.soldCount || 0).toLocaleString()} sold</div>
                </div>
              </div>
            </td>
            <td>${stockHtml}</td>
            <td style="font-family:var(--font-mono);font-size:12.5px;color:#475569">
              ${p.isCustom ? `<div style="color:#7c3aed;font-weight:700">Own</div>` : `<div>$${Number(p.baseUsd).toFixed(2)}</div><div style="font-size:11px;color:#94a3b8">≈ ₹${Math.round(p.costInr)}</div>`}
            </td>
            <td style="font-family:var(--font-mono);font-size:12.5px;color:#64748b">
              <div>₹${Math.round(p.autoInr)}</div>
              <div style="font-size:11px">$${Number(p.autoUsd).toFixed(2)}</div>
            </td>
            <td>
              <input type="number" step="1" min="0" class="adm-price-input js-inr ${inrVal !== '' && inrVal !== null ? 'has-custom' : ''}"
                placeholder="₹${Math.round(p.autoInr)}" value="${inrVal === null ? '' : Foxzen.escapeHtml(inrVal)}" />
            </td>
            <td>
              <input type="number" step="0.01" min="0" class="adm-price-input js-usd ${usdVal !== '' && usdVal !== null ? 'has-custom' : ''}"
                placeholder="$${Number(p.autoUsd).toFixed(2)}" value="${usdVal === null ? '' : Foxzen.escapeHtml(usdVal)}" />
            </td>
            <td class="js-margin-cell">
              ${
                p.isCustom
                  ? `<span class="adm-margin-pill adm-margin-pos">100% Own</span>`
                  : `<span class="adm-margin-pill ${isPos ? 'adm-margin-pos' : 'adm-margin-neg'}">${isPos ? '+' : ''}₹${Math.round(preview.profitInr)} (${isPos ? '+' : ''}${preview.marginPct}%)</span>`
              }
            </td>
            <td>
              <input type="checkbox" class="js-visible" ${hiddenVal ? '' : 'checked'} title="Show on storefront" style="width:17px;height:17px;cursor:pointer" />
            </td>
            <td>
              <div style="display:flex;gap:6px">
                <button type="button" class="adm-btn-sm ${dirty ? 'primary' : ''} js-row-save">Save</button>
                <button type="button" class="adm-btn-sm js-row-edit">${p.isCustom ? 'Edit' : 'Details'}</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    // Wire up row listeners + Drag & Drop reordering
    let draggedPid = null;

    tbody.querySelectorAll('tr[data-pid]').forEach((tr) => {
      const pid = tr.dataset.pid;
      const fidx = Number(tr.dataset.fidx);
      const prod = adminProducts.find((x) => String(x.id) === pid);
      if (!prod) return;

      // Move Top / Up / Down quick buttons
      tr.querySelector('.js-move-top')?.addEventListener('click', () => moveProductToTop(pid));
      tr.querySelector('.js-move-up')?.addEventListener('click', () => {
        if (fidx > 0) {
          const prevProd = filtered[fidx - 1];
          if (prevProd) moveProductInMaster(pid, prevProd.id, 'before');
        }
      });
      tr.querySelector('.js-move-down')?.addEventListener('click', () => {
        if (fidx < filtered.length - 1) {
          const nextProd = filtered[fidx + 1];
          if (nextProd) moveProductInMaster(pid, nextProd.id, 'after');
        }
      });

      // Drag and drop events
      tr.addEventListener('dragstart', (e) => {
        if (['INPUT', 'BUTTON', 'SELECT', 'TEXTAREA'].includes(e.target?.tagName)) {
          e.preventDefault();
          return;
        }
        draggedPid = pid;
        isDraggingRow = true;
        tr.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', pid);
      });

      tr.addEventListener('dragend', () => {
        isDraggingRow = false;
        draggedPid = null;
        tbody.querySelectorAll('tr').forEach((r) => {
          r.classList.remove('dragging', 'drag-over-top', 'drag-over-bottom');
        });
      });

      tr.addEventListener('dragover', (e) => {
        if (!draggedPid || draggedPid === pid) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        const rect = tr.getBoundingClientRect();
        const isAfter = e.clientY > rect.top + rect.height / 2;
        tr.classList.toggle('drag-over-bottom', isAfter);
        tr.classList.toggle('drag-over-top', !isAfter);
      });

      tr.addEventListener('dragleave', () => {
        tr.classList.remove('drag-over-top', 'drag-over-bottom');
      });

      tr.addEventListener('drop', (e) => {
        e.preventDefault();
        const srcId = draggedPid || e.dataTransfer.getData('text/plain');
        const isAfter = tr.classList.contains('drag-over-bottom');
        tr.classList.remove('drag-over-top', 'drag-over-bottom');
        if (srcId && srcId !== pid) {
          moveProductInMaster(srcId, pid, isAfter ? 'after' : 'before');
        }
      });

      const inrEl = tr.querySelector('.js-inr');
      const usdEl = tr.querySelector('.js-usd');
      const stockEl = tr.querySelector('.js-stock');
      const visEl = tr.querySelector('.js-visible');
      const marginCell = tr.querySelector('.js-margin-cell');
      const saveBtn = tr.querySelector('.js-row-save');
      const editBtn = tr.querySelector('.js-row-edit');

      function markDirty() {
        const inrVal = inrEl.value.trim();
        const usdVal = usdEl.value.trim();
        const hiddenVal = !visEl.checked;
        const entry = {
          productId: prod.id,
          customPriceInr: inrVal === '' ? null : Number(inrVal),
          customPriceUsd: usdVal === '' ? null : Number(usdVal),
          hidden: hiddenVal
        };
        if (stockEl) {
          entry.stock = Math.max(0, Math.floor(Number(stockEl.value) || 0));
        }
        dirtyMap.set(pid, entry);
        tr.classList.add('dirty');
        tr.classList.toggle('row-hidden', hiddenVal);
        inrEl.classList.toggle('has-custom', inrVal !== '');
        usdEl.classList.toggle('has-custom', usdVal !== '');
        saveBtn.classList.add('primary');

        if (!prod.isCustom) {
          const pv = calcLivePreview(prod, inrVal, usdVal);
          const isPos = pv.profitInr >= 0;
          marginCell.innerHTML = `<span class="adm-margin-pill ${isPos ? 'adm-margin-pos' : 'adm-margin-neg'}">${isPos ? '+' : ''}₹${Math.round(pv.profitInr)} (${isPos ? '+' : ''}${pv.marginPct}%)</span>`;
        }
        updateStickyBar();
      }

      inrEl.addEventListener('input', markDirty);
      usdEl.addEventListener('input', markDirty);
      if (stockEl) stockEl.addEventListener('input', markDirty);
      visEl.addEventListener('change', markDirty);

      saveBtn.onclick = async () => {
        const entry = dirtyMap.get(pid) || {
          customPriceInr: inrEl.value.trim() === '' ? null : Number(inrEl.value.trim()),
          customPriceUsd: usdEl.value.trim() === '' ? null : Number(usdEl.value.trim()),
          hidden: !visEl.checked,
          ...(stockEl ? { stock: Math.max(0, Math.floor(Number(stockEl.value) || 0)) } : {})
        };
        saveBtn.disabled = true;
        try {
          const res = await fetch(`/api/admin/products/${encodeURIComponent(pid)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(entry)
          });
          const json = await res.json();
          if (!json.success) throw new Error(json.error || 'Save failed');
          dirtyMap.delete(pid);
          updateStickyBar();
          await loadCatalog();
          showToast(`Saved ${prod.name}`);
        } catch (err) {
          showToast(err.message, true);
        } finally {
          saveBtn.disabled = false;
        }
      };

      editBtn.onclick = () => (prod.isCustom ? openCustomProductModal(prod) : openProductModal(prod));
    });
  }

  let pendingLogoDataUrl = '';

  function openCustomProductModal(prod = null) {
    pendingLogoDataUrl = '';
    const isEdit = Boolean(prod);
    document.getElementById('cpId').value = isEdit ? prod.id : '';
    document.getElementById('admCustomModalTitle').textContent = isEdit
      ? `Edit My Product: ${prod.name}`
      : 'Add My Own Product';
    document.getElementById('cpName').value = isEdit ? prod.name : '';
    document.getElementById('cpPriceInr').value = isEdit ? prod.priceInr : '';
    document.getElementById('cpPriceUsd').value = isEdit ? prod.priceUsd : '';
    document.getElementById('cpStock').value = isEdit ? prod.stock : 10;
    document.getElementById('cpCategory').value = isEdit ? prod.category : 'ai';
    document.getElementById('cpDelivery').value = isEdit ? prod.delivery : 'auto';
    document.getElementById('cpWarranty').value = isEdit ? prod.warrantyLabel || '' : '';
    document.getElementById('cpLogoFile').value = '';
    document.getElementById('cpLogoUrl').value =
      isEdit && prod.logoSrc && !prod.logoSrc.startsWith('/api/custom-logo/') ? prod.logoSrc : '';
    const prevWrap = document.getElementById('cpLogoPreviewWrap');
    const prevImg = document.getElementById('cpLogoPreview');
    if (isEdit && prod.logoSrc) {
      prevImg.src = prod.logoSrc;
      prevWrap.style.display = 'flex';
    } else {
      prevWrap.style.display = 'none';
    }
    document.getElementById('cpShortDesc').value = isEdit ? prod.shortDescription || '' : '';
    document.getElementById('cpOverview').value = isEdit ? prod.overview || '' : '';
    document.getElementById('cpFeatures').value =
      isEdit && Array.isArray(prod.features) ? prod.features.join('\n') : '';
    document.getElementById('cpSetup').value = isEdit ? prod.setupGuide || '' : '';
    document.getElementById('cpTerms').value = isEdit ? prod.terms || '' : '';
    document.getElementById('cpNotes').value = isEdit ? prod.customNotes || '' : '';
    document.getElementById('cpFeatured').checked = isEdit ? Boolean(prod.featured) : true;
    document.getElementById('cpVisible').checked = isEdit ? !prod.hidden : true;
    document.getElementById('cpError').style.display = 'none';
    document.getElementById('cpDeleteBtn').style.display = isEdit ? 'inline-flex' : 'none';
    document.getElementById('cpSubmitBtn').textContent = isEdit ? 'Update Product' : 'Create Product';
    document.getElementById('admCustomModal').classList.add('open');
  }

  function openProductModal(prod) {
    document.getElementById('editProdId').value = prod.id;
    document.getElementById('admModalProdTitle').textContent = `Edit Details: ${prod.originalName}`;
    document.getElementById('editProdName').value = prod.customName || prod.name || '';
    document.getElementById('editProdCat').value = prod.customCategory || '';
    document.getElementById('editProdDelivery').value = prod.customDelivery || '';
    document.getElementById('editProdWarranty').value = prod.customWarrantyLabel || prod.warrantyLabel || '';
    document.getElementById('editProdDesc').value = prod.customShortDescription || prod.shortDescription || '';
    document.getElementById('editProdOverview').value = prod.customOverview || prod.overview || '';
    document.getElementById('editProdFeatures').value = Array.isArray(prod.features) ? prod.features.join('\n') : '';
    document.getElementById('editProdSetup').value = prod.customSetupGuide || prod.setupGuide || '';
    document.getElementById('editProdTerms').value = prod.customTerms || prod.terms || '';
    document.getElementById('editProdNotes').value = prod.customNotes || '';
    document.getElementById('editProdFeatured').checked = Boolean(prod.featured);
    document.getElementById('admProdModal').classList.add('open');
  }

  function renderOrders() {
    const kpis = document.getElementById('admOrderKpis');
    if (kpis) {
      kpis.innerHTML = `
        <div class="adm-kpi"><div class="adm-kpi-label">Total Orders</div><div class="adm-kpi-val">${orderSummary.total || 0}</div></div>
        <div class="adm-kpi"><div class="adm-kpi-label">Pending Verification</div><div class="adm-kpi-val" style="color:#b45309">${orderSummary.pending || 0}</div></div>
        <div class="adm-kpi"><div class="adm-kpi-label">Delivered</div><div class="adm-kpi-val" style="color:#047857">${orderSummary.delivered || 0}</div></div>
        <div class="adm-kpi"><div class="adm-kpi-label">Revenue</div><div class="adm-kpi-val">₹${Math.round(orderSummary.revenueInr || 0).toLocaleString('en-IN')}${orderSummary.revenueUsd ? ` / $${orderSummary.revenueUsd}` : ''}</div></div>
      `;
    }

    const badge = document.getElementById('admPendingBadge');
    if (badge) {
      badge.textContent = orderSummary.pending ? `(${orderSummary.pending})` : '';
    }

    const tbody = document.getElementById('admOrdersTbody');
    if (!tbody) return;
    const q = (document.getElementById('admOrderSearch')?.value || '').trim().toLowerCase();
    const st = document.getElementById('admOrderStatusFilter')?.value || 'all';

    const list = adminOrders.filter((o) => {
      if (st !== 'all' && o.status !== st) return false;
      if (q) {
        const hay = `${o.code} ${o.productName} ${o.customerName} ${o.customerContact} ${o.paymentRef}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:34px;color:#64748b">No orders yet. Orders placed via Checkout will appear here.</td></tr>`;
      return;
    }

    tbody.innerHTML = list
      .map(
        (o) => `
        <tr>
          <td style="font-family:var(--font-mono);font-weight:700">${Foxzen.escapeHtml(o.code)}</td>
          <td>
            <div style="font-weight:700">${Foxzen.escapeHtml(o.productName)}</div>
            <div style="font-size:11.5px;color:#64748b">Qty: ${o.qty}</div>
          </td>
          <td>
            <div style="font-weight:600">${Foxzen.escapeHtml(o.customerName)}</div>
            <div style="font-size:11.5px;color:#64748b">${Foxzen.escapeHtml(o.customerContact)}</div>
          </td>
          <td style="font-family:var(--font-mono);font-weight:700">${Foxzen.escapeHtml(Foxzen.formatPrice(o.totalAmount, o.currency))}</td>
          <td>
            <div style="text-transform:uppercase;font-size:12px;font-weight:700">${Foxzen.escapeHtml(o.paymentMethod)}</div>
            <div style="font-size:11px;color:#64748b;font-family:var(--font-mono)">${Foxzen.escapeHtml(o.paymentRef || '—')}</div>
          </td>
          <td><span class="fx-status-pill fx-status-${Foxzen.escapeHtml(o.status)}">${Foxzen.escapeHtml(o.status)}</span></td>
          <td style="font-size:12px;color:#64748b">${new Date(o.createdAt).toLocaleString()}</td>
          <td><button type="button" class="adm-btn-sm primary js-manage-order" data-code="${Foxzen.escapeHtml(o.code)}">Manage</button></td>
        </tr>
      `
      )
      .join('');

    tbody.querySelectorAll('.js-manage-order').forEach((btn) => {
      btn.onclick = () => {
        const order = adminOrders.find((x) => x.code === btn.dataset.code);
        if (order) openOrderModal(order);
      };
    });
  }

  function openOrderModal(o) {
    document.getElementById('editOrderCode').value = o.code;
    document.getElementById('admOrderModalTitle').textContent = `Order ${o.code}`;
    document.getElementById('admOrderMetaBox').innerHTML = `
      <div><strong>Product:</strong> ${Foxzen.escapeHtml(o.productName)} × ${o.qty}</div>
      <div><strong>Total:</strong> ${Foxzen.escapeHtml(Foxzen.formatPrice(o.totalAmount, o.currency))} (Payment: ${Foxzen.escapeHtml(o.paymentMethod.toUpperCase())}, Ref: ${Foxzen.escapeHtml(o.paymentRef || 'None')})</div>
      <div><strong>Customer:</strong> ${Foxzen.escapeHtml(o.customerName)} · ${Foxzen.escapeHtml(o.customerContact)} ${o.customerEmail ? `· ${Foxzen.escapeHtml(o.customerEmail)}` : ''}</div>
      ${o.deliveryInput ? `<div style="margin-top:6px;color:#0369a1"><strong>Customer Activation Input:</strong> ${Foxzen.escapeHtml(o.deliveryInput)}</div>` : ''}
    `;
    document.getElementById('editOrderStatus').value = o.status;
    document.getElementById('editOrderCreds').value = o.deliveredCredentials || '';
    document.getElementById('editOrderNotes').value = o.adminNotes || '';
    document.getElementById('admOrderModal').classList.add('open');
  }

  function populateSettingsForms() {
    const s = adminSettings;
    document.getElementById('gpRate').value = s.usdToInrRate ?? 88;
    document.getElementById('gpMarkup').value = s.globalMarkupPercent ?? 25;
    document.getElementById('gpCurrency').value = s.defaultCurrency || 'INR';
    document.getElementById('gpRoundInr').checked = s.roundInrPrices !== false;

    document.getElementById('setBrandName').value = s.brandName || 'Foxzen Digital';
    document.getElementById('setTagline').value = s.brandTagline || '';
    document.getElementById('setHeroSub').value = s.heroSubtitle || '';
    document.getElementById('setTgSupport').value = s.supportTelegram || '';
    document.getElementById('setTgGroup').value = s.telegramChannel || '';
    document.getElementById('setWaNum').value = s.whatsappNumber || '';
    document.getElementById('setWaCommunity').value = s.whatsappCommunityUrl || '';
    document.getElementById('setShowTicker').checked = s.showLiveTicker !== false;

    document.getElementById('setUpiId').value = s.upiId || '';
    document.getElementById('setUpiName').value = s.upiName || '';
    document.getElementById('setUpiQrImage').value = s.upiQrImage || '';
    document.getElementById('setBinanceId').value = s.binancePayId || '';
    document.getElementById('setBinanceName').value = s.binancePayName || '';
    document.getElementById('setUsdt').value = s.usdtTrc20 || '';
    document.getElementById('setBtc').value = s.btcAddress || '';
    document.getElementById('setSol').value = s.solAddress || '';

    document.getElementById('setSyncMode').value = s.syncMode || 'auto';
    document.getElementById('setSupplierKey').value = s.supplierApiKey || '';
    document.getElementById('setSyncInterval').value = s.syncIntervalSeconds ?? 60;
    document.getElementById('setAdminUser').value = s.adminUsername || 'admin';
    document.getElementById('setNewPass').value = '';
  }

  async function loadCatalog() {
    const res = await fetch('/api/admin/catalog', { cache: 'no-store' });
    if (res.status === 401) return showLogin();
    const json = await res.json();
    if (!json.success) return;
    adminProducts = json.data.products || [];
    adminSettings = json.data.settings || {};
    const meta = document.getElementById('admSyncMeta');
    if (meta && json.data.syncedAt) {
      const t = new Date(json.data.syncedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
      meta.innerHTML = `<span style="color:#047857;font-weight:700">● Auto-sync live</span> · ${t}`;
    }
    populateSettingsForms();
    renderProductKpis();
    renderProductsTable();
  }

  async function loadOrders() {
    const res = await fetch('/api/admin/orders');
    if (res.status === 401) return showLogin();
    const json = await res.json();
    if (!json.success) return;
    adminOrders = json.data.orders || [];
    orderSummary = json.data.summary || {};
    renderOrders();
  }

  function showLogin() {
    document.getElementById('admLoginView').style.display = 'flex';
    document.getElementById('admAppView').style.display = 'none';
  }

  let adminAutoTimer = null;

  function startAdminAutoRefresh() {
    if (adminAutoTimer) clearInterval(adminAutoTimer);
    adminAutoTimer = setInterval(async () => {
      if (document.hidden) return;
      // Never interrupt if admin has unsaved price edits, is dragging, typing, or has a modal open
      if (dirtyMap.size > 0 || isDraggingRow) return;
      const modalOpen =
        document.getElementById('admProdModal')?.classList.contains('open') ||
        document.getElementById('admCustomModal')?.classList.contains('open') ||
        document.getElementById('admOrderModal')?.classList.contains('open');
      if (modalOpen) return;
      const activeTab = document.querySelector('.adm-tab-btn.active')?.dataset.tab;
      if (activeTab === 'settings') return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      try {
        await loadCatalog();
        if (activeTab === 'orders') await loadOrders();
      } catch {}
    }, 30000);
  }

  async function showApp() {
    document.getElementById('admLoginView').style.display = 'none';
    document.getElementById('admAppView').style.display = 'block';
    await Promise.all([loadCatalog(), loadOrders()]);
    startAdminAutoRefresh();
  }

  function bindEvents() {
    // Login form
    document.getElementById('admLoginForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = document.getElementById('admLoginErr');
      err.style.display = 'none';
      const username = document.getElementById('admUser').value.trim();
      const password = document.getElementById('admPass').value;
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const json = await res.json();
      if (!json.success) {
        err.textContent = json.error || 'Login failed';
        err.style.display = 'block';
        return;
      }
      showApp();
    });

    document.getElementById('admLogoutBtn')?.addEventListener('click', async () => {
      await fetch('/api/admin/logout', { method: 'POST' });
      showLogin();
    });

    // Tabs
    document.querySelectorAll('.adm-tab-btn').forEach((btn) => {
      btn.onclick = () => {
        document.querySelectorAll('.adm-tab-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const tab = btn.dataset.tab;
        ['products', 'orders', 'settings'].forEach((t) => {
          document.getElementById(`tab-${t}`).style.display = t === tab ? 'block' : 'none';
        });
        if (tab === 'orders') loadOrders();
      };
    });

    // Sync Now
    document.getElementById('admSyncBtn')?.addEventListener('click', async () => {
      const btn = document.getElementById('admSyncBtn');
      btn.disabled = true;
      btn.textContent = 'Syncing...';
      try {
        const res = await fetch('/api/admin/sync', { method: 'POST' });
        const json = await res.json();
        if (!json.success) throw new Error('Sync failed');
        await loadCatalog();
        showToast('Live stock synced successfully!');
      } catch (e) {
        showToast(e.message, true);
      } finally {
        btn.disabled = false;
        btn.textContent = '↻ Sync Live Stock';
      }
    });

    // Global Pricing Save
    document.getElementById('saveGlobalPricingBtn')?.addEventListener('click', async () => {
      const payload = {
        usdToInrRate: Number(document.getElementById('gpRate').value),
        globalMarkupPercent: Number(document.getElementById('gpMarkup').value),
        defaultCurrency: document.getElementById('gpCurrency').value,
        roundInrPrices: document.getElementById('gpRoundInr').checked
      };
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if ((await res.json()).success) {
        await loadCatalog();
        showToast('Global pricing rules saved!');
      }
    });

    // Bulk Save / Discard
    document.getElementById('admSaveAllBtn')?.addEventListener('click', async () => {
      const items = Array.from(dirtyMap.values());
      if (!items.length) return;
      const res = await fetch('/api/admin/products-bulk', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items })
      });
      const json = await res.json();
      if (json.success) {
        dirtyMap.clear();
        updateStickyBar();
        await loadCatalog();
        showToast(`Saved ${items.length} custom product prices!`);
      }
    });

    document.getElementById('admDiscardBtn')?.addEventListener('click', () => {
      dirtyMap.clear();
      updateStickyBar();
      renderProductsTable();
    });

    // Filters
    ['admProdSearch', 'admCatFilter', 'admStockFilter', 'admPriceFilter'].forEach((id) => {
      document.getElementById(id)?.addEventListener('input', renderProductsTable);
      document.getElementById(id)?.addEventListener('change', renderProductsTable);
    });
    ['admOrderSearch', 'admOrderStatusFilter'].forEach((id) => {
      document.getElementById(id)?.addEventListener('input', renderOrders);
      document.getElementById(id)?.addEventListener('change', renderOrders);
    });
    document.getElementById('admRefreshOrdersBtn')?.addEventListener('click', loadOrders);

    // Auto-Sort by Demand (highest sold count + in-stock first)
    document.getElementById('admSortDemandBtn')?.addEventListener('click', async () => {
      const sorted = [...adminProducts].sort((a, b) => {
        if (a.inStock !== b.inStock) return a.inStock ? -1 : 1;
        return (Number(b.soldCount) || 0) - (Number(a.soldCount) || 0);
      });
      await saveNewOrder(
        sorted.map((p) => String(p.id)),
        'Arranged all products by highest demand!'
      );
    });

    // Custom Own Product Modal
    document.getElementById('admAddProductBtn')?.addEventListener('click', () => {
      openCustomProductModal(null);
    });
    document.getElementById('admCustomModalClose')?.addEventListener('click', () => {
      document.getElementById('admCustomModal').classList.remove('open');
    });
    document.getElementById('cpLogoFile')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 2 * 1024 * 1024) {
        showToast('Logo image must be under 2 MB', true);
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        pendingLogoDataUrl = String(reader.result || '');
        const prevImg = document.getElementById('cpLogoPreview');
        const prevWrap = document.getElementById('cpLogoPreviewWrap');
        if (prevImg && prevWrap) {
          prevImg.src = pendingLogoDataUrl;
          prevWrap.style.display = 'flex';
        }
      };
      reader.readAsDataURL(file);
    });
    document.getElementById('admCustomModalForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('cpError');
      errBox.style.display = 'none';
      const id = document.getElementById('cpId').value.trim();
      const payload = {
        name: document.getElementById('cpName').value.trim(),
        priceInr: document.getElementById('cpPriceInr').value.trim(),
        priceUsd: document.getElementById('cpPriceUsd').value.trim(),
        stock: Number(document.getElementById('cpStock').value) || 0,
        category: document.getElementById('cpCategory').value,
        delivery: document.getElementById('cpDelivery').value,
        warrantyLabel: document.getElementById('cpWarranty').value.trim(),
        logoUrl: document.getElementById('cpLogoUrl').value.trim(),
        logoDataUrl: pendingLogoDataUrl || undefined,
        shortDescription: document.getElementById('cpShortDesc').value.trim(),
        overview: document.getElementById('cpOverview').value.trim(),
        features: document.getElementById('cpFeatures').value,
        setupGuide: document.getElementById('cpSetup').value.trim(),
        terms: document.getElementById('cpTerms').value.trim(),
        customNotes: document.getElementById('cpNotes').value.trim(),
        featured: document.getElementById('cpFeatured').checked,
        hidden: !document.getElementById('cpVisible').checked
      };
      try {
        const url = id ? `/api/admin/custom-products/${encodeURIComponent(id)}` : '/api/admin/custom-products';
        const res = await fetch(url, {
          method: id ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Failed to save product');
        document.getElementById('admCustomModal').classList.remove('open');
        await loadCatalog();
        showToast(id ? 'Your product updated!' : 'New product added to Foxzen Digital!');
      } catch (err) {
        errBox.textContent = err.message;
        errBox.style.display = 'block';
      }
    });
    document.getElementById('cpDeleteBtn')?.addEventListener('click', async () => {
      const id = document.getElementById('cpId').value.trim();
      if (!id) return;
      if (!window.confirm('Delete this product permanently?')) return;
      const res = await fetch(`/api/admin/custom-products/${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      const json = await res.json();
      if (json.success) {
        dirtyMap.delete(id);
        updateStickyBar();
        document.getElementById('admCustomModal').classList.remove('open');
        await loadCatalog();
        showToast('Custom product deleted');
      }
    });

    // Product Modal
    document.getElementById('admProdModalClose')?.addEventListener('click', () => {
      document.getElementById('admProdModal').classList.remove('open');
    });
    document.getElementById('admProdModalForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = document.getElementById('editProdId').value;
      const prod = adminProducts.find((p) => String(p.id) === String(id));
      const typedName = document.getElementById('editProdName').value.trim();
      const featuresRaw = document.getElementById('editProdFeatures').value;
      const featuresList = featuresRaw
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        customName: prod && typedName === prod.originalName ? '' : typedName,
        customCategory: document.getElementById('editProdCat').value,
        customDelivery: document.getElementById('editProdDelivery').value,
        customWarrantyLabel: document.getElementById('editProdWarranty').value.trim(),
        customShortDescription: document.getElementById('editProdDesc').value.trim(),
        customOverview: document.getElementById('editProdOverview').value.trim(),
        customFeatures: featuresList.length ? featuresList : null,
        customSetupGuide: document.getElementById('editProdSetup').value.trim(),
        customTerms: document.getElementById('editProdTerms').value.trim(),
        customNotes: document.getElementById('editProdNotes').value.trim(),
        featured: document.getElementById('editProdFeatured').checked
      };
      const res = await fetch(`/api/admin/products/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if ((await res.json()).success) {
        document.getElementById('admProdModal').classList.remove('open');
        await loadCatalog();
        showToast('Product details saved!');
      }
    });
    document.getElementById('editProdResetPrice')?.addEventListener('click', async () => {
      const id = document.getElementById('editProdId').value;
      const res = await fetch(`/api/admin/products/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customPriceInr: null, customPriceUsd: null })
      });
      if ((await res.json()).success) {
        dirtyMap.delete(String(id));
        updateStickyBar();
        document.getElementById('admProdModal').classList.remove('open');
        await loadCatalog();
        showToast('Custom price reset to Auto pricing');
      }
    });
    document.getElementById('editProdResetDetails')?.addEventListener('click', async () => {
      const id = document.getElementById('editProdId').value;
      const res = await fetch(`/api/admin/products/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customName: '',
          customCategory: '',
          customDelivery: '',
          customWarrantyLabel: '',
          customShortDescription: '',
          customOverview: '',
          customFeatures: null,
          customSetupGuide: '',
          customTerms: '',
          customNotes: ''
        })
      });
      if ((await res.json()).success) {
        document.getElementById('admProdModal').classList.remove('open');
        await loadCatalog();
        showToast('Product text reset to original synced details');
      }
    });

    // Order Modal
    document.getElementById('admOrderModalClose')?.addEventListener('click', () => {
      document.getElementById('admOrderModal').classList.remove('open');
    });
    document.getElementById('admOrderModalForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const code = document.getElementById('editOrderCode').value;
      const payload = {
        status: document.getElementById('editOrderStatus').value,
        deliveredCredentials: document.getElementById('editOrderCreds').value,
        adminNotes: document.getElementById('editOrderNotes').value
      };
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(code)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if ((await res.json()).success) {
        document.getElementById('admOrderModal').classList.remove('open');
        await loadOrders();
        showToast(`Order ${code} updated!`);
      }
    });

    // Settings Form
    document.getElementById('admSettingsForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        brandName: document.getElementById('setBrandName').value.trim(),
        brandTagline: document.getElementById('setTagline').value.trim(),
        heroSubtitle: document.getElementById('setHeroSub').value.trim(),
        supportTelegram: document.getElementById('setTgSupport').value.trim(),
        telegramChannel: document.getElementById('setTgGroup').value.trim(),
        whatsappNumber: document.getElementById('setWaNum').value.trim(),
        whatsappCommunityUrl: document.getElementById('setWaCommunity').value.trim(),
        showLiveTicker: document.getElementById('setShowTicker').checked,
        upiId: document.getElementById('setUpiId').value.trim(),
        upiName: document.getElementById('setUpiName').value.trim(),
        upiQrImage: document.getElementById('setUpiQrImage').value.trim(),
        binancePayId: document.getElementById('setBinanceId').value.trim(),
        binancePayName: document.getElementById('setBinanceName').value.trim(),
        usdtTrc20: document.getElementById('setUsdt').value.trim(),
        btcAddress: document.getElementById('setBtc').value.trim(),
        solAddress: document.getElementById('setSol').value.trim(),
        syncMode: document.getElementById('setSyncMode').value,
        supplierApiKey: document.getElementById('setSupplierKey').value.trim(),
        syncIntervalSeconds: Number(document.getElementById('setSyncInterval').value) || 60,
        adminUsername: document.getElementById('setAdminUser').value.trim(),
        newPassword: document.getElementById('setNewPass').value
      };
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if ((await res.json()).success) {
        await loadCatalog();
        showToast('All settings saved!');
      }
    });
  }

  async function init() {
    renderBrandLogo();
    bindEvents();
    const res = await fetch('/api/admin/me');
    const json = await res.json();
    if (json.authenticated) {
      showApp();
    } else {
      showLogin();
    }
  }

  init();
})();
