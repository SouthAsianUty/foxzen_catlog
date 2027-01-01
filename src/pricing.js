function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function computeProductPricing(rawProduct, override = {}, settings = {}) {
  const baseUsd = Math.max(0, Number(rawProduct.basePrice ?? rawProduct.listPrice ?? 0));
  const rate = Math.max(1, Number(settings.usdToInrRate) || 88);
  const customUsdRate = Math.max(1, Number(settings.customInrToUsdRate) || 110);
  const markupPct = Math.max(0, Number(settings.globalMarkupPercent) || 0);
  const roundInr = settings.roundInrPrices !== false;

  const autoUsd = round2(baseUsd * (1 + markupPct / 100));
  const autoInrRaw = autoUsd * rate;
  const autoInr = roundInr ? Math.max(1, Math.ceil(autoInrRaw)) : round2(autoInrRaw);

  const hasCustomInr =
    override.customPriceInr !== undefined &&
    override.customPriceInr !== null &&
    Number.isFinite(Number(override.customPriceInr));
  const hasCustomUsd =
    override.customPriceUsd !== undefined &&
    override.customPriceUsd !== null &&
    Number.isFinite(Number(override.customPriceUsd));

  let priceInr = autoInr;
  let priceUsd = autoUsd;

  if (hasCustomInr && hasCustomUsd) {
    priceInr = round2(override.customPriceInr);
    priceUsd = round2(override.customPriceUsd);
  } else if (hasCustomInr) {
    priceInr = round2(override.customPriceInr);
    priceUsd = round2(priceInr / customUsdRate);
  } else if (hasCustomUsd) {
    priceUsd = round2(override.customPriceUsd);
    const derivedInr = priceUsd * customUsdRate;
    priceInr = roundInr ? Math.max(1, Math.ceil(derivedInr)) : round2(derivedInr);
  }

  const costInr = round2(baseUsd * rate);
  const profitInr = round2(priceInr - costInr);
  const profitUsd = round2(priceUsd - baseUsd);
  const marginPercent = baseUsd > 0 ? Math.round((profitUsd / baseUsd) * 100) : 0;

  // Scale bulk tiers proportionally if present
  const ratio = baseUsd > 0 ? priceUsd / baseUsd : 1;
  const bulkTiers = Array.isArray(rawProduct.bulkTiers)
    ? rawProduct.bulkTiers.map((tier) => {
        const tierUsd = round2(Number(tier.pricePerUnit || 0) * ratio);
        const tierInrRaw = tierUsd * rate;
        const tierInr = roundInr ? Math.max(1, Math.ceil(tierInrRaw)) : round2(tierInrRaw);
        return {
          minQty: Number(tier.minQty) || 1,
          maxQty: tier.maxQty ? Number(tier.maxQty) : null,
          priceUsd: tierUsd,
          priceInr: tierInr
        };
      })
    : [];

  return {
    baseUsd,
    costInr,
    autoUsd,
    autoInr,
    priceUsd,
    priceInr,
    profitUsd,
    profitInr,
    marginPercent,
    hasCustomPrice: hasCustomInr || hasCustomUsd,
    customPriceInr: hasCustomInr ? Number(override.customPriceInr) : null,
    customPriceUsd: hasCustomUsd ? Number(override.customPriceUsd) : null,
    bulkTiers
  };
}

function getEffectiveUnitPrice(pricedProduct, qty, currency) {
  const q = Math.max(1, Number(qty) || 1);
  const isUsd = currency === 'USD';
  let unit = isUsd ? pricedProduct.priceUsd : pricedProduct.priceInr;

  if (Array.isArray(pricedProduct.bulkTiers) && pricedProduct.bulkTiers.length > 0) {
    for (const tier of pricedProduct.bulkTiers) {
      const withinMin = q >= tier.minQty;
      const withinMax = tier.maxQty === null || q <= tier.maxQty;
      if (withinMin && withinMax) {
        unit = isUsd ? tier.priceUsd : tier.priceInr;
      }
    }
  }
  return round2(unit);
}

module.exports = {
  round2,
  computeProductPricing,
  getEffectiveUnitPrice
};
