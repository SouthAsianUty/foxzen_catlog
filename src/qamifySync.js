const fs = require('fs');
const path = require('path');
const {
  LOGOS_DIR,
  getSettings,
  getOverrides,
  getCustomProducts,
  getProductOrder,
  saveCatalogCache,
  loadCatalogCache
} = require('./store');
const { computeProductPricing } = require('./pricing');

const QAMIFY_PUBLIC_CATALOG_URL = 'https://qamify.co/api/catalog';
const QAMIFY_ORIGIN = 'https://qamify.co';
const QAMIFY_RESELLER_PRODUCTS_URL = 'https://api.qamify.co/v1/products';

let catalogState = {
  products: [],
  bundles: [],
  stats: {
    totalProducts: 0,
    totalBundles: 0,
    unitsSold: 0,
    ordersTotal: 0
  },
  syncedAt: null,
  source: 'none',
  lastError: null,
  syncing: false
};

let syncTimer = null;

function slugify(name, id) {
  const clean = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || `product-${id}`;
}

function sanitizeBrandText(text, settings) {
  if (!text || typeof text !== 'string') return '';
  const brand = settings.brandName || 'Foxzen Digital';
  const supportTg = settings.supportTelegram
    ? `@${String(settings.supportTelegram).replace(/^@/, '')}`
    : `${brand} Support`;
  const channelTg = settings.telegramChannel
    ? `@${String(settings.telegramChannel).replace(/^@/, '')}`
    : brand;

  return text
    .replace(/@qamify_support/gi, supportTg)
    .replace(/@qamify_bot/gi, channelTg)
    .replace(/https?:\/\/t\.me\/qamify_support/gi, `https://t.me/${String(settings.supportTelegram || '').replace(/^@/, '')}`)
    .replace(/https?:\/\/t\.me\/qamify_bot[^\s]*/gi, `https://t.me/${String(settings.telegramChannel || '').replace(/^@/, '')}`)
    .replace(/https?:\/\/qamify\.co/gi, '')
    .replace(/\bqamify\.co\b/gi, brand)
    .replace(/\bQamify\b/gi, brand);
}

function normalizeCategory(cat) {
  const c = String(cat || '').toLowerCase().trim();
  if (['ai', 'creative', 'productivity', 'streaming', 'vpn'].includes(c)) return c;
  if (c.includes('design') || c.includes('video')) return 'creative';
  if (c.includes('stream')) return 'streaming';
  if (c.includes('vpn') || c.includes('security')) return 'vpn';
  if (c.includes('prod')) return 'productivity';
  return 'ai';
}

function getCategoryMeta(cat) {
  const map = {
    ai: { label: 'AI Tools', shortLabel: 'AI tools', color: '#7C3AED', soft: '#F5F3FF' },
    creative: { label: 'Design & Video', shortLabel: 'Design & video', color: '#EC4899', soft: '#FDF2F8' },
    productivity: { label: 'Productivity', shortLabel: 'Productivity', color: '#0EA5E9', soft: '#F0F9FF' },
    streaming: { label: 'Streaming', shortLabel: 'Streaming', color: '#F97316', soft: '#FFF7ED' },
    vpn: { label: 'VPN', shortLabel: 'VPN & security', color: '#10B981', soft: '#ECFDF5' }
  };
  return map[cat] || map.ai;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent': 'FoxzenDigital-CatalogSync/1.0',
        Accept: 'application/json',
        ...(options.headers || {})
      }
    });
  } finally {
    clearTimeout(timer);
  }
}

async function syncFromQamify() {
  if (catalogState.syncing) return catalogState;
  catalogState.syncing = true;
  const settings = getSettings();

  try {
    const res = await fetchWithTimeout(QAMIFY_PUBLIC_CATALOG_URL, {}, 15000);
    if (!res.ok) {
      throw new Error(`Qamify catalog responded with HTTP ${res.status}`);
    }
    const json = await res.json();
    const data = json.data || json;
    let products = Array.isArray(data.products) ? data.products : [];
    const bundles = Array.isArray(data.bundles) ? data.bundles : [];
    const stats = data.stats || {};
    let source = 'public_catalog';

    // Optional Reseller API v1 overlay for live wholesale cost & reseller stock
    if (settings.qamifyApiKey && settings.syncMode === 'reseller_api') {
      try {
        const apiRes = await fetchWithTimeout(
          QAMIFY_RESELLER_PRODUCTS_URL,
          {
            headers: {
              Authorization: `Bearer ${settings.qamifyApiKey}`,
              'X-API-Key': settings.qamifyApiKey
            }
          },
          12000
        );
        if (apiRes.ok) {
          const apiJson = await apiRes.json();
          const apiList = Array.isArray(apiJson.data)
            ? apiJson.data
            : Array.isArray(apiJson.products)
              ? apiJson.products
              : [];
          if (apiList.length > 0) {
            const byId = new Map(apiList.map((p) => [String(p.id), p]));
            products = products.map((p) => {
              const rp = byId.get(String(p.id));
              if (!rp) return p;
              const priceCents = rp.priceCents ?? rp.price_cents;
              const wholesaleUsd =
                priceCents !== undefined ? Number(priceCents) / 100 : Number(rp.price ?? p.basePrice);
              return {
                ...p,
                basePrice: Number.isFinite(wholesaleUsd) ? wholesaleUsd : p.basePrice,
                stock: rp.stock !== undefined ? Number(rp.stock) : p.stock,
                inStock: rp.inStock !== undefined ? Boolean(rp.inStock) : p.inStock
              };
            });
            source = 'reseller_api';
          }
        }
      } catch (apiErr) {
        console.warn('[FoxzenSync] Reseller API overlay skipped:', apiErr.message);
      }
    }

    const syncedAt = new Date().toISOString();
    catalogState = {
      products,
      bundles,
      stats: {
        totalProducts: products.length,
        totalBundles: bundles.length,
        unitsSold: Number(stats.unitsSold) || 0,
        ordersTotal: Number(stats.ordersTotal) || 0
      },
      syncedAt,
      source,
      lastError: null,
      syncing: false
    };

    saveCatalogCache({
      products: catalogState.products,
      bundles: catalogState.bundles,
      stats: catalogState.stats,
      syncedAt: catalogState.syncedAt,
      source: catalogState.source
    });

    console.log(
      `[FoxzenSync] Synced ${products.length} live products from Qamify (${source}) at ${syncedAt}`
    );
  } catch (err) {
    catalogState.lastError = err.message;
    catalogState.syncing = false;
    console.error('[FoxzenSync] Live sync failed:', err.message);

    if (catalogState.products.length === 0) {
      const cached = loadCatalogCache();
      if (cached && Array.isArray(cached.products)) {
        catalogState = {
          ...catalogState,
          products: cached.products,
          bundles: cached.bundles || [],
          stats: cached.stats || catalogState.stats,
          syncedAt: cached.syncedAt,
          source: cached.source || 'cache'
        };
      }
    }
  }

  return catalogState;
}

function hydrateFromCacheFirst() {
  const cached = loadCatalogCache();
  if (cached && Array.isArray(cached.products) && cached.products.length > 0) {
    catalogState = {
      products: cached.products,
      bundles: cached.bundles || [],
      stats: cached.stats || catalogState.stats,
      syncedAt: cached.syncedAt || null,
      source: cached.source || 'cache',
      lastError: null,
      syncing: false
    };
  }
}

function startAutoSync() {
  if (syncTimer) clearInterval(syncTimer);
  const settings = getSettings();
  const intervalMs = Math.max(15, Number(settings.syncIntervalSeconds) || 30) * 1000;
  syncTimer = setInterval(() => {
    syncFromQamify().catch(() => {});
  }, intervalMs);
}

function triggerSyncIfStale() {
  if (catalogState.syncing) return;
  const settings = getSettings();
  const maxAgeMs = Math.max(15, Number(settings.syncIntervalSeconds) || 30) * 1000;
  const lastMs = catalogState.syncedAt ? new Date(catalogState.syncedAt).getTime() : 0;
  if (!lastMs || Date.now() - lastMs >= maxAgeMs) {
    syncFromQamify().catch(() => {});
  }
}

function transformProduct(raw, override, settings, includeAdminFields = false) {
  const pricing = computeProductPricing(raw, override, settings);
  const category = normalizeCategory(override.customCategory || raw.category);
  const catMeta = getCategoryMeta(category);
  const slug = raw.url
    ? String(raw.url).replace(/^\/product\//, '').replace(/^\/+/, '')
    : slugify(raw.name, raw.id);

  const displayName = override.customName || raw.name;
  const cleanShortDesc = sanitizeBrandText(
    override.customShortDescription || raw.shortDescription || raw.overview || '',
    settings
  );
  const cleanOverview = sanitizeBrandText(
    override.customOverview || raw.overview || '',
    settings
  );
  const cleanSetupGuide = sanitizeBrandText(
    override.customSetupGuide || raw.setupGuide || '',
    settings
  );
  const cleanTerms = sanitizeBrandText(
    override.customTerms || raw.terms || '',
    settings
  );
  const rawFeatures =
    Array.isArray(override.customFeatures) && override.customFeatures.length > 0
      ? override.customFeatures
      : Array.isArray(raw.features)
        ? raw.features
        : [];
  const cleanFeatures = rawFeatures
    .map((f) => sanitizeBrandText(String(f), settings))
    .filter(Boolean);
  const effectiveDelivery =
    override.customDelivery === 'manual' || override.customDelivery === 'auto'
      ? override.customDelivery
      : raw.delivery === 'manual'
        ? 'manual'
        : 'auto';
  const effectiveWarranty =
    override.customWarrantyLabel || raw.warrantyLabel || null;

  const stockCount = Number(raw.stock) || 0;
  const inStock = Boolean(raw.inStock) && stockCount > 0;
  const lowStock = inStock && stockCount <= 5;
  const logoSrc = raw.logo && raw.logo.src ? `/api/logo/${raw.id}` : null;

  const baseObj = {
    id: raw.id,
    slug,
    url: `/product/${slug}`,
    name: displayName,
    originalName: raw.name,
    shortDescription: cleanShortDesc,
    overview: cleanOverview,
    features: cleanFeatures,
    setupGuide: cleanSetupGuide,
    terms: cleanTerms,
    customNotes: override.customNotes || '',
    videoUrl: override.customVideoUrl || '',
    category,
    categoryLabel: catMeta.label,
    categoryShortLabel: catMeta.shortLabel,
    categoryColor: catMeta.color,
    categorySoft: catMeta.soft,
    delivery: effectiveDelivery,
    inStock,
    lowStock,
    stock: stockCount,
    soldCount: Number(raw.soldCount) || 0,
    minQty: Math.max(1, Number(raw.minQty) || 1),
    maxQty: Math.max(1, Number(raw.maxQty) || 100),
    warrantyDays: Number(raw.warrantyDays) || 0,
    warrantyHours: Number(raw.warrantyHours) || 0,
    warrantyLabel: effectiveWarranty,
    flashEndsAt: raw.flashEndsAt || null,
    emoji: raw.emoji || '✨',
    logoSrc,
    featured: Boolean(override.featured),
    priceInr: pricing.priceInr,
    priceUsd: pricing.priceUsd,
    bulkTiers: pricing.bulkTiers,
    liveSynced: true
  };

  if (includeAdminFields) {
    return {
      ...baseObj,
      hidden: Boolean(override.hidden),
      customName: override.customName || '',
      customShortDescription: override.customShortDescription || '',
      customOverview: override.customOverview || '',
      customFeatures: Array.isArray(override.customFeatures) ? override.customFeatures : null,
      customSetupGuide: override.customSetupGuide || '',
      customTerms: override.customTerms || '',
      customWarrantyLabel: override.customWarrantyLabel || '',
      customCategory: override.customCategory || '',
      customDelivery: override.customDelivery || '',
      customVideoUrl: override.customVideoUrl || '',
      baseUsd: pricing.baseUsd,
      costInr: pricing.costInr,
      autoUsd: pricing.autoUsd,
      autoInr: pricing.autoInr,
      profitUsd: pricing.profitUsd,
      profitInr: pricing.profitInr,
      marginPercent: pricing.marginPercent,
      hasCustomPrice: pricing.hasCustomPrice,
      customPriceInr: pricing.customPriceInr,
      customPriceUsd: pricing.customPriceUsd,
      overrideUpdatedAt: override.updatedAt || null
    };
  }

  return baseObj;
}

function transformCustomProduct(item, settings, includeAdminFields = false) {
  const category = normalizeCategory(item.category);
  const catMeta = getCategoryMeta(category);
  const stockCount = Math.max(0, Number(item.stock) || 0);
  const inStock = stockCount > 0;
  const lowStock = inStock && stockCount <= 5;
  const rate = Math.max(1, Number(settings.usdToInrRate) || 88);
  const baseUsd = Math.max(0, Number(item.costUsd) || 0);
  const costInr = Math.round(baseUsd * rate * 100) / 100;
  const priceInr = Number(item.priceInr) || 0;
  const priceUsd = Number(item.priceUsd) || Math.round((priceInr / rate) * 100) / 100;
  const profitInr = Math.round((priceInr - costInr) * 100) / 100;
  const profitUsd = Math.round((priceUsd - baseUsd) * 100) / 100;
  const marginPercent = baseUsd > 0 ? Math.round((profitUsd / baseUsd) * 100) : 100;

  const baseObj = {
    id: item.id,
    slug: item.slug,
    url: `/product/${item.slug}`,
    name: item.name,
    originalName: item.name,
    shortDescription: item.shortDescription || item.overview || '',
    overview: item.overview || item.shortDescription || '',
    features: Array.isArray(item.features) ? item.features : [],
    setupGuide: item.setupGuide || '',
    terms: item.terms || '',
    customNotes: item.customNotes || '',
    videoUrl: item.videoUrl || '',
    category,
    categoryLabel: catMeta.label,
    categoryShortLabel: catMeta.shortLabel,
    categoryColor: catMeta.color,
    categorySoft: catMeta.soft,
    delivery: item.delivery === 'manual' ? 'manual' : 'auto',
    inStock,
    lowStock,
    stock: stockCount,
    soldCount: Math.max(0, Number(item.soldCount) || 0),
    minQty: Math.max(1, Number(item.minQty) || 1),
    maxQty: Math.max(1, Number(item.maxQty) || 100),
    warrantyDays: 0,
    warrantyHours: 0,
    warrantyLabel: item.warrantyLabel || null,
    flashEndsAt: null,
    emoji: '✨',
    logoSrc: item.logoSrc || `/api/custom-logo/${item.id}`,
    bannerSrc: item.bannerSrc || null,
    featured: Boolean(item.featured),
    priceInr,
    priceUsd,
    bulkTiers: Array.isArray(item.bulkTiers) ? item.bulkTiers : [],
    liveSynced: false,
    isCustom: true
  };

  if (includeAdminFields) {
    return {
      ...baseObj,
      hidden: Boolean(item.hidden),
      customName: item.name,
      customShortDescription: item.shortDescription || '',
      customOverview: item.overview || '',
      customFeatures: Array.isArray(item.features) ? item.features : [],
      customSetupGuide: item.setupGuide || '',
      customTerms: item.terms || '',
      customWarrantyLabel: item.warrantyLabel || '',
      customCategory: category,
      customDelivery: baseObj.delivery,
      baseUsd,
      costInr,
      autoUsd: priceUsd,
      autoInr: priceInr,
      profitUsd,
      profitInr,
      marginPercent,
      hasCustomPrice: true,
      customPriceInr: priceInr,
      customPriceUsd: priceUsd,
      overrideUpdatedAt: item.updatedAt || null
    };
  }

  return baseObj;
}

function applyProductOrder(list) {
  const savedOrder = getProductOrder();
  const orderMap = new Map(savedOrder.map((id, idx) => [String(id), idx]));

  const sorted = [...list].sort((a, b) => {
    const aIdx = orderMap.has(String(a.id)) ? orderMap.get(String(a.id)) : Infinity;
    const bIdx = orderMap.has(String(b.id)) ? orderMap.get(String(b.id)) : Infinity;
    if (aIdx !== bIdx) return aIdx - bIdx;
    // Fallback for unarranged items: featured first
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    return 0;
  });

  return sorted.map((p, idx) => ({ ...p, sortPosition: idx + 1 }));
}

function getStorefrontCatalog() {
  const settings = getSettings();
  const overrides = getOverrides();

  const customList = getCustomProducts()
    .filter((item) => !item.hidden)
    .map((item) => transformCustomProduct(item, settings, false));

  const syncedList = catalogState.products
    .filter((p) => !p.retired && !p.unlisted && p.active !== false)
    .map((raw) => {
      const ov = overrides[String(raw.id)] || {};
      if (ov.hidden) return null;
      return transformProduct(raw, ov, settings, false);
    })
    .filter(Boolean);

  const products = applyProductOrder([...customList, ...syncedList]);

  const inStockCount = products.filter((p) => p.inStock).length;

  return {
    products,
    stats: {
      totalProducts: products.length,
      inStockProducts: inStockCount,
      unitsSold: catalogState.stats.unitsSold || products.reduce((s, p) => s + p.soldCount, 0),
      ordersTotal: catalogState.stats.ordersTotal || 0
    },
    syncedAt: catalogState.syncedAt,
    source: catalogState.source
  };
}

function getAdminCatalog() {
  const settings = getSettings();
  const overrides = getOverrides();

  const customList = getCustomProducts().map((item) =>
    transformCustomProduct(item, settings, true)
  );

  const syncedList = catalogState.products.map((raw) => {
    const ov = overrides[String(raw.id)] || {};
    return transformProduct(raw, ov, settings, true);
  });

  const products = applyProductOrder([...customList, ...syncedList]);

  return {
    products,
    stats: {
      totalProducts: products.length,
      customOwnedCount: customList.length,
      inStockProducts: products.filter((p) => p.inStock).length,
      customPricedCount: products.filter((p) => p.hasCustomPrice).length,
      hiddenCount: products.filter((p) => p.hidden).length
    },
    syncedAt: catalogState.syncedAt,
    source: catalogState.source,
    lastError: catalogState.lastError
  };
}

function getRawProductById(id) {
  return catalogState.products.find((p) => String(p.id) === String(id)) || null;
}

function getStorefrontProductBySlugOrId(identifier) {
  const catalog = getStorefrontCatalog();
  const key = String(identifier || '').trim().toLowerCase();
  return (
    catalog.products.find(
      (p) => p.slug.toLowerCase() === key || String(p.id) === key
    ) || null
  );
}

async function getProductLogoBuffer(productId) {
  const idStr = String(productId).replace(/[^0-9]/g, '');
  if (!idStr) return null;

  const metaFile = path.join(LOGOS_DIR, `${idStr}.meta.json`);
  const dataFile = path.join(LOGOS_DIR, `${idStr}.bin`);

  if (fs.existsSync(metaFile) && fs.existsSync(dataFile)) {
    try {
      const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
      const ageMs = Date.now() - (meta.cachedAt || 0);
      if (ageMs < 7 * 24 * 60 * 60 * 1000) {
        return {
          buffer: fs.readFileSync(dataFile),
          contentType: meta.contentType || 'image/png'
        };
      }
    } catch {
      // fall through to re-fetch
    }
  }

  const raw = getRawProductById(idStr);
  const remotePath =
    raw && raw.logo && raw.logo.src ? raw.logo.src : `/api/products/${idStr}/logo`;
  const url = remotePath.startsWith('http') ? remotePath : `${QAMIFY_ORIGIN}${remotePath}`;

  try {
    const res = await fetchWithTimeout(url, { headers: { Accept: 'image/*,*/*' } }, 10000);
    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') || 'image/png';
    const arrBuf = await res.arrayBuffer();
    const buffer = Buffer.from(arrBuf);
    fs.mkdirSync(LOGOS_DIR, { recursive: true });
    fs.writeFileSync(dataFile, buffer);
    fs.writeFileSync(
      metaFile,
      JSON.stringify({ contentType, cachedAt: Date.now() })
    );
    return { buffer, contentType };
  } catch {
    return null;
  }
}

module.exports = {
  hydrateFromCacheFirst,
  syncFromQamify,
  startAutoSync,
  triggerSyncIfStale,
  getStorefrontCatalog,
  getAdminCatalog,
  getRawProductById,
  getStorefrontProductBySlugOrId,
  getProductLogoBuffer
};
