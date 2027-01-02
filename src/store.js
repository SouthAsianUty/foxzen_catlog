const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { hashPassword } = require('./auth');

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : process.env.RAILWAY_VOLUME_MOUNT_PATH
    ? path.resolve(process.env.RAILWAY_VOLUME_MOUNT_PATH)
    : path.join(__dirname, '..', 'data');

function getStorageInfo() {
  const onRailway = Boolean(process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_PROJECT_ID);
  const hasVolume = onRailway
    ? Boolean(process.env.RAILWAY_VOLUME_MOUNT_PATH)
    : Boolean(process.env.RAILWAY_VOLUME_MOUNT_PATH || process.env.DATA_DIR);
  return {
    dataDir: DATA_DIR,
    onRailway,
    hasVolume,
    hasEnvPassword: Boolean(process.env.ADMIN_PASSWORD)
  };
}
const SEED_OVERRIDES_FILE = path.join(__dirname, '..', 'seed', 'overrides.json');
const SEED_CUSTOM_PRODUCTS_FILE = path.join(__dirname, '..', 'seed', 'custom-products.json');
const LOGOS_DIR = path.join(DATA_DIR, 'logos');
const CUSTOM_LOGOS_DIR = path.join(DATA_DIR, 'custom-logos');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const OVERRIDES_FILE = path.join(DATA_DIR, 'overrides.json');
const CUSTOM_PRODUCTS_FILE = path.join(DATA_DIR, 'custom-products.json');
const PRODUCT_ORDER_FILE = path.join(DATA_DIR, 'product-order.json');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const CATALOG_CACHE_FILE = path.join(DATA_DIR, 'catalog-cache.json');

function ensureDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(LOGOS_DIR, { recursive: true });
  fs.mkdirSync(CUSTOM_LOGOS_DIR, { recursive: true });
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
    customInrToUsdRate: 110,
    globalMarkupPercent: 25,
    roundInrPrices: true,
    showLiveTicker: true,
    showSupportWidget: true,
    showNewYearTheme: true,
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
    syncIntervalSeconds: 30,
    adminUsername: defaultUsername,
    adminPasswordHash: hashPassword(defaultPassword),
    passwordChangedInUi: false,
    sessionSecret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex')
  };
}

let settingsCache = null;
let overridesCache = null;
let customProductsCache = null;
let productOrderCache = null;
let ordersCache = null;

function initStore() {
  ensureDirs();
  console.log(`[FoxzenStore] Using DATA_DIR: ${DATA_DIR}`);
  const defaults = defaultSettings();
  const existing = readJson(SETTINGS_FILE, null);
  if (!existing) {
    settingsCache = defaults;
    writeJsonAtomic(SETTINGS_FILE, settingsCache);
  } else {
    settingsCache = { ...defaults, ...existing };
    if (!settingsCache.adminPasswordHash) {
      settingsCache.adminPasswordHash = defaults.adminPasswordHash;
    } else if (!existing.passwordChangedInUi && process.env.ADMIN_PASSWORD) {
      // Honor Railway ADMIN_PASSWORD env var until user overrides password inside Admin UI
      settingsCache.adminPasswordHash = hashPassword(process.env.ADMIN_PASSWORD);
    }
    if (process.env.SESSION_SECRET) {
      settingsCache.sessionSecret = process.env.SESSION_SECRET;
    } else if (!settingsCache.sessionSecret) {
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

  customProductsCache = readJson(CUSTOM_PRODUCTS_FILE, []);
  if (!Array.isArray(customProductsCache)) customProductsCache = [];
  const seedCustomProducts = readJson(SEED_CUSTOM_PRODUCTS_FILE, []);
  const deletedSeeds = new Set(
    Array.isArray(settingsCache.deletedSeedCustomIds) ? settingsCache.deletedSeedCustomIds : []
  );
  const existingCustomIds = new Set(customProductsCache.map((p) => String(p.id)));
  let mergedAnyCustom = false;
  if (Array.isArray(seedCustomProducts) && seedCustomProducts.length > 0) {
    // Insert any newly added seeded custom products that haven't been deleted by admin
    for (let i = seedCustomProducts.length - 1; i >= 0; i--) {
      const sp = seedCustomProducts[i];
      if (!sp || !sp.id) continue;
      const sid = String(sp.id);
      if (!existingCustomIds.has(sid) && !deletedSeeds.has(sid)) {
        customProductsCache.unshift(sp);
        existingCustomIds.add(sid);
        mergedAnyCustom = true;
      } else if (existingCustomIds.has(sid) && sp.videoUrl) {
        // Backfill newly added tutorial videoUrl on existing seeded products without touching prices/stock
        const existingItem = customProductsCache.find((x) => String(x.id) === sid);
        if (existingItem && existingItem.videoUrl === undefined) {
          existingItem.videoUrl = sp.videoUrl;
          mergedAnyCustom = true;
        }
      }
    }
  }
  if (!fs.existsSync(CUSTOM_PRODUCTS_FILE) || mergedAnyCustom) {
    writeJsonAtomic(CUSTOM_PRODUCTS_FILE, customProductsCache);
  }

  productOrderCache = readJson(PRODUCT_ORDER_FILE, []);
  if (!Array.isArray(productOrderCache)) productOrderCache = [];
  if (!fs.existsSync(PRODUCT_ORDER_FILE)) {
    writeJsonAtomic(PRODUCT_ORDER_FILE, productOrderCache);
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
    customInrToUsdRate: Number(s.customInrToUsdRate) || 110,
    showLiveTicker: Boolean(s.showLiveTicker),
    showSupportWidget: Boolean(s.showSupportWidget),
    showNewYearTheme: s.showNewYearTheme !== false,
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
    'customInrToUsdRate',
    'globalMarkupPercent',
    'roundInrPrices',
    'showLiveTicker',
    'showSupportWidget',
    'showNewYearTheme',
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
  if (next.customInrToUsdRate !== undefined) {
    const cRate = Number(next.customInrToUsdRate);
    next.customInrToUsdRate = Number.isFinite(cRate) && cRate > 0 ? cRate : 110;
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
    next.passwordChangedInUi = true;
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
  if (patch.customVideoUrl !== undefined) next.customVideoUrl = String(patch.customVideoUrl || '').trim();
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

// ---------- Custom Own Products ----------

function saveCustomImageDataUrl(fileKey, dataUrl, routePrefix) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif|svg\+xml));base64,(.+)$/i);
  if (!match) return null;
  const contentType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 5 * 1024 * 1024) {
    throw new Error('Image must be under 5 MB');
  }
  ensureDirs();
  const safeKey = String(fileKey).replace(/[^a-zA-Z0-9_-]/g, '');
  fs.writeFileSync(path.join(CUSTOM_LOGOS_DIR, `${safeKey}.bin`), buffer);
  fs.writeFileSync(
    path.join(CUSTOM_LOGOS_DIR, `${safeKey}.meta.json`),
    JSON.stringify({ contentType, updatedAt: Date.now() })
  );
  return `${routePrefix}/${safeKey}?v=${Date.now()}`;
}

function saveCustomLogoDataUrl(id, dataUrl) {
  return saveCustomImageDataUrl(id, dataUrl, '/api/custom-logo');
}

function saveCustomBannerDataUrl(id, dataUrl) {
  return saveCustomImageDataUrl(`${id}_banner`, dataUrl, '/api/custom-banner');
}

function readCustomLogoBuffer(id) {
  const safeId = String(id).replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId) return null;
  const dataFile = path.join(CUSTOM_LOGOS_DIR, `${safeId}.bin`);
  const metaFile = path.join(CUSTOM_LOGOS_DIR, `${safeId}.meta.json`);
  if (!fs.existsSync(dataFile) || !fs.existsSync(metaFile)) return null;
  try {
    const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
    return {
      buffer: fs.readFileSync(dataFile),
      contentType: meta.contentType || 'image/png'
    };
  } catch {
    return null;
  }
}

function normalizeBulkTiersInput(tiers, rate) {
  if (!Array.isArray(tiers)) return [];
  const r = Math.max(1, Number(rate) || 88);
  return tiers
    .map((t) => {
      const minQty = Math.max(2, Math.floor(Number(t?.minQty) || 0));
      if (!Number.isFinite(minQty) || minQty < 2) return null;
      const maxQtyRaw = t?.maxQty !== '' && t?.maxQty !== null && t?.maxQty !== undefined ? Math.floor(Number(t.maxQty)) : null;
      const maxQty = maxQtyRaw && Number.isFinite(maxQtyRaw) && maxQtyRaw >= minQty ? maxQtyRaw : null;
      let priceInr = t?.priceInr !== '' && t?.priceInr !== null && t?.priceInr !== undefined ? Number(t.priceInr) : null;
      let priceUsd = t?.priceUsd !== '' && t?.priceUsd !== null && t?.priceUsd !== undefined ? Number(t.priceUsd) : null;
      if (priceInr !== null && !Number.isFinite(priceInr)) priceInr = null;
      if (priceUsd !== null && !Number.isFinite(priceUsd)) priceUsd = null;
      if (priceInr === null && priceUsd === null) return null;
      if (priceInr !== null && priceUsd === null) priceUsd = Math.round((priceInr / r) * 100) / 100;
      if (priceUsd !== null && priceInr === null) priceInr = Math.ceil(priceUsd * r);
      return {
        minQty,
        maxQty,
        priceInr: Math.round(priceInr * 100) / 100,
        priceUsd: Math.round(priceUsd * 100) / 100
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.minQty - b.minQty);
}

function getCustomProducts() {
  if (!customProductsCache) initStore();
  return customProductsCache;
}

function normalizeFeaturesInput(val) {
  if (Array.isArray(val)) {
    return val.map((s) => String(s || '').trim()).filter(Boolean);
  }
  return String(val || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function slugifyCustom(name, id) {
  const base = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base ? `${base}-${String(id).slice(-4)}` : String(id);
}

function createCustomProduct(data) {
  const all = getCustomProducts();
  const name = String(data.name || '').trim();
  if (!name) throw new Error('Product name is required');

  const id = `own_${Date.now()}`;
  const validCats = ['ai', 'creative', 'productivity', 'streaming', 'vpn'];
  const category = validCats.includes(String(data.category || '').toLowerCase())
    ? String(data.category).toLowerCase()
    : 'ai';

  const rate = Math.max(1, Number(getSettings().customInrToUsdRate) || 110);
  let priceInr = data.priceInr !== '' && data.priceInr !== undefined && data.priceInr !== null ? Number(data.priceInr) : null;
  let priceUsd = data.priceUsd !== '' && data.priceUsd !== undefined && data.priceUsd !== null ? Number(data.priceUsd) : null;

  if (priceInr !== null && !Number.isFinite(priceInr)) priceInr = null;
  if (priceUsd !== null && !Number.isFinite(priceUsd)) priceUsd = null;
  if (priceInr === null && priceUsd === null) {
    priceInr = 199;
    priceUsd = Math.round((priceInr / rate) * 100) / 100;
  } else if (priceInr !== null && priceUsd === null) {
    priceUsd = Math.round((priceInr / rate) * 100) / 100;
  } else if (priceUsd !== null && priceInr === null) {
    priceInr = Math.ceil(priceUsd * rate);
  }

  let logoSrc = String(data.logoUrl || '').trim() || null;
  if (data.logoDataUrl) {
    const uploadedPath = saveCustomLogoDataUrl(id, data.logoDataUrl);
    if (uploadedPath) logoSrc = uploadedPath;
  }

  let bannerSrc = String(data.bannerUrl || '').trim() || null;
  if (data.bannerDataUrl) {
    const uploadedBanner = saveCustomBannerDataUrl(id, data.bannerDataUrl);
    if (uploadedBanner) bannerSrc = uploadedBanner;
  }

  const customSlug = String(data.slug || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');

  const now = new Date().toISOString();
  const item = {
    id,
    slug: customSlug || slugifyCustom(name, id),
    name,
    category,
    delivery: data.delivery === 'manual' ? 'manual' : 'auto',
    stock: Math.max(0, Math.floor(Number(data.stock) || 0)),
    soldCount: Math.max(0, Math.floor(Number(data.soldCount) || 0)),
    priceInr: Math.round(priceInr * 100) / 100,
    priceUsd: Math.round(priceUsd * 100) / 100,
    costUsd: Math.max(0, Number(data.costUsd) || 0),
    minQty: Math.max(1, Math.floor(Number(data.minQty) || 1)),
    maxQty: Math.max(1, Math.floor(Number(data.maxQty) || 100)),
    bulkTiers: normalizeBulkTiersInput(data.bulkTiers, rate),
    warrantyLabel: String(data.warrantyLabel || '').trim() || null,
    shortDescription: String(data.shortDescription || '').trim(),
    overview: String(data.overview || '').trim(),
    features: normalizeFeaturesInput(data.features),
    setupGuide: String(data.setupGuide || '').trim(),
    terms: String(data.terms || '').trim(),
    customNotes: String(data.customNotes || '').trim(),
    videoUrl: String(data.videoUrl || '').trim(),
    logoSrc,
    bannerSrc,
    featured: Boolean(data.featured),
    hidden: Boolean(data.hidden),
    createdAt: now,
    updatedAt: now
  };

  all.unshift(item);
  customProductsCache = all;
  writeJsonAtomic(CUSTOM_PRODUCTS_FILE, customProductsCache);
  return item;
}

function updateCustomProduct(id, patch) {
  const all = getCustomProducts();
  const idx = all.findIndex((p) => String(p.id) === String(id));
  if (idx === -1) return null;
  const cur = all[idx];
  const next = { ...cur };
  const rate = Math.max(1, Number(getSettings().customInrToUsdRate) || 110);

  if (patch.name !== undefined && String(patch.name).trim()) {
    next.name = String(patch.name).trim();
  }
  if (patch.customName !== undefined && String(patch.customName).trim()) {
    next.name = String(patch.customName).trim();
  }

  const validCats = ['ai', 'creative', 'productivity', 'streaming', 'vpn'];
  const catCandidate = patch.category || patch.customCategory;
  if (catCandidate && validCats.includes(String(catCandidate).toLowerCase())) {
    next.category = String(catCandidate).toLowerCase();
  }

  const delCandidate = patch.delivery || patch.customDelivery;
  if (delCandidate === 'manual' || delCandidate === 'auto') {
    next.delivery = delCandidate;
  }

  if (patch.stock !== undefined && patch.stock !== '') {
    const s = Math.floor(Number(patch.stock));
    if (Number.isFinite(s) && s >= 0) next.stock = s;
  }
  if (patch.soldCount !== undefined && patch.soldCount !== '') {
    const sc = Math.floor(Number(patch.soldCount));
    if (Number.isFinite(sc) && sc >= 0) next.soldCount = sc;
  }
  if (patch.costUsd !== undefined && patch.costUsd !== '') {
    const c = Number(patch.costUsd);
    if (Number.isFinite(c) && c >= 0) next.costUsd = Math.round(c * 100) / 100;
  }

  const inrIn = patch.priceInr !== undefined ? patch.priceInr : patch.customPriceInr;
  const usdIn = patch.priceUsd !== undefined ? patch.priceUsd : patch.customPriceUsd;
  const hasInr = inrIn !== undefined && inrIn !== '' && inrIn !== null && Number.isFinite(Number(inrIn));
  const hasUsd = usdIn !== undefined && usdIn !== '' && usdIn !== null && Number.isFinite(Number(usdIn));

  if (hasInr && hasUsd) {
    next.priceInr = Math.round(Number(inrIn) * 100) / 100;
    next.priceUsd = Math.round(Number(usdIn) * 100) / 100;
  } else if (hasInr) {
    next.priceInr = Math.round(Number(inrIn) * 100) / 100;
    if (usdIn === '' || usdIn === null) {
      next.priceUsd = Math.round((next.priceInr / rate) * 100) / 100;
    }
  } else if (hasUsd) {
    next.priceUsd = Math.round(Number(usdIn) * 100) / 100;
    if (inrIn === '' || inrIn === null) {
      next.priceInr = Math.ceil(next.priceUsd * rate);
    }
  }

  if (patch.warrantyLabel !== undefined || patch.customWarrantyLabel !== undefined) {
    const w = String(patch.warrantyLabel ?? patch.customWarrantyLabel ?? '').trim();
    next.warrantyLabel = w || null;
  }
  if (patch.shortDescription !== undefined || patch.customShortDescription !== undefined) {
    next.shortDescription = String(patch.shortDescription ?? patch.customShortDescription ?? '').trim();
  }
  if (patch.overview !== undefined || patch.customOverview !== undefined) {
    next.overview = String(patch.overview ?? patch.customOverview ?? '').trim();
  }
  if (patch.features !== undefined || patch.customFeatures !== undefined) {
    next.features = normalizeFeaturesInput(patch.features ?? patch.customFeatures);
  }
  if (patch.setupGuide !== undefined || patch.customSetupGuide !== undefined) {
    next.setupGuide = String(patch.setupGuide ?? patch.customSetupGuide ?? '').trim();
  }
  if (patch.terms !== undefined || patch.customTerms !== undefined) {
    next.terms = String(patch.terms ?? patch.customTerms ?? '').trim();
  }
  if (patch.customNotes !== undefined) {
    next.customNotes = String(patch.customNotes || '').trim();
  }
  if (patch.videoUrl !== undefined || patch.customVideoUrl !== undefined) {
    next.videoUrl = String(patch.videoUrl ?? patch.customVideoUrl ?? '').trim();
  }
  if (patch.minQty !== undefined && patch.minQty !== '') {
    const mq = Math.floor(Number(patch.minQty));
    if (Number.isFinite(mq) && mq >= 1) next.minQty = mq;
  }
  if (patch.maxQty !== undefined && patch.maxQty !== '') {
    const mx = Math.floor(Number(patch.maxQty));
    if (Number.isFinite(mx) && mx >= 1) next.maxQty = mx;
  }
  if (patch.bulkTiers !== undefined) {
    next.bulkTiers = normalizeBulkTiersInput(patch.bulkTiers, rate);
  }
  if (patch.slug !== undefined && String(patch.slug).trim()) {
    const cleanedSlug = String(patch.slug)
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (cleanedSlug) next.slug = cleanedSlug;
  }
  if (patch.featured !== undefined) next.featured = Boolean(patch.featured);
  if (patch.hidden !== undefined) next.hidden = Boolean(patch.hidden);

  if (patch.logoUrl !== undefined && String(patch.logoUrl).trim()) {
    next.logoSrc = String(patch.logoUrl).trim();
  }
  if (patch.logoDataUrl) {
    const uploadedPath = saveCustomLogoDataUrl(cur.id, patch.logoDataUrl);
    if (uploadedPath) next.logoSrc = uploadedPath;
  }
  if (patch.removeBanner) {
    next.bannerSrc = null;
  }
  if (patch.bannerUrl !== undefined && String(patch.bannerUrl).trim()) {
    next.bannerSrc = String(patch.bannerUrl).trim();
  }
  if (patch.bannerDataUrl) {
    const uploadedBanner = saveCustomBannerDataUrl(cur.id, patch.bannerDataUrl);
    if (uploadedBanner) next.bannerSrc = uploadedBanner;
  }

  next.updatedAt = new Date().toISOString();
  all[idx] = next;
  customProductsCache = all;
  writeJsonAtomic(CUSTOM_PRODUCTS_FILE, customProductsCache);
  return next;
}

function deleteCustomProduct(id) {
  const all = getCustomProducts();
  const idx = all.findIndex((p) => String(p.id) === String(id));
  if (idx === -1) return false;
  all.splice(idx, 1);
  customProductsCache = all;
  writeJsonAtomic(CUSTOM_PRODUCTS_FILE, customProductsCache);

  // Track deleted seeded IDs so redeploy doesn't resurrect deleted seed products
  const s = getSettings();
  const delSet = new Set(Array.isArray(s.deletedSeedCustomIds) ? s.deletedSeedCustomIds : []);
  delSet.add(String(id));
  s.deletedSeedCustomIds = Array.from(delSet);
  writeJsonAtomic(SETTINGS_FILE, s);
  return true;
}

function getProductOrder() {
  if (!productOrderCache) initStore();
  return productOrderCache;
}

function saveProductOrder(ids) {
  const seen = new Set();
  const clean = [];
  for (const rawId of Array.isArray(ids) ? ids : []) {
    const id = String(rawId || '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    clean.push(id);
  }
  productOrderCache = clean;
  writeJsonAtomic(PRODUCT_ORDER_FILE, productOrderCache);
  return productOrderCache;
}

module.exports = {
  DATA_DIR,
  LOGOS_DIR,
  CUSTOM_LOGOS_DIR,
  getStorageInfo,
  initStore,
  getSettings,
  getPublicSettings,
  updateSettings,
  getOverrides,
  setProductOverride,
  bulkUpdateOverrides,
  getCustomProducts,
  createCustomProduct,
  updateCustomProduct,
  deleteCustomProduct,
  readCustomLogoBuffer,
  getProductOrder,
  saveProductOrder,
  getOrders,
  getOrderByCode,
  createOrder,
  updateOrder,
  saveCatalogCache,
  loadCatalogCache
};
