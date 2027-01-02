(function () {
  let adminProducts = [];
  let adminSettings = {};
  let adminOrders = [];
  let orderSummary = {};
  const dirtyMap = new Map(); // productId -> { customPriceInr, customPriceUsd, hidden }
  const pendingPosMap = new Map(); // productId -> desired 1-based position number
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
      pendingPosMap.clear();
      adminProducts = json.data.products || adminProducts;
      updateStickyBar();
      renderProductsTable();
      showToast(successMsg);
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function applyBatchPositions() {
    if (pendingPosMap.size === 0) return;
    const allIds = adminProducts.map((p) => String(p.id));
    const idxById = new Map(allIds.map((id, i) => [id, i]));

    const unedited = allIds.filter((id) => !pendingPosMap.has(id));
    const edited = Array.from(pendingPosMap.entries())
      .map(([id, pos]) => ({
        id: String(id),
        pos: Math.max(1, Math.min(allIds.length, Math.floor(Number(pos) || 1))),
        origIdx: idxById.get(String(id)) ?? 9999
      }))
      .sort((a, b) => (a.pos !== b.pos ? a.pos - b.pos : a.origIdx - b.origIdx));

    const result = [...unedited];
    for (const item of edited) {
      const insertAt = Math.max(0, Math.min(result.length, item.pos - 1));
      result.splice(insertAt, 0, item.id);
    }
    const count = edited.length;
    await saveNewOrder(
      result,
      `Arranged ${count} product${count === 1 ? '' : 's'} into exact positions!`
    );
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
    moveProductToPosition(sourceId, 1);
  }

  function moveProductToPosition(sourceId, targetPos) {
    const ids = adminProducts.map((p) => String(p.id));
    const fromIdx = ids.indexOf(String(sourceId));
    if (fromIdx === -1) return;
    const clampedPos = Math.max(1, Math.min(ids.length, Math.floor(Number(targetPos) || 1)));
    const toIdx = clampedPos - 1;
    if (fromIdx === toIdx) return;
    ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, String(sourceId));
    const prod = adminProducts.find((p) => String(p.id) === String(sourceId));
    const label = prod ? `Moved "${prod.name}" to #${clampedPos}!` : `Moved to position #${clampedPos}!`;
    saveNewOrder(ids, label);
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
    const savePricesBtn = document.getElementById('admSaveAllBtn');
    const saveOrderStickyBtn = document.getElementById('admSaveOrderStickyBtn');
    const saveOrderTopBtn = document.getElementById('admSaveOrderTopBtn');
    const topCount = document.getElementById('admPosDirtyTopCount');

    const priceCount = dirtyMap.size;
    const posCount = pendingPosMap.size;
    const total = priceCount + posCount;

    if (saveOrderTopBtn) saveOrderTopBtn.style.display = posCount > 0 ? 'inline-flex' : 'none';
    if (topCount) topCount.textContent = String(posCount);
    if (saveOrderStickyBtn) {
      saveOrderStickyBtn.style.display = posCount > 0 ? 'inline-flex' : 'none';
      saveOrderStickyBtn.textContent = `Save Order (${posCount})`;
    }
    if (savePricesBtn) {
      savePricesBtn.style.display = priceCount > 0 ? 'inline-flex' : 'none';
      savePricesBtn.textContent = `Save Prices (${priceCount})`;
    }
    if (lbl) {
      const parts = [];
      if (posCount > 0) parts.push(`${posCount} position${posCount === 1 ? '' : 's'}`);
      if (priceCount > 0) parts.push(`${priceCount} price${priceCount === 1 ? '' : 's'}`);
      lbl.textContent = parts.length ? `Unsaved: ${parts.join(' & ')}` : '0 unsaved changes';
    }
    if (bar) bar.classList.toggle('show', total > 0);
  }

  function calcLivePreview(p, inrStr, usdStr) {
    const customUsdRate = Math.max(1, Number(adminSettings.customInrToUsdRate) || 110);
    const hasInr = inrStr !== '' && inrStr !== null && Number.isFinite(Number(inrStr));
    const hasUsd = usdStr !== '' && usdStr !== null && Number.isFinite(Number(usdStr));

    let finalInr = p.autoInr;
    let finalUsd = p.autoUsd;

    if (hasInr && hasUsd) {
      finalInr = Number(inrStr);
      finalUsd = Number(usdStr);
    } else if (hasInr) {
      finalInr = Number(inrStr);
      finalUsd = Math.round((finalInr / customUsdRate) * 100) / 100;
    } else if (hasUsd) {
      finalUsd = Number(usdStr);
      finalInr = adminSettings.roundInrPrices !== false ? Math.ceil(finalUsd * customUsdRate) : Math.round(finalUsd * customUsdRate * 100) / 100;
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
        const pendingPos = pendingPosMap.get(String(p.id));
        const shownPos = pendingPos !== undefined ? pendingPos : p.sortPosition || idx + 1;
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
          <tr data-pid="${p.id}" data-fidx="${idx}" draggable="true" class="${dirty || pendingPos !== undefined ? 'dirty' : ''} ${hiddenVal ? 'row-hidden' : ''}">
            <td>
              <div class="adm-order-cell">
                <span class="adm-drag-handle" title="Drag to reorder">⋮⋮</span>
                <input type="number" min="1" max="${adminProducts.length}" class="adm-pos-input js-pos-input ${pendingPos !== undefined ? 'pos-dirty' : ''}" value="${shownPos}" title="Type desired position # (1-${adminProducts.length}), then click Save Order" />
                <div class="adm-move-btns">
                  <button type="button" class="adm-move-btn js-move-top" title="Move to #1 Top" ${(p.sortPosition || idx + 1) === 1 ? 'disabled' : ''}>⤒</button>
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

      // Fast Batch Position Number input (type numbers across multiple rows without table jumping!)
      const posInput = tr.querySelector('.js-pos-input');
      if (posInput) {
        posInput.addEventListener('input', () => {
          const val = Math.floor(Number(posInput.value));
          const currentPos = prod.sortPosition || fidx + 1;
          if (!Number.isFinite(val) || val < 1 || val === currentPos) {
            pendingPosMap.delete(pid);
            posInput.classList.remove('pos-dirty');
            if (!dirtyMap.has(pid)) tr.classList.remove('dirty');
          } else {
            pendingPosMap.set(pid, val);
            posInput.classList.add('pos-dirty');
            tr.classList.add('dirty');
          }
          updateStickyBar();
        });
        posInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            applyBatchPositions();
          }
        });
      }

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

      inrEl.addEventListener('input', () => {
        const rawInr = inrEl.value.trim();
        const cRate = Math.max(1, Number(adminSettings.customInrToUsdRate) || 110);
        if (rawInr === '') {
          usdEl.value = '';
        } else {
          const numInr = Number(rawInr);
          if (Number.isFinite(numInr) && numInr >= 0) {
            usdEl.value = (Math.round((numInr / cRate) * 100) / 100).toFixed(2);
          }
        }
        markDirty();
      });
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

      editBtn.onclick = () => (prod.isCustom ? openCustomProductStudio(prod) : openProductModal(prod));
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

  function switchTab(tab) {
    document.querySelectorAll('.adm-tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    ['products', 'add-product', 'orders', 'settings'].forEach((t) => {
      const el = document.getElementById(`tab-${t}`);
      if (el) el.style.display = t === tab ? 'block' : 'none';
    });
    if (tab === 'orders') loadOrders();
    if (tab === 'add-product') {
      renderOwnProductsSidebar();
      renderLiveCardPreview();
    }
  }

  // ---------- Full-Page Add / Edit Product Studio ----------
  const AP_CAT_META = {
    ai: { label: 'AI tools', color: '#7C3AED', soft: '#F5F3FF' },
    creative: { label: 'Design & video', color: '#EC4899', soft: '#FDF2F8' },
    productivity: { label: 'Productivity', color: '#0EA5E9', soft: '#F0F9FF' },
    streaming: { label: 'Streaming', color: '#F97316', soft: '#FFF7ED' },
    vpn: { label: 'VPN & security', color: '#10B981', soft: '#ECFDF5' }
  };

  let apLogoDataUrl = '';
  let apBannerDataUrl = '';
  let apRemoveBanner = false;
  let apCurrentLogoSrc = '';
  let apCurrentBannerSrc = '';

  function addFeatureRow(value = '') {
    const wrap = document.getElementById('apFeaturesContainer');
    if (!wrap) return;
    const row = document.createElement('div');
    row.className = 'ap-dyn-row';
    row.innerHTML = `
      <span style="color:#10b981;font-weight:800">✓</span>
      <input type="text" class="co-input js-ap-feature" placeholder="e.g. 100% Private Account · Full Warranty" value="${Foxzen.escapeHtml(value)}" />
      <button type="button" class="adm-btn-sm js-del-row" title="Remove">×</button>
    `;
    row.querySelector('.js-del-row').onclick = () => row.remove();
    wrap.appendChild(row);
  }

  function addStepRow(value = '') {
    const wrap = document.getElementById('apStepsContainer');
    if (!wrap) return;
    const row = document.createElement('div');
    row.className = 'ap-dyn-row';
    const num = wrap.children.length + 1;
    row.innerHTML = `
      <span class="ap-sec-num js-step-badge" style="border-radius:99px">${num}</span>
      <input type="text" class="co-input js-ap-step" placeholder="e.g. Pay via UPI QR or Binance Pay" value="${Foxzen.escapeHtml(value)}" />
      <button type="button" class="adm-btn-sm js-del-row" title="Remove">×</button>
    `;
    row.querySelector('.js-del-row').onclick = () => {
      row.remove();
      wrap.querySelectorAll('.js-step-badge').forEach((b, i) => (b.textContent = String(i + 1)));
    };
    wrap.appendChild(row);
  }

  function addTierRow(tier = {}) {
    const wrap = document.getElementById('apTiersContainer');
    if (!wrap) return;
    const row = document.createElement('div');
    row.className = 'ap-tier-row';
    row.innerHTML = `
      <input type="number" min="2" step="1" class="co-input js-tier-min" placeholder="Min Qty (e.g. 5)" value="${tier.minQty ?? ''}" />
      <input type="number" min="2" step="1" class="co-input js-tier-max" placeholder="Max Qty (optional)" value="${tier.maxQty ?? ''}" />
      <input type="number" min="0" step="1" class="co-input js-tier-inr" placeholder="₹ / unit" value="${tier.priceInr ?? ''}" />
      <input type="number" min="0" step="0.01" class="co-input js-tier-usd" placeholder="$ / unit (opt)" value="${tier.priceUsd ?? ''}" />
      <button type="button" class="adm-btn-sm js-del-row" title="Remove">×</button>
    `;
    row.querySelector('.js-del-row').onclick = () => row.remove();
    wrap.appendChild(row);
  }

  function resetAddProductForm(prod = null) {
    const isEdit = Boolean(prod);
    apLogoDataUrl = '';
    apBannerDataUrl = '';
    apRemoveBanner = false;
    apCurrentLogoSrc = isEdit ? prod.logoSrc || '' : '';
    apCurrentBannerSrc = isEdit ? prod.bannerSrc || '' : '';

    document.getElementById('apId').value = isEdit ? prod.id : '';
    document.getElementById('apHeading').textContent = isEdit
      ? `Edit Product: ${prod.name}`
      : 'Add New Product';
    document.getElementById('apName').value = isEdit ? prod.name : '';
    document.getElementById('apSlug').value = isEdit ? prod.slug || '' : '';
    document.getElementById('apCategory').value = isEdit ? prod.category || 'ai' : 'ai';
    document.getElementById('apDelivery').value = isEdit ? prod.delivery || 'auto' : 'auto';
    document.getElementById('apWarranty').value = isEdit ? prod.warrantyLabel || '' : '';
    document.getElementById('apVisible').checked = isEdit ? !prod.hidden : true;
    document.getElementById('apFeatured').checked = isEdit ? Boolean(prod.featured) : true;

    document.getElementById('apLogoFile').value = '';
    document.getElementById('apLogoUrl').value =
      isEdit && prod.logoSrc && !prod.logoSrc.startsWith('/api/custom-logo/') ? prod.logoSrc : '';
    document.getElementById('apBannerFile').value = '';
    document.getElementById('apBannerUrl').value =
      isEdit && prod.bannerSrc && !prod.bannerSrc.startsWith('/api/custom-banner/') ? prod.bannerSrc : '';
    document.getElementById('apClearBannerBtn').style.display = apCurrentBannerSrc ? 'inline-flex' : 'none';

    document.getElementById('apPriceInr').value = isEdit ? prod.priceInr : '';
    document.getElementById('apPriceUsd').value = isEdit ? prod.priceUsd : '';
    document.getElementById('apStock').value = isEdit ? prod.stock : 15;
    document.getElementById('apMinQty').value = isEdit ? prod.minQty || 1 : 1;
    document.getElementById('apMaxQty').value = isEdit ? prod.maxQty || 100 : 100;
    document.getElementById('apSoldCount').value = isEdit ? prod.soldCount || 0 : 0;

    document.getElementById('apShortDesc').value = isEdit ? prod.shortDescription || '' : '';
    document.getElementById('apOverview').value = isEdit ? prod.overview || '' : '';
    document.getElementById('apNotes').value = isEdit ? prod.customNotes || '' : '';
    const apVid = document.getElementById('apVideoUrl');
    if (apVid) apVid.value = isEdit ? prod.videoUrl || '' : '';
    document.getElementById('apTerms').value = isEdit ? prod.terms || '' : '';

    // Dynamic Features
    const fWrap = document.getElementById('apFeaturesContainer');
    fWrap.innerHTML = '';
    const feats = isEdit && Array.isArray(prod.features) && prod.features.length ? prod.features : ['', '', ''];
    feats.forEach((f) => addFeatureRow(f));

    // Dynamic Steps
    const sWrap = document.getElementById('apStepsContainer');
    sWrap.innerHTML = '';
    const steps =
      isEdit && prod.setupGuide
        ? prod.setupGuide
            .split(/\r?\n/)
            .map((l) => l.replace(/^\d+[\.)]\s*/, '').trim())
            .filter(Boolean)
        : [
            'Choose quantity and complete checkout using UPI QR or Binance Pay.',
            'Receive your account credentials or instant activation in My Orders & WhatsApp.'
          ];
    steps.forEach((st) => addStepRow(st));

    // Dynamic Bulk Tiers
    const tWrap = document.getElementById('apTiersContainer');
    tWrap.innerHTML = '';
    if (isEdit && Array.isArray(prod.bulkTiers)) {
      prod.bulkTiers.forEach((t) => addTierRow(t));
    }

    document.getElementById('apError').style.display = 'none';
    document.getElementById('apDeleteBtn').style.display = isEdit ? 'inline-flex' : 'none';
    document.getElementById('apSubmitBtn').textContent = isEdit ? 'Update Product Live' : 'Publish Product Live';
    const liveLink = document.getElementById('apViewLiveLink');
    if (liveLink) {
      liveLink.style.display = isEdit && prod.url ? 'inline-flex' : 'none';
      if (isEdit && prod.url) liveLink.href = prod.url;
    }

    renderLiveCardPreview();
  }

  function renderLiveCardPreview() {
    const mount = document.getElementById('apLiveCardPreview');
    if (!mount) return;
    const name = document.getElementById('apName')?.value?.trim() || 'Your Product Name';
    const cat = document.getElementById('apCategory')?.value || 'ai';
    const meta = AP_CAT_META[cat] || AP_CAT_META.ai;
    const delivery = document.getElementById('apDelivery')?.value || 'auto';
    const stock = Math.max(0, Number(document.getElementById('apStock')?.value) || 0);
    const sold = Math.max(0, Number(document.getElementById('apSoldCount')?.value) || 0);
    const priceInr = Number(document.getElementById('apPriceInr')?.value) || 0;
    const desc =
      document.getElementById('apShortDesc')?.value?.trim() ||
      'Short product summary will appear right here on your storefront card.';

    const logoPreview =
      apLogoDataUrl ||
      document.getElementById('apLogoUrl')?.value?.trim() ||
      apCurrentLogoSrc ||
      '/favicon.svg';

    const bannerPreview = apRemoveBanner
      ? ''
      : apBannerDataUrl || document.getElementById('apBannerUrl')?.value?.trim() || apCurrentBannerSrc;

    const bWrap = document.getElementById('apLiveBannerPreviewWrap');
    const bImg = document.getElementById('apLiveBannerImg');
    if (bWrap && bImg) {
      if (bannerPreview) {
        bImg.src = bannerPreview;
        bWrap.style.display = 'block';
      } else {
        bWrap.style.display = 'none';
      }
    }

    let stockBadge = `<span class="mc-stock-badge mc-stock-in"><span class="mc-stock-dot"></span>In stock</span>`;
    if (stock === 0) {
      stockBadge = `<span class="mc-stock-badge mc-stock-out"><span class="mc-stock-dot"></span>Sold out</span>`;
    } else if (stock <= 5) {
      stockBadge = `<span class="mc-stock-badge mc-stock-low"><span class="mc-stock-dot"></span>Only ${stock} left</span>`;
    }

    mount.innerHTML = `
      <article class="mc-card" style="pointer-events:none">
        <div class="mc-card-top">
          <div class="mc-card-logo" style="background:${meta.soft}">
            <img src="${Foxzen.escapeHtml(logoPreview)}" alt="" />
          </div>
          ${stockBadge}
        </div>
        <div class="mc-card-cat" style="color:${meta.color}">${Foxzen.escapeHtml(meta.label)}</div>
        <h3 class="mc-card-title" style="min-height:auto">${Foxzen.escapeHtml(name)}</h3>
        <p class="mc-card-desc">${Foxzen.escapeHtml(desc)}</p>
        <div class="mc-card-meta">
          <span>⚡ ${delivery === 'auto' ? 'Instant delivery' : 'Team delivery'}</span>
          <span>🛍 ${Foxzen.escapeHtml(Foxzen.formatSold(sold))}</span>
        </div>
        <div class="mc-card-foot">
          <div class="mc-card-price">₹${Math.round(priceInr).toLocaleString('en-IN')}</div>
          <span class="mc-buy-btn ${stock === 0 ? 'disabled' : ''}">${stock === 0 ? 'Sold out' : 'Buy'}</span>
        </div>
      </article>
    `;
  }

  function renderOwnProductsSidebar() {
    const listEl = document.getElementById('apOwnProductsList');
    const countEl = document.getElementById('apOwnCount');
    if (!listEl) return;
    const own = adminProducts.filter((p) => p.isCustom);
    if (countEl) countEl.textContent = String(own.length);

    if (!own.length) {
      listEl.innerHTML = `<div style="font-size:13px;color:#64748b;text-align:center;padding:18px 8px">No custom products added yet. Fill the form on the left and click <strong>Publish Product Live</strong>!</div>`;
      return;
    }

    listEl.innerHTML = own
      .map(
        (p) => `
        <div class="ap-own-item">
          <img src="${Foxzen.escapeHtml(p.logoSrc || '/favicon.svg')}" alt="" />
          <div style="flex:1;min-width:0">
            <div style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${Foxzen.escapeHtml(p.name)}</div>
            <div style="font-size:11.5px;color:#64748b;font-family:var(--font-mono)">₹${Math.round(p.priceInr)} · ${p.stock} stock</div>
          </div>
          <button type="button" class="adm-btn-sm js-ap-edit-own" data-id="${Foxzen.escapeHtml(p.id)}">Edit</button>
        </div>
      `
      )
      .join('');

    listEl.querySelectorAll('.js-ap-edit-own').forEach((btn) => {
      btn.onclick = () => {
        const found = adminProducts.find((x) => String(x.id) === btn.dataset.id);
        if (found) {
          resetAddProductForm(found);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      };
    });
  }

  function openCustomProductStudio(prod = null) {
    resetAddProductForm(prod);
    switchTab('add-product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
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
    const epVid = document.getElementById('editProdVideoUrl');
    if (epVid) epVid.value = prod.customVideoUrl || prod.videoUrl || '';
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
    const gpCustomUsd = document.getElementById('gpCustomUsdRate');
    if (gpCustomUsd) gpCustomUsd.value = s.customInrToUsdRate ?? 110;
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
    document.getElementById('setShowNewYear').checked = s.showNewYearTheme !== false;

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
    const stBox = document.getElementById('admStorageStatus');
    const stInfo = json.data.storage;
    if (stBox && stInfo) {
      if (stInfo.hasVolume) {
        stBox.style.background = '#ecfdf5';
        stBox.style.borderColor = '#a7f3d0';
        stBox.style.color = '#047857';
        stBox.innerHTML = `<strong>✓ Persistent Volume Active</strong> (${Foxzen.escapeHtml(stInfo.dataDir)})<br/>Your saved password, prices, custom products, and order sequence will stay saved across all code pushes &amp; redeploys.`;
      } else if (stInfo.onRailway) {
        stBox.style.background = '#fffbeb';
        stBox.style.borderColor = '#fde68a';
        stBox.style.color = '#92400e';
        stBox.innerHTML = `<strong>⚠ Railway Volume Not Attached Yet</strong><br/>Mount a Railway Volume (e.g. at <code>/app/data</code>) OR set <code>ADMIN_PASSWORD</code> in Railway → Variables so your password &amp; data never reset on code updates.`;
      } else {
        stBox.style.background = '#f8fafc';
        stBox.style.borderColor = '#e2e8f0';
        stBox.style.color = '#475569';
        stBox.innerHTML = `Local persistent storage: <code>${Foxzen.escapeHtml(stInfo.dataDir)}</code>`;
      }
    }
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
    renderOwnProductsSidebar();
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
      // Never interrupt if admin has unsaved price/position edits, is dragging, typing, or has a modal open
      if (dirtyMap.size > 0 || pendingPosMap.size > 0 || isDraggingRow) return;
      const modalOpen =
        document.getElementById('admProdModal')?.classList.contains('open') ||
        document.getElementById('admCustomModal')?.classList.contains('open') ||
        document.getElementById('admOrderModal')?.classList.contains('open');
      if (modalOpen) return;
      const activeTab = document.querySelector('.adm-tab-btn.active')?.dataset.tab;
      if (activeTab === 'settings' || activeTab === 'add-product') return;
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
        if (btn.dataset.tab === 'add-product' && !document.getElementById('apFeaturesContainer')?.children.length) {
          resetAddProductForm(null);
        }
        switchTab(btn.dataset.tab);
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
        customInrToUsdRate: Number(document.getElementById('gpCustomUsdRate')?.value) || 110,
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

    document.getElementById('admSaveOrderTopBtn')?.addEventListener('click', applyBatchPositions);
    document.getElementById('admSaveOrderStickyBtn')?.addEventListener('click', applyBatchPositions);

    document.getElementById('admDiscardBtn')?.addEventListener('click', () => {
      dirtyMap.clear();
      pendingPosMap.clear();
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

    // Full-Page Add Product Studio Events
    document.getElementById('admAddProductBtn')?.addEventListener('click', () => {
      openCustomProductStudio(null);
    });
    document.getElementById('apResetFormBtn')?.addEventListener('click', () => {
      resetAddProductForm(null);
      showToast('Ready for a new product');
    });
    document.getElementById('apAddFeatureBtn')?.addEventListener('click', () => addFeatureRow(''));
    document.getElementById('apAddStepBtn')?.addEventListener('click', () => addStepRow(''));
    document.getElementById('apAddTierBtn')?.addEventListener('click', () => addTierRow({}));

    function bindImageUpload(inputId, dropId, onLoadDataUrl) {
      const input = document.getElementById(inputId);
      const zone = document.getElementById(dropId);
      function handleFile(file) {
        if (!file) return;
        if (file.size > 5 * 1024 * 1024) {
          showToast('Image must be under 5 MB', true);
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          onLoadDataUrl(String(reader.result || ''));
          renderLiveCardPreview();
        };
        reader.readAsDataURL(file);
      }
      input?.addEventListener('change', (e) => handleFile(e.target.files?.[0]));
      zone?.addEventListener('dragover', (e) => {
        e.preventDefault();
        zone.classList.add('dragover');
      });
      zone?.addEventListener('dragleave', () => zone.classList.remove('dragover'));
      zone?.addEventListener('drop', (e) => {
        e.preventDefault();
        zone.classList.remove('dragover');
        handleFile(e.dataTransfer?.files?.[0]);
      });
    }

    bindImageUpload('apLogoFile', 'apLogoDrop', (dataUrl) => {
      apLogoDataUrl = dataUrl;
      showToast('Logo image loaded!');
    });

    bindImageUpload('apBannerFile', 'apBannerDrop', (dataUrl) => {
      apBannerDataUrl = dataUrl;
      apRemoveBanner = false;
      const clearBtn = document.getElementById('apClearBannerBtn');
      if (clearBtn) clearBtn.style.display = 'inline-flex';
      showToast('Showcase banner loaded!');
    });

    document.getElementById('apClearBannerBtn')?.addEventListener('click', () => {
      apBannerDataUrl = '';
      apCurrentBannerSrc = '';
      apRemoveBanner = true;
      document.getElementById('apBannerUrl').value = '';
      document.getElementById('apBannerFile').value = '';
      document.getElementById('apClearBannerBtn').style.display = 'none';
      renderLiveCardPreview();
    });

    [
      'apName',
      'apCategory',
      'apDelivery',
      'apPriceInr',
      'apPriceUsd',
      'apStock',
      'apSoldCount',
      'apShortDesc',
      'apLogoUrl',
      'apBannerUrl'
    ].forEach((id) => {
      document.getElementById(id)?.addEventListener('input', () => {
        if (id === 'apPriceInr') {
          const v = document.getElementById('apPriceInr')?.value?.trim();
          const usdInput = document.getElementById('apPriceUsd');
          const cRate = Math.max(1, Number(adminSettings.customInrToUsdRate) || 110);
          if (usdInput) {
            if (v === '') {
              usdInput.value = '';
            } else if (Number.isFinite(Number(v)) && Number(v) >= 0) {
              usdInput.value = (Math.round((Number(v) / cRate) * 100) / 100).toFixed(2);
            }
          }
        }
        if (id === 'apBannerUrl' && document.getElementById(id).value.trim()) {
          apRemoveBanner = false;
          document.getElementById('apClearBannerBtn').style.display = 'inline-flex';
        }
        renderLiveCardPreview();
      });
      document.getElementById(id)?.addEventListener('change', renderLiveCardPreview);
    });

    document.getElementById('apForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errBox = document.getElementById('apError');
      errBox.style.display = 'none';

      const id = document.getElementById('apId').value.trim();
      const features = Array.from(document.querySelectorAll('#apFeaturesContainer .js-ap-feature'))
        .map((el) => el.value.trim())
        .filter(Boolean);
      const steps = Array.from(document.querySelectorAll('#apStepsContainer .js-ap-step'))
        .map((el, i) => {
          const val = el.value.trim();
          return val ? `${i + 1}. ${val}` : '';
        })
        .filter(Boolean)
        .join('\n');
      const bulkTiers = Array.from(document.querySelectorAll('#apTiersContainer .ap-tier-row'))
        .map((row) => ({
          minQty: row.querySelector('.js-tier-min')?.value,
          maxQty: row.querySelector('.js-tier-max')?.value,
          priceInr: row.querySelector('.js-tier-inr')?.value,
          priceUsd: row.querySelector('.js-tier-usd')?.value
        }))
        .filter((t) => t.minQty && (t.priceInr || t.priceUsd));

      const payload = {
        name: document.getElementById('apName').value.trim(),
        slug: document.getElementById('apSlug').value.trim(),
        category: document.getElementById('apCategory').value,
        delivery: document.getElementById('apDelivery').value,
        warrantyLabel: document.getElementById('apWarranty').value.trim(),
        hidden: !document.getElementById('apVisible').checked,
        featured: document.getElementById('apFeatured').checked,
        logoUrl: document.getElementById('apLogoUrl').value.trim(),
        logoDataUrl: apLogoDataUrl || undefined,
        bannerUrl: document.getElementById('apBannerUrl').value.trim(),
        bannerDataUrl: apBannerDataUrl || undefined,
        removeBanner: apRemoveBanner,
        priceInr: document.getElementById('apPriceInr').value.trim(),
        priceUsd: document.getElementById('apPriceUsd').value.trim(),
        stock: Number(document.getElementById('apStock').value) || 0,
        minQty: Number(document.getElementById('apMinQty').value) || 1,
        maxQty: Number(document.getElementById('apMaxQty').value) || 100,
        soldCount: Number(document.getElementById('apSoldCount').value) || 0,
        bulkTiers,
        shortDescription: document.getElementById('apShortDesc').value.trim(),
        overview: document.getElementById('apOverview').value.trim(),
        customNotes: document.getElementById('apNotes').value.trim(),
        videoUrl: document.getElementById('apVideoUrl')?.value?.trim() || '',
        features,
        setupGuide: steps,
        terms: document.getElementById('apTerms').value.trim()
      };

      const btn = document.getElementById('apSubmitBtn');
      btn.disabled = true;
      try {
        const url = id
          ? `/api/admin/custom-products/${encodeURIComponent(id)}`
          : '/api/admin/custom-products';
        const res = await fetch(url, {
          method: id ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error || 'Failed to save product');
        await loadCatalog();
        const saved = adminProducts.find((p) => String(p.id) === String(json.data.id));
        resetAddProductForm(saved || null);
        showToast(id ? 'Product updated live!' : 'Product published live on Foxzen Digital!');
      } catch (err) {
        errBox.textContent = err.message;
        errBox.style.display = 'block';
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('apDeleteBtn')?.addEventListener('click', async () => {
      const id = document.getElementById('apId').value.trim();
      if (!id) return;
      if (!window.confirm('Delete this product permanently?')) return;
      const res = await fetch(`/api/admin/custom-products/${encodeURIComponent(id)}`, {
        method: 'DELETE'
      });
      const json = await res.json();
      if (json.success) {
        dirtyMap.delete(id);
        updateStickyBar();
        await loadCatalog();
        resetAddProductForm(null);
        showToast('Product deleted');
      }
    });

    // Legacy Modal Close fallback
    document.getElementById('admCustomModalClose')?.addEventListener('click', () => {
      document.getElementById('admCustomModal').classList.remove('open');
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
        customVideoUrl: document.getElementById('editProdVideoUrl')?.value?.trim() || '',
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
        showNewYearTheme: document.getElementById('setShowNewYear').checked,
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
