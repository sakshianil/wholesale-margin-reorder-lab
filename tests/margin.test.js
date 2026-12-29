"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {analyze, validate, charge} = require("../margin.js");
const scenario = require("../data/scenario.json");

test("base order arithmetic and gross versus contribution", () => {
  const {base, status} = analyze(scenario);
  assert.equal(base.revenueCents, 34560);
  assert.equal(base.productCents, 14880);
  assert.equal(base.packagingCents, 2160);
  assert.equal(base.channelFeeCents, 1037);
  assert.equal(base.grossProfitCents, 19680);
  assert.equal(base.contributionCents, 14983);
  assert.equal(base.servings, 1152);
  assert.equal(base.revenuePerBagCents, 30);
  assert.ok(Math.abs(base.contributionPerBagCents - 13.00607638888889) < 1e-9);
  assert.equal(status, "meets_target");
});
test("channel fee rounds half up once per order", () => {
  assert.equal(charge(50, 100), 1);
  assert.equal(charge(49, 100), 0);
  assert.equal(charge(34560, 300), 1037);
});
test("price floors are minimal passing integer cents", () => {
  const a = analyze(scenario);
  assert.equal(a.priceFloorCents, 399);
  assert.equal(a.targetPriceCents, 502);
  const below = analyze({...scenario, priceCents: 398});
  assert.ok(below.base.contributionCents < 0);
  assert.ok(analyze({...scenario, priceCents: 399}).base.contributionCents >= 0);
  assert.equal(analyze({...scenario, priceCents: 501}).base.targetMet, false);
  assert.equal(analyze({...scenario, priceCents: 502}).base.targetMet, true);
});
test("break-even volume is 5 packs; 4 packs lose money", () => {
  assert.equal(analyze(scenario).breakEvenQuantityPacks, 5);
  assert.ok(analyze({...scenario, quantityPacks: 4}).base.contributionCents < 0);
  assert.ok(analyze({...scenario, quantityPacks: 5}).base.contributionCents >= 0);
});
test("stress cases use exact applied cents and preserve baseline", () => {
  const a = analyze(scenario);
  assert.deepEqual(a.stresses.map(x => x.contributionCents), [11631, 13495, 14358, 9518]);
  assert.equal(a.base.contributionCents, 14983);
  assert.deepEqual(a.stresses.at(-1).applied, {priceCents:648, productCostCents:341, freightCents:1875});
});
test("base reorder point and MOQ / lot size", () => {
  const r = analyze(scenario).inventory;
  assert.equal(r.inventoryPositionPacks, 23);
  assert.equal(r.reorderPointPacks, 33);
  assert.equal(r.orderUpToPacks, 75);
  assert.equal(r.rawGapPacks, 52);
  assert.equal(r.suggestedPacks, 60);
  assert.equal(r.suggestedPacks % scenario.orderMultiplePacks, 0);
});
test("demand and lead-time stress", () => {
  const r = analyze(scenario).inventoryStress;
  assert.equal(r.demandPacksPerDay, 4);
  assert.equal(r.leadTimeDays, 10);
  assert.equal(r.reorderPointPacks, 56);
  assert.equal(r.suggestedPacks, 96);
  assert.equal(r.stockRisk, "below_lead_time_demand");
});
test("no reorder above threshold or without modeled demand", () => {
  const enough = analyze({...scenario, onHandPacks: 200}).inventory;
  assert.equal(enough.reorderTriggered, false);
  assert.equal(enough.suggestedPacks, 0);
  const zero = analyze({...scenario, demandPacksPerDay: 0}).inventory;
  assert.equal(zero.suggestedPacks, 0);
  assert.equal(zero.inventoryCoverageDays, null);
});
test("backorders reduce inventory position and MOQ rounds to multiple", () => {
  const r = analyze({...scenario, onHandPacks: 0, onOrderPacks: 0,
    backorderPacks: 1, demandPacksPerDay: 1, leadTimeDays: 0, safetyDays: 0,
    reviewDays: 1, minOrderPacks: 25, orderMultiplePacks: 12}).inventory;
  assert.equal(r.inventoryPositionPacks, -1);
  assert.equal(r.rawGapPacks, 2);
  assert.equal(r.suggestedPacks, 36);
});
test("loss and below-target scenarios are held for review", () => {
  const loss = analyze({...scenario, priceCents: 200});
  assert.equal(loss.status, "negative_contribution");
  assert.equal(loss.breakEvenQuantityPacks, null);
  assert.equal(loss.quote.status, "hold_for_margin_review");
  const low = analyze({...scenario, priceCents: 450});
  assert.equal(low.status, "below_target");
  assert.equal(low.quote.status, "hold_for_margin_review");
});
test("zero revenue leaves percentage undefined and blocks quote", () => {
  const z = analyze({...scenario, priceCents: 0});
  assert.equal(z.base.grossMarginPct, null);
  assert.equal(z.base.contributionMarginPct, null);
  assert.equal(z.status, "no_sales_revenue");
  assert.equal(z.quote.status, "hold_for_margin_review");
});
test("no sustainable target price at fee plus target >=100%", () => {
  assert.equal(analyze({...scenario, channelFeeBps: 8500, targetContributionBps: 2000}).targetPriceCents, null);
});
test("quote is fictional review-only with no customer contact or send", () => {
  const quote = analyze(scenario).quote;
  assert.equal(quote.previewOnly, true);
  assert.equal(quote.status, "draft_for_review");
  assert.equal(quote.totalNetCents, 34560);
  assert.equal(quote.customer, scenario.name);
});
test("input validation rejects ambiguous monetary and pack units", () => {
  for (const [k,v] of [["quantityPacks",0],["bagsPerPack",0],["priceCents",3.5],
      ["productCostCents",-1],["channelFeeBps",10000],["leadTimeDays",366],
      ["name",""],["reviewDays",0],["demandPacksPerDay",1.3],
      ["onHandPacks",null],["orderMultiplePacks",0],["priceCents","720"]]) {
    assert.throws(() => validate({...scenario,[k]:v}));
  }
});
test("maximum bounded arithmetic remains safe", () => {
  const a = analyze({...scenario, quantityPacks: 100000, priceCents: 1000000,
    productCostCents: 1000000, packagingCostCents: 1000000, channelFeeBps: 9999});
  assert.ok(Number.isSafeInteger(a.base.revenueCents));
  assert.ok(Number.isSafeInteger(a.base.contributionCents));
  assert.equal(a.priceFloorCents, null);
});
test("compare exact target price against brute force on small edge scenarios", () => {
  for (const [q,p,product,pack,freight,fee,target] of [[1,11,2,1,1,3333,2222],
    [3,20,2,2,1,1900,5300],[1,1,0,0,0,9998,1],[9,17,5,4,0,500,7000]]) {
    const s = {...scenario,quantityPacks:q, priceCents:p,productCostCents:product,
      packagingCostCents:pack,freightCents:freight,handlingCents:0,
      channelFeeBps:fee,targetContributionBps:target};
    const expected = [...Array(50000)].map((_,i)=>i+1).find(price => {
      const revenue = q * price;
      const costs = q * (product+pack)+freight+Math.floor((revenue*fee+5000)/10000);
      return (revenue-costs)*10000 >= revenue*target;
    });
    assert.equal(analyze(s).targetPriceCents, expected);
  }
});

const {render, escape} = require("../report.js");
test("static HTML reports exact measured scenario totals and caveats", () => {
  const html = render(scenario);
  assert.match(html, /SYNTHETIC SCENARIO/);
  assert.match(html, /€345\.60/);
  assert.match(html, /€149\.83/);
  assert.match(html, /43\.4%/);
  assert.match(html, /€3\.99/);
  assert.match(html, /€5\.02/);
  assert.match(html, /60 packs/);
  assert.match(html, /order creation/);
  assert.match(html, /@media\(max-width:480px\)/);
  assert.doesNotMatch(html, /<script|https?:\/\//i);
});
test("report escapes scenario labels and handles zero revenue", () => {
  const html = render({...scenario, name:"<script>alert(1)</script>", priceCents:0});
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /Undefined/);
  assert.match(html, /Hold — margin review/);
  assert.equal(escape('"&<>'), "&quot;&amp;&lt;&gt;");
});
test("report loss case is visibly held and cost bar explains denominator", () => {
  const html = render({...scenario, priceCents:100});
  assert.match(html, /Costs exceed sales by/);
  assert.match(html, /Negative contribution/);
  assert.match(html, /Hold — margin review/);
});
