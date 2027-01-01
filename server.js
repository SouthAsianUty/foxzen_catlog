const fs = require('fs');
const path = require('path');
const express = require('express');
const QRCode = require('qrcode');

// Optional lightweight .env loader (no extra dependency needed)
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    const val = trimmed.slice(idx + 1).trim();
    if (!(key in process.env)) process.env[key] = val;
  }
}

const {
  initStore,
  getStorageInfo,
  getSettings,
  getPublicSettings,
  updateSettings,
  setProductOverride,
  bulkUpdateOverrides,
  createCustomProduct,
  updateCustomProduct,
  deleteCustomProduct,
  readCustomLogoBuffer,
  saveProductOrder,
  getOrders,
  getOrderByCode,
  createOrder,
  updateOrder
} = require('./src/store');
const {
  verifyPassword,
  setSessionCookie,
  clearSessionCookie,
  getAdminSession
} = require('./src/auth');
const { getEffectiveUnitPrice, round2 } = require('./src/pricing');
const {
  hydrateFromCacheFirst,
  syncFromQamify,
  startAutoSync,
  triggerSyncIfStale,
  getStorefrontCatalog,
  getAdminCatalog,
  getRawProductById,
  getStorefrontProductBySlugOrId,
  getProductLogoBuffer
} = require('./src/qamifySync');

initStore();
hydrateFromCacheFirst();

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT) || 4789;
const PUBLIC_DIR = path.join(__dirname, 'public');

function isHttpsReq(req) {
  return Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https');
}

app.use(express.json({ limit: '12mb' }));
app.use(
  express.static(PUBLIC_DIR, {
    extensions: ['html'],
    setHeaders(res, filePath) {
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
    }
  })
);

app.get('/health', (req, res) => {
  const catalog = getStorefrontCatalog();
  res.json({
    ok: true,
    brand: getPublicSettings().brandName,
    products: catalog.products.length,
    syncedAt: catalog.syncedAt
  });
});

// Admin Auth Middleware
function requireAdmin(req, res, next) {
  const settings = getSettings();
  const session = getAdminSession(req, settings.sessionSecret);
  if (!session) {
    return res.status(401).json({ success: false, error: 'Admin authentication required' });
  }
  req.admin = session;
  next();
}

// ---------- PUBLIC API ----------

app.get('/api/storefront', (req, res) => {
  triggerSyncIfStale();
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const catalog = getStorefrontCatalog();
  res.json({
    success: true,
    data: {
      ...catalog,
      settings: getPublicSettings()
    }
  });
});

app.get('/api/products/:slugOrId', (req, res) => {
  triggerSyncIfStale();
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const product = getStorefrontProductBySlugOrId(req.params.slugOrId);
  if (!product) {
    return res.status(404).json({ success: false, error: 'Product not found' });
  }
  const catalog = getStorefrontCatalog();
  const related = catalog.products
    .filter((p) => p.inStock && p.category === product.category && p.id !== product.id)
    .slice(0, 4);

  res.json({
    success: true,
    data: {
      product,
      related,
      settings: getPublicSettings(),
      syncedAt: catalog.syncedAt
    }
  });
});

app.get('/api/custom-banner/:id', (req, res) => {
  const img = readCustomLogoBuffer(req.params.id);
  if (!img) return res.status(404).end();
  res.setHeader('Content-Type', img.contentType);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(img.buffer);
});

app.get('/api/custom-logo/:id', (req, res) => {
  const logo = readCustomLogoBuffer(req.params.id);
  if (!logo) {
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.send(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#FF2E8A"/><stop offset="100%" stop-color="#FF9A3C"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="url(#g)"/><text x="32" y="42" text-anchor="middle" fill="#fff" font-family="sans-serif" font-size="28" font-weight="800">F</text></svg>`
    );
  }
  res.setHeader('Content-Type', logo.contentType);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(logo.buffer);
});

app.get('/api/logo/:id', async (req, res) => {
  const logo = await getProductLogoBuffer(req.params.id);
  if (!logo) {
    // Graceful inline fallback SVG tile
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.send(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#0F172A"/><text x="32" y="40" text-anchor="middle" fill="#fff" font-family="sans-serif" font-size="24" font-weight="700">F</text></svg>`
    );
  }
  res.setHeader('Content-Type', logo.contentType);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(logo.buffer);
});

app.get('/api/upi-qr', async (req, res) => {
  const settings = getPublicSettings();
  const upiId = String(req.query.pa || settings.upiId || '').trim();
  const upiName = String(req.query.pn || settings.upiName || settings.brandName || 'Foxzen Digital').trim();
  const amount = Number(req.query.am || 0);
  const note = String(req.query.tn || 'Foxzen Digital Order').trim().slice(0, 60);

  if (!upiId) {
    return res.status(400).json({ success: false, error: 'UPI ID not configured' });
  }

  const params = new URLSearchParams({
    pa: upiId,
    pn: upiName,
    cu: 'INR',
    tn: note
  });
  if (Number.isFinite(amount) && amount > 0) {
    params.set('am', amount.toFixed(2));
  }
  const upiUri = `upi://pay?${params.toString()}`;

  try {
    const svg = await QRCode.toString(upiUri, {
      type: 'svg',
      width: 220,
      margin: 1,
      color: { dark: '#0F172A', light: '#FFFFFF' }
    });
    res.json({ success: true, data: { upiUri, svg } });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to generate UPI QR' });
  }
});

app.post('/api/orders', (req, res) => {
  const {
    productId,
    qty,
    currency,
    customerName,
    customerEmail,
    customerContact,
    deliveryInput,
    paymentMethod,
    paymentRef
  } = req.body || {};

  const product = getStorefrontProductBySlugOrId(productId);
  if (!product) {
    return res.status(404).json({ success: false, error: 'Selected product not found' });
  }
  if (!product.inStock) {
    return res.status(400).json({ success: false, error: 'This product is currently sold out' });
  }

  const quantity = Math.max(product.minQty, Math.min(product.maxQty, Number(qty) || 1));
  if (quantity > product.stock) {
    return res.status(400).json({
      success: false,
      error: `Only ${product.stock} unit(s) available in live stock`
    });
  }

  if (!customerName || !String(customerName).trim()) {
    return res.status(400).json({ success: false, error: 'Please enter your name' });
  }
  if (!customerContact || !String(customerContact).trim()) {
    return res.status(400).json({
      success: false,
      error: 'Please enter your WhatsApp or Telegram contact'
    });
  }

  const cur = currency === 'USD' ? 'USD' : 'INR';
  const unitPrice = getEffectiveUnitPrice(product, quantity, cur);
  const totalAmount = round2(unitPrice * quantity);
  const raw = getRawProductById(product.id);
  const unitCostUsd = raw ? Number(raw.basePrice || 0) : 0;

  const order = createOrder({
    productId: product.id,
    productName: product.name,
    productSlug: product.slug,
    category: product.category,
    delivery: product.delivery,
    qty: quantity,
    currency: cur,
    unitPrice,
    totalAmount,
    unitCostUsd,
    customerName,
    customerEmail,
    customerContact,
    deliveryInput,
    paymentMethod: paymentMethod || 'upi',
    paymentRef: paymentRef || ''
  });

  // Never expose wholesale unitCostUsd in public response
  const { unitCostUsd: _hidden, adminNotes: _notes, ...publicOrder } = order;
  res.status(201).json({ success: true, data: publicOrder });
});

app.get('/api/orders/:code', (req, res) => {
  const order = getOrderByCode(req.params.code);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found. Please check your order code.' });
  }
  const { unitCostUsd: _hidden, adminNotes: _notes, ...publicOrder } = order;
  res.json({ success: true, data: publicOrder });
});

// ---------- ADMIN AUTH API ----------

app.get('/api/admin/me', (req, res) => {
  const settings = getSettings();
  const session = getAdminSession(req, settings.sessionSecret);
  if (!session) {
    return res.json({ success: true, authenticated: false });
  }
  res.json({ success: true, authenticated: true, username: session.username });
});

app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body || {};
  const settings = getSettings();
  const userMatch = String(username || '').trim() === settings.adminUsername;
  const passMatch = verifyPassword(password || '', settings.adminPasswordHash);

  if (!userMatch || !passMatch) {
    return res.status(401).json({ success: false, error: 'Invalid admin username or password' });
  }
  setSessionCookie(res, settings.adminUsername, settings.sessionSecret, isHttpsReq(req));
  res.json({ success: true, username: settings.adminUsername });
});

app.post('/api/admin/logout', (req, res) => {
  clearSessionCookie(res, isHttpsReq(req));
  res.json({ success: true });
});

// ---------- ADMIN PROTECTED API ----------

app.get('/api/admin/catalog', requireAdmin, (req, res) => {
  triggerSyncIfStale();
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  const catalog = getAdminCatalog();
  const settings = getSettings();
  const { adminPasswordHash: _ph, sessionSecret: _ss, qamifyApiKey, ...rest } = settings;
  const safeSettings = { ...rest, supplierApiKey: qamifyApiKey || '' };
  res.json({
    success: true,
    data: {
      ...catalog,
      settings: safeSettings,
      storage: getStorageInfo()
    }
  });
});

app.post('/api/admin/sync', requireAdmin, async (req, res) => {
  await syncFromQamify();
  const catalog = getAdminCatalog();
  res.json({ success: true, data: catalog });
});

app.post('/api/admin/custom-products', requireAdmin, (req, res) => {
  try {
    const created = createCustomProduct(req.body || {});
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

app.put('/api/admin/custom-products/:id', requireAdmin, (req, res) => {
  try {
    const updated = updateCustomProduct(req.params.id, req.body || {});
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Custom product not found' });
    }
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

app.delete('/api/admin/custom-products/:id', requireAdmin, (req, res) => {
  const deleted = deleteCustomProduct(req.params.id);
  if (!deleted) {
    return res.status(404).json({ success: false, error: 'Custom product not found' });
  }
  res.json({ success: true });
});

app.put('/api/admin/products/:id', requireAdmin, (req, res) => {
  const id = String(req.params.id || '');
  if (id.startsWith('own_')) {
    try {
      const updated = updateCustomProduct(id, req.body || {});
      if (!updated) return res.status(404).json({ success: false, error: 'Custom product not found' });
      return res.json({ success: true, data: updated });
    } catch (err) {
      return res.status(400).json({ success: false, error: err.message });
    }
  }
  const updated = setProductOverride(id, req.body || {});
  res.json({ success: true, data: updated });
});

app.put('/api/admin/product-order', requireAdmin, (req, res) => {
  const order = Array.isArray(req.body?.order) ? req.body.order : [];
  saveProductOrder(order);
  const catalog = getAdminCatalog();
  res.json({ success: true, data: catalog });
});

app.put('/api/admin/products-bulk', requireAdmin, (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  const syncedItems = [];
  for (const item of items) {
    if (!item || item.productId === undefined) continue;
    if (String(item.productId).startsWith('own_')) {
      updateCustomProduct(item.productId, item);
    } else {
      syncedItems.push(item);
    }
  }
  if (syncedItems.length > 0) {
    bulkUpdateOverrides(syncedItems);
  }
  const catalog = getAdminCatalog();
  res.json({ success: true, data: catalog });
});

app.get('/api/admin/orders', requireAdmin, (req, res) => {
  const orders = getOrders();
  const summary = {
    total: orders.length,
    pending: orders.filter((o) => o.status === 'pending').length,
    paid: orders.filter((o) => o.status === 'paid').length,
    delivered: orders.filter((o) => o.status === 'delivered').length,
    cancelled: orders.filter((o) => o.status === 'cancelled').length,
    revenueInr: round2(
      orders
        .filter((o) => o.status !== 'cancelled' && o.currency === 'INR')
        .reduce((sum, o) => sum + Number(o.totalAmount || 0), 0)
    ),
    revenueUsd: round2(
      orders
        .filter((o) => o.status !== 'cancelled' && o.currency === 'USD')
        .reduce((sum, o) => sum + Number(o.totalAmount || 0), 0)
    )
  };
  res.json({ success: true, data: { orders, summary } });
});

app.put('/api/admin/orders/:code', requireAdmin, (req, res) => {
  const updated = updateOrder(req.params.code, req.body || {});
  if (!updated) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }
  res.json({ success: true, data: updated });
});

app.get('/api/admin/settings', requireAdmin, (req, res) => {
  const { adminPasswordHash: _ph, sessionSecret: _ss, qamifyApiKey, ...rest } = getSettings();
  res.json({ success: true, data: { ...rest, supplierApiKey: qamifyApiKey || '' } });
});

app.put('/api/admin/settings', requireAdmin, (req, res) => {
  const updated = updateSettings(req.body || {});
  startAutoSync();
  const { adminPasswordHash: _ph, sessionSecret: _ss, qamifyApiKey, ...rest } = updated;
  res.json({ success: true, data: { ...rest, supplierApiKey: qamifyApiKey || '' } });
});

// ---------- CLEAN PAGE ROUTES ----------

function sendPage(res, filename) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.sendFile(path.join(PUBLIC_DIR, filename));
}

app.get('/product/:slug', (req, res) => sendPage(res, 'product.html'));
app.get('/checkout', (req, res) => sendPage(res, 'checkout.html'));
app.get('/orders', (req, res) => sendPage(res, 'orders.html'));
app.get('/admin', (req, res) => sendPage(res, 'admin.html'));
app.get('/', (req, res) => sendPage(res, 'index.html'));

// Clean fallback: any non-API page route (like /1, /2, /3, /4) serves Homepage instead of "Cannot GET"
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/') || /\.[a-z0-9]+$/i.test(req.path)) {
    return next();
  }
  return sendPage(res, 'index.html');
});

// Start server + immediate live sync
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🚀 Foxzen Digital storefront running at http://localhost:${PORT}`);
  console.log(`🔧 Admin Panel available at http://localhost:${PORT}/admin\n`);
  syncFromQamify().catch(() => {});
  startAutoSync();
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n❌ Port ${PORT} is already in use. Set a different PORT in .env or stop the existing process.\n`);
    process.exit(1);
  }
  throw err;
});
