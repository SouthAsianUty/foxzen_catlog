const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { hashPassword } = require('./auth');

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(__dirname, '..', 'data');
const SEED_OVERRIDES_FILE = path.join(__dirname, '..', 'seed', 'overrides.json');
const LOGOS_DIR = path.join(DATA_DIR, 'logos');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const OVERRIDES_FILE = path.join(DATA_DIR, 'overrides.json');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const CATALOG_CACHE_FILE = path.join(DATA_DIR, 'catalog-cache.json');

function ensureDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(LOGOS_DIR, { recursive: true });
}

function readJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath, data) {
  ensureDirs();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function defaultSettings() {
  const defaultUsername = process.env.ADMIN_USERNAME || 'admin';
  const defaultPassword = process.env.ADMIN_PASSWORD || 'foxzen123';
  return {
    brandName: 'Foxzen Digital',
    brandTagline: 'Smart Tools for Your Digital Life',
    heroEyebrow: 'Premium AI & software subscriptions',
    heroSubtitle:
      'Instant access to the best digital products, designed to make your work, creativity, and productivity seamless.',
    supportTelegram: 'FOXZEN_DIGITAL',
    telegramChannel: 'FoxzenDigital',
    whatsappNumber: '918081031163',
    whatsappCommunityUrl: 'https://chat.whatsapp.com/EQwrdp89vHj9uGLPxG7I6w',
    supportEmail: 'support@foxzendigital.com',
    defaultCurrency: 'INR',
    usdToInrRate: 88,
    globalMarkupPercent: 25,
    roundInrPrices: true,
    showLiveTicker: true,
    showSupportWidget: true,
    upiId: 'BHARATPE2I0O0R3G8S33780@unitype',
    upiName: 'MANISH CHAUHAN',
    upiQrImage: '/assets/payment-qr.png',
    binancePayId: '717053382',
    binancePayName: 'User-c034c',
    usdtTrc20: '',
    btcAddress: '',
    solAddress: '',
    qamifyApiKey: process.env.QAMIFY_API_KEY || '',
    syncMode: 'auto', // 'auto' (public catalog) | 'reseller_api'
    syncIntervalSeconds: 60,
    adminUsername: defaultUsername,
    adminPasswordHash: hashPassword(defaultPassword),
    sessionSecret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex')
  };
}

let settingsCache = null;
let overridesCache = null;
let ordersCache = null;

function initStore() {
  ensureDirs();
  const defaults = defaultSettings();
  const existing = readJson(SETTINGS_FILE, null);
  if (!existing) {
    settingsCache = defaults;
    writeJsonAtomic(SETTINGS_FILE, settingsCache);
  } else {
    settingsCache = { ...defaults, ...existing };
    if (!settingsCache.adminPasswordHash) {
      settingsCache.adminPasswordHash = defaults.adminPasswordHash;
    }
    if (!settingsCache.sessionSecret) {
      settingsCache.sessionSecret = defaults.sessionSecret;
    }
    writeJsonAtomic(SETTINGS_FILE, settingsCache);
  }

  if (!fs.existsSync(OVERRIDES_FILE)) {
    const seedOverrides = readJson(SEED_OVERRIDES_FILE, {});
    overridesCache = seedOverrides;
    writeJsonAtomic(OVERRIDES_FILE, overridesCache);
  } else {
    overridesCache = readJson(OVERRIDES_FILE, {});
  }

  ordersCache = readJson(ORDERS_FILE, []);
  if (!fs.existsSync(ORDERS_FILE)) {
    writeJsonAtomic(ORDERS_FILE, ordersCache);
  }
}

function getSettings() {
  if (!settingsCache) initStore();
  return settingsCache;
}

function getPublicSettings() {
  const s = getSettings();
  return {
    brandName: s.brandName,
    brandTagline: s.brandTagline,
    heroEyebrow: s.heroEyebrow,
    heroSubtitle: s.heroSubtitle,
    supportTelegram: s.supportTelegram,
    telegramChannel: s.telegramChannel,
    whatsappNumber: s.whatsappNumber,
    whatsappCommunityUrl: s.whatsappCommunityUrl || '',
    supportEmail: s.supportEmail,
    defaultCurrency: s.defaultCurrency,
    usdToInrRate: Number(s.usdToInrRate) || 88,
    showLiveTicker: Boolean(s.showLiveTicker),
    showSupportWidget: Boolean(s.showSupportWidget),
    upiId: s.upiId,
    upiName: s.upiName,
    upiQrImage: s.upiQrImage || '',
    binancePayId: s.binancePayId,
    binancePayName: s.binancePayName || '',
    usdtTrc20: s.usdtTrc20,
    btcAddress: s.btcAddress,
    solAddress: s.solAddress
  };
}

function updateSettings(patch) {
  const current = getSettings();
  const next = { ...current };
  const allowedFields = [
    'brandName',
    'brandTagline',
    'heroEyebrow',
    'heroSubtitle',
    'supportTelegram',
    'telegramChannel',
    'whatsappNumber',
    'whatsappCommunityUrl',
    'supportEmail',
    'defaultCurrency',
    'usdToInrRate',
    'globalMarkupPercent',
    'roundInrPrices',
    'showLiveTicker',
    'showSupportWidget',
    'upiId',
    'upiName',
    'upiQrImage',
    'binancePayId',
    'binancePayName',
    'usdtTrc20',
    'btcAddress',
    'solAddress',
    'qamifyApiKey',
    'syncMode',
    'syncIntervalSeconds',
    'adminUsername'
  ];

  for (const field of allowedFields) {
    if (patch[field] !== undefined) {
      next[field] = patch[field];
    }
  }

  if (patch.supplierApiKey !== undefined && patch.qamifyApiKey === undefined) {
    next.qamifyApiKey = String(patch.supplierApiKey || '').trim();
  }
  if (next.usdToInrRate !== undefined) {
    const rate = Number(next.usdToInrRate);
    next.usdToInrRate = Number.isFinite(rate) && rate > 0 ? rate : 88;
  }
  if (next.globalMarkupPercent !== undefined) {
    const pct = Number(next.globalMarkupPercent);
    next.globalMarkupPercent = Number.isFinite(pct) && pct >= 0 ? pct : 0;
  }
  if (next.syncIntervalSeconds !== undefined) {
    const sec = Number(next.syncIntervalSeconds);
    next.syncIntervalSeconds = Number.isFinite(sec) && sec >= 15 ? sec : 60;
  }
  if (patch.newPassword && String(patch.newPassword).trim().length >= 4) {
    next.adminPasswordHash = hashPassword(String(patch.newPassword).trim());
  }

  settingsCache = next;
  writeJsonAtomic(SETTINGS_FILE, settingsCache);
  return settingsCache;
}

function getOverrides() {
  if (!overridesCache) initStore();
  return overridesCache;
}

function sanitizeOverridePatch(patch, existing = {}) {
  const next = { ...existing };

  if (patch.customPriceInr !== undefined) {
    if (patch.customPriceInr === '' || patch.customPriceInr === null) {
      next.customPriceInr = null;
    } else {
      const val = Number(patch.customPriceInr);
      next.customPriceInr = Number.isFinite(val) && val >= 0 ? Math.round(val * 100) / 100 : null;
    }
  }

  if (patch.customPriceUsd !== undefined) {
    if (patch.customPriceUsd === '' || patch.customPriceUsd === null) {
      next.customPriceUsd = null;
    } else {
      const val = Number(patch.customPriceUsd);
      next.customPriceUsd = Number.isFinite(val) && val >= 0 ? Math.round(val * 100) / 100 : null;
    }
  }

  if (patch.hidden !== undefined) next.hidden = Boolean(patch.hidden);
  if (patch.featured !== undefined) next.featured = Boolean(patch.featured);
  if (patch.customName !== undefined) next.customName = String(patch.customName || '').trim();
  if (patch.customShortDescription !== undefined) {
    next.customShortDescription = String(patch.customShortDescription || '').trim();
  }
  if (patch.customOverview !== undefined) {
    next.customOverview = String(patch.customOverview || '').trim();
  }
  if (patch.customFeatures !== undefined) {
    if (patch.customFeatures === null) {
      next.customFeatures = null;
    } else if (Array.isArray(patch.customFeatures)) {
      const cleaned = patch.customFeatures.map((s) => String(s || '').trim()).filter(Boolean);
      next.customFeatures = cleaned.length ? cleaned : null;
    } else {
      const lines = String(patch.customFeatures || '')
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      next.customFeatures = lines.length ? lines : null;
    }
  }
  if (patch.customSetupGuide !== undefined) {
    next.customSetupGuide = String(patch.customSetupGuide || '').trim();
  }
  if (patch.customTerms !== undefined) {
    next.customTerms = String(patch.customTerms || '').trim();
  }
  if (patch.customWarrantyLabel !== undefined) {
    next.customWarrantyLabel = String(patch.customWarrantyLabel || '').trim();
  }
  if (patch.customCategory !== undefined) {
    const validCats = ['', 'ai', 'creative', 'productivity', 'streaming', 'vpn'];
    const c = String(patch.customCategory || '').trim().toLowerCase();
    next.customCategory = validCats.includes(c) ? c : '';
  }
  if (patch.customDelivery !== undefined) {
    const d = String(patch.customDelivery || '').trim().toLowerCase();
    next.customDelivery = ['auto', 'manual'].includes(d) ? d : '';
  }
  if (patch.customNotes !== undefined) next.customNotes = String(patch.customNotes || '').trim();
  next.updatedAt = new Date().toISOString();
  return next;
}

function setProductOverride(productId, patch) {
  const all = getOverrides();
  const key = String(productId);
  all[key] = sanitizeOverridePatch(patch, all[key] || {});
  overridesCache = all;
  writeJsonAtomic(OVERRIDES_FILE, overridesCache);
  return all[key];
}

function bulkUpdateOverrides(items) {
  const all = getOverrides();
  for (const item of items) {
    if (!item || item.productId === undefined) continue;
    const key = String(item.productId);
    all[key] = sanitizeOverridePatch(item, all[key] || {});
  }
  overridesCache = all;
  writeJsonAtomic(OVERRIDES_FILE, overridesCache);
  return all;
}

function getOrders() {
  if (!ordersCache) initStore();
  return ordersCache;
}

function getOrderByCode(code) {
  const normalized = String(code || '').trim().toUpperCase();
  return getOrders().find((o) => o.code.toUpperCase() === normalized) || null;
}

function createOrder(orderData) {
  const all = getOrders();
  const randomDigits = crypto.randomInt(100000, 999999);
  const code = `FXZ-${randomDigits}`;
  const now = new Date().toISOString();
  const order = {
    code,
    productId: orderData.productId,
    productName: orderData.productName,
    productSlug: orderData.productSlug || '',
    category: orderData.category || 'ai',
    delivery: orderData.delivery || 'auto',
    qty: Math.max(1, Number(orderData.qty) || 1),
    currency: orderData.currency === 'USD' ? 'USD' : 'INR',
    unitPrice: Number(orderData.unitPrice) || 0,
    totalAmount: Number(orderData.totalAmount) || 0,
    unitCostUsd: Number(orderData.unitCostUsd) || 0,
    customerName: String(orderData.customerName || '').trim(),
    customerEmail: String(orderData.customerEmail || '').trim(),
    customerContact: String(orderData.customerContact || '').trim(),
    deliveryInput: String(orderData.deliveryInput || '').trim(),
    paymentMethod: String(orderData.paymentMethod || 'upi').trim(),
    paymentRef: String(orderData.paymentRef || '').trim(),
    status: 'pending',
    deliveredCredentials: '',
    adminNotes: '',
    createdAt: now,
    updatedAt: now
  };
  all.unshift(order);
  ordersCache = all;
  writeJsonAtomic(ORDERS_FILE, ordersCache);
  return order;
}

function updateOrder(code, patch) {
  const all = getOrders();
  const idx = all.findIndex((o) => o.code.toUpperCase() === String(code || '').toUpperCase());
  if (idx === -1) return null;
  const current = all[idx];
  const validStatuses = ['pending', 'paid', 'delivered', 'cancelled'];
  const next = {
    ...current,
    status: validStatuses.includes(patch.status) ? patch.status : current.status,
    deliveredCredentials:
      patch.deliveredCredentials !== undefined
        ? String(patch.deliveredCredentials)
        : current.deliveredCredentials,
    adminNotes: patch.adminNotes !== undefined ? String(patch.adminNotes) : current.adminNotes,
    paymentRef: patch.paymentRef !== undefined ? String(patch.paymentRef) : current.paymentRef,
    updatedAt: new Date().toISOString()
  };
  all[idx] = next;
  ordersCache = all;
  writeJsonAtomic(ORDERS_FILE, ordersCache);
  return next;
}

function saveCatalogCache(payload) {
  writeJsonAtomic(CATALOG_CACHE_FILE, payload);
}

function loadCatalogCache() {
  return readJson(CATALOG_CACHE_FILE, null);
}

module.exports = {
  DATA_DIR,
  LOGOS_DIR,
  initStore,
  getSettings,
  getPublicSettings,
  updateSettings,
  getOverrides,
  setProductOverride,
  bulkUpdateOverrides,
  getOrders,
  getOrderByCode,
  createOrder,
  updateOrder,
  saveCatalogCache,
  loadCatalogCache
};
