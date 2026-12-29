"use strict";

/**
 * Synthetic wholesale planning engine. All currency inputs are integer EUR
 * cents, and percentage inputs are integer basis points (100 bps = 1%).
 * There are no API calls, live orders, forecasts or purchasing actions.
 */
const MAX_PACKS = 100000;
const MAX_CENTS = 1000000;

function integer(value, key, min, max) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new RangeError(key + " must be an integer from " + min + " to " + max);
  }
  return value;
}
function label(value, key, max) {
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    throw new TypeError(key + " must be a non-empty string up to " + max + " characters");
  }
  return value.trim();
}
function validate(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new TypeError("scenario must be an object");
  }
  const clean = {
    name: label(raw.name, "name", 120),
    sku: label(raw.sku, "sku", 40),
    quantityPacks: integer(raw.quantityPacks, "quantityPacks", 1, MAX_PACKS),
    bagsPerPack: integer(raw.bagsPerPack, "bagsPerPack", 1, 1000)
  };
  for (const key of ["priceCents", "productCostCents", "packagingCostCents",
    "freightCents", "handlingCents"]) {
    clean[key] = integer(raw[key], key, 0, MAX_CENTS);
  }
  for (const key of ["channelFeeBps", "targetContributionBps"]) {
    clean[key] = integer(raw[key], key, 0, 9999);
  }
  clean.demandPacksPerDay = integer(raw.demandPacksPerDay, "demandPacksPerDay", 0, 1000);
  for (const key of ["leadTimeDays", "safetyDays", "reviewDays"]) {
    clean[key] = integer(raw[key], key, key === "reviewDays" ? 1 : 0, 365);
  }
  for (const key of ["onHandPacks", "onOrderPacks", "backorderPacks"]) {
    clean[key] = integer(raw[key], key, 0, MAX_PACKS);
  }
  for (const key of ["minOrderPacks", "orderMultiplePacks"]) {
    clean[key] = integer(raw[key], key, 1, MAX_PACKS);
  }
  return clean;
}

// The input bounds above keep all multiplied values inside JS safe integers.
// Channel fees are rounded once, half up, at order level.
function charge(revenue, feeBps) {
  return Math.floor((revenue * feeBps + 5000) / 10000);
}
function economics(s, q = s.quantityPacks, price = s.priceCents) {
  const revenue = q * price;
  const product = q * s.productCostCents;
  const packaging = q * s.packagingCostCents;
  const fee = charge(revenue, s.channelFeeBps);
  const gross = revenue - product;
  const contribution = gross - packaging - s.freightCents - s.handlingCents - fee;
  const servings = q * s.bagsPerPack;
  return {
    quantityPacks: q, servings, revenueCents: revenue, productCents: product,
    packagingCents: packaging, freightCents: s.freightCents,
    handlingCents: s.handlingCents, channelFeeCents: fee,
    grossProfitCents: gross, contributionCents: contribution,
    grossMarginPct: revenue ? 100 * gross / revenue : null,
    contributionMarginPct: revenue ? 100 * contribution / revenue : null,
    revenuePerBagCents: revenue / servings,
    productPerBagCents: product / servings,
    contributionPerBagCents: contribution / servings,
    targetMet: revenue > 0 && contribution * 10000 >= revenue * s.targetContributionBps
  };
}
function weakestPassing(lo, hi, passes) {
  if (!passes(hi)) return null;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (passes(mid)) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}
function priceFloor(s, targetBps) {
  if (s.channelFeeBps + targetBps >= 10000) return null;
  // A rounded channel fee can make isolated passing cents non-monotonic near
  // a fractional target. Search outward from the continuous lower bound,
  // evaluating exact integer arithmetic for each candidate.
  const costs = s.quantityPacks * (s.productCostCents + s.packagingCostCents) +
    s.freightCents + s.handlingCents;
  const scale = 10000 - s.channelFeeBps - targetBps;
  // Fee rounding error is at most 0.5 cent per order. Use this optimistic
  // bound to avoid missing an earlier passing integer price.
  const lower = Math.max(1, Math.ceil((costs - 0.5) * 10000 / (s.quantityPacks * scale)));
  const upper = Math.min(MAX_CENTS, Math.ceil((costs + 0.5) * 10000 / (s.quantityPacks * scale)) + 1);
  for (let price = lower; price <= upper; price += 1) {
    const e = economics(s, s.quantityPacks, price);
    if (e.contributionCents * 10000 >= e.revenueCents * targetBps) return price;
  }
  return null;
}
function breakEvenQuantity(s) {
  const unitAfterFee = s.priceCents * (10000 - s.channelFeeBps) -
    (s.productCostCents + s.packagingCostCents) * 10000;
  if (unitAfterFee <= 0) return null; // no sustainably positive unit contribution
  return weakestPassing(1, MAX_PACKS, q => economics(s, q).contributionCents >= 0);
}
function reorder(s) {
  const inventoryPosition = s.onHandPacks + s.onOrderPacks - s.backorderPacks;
  const reorderPoint = s.demandPacksPerDay * (s.leadTimeDays + s.safetyDays);
  const orderUpTo = reorderPoint + s.demandPacksPerDay * s.reviewDays;
  const trigger = s.demandPacksPerDay > 0 && inventoryPosition <= reorderPoint;
  const gap = trigger ? Math.max(0, orderUpTo - inventoryPosition) : 0;
  const suggestion = gap > 0
    ? Math.ceil(Math.max(s.minOrderPacks, gap) / s.orderMultiplePacks) * s.orderMultiplePacks
    : 0;
  return {
    inventoryPositionPacks: inventoryPosition, reorderPointPacks: reorderPoint,
    orderUpToPacks: orderUpTo, reorderTriggered: trigger,
    rawGapPacks: gap, suggestedPacks: suggestion,
    inventoryCoverageDays: s.demandPacksPerDay > 0 ? inventoryPosition / s.demandPacksPerDay : null,
    stockRisk: inventoryPosition < s.demandPacksPerDay * s.leadTimeDays ? "below_lead_time_demand"
      : trigger ? "reorder_point_reached" : "above_reorder_point"
  };
}
function analyze(raw) {
  const s = validate(raw);
  const base = economics(s);
  const status = base.revenueCents === 0 ? "no_sales_revenue"
    : base.contributionCents < 0 ? "negative_contribution"
    : base.contributionCents === 0 ? "break_even_only"
    : !base.targetMet ? "below_target" : "meets_target";
  const priceFloorCents = priceFloor(s, 0);
  const targetPriceCents = priceFloor(s, s.targetContributionBps);
  const inputs = [
    ["Net price −10%", {priceCents: Math.round(s.priceCents * 0.9)}],
    ["Product cost +10%", {productCostCents: Math.min(MAX_CENTS, Math.round(s.productCostCents * 1.1))}],
    ["Freight +50%", {freightCents: Math.min(MAX_CENTS, Math.round(s.freightCents * 1.5))}],
    ["Combined stress", {priceCents: Math.round(s.priceCents * 0.9), productCostCents: Math.min(MAX_CENTS, Math.round(s.productCostCents * 1.1)), freightCents: Math.min(MAX_CENTS, Math.round(s.freightCents * 1.5))}]
  ];
  const stresses = inputs.map(([name, applied]) => ({name, applied, ...economics({...s, ...applied})}));
  const demandStress = {...s, demandPacksPerDay: Math.min(1000, Math.ceil(s.demandPacksPerDay * 1.3)), leadTimeDays: Math.min(365, s.leadTimeDays + 3)};
  return {
    scenario: s, base, status, priceFloorCents, targetPriceCents,
    breakEvenQuantityPacks: breakEvenQuantity(s), stresses, inventory: reorder(s),
    inventoryStress: {demandPacksPerDay: demandStress.demandPacksPerDay, leadTimeDays: demandStress.leadTimeDays, ...reorder(demandStress)},
    quote: {
      previewOnly: true, customer: s.name, sku: s.sku,
      quantityPacks: s.quantityPacks, pricePerPackCents: s.priceCents,
      totalNetCents: base.revenueCents,
      status: status === "meets_target" ? "draft_for_review" : "hold_for_margin_review"
    }
  };
}
module.exports = {validate, analyze, charge};
if (require.main === module) {
  try {
    const path = process.argv[2] || "data/scenario.json";
    const raw = JSON.parse(require("node:fs").readFileSync(path, "utf8"));
    console.log(JSON.stringify(analyze(raw), null, 2));
  } catch (error) {
    console.error("Scenario rejected:", error.message);
    process.exitCode = 1;
  }
}
