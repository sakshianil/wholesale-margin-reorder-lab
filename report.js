"use strict";
const {analyze} = require("./margin.js");

const escape = value => String(value).replace(/[&<>"']/g, c =>
  ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money = cents => cents === null ? "Not feasible in range" :
  new Intl.NumberFormat("en-IE",{style:"currency",currency:"EUR"}).format(cents/100);
const pct = n => n === null ? "Undefined" : n.toFixed(1) + "%";
const perBag = cents => "€" + (cents/100).toFixed(4);
const number = n => new Intl.NumberFormat("en-IE").format(n);
const labels = {
  meets_target:"Meets contribution target", below_target:"Below contribution target",
  negative_contribution:"Negative contribution", break_even_only:"Break-even only",
  no_sales_revenue:"Zero sales revenue", draft_for_review:"Draft for review",
  hold_for_margin_review:"Hold — margin review", below_lead_time_demand:"Below lead-time demand",
  reorder_point_reached:"Reorder point reached", above_reorder_point:"Above reorder point"
};
const safeLabel = x => labels[x] || x;
const css = `
:root{color-scheme:light;--ink:#172a2b;--green:#105e4d;--paper:#f5f4ed;--white:#fffefa;--muted:#526563;--line:#cbd4ca;--amber:#9a4614;--red:#983527}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.5 system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}main,header .wrap,footer .wrap{max-width:1180px;padding:0 36px;margin:auto}header{background:#173d35;color:#fff;padding:42px 0 33px;border-bottom:6px solid #97bf9d}
.eyebrow{font-size:.77rem;letter-spacing:.14em;text-transform:uppercase;font-weight:700;color:#c5e1c4;margin:0 0 8px}h1{font-size:clamp(2rem,4vw,3.8rem);letter-spacing:-.05em;line-height:1.04;margin:0 0 12px;font-weight:700}header p{max-width:740px;margin:0;color:#e0e9e3}header .tag{display:inline-block;margin-top:16px;padding:5px 10px;border:1px solid #b0ccb0;font-size:.81rem;letter-spacing:.02em;border-radius:4px}
main{padding-top:27px;padding-bottom:50px}h2{font-size:1.45rem;letter-spacing:-.025em;margin:0 0 6px}h3{font-size:1.05rem;margin:.5rem 0}p{margin:0 0 13px}.note{font-size:.88rem;color:var(--muted);max-width:85ch}.summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border:1px solid var(--line);background:var(--white);margin:18px 0 30px}
.metric{padding:19px;border-right:1px solid var(--line)}.metric:last-child{border:0}.metric small{display:block;color:var(--muted);font-size:.77rem;font-weight:650;letter-spacing:.035em;text-transform:uppercase}.metric strong{display:block;font-size:clamp(1.65rem,3vw,2.4rem);line-height:1.2;font-variant-numeric:tabular-nums;letter-spacing:-.045em;margin:7px 0}.metric span{display:block;font-size:.88rem;color:var(--muted)}
.kicker{font-size:.77rem;text-transform:uppercase;letter-spacing:.12em;color:var(--green);font-weight:750;margin:0}.decision{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-bottom:12px}.status{border:1px solid var(--line);background:#e8f3e8;padding:5px 10px;font-size:.84rem;font-weight:650;color:#135340;border-radius:4px}.hold{border-color:#e3c9b9;background:#fff2e5;color:var(--amber)}
.grid{display:grid;grid-template-columns:1.08fr .92fr;gap:24px}.panel{background:var(--white);border:1px solid var(--line);padding:24px;margin-bottom:27px}table{border-collapse:collapse;width:100%;font-size:.91rem;table-layout:auto;font-variant-numeric:tabular-nums}thead th{text-align:left;font-size:.77rem;letter-spacing:.045em;text-transform:uppercase;color:var(--muted);border-bottom:1px solid var(--line);padding:10px 6px}td,tbody th{padding:10px 6px;border-bottom:1px solid #e1e6de;text-align:left}tbody th{font-weight:560}.num{text-align:right;white-space:nowrap}tr:last-child td,tr:last-child th{border-bottom:0}.total td,.total th{font-weight:750;border-top:1px solid var(--line)}.positive{color:var(--green);font-weight:700}.negative{color:var(--red);font-weight:700}
.stack{display:flex;height:35px;background:#d9e3db;margin:16px 0 8px;overflow:hidden;border:1px solid #aebfb2}.stack span{flex:none}.product{background:#839c8b}.pack{background:#b4c3a6}.freight{background:#d6a86a}.handling{background:#677f83}.fee{background:#aa7a58}.profit{background:#176b56}
.legend{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:.8rem;margin-bottom:15px}.swatch{display:inline-block;width:11px;height:11px;margin-right:5px;border:1px solid #435c56;vertical-align:-1px}
.bars{margin:17px 0}.barrow{display:grid;grid-template-columns:120px 1fr 54px;gap:10px;align-items:center;font-size:.86rem;margin:10px 0}.track{height:13px;background:#edf0e8;border:1px solid #d6ddd3}.fill{height:100%;background:#286d58}.fill.target{background:#879f86}.fill.stock{background:#b08653}.barrow strong{text-align:right;font-variant-numeric:tabular-nums}.table-scroll{overflow-x:auto}.scrollwide{min-width:500px}.quote{border-left:5px solid #b08a55;background:#fcf8ee;padding:19px 22px;margin-bottom:26px}.quote strong{font-size:1.1rem}.inputs{display:grid;grid-template-columns:1fr 1fr;gap:26px}.formula{font-size:.87rem;background:#edf1e9;padding:12px 14px;margin:12px 0;border-left:3px solid #759586}.small{font-size:.88rem}code{font:0.87em ui-monospace,SFMono-Regular,Consolas,monospace;overflow-wrap:anywhere}footer{background:#e5ebe2;border-top:1px solid var(--line);padding:23px 0}.footer-text{font-size:.85rem;color:var(--muted);max-width:95ch}
@media(max-width:900px){.summary{grid-template-columns:repeat(2,minmax(0,1fr))}.metric:nth-child(2){border-right:0}.metric:nth-child(-n+2){border-bottom:1px solid var(--line)}.grid,.inputs{grid-template-columns:1fr}.grid{gap:0}main,header .wrap,footer .wrap{padding-left:22px;padding-right:22px}}
@media(max-width:480px){header{padding:30px 0 24px}main,header .wrap,footer .wrap{padding-left:14px;padding-right:14px}.metric{padding:13px}.metric small{font-size:.72rem}.metric strong{font-size:1.6rem}.metric span{font-size:.77rem}.panel{padding:16px}.barrow{grid-template-columns:90px 1fr 42px;gap:8px}.quote{padding:14px}.kicker{letter-spacing:.08em}h2{font-size:1.25rem}}
@media print{body{background:white}header{background:white;color:#1b332f;border-bottom:2px solid #1b332f}header p,.eyebrow{color:#334b43}.panel,.summary{break-inside:avoid}main,header .wrap,footer .wrap{padding:0 12px}.quote{break-inside:avoid}}
`;
function tr(label, value, extra="") {
  return `<tr class="${extra}"><th scope="row">${escape(label)}</th><td class="num">${escape(value)}</td></tr>`;
}
function metric(label,value,context) {
  return `<div class="metric"><small>${escape(label)}</small><strong>${escape(value)}</strong><span>${escape(context)}</span></div>`;
}
function costChart(base) {
  const segments = [
    ["Product", base.productCents, "product"], ["Packaging", base.packagingCents, "pack"],
    ["Freight",base.freightCents,"freight"], ["Handling",base.handlingCents,"handling"],
    ["Channel fee",base.channelFeeCents,"fee"],["Contribution",Math.max(0,base.contributionCents),"profit"]
  ];
  const total = segments.reduce((sum,row) => sum + row[1],0);
  const stack = total ? segments.map(([name,value,cls]) =>
    `<span class="${cls}" style="width:${(value/total*100).toFixed(6)}%"></span>`).join("") : "";
  const legend = segments.filter(row=>row[1]>0).map(([name,value,cls]) =>
    `<span><i class="swatch ${cls}" aria-hidden="true"></i>${escape(name)} ${escape(money(value))}</span>`).join("");
  const note = base.contributionCents < 0 ?
    "Costs exceed sales by " + money(-base.contributionCents) + "; bar denominator is total costs." :
    "Bar shows the split of net sales into costs and retained contribution.";
  return `<p class="note">${escape(note)}</p><div class="stack" aria-hidden="true">${stack}</div><div class="legend">${legend}</div>`;
}
function stockBars(inventory) {
  const items = [["Stock position",inventory.inventoryPositionPacks,"stock"],
    ["Reorder point",inventory.reorderPointPacks,""],["Order-up-to",inventory.orderUpToPacks,"target"]];
  const max = Math.max(1,...items.map(x=>x[1]));
  return `<div class="bars">${items.map(([name,n,cls])=>`<div class="barrow"><span>${name}</span><div class="track" aria-hidden="true"><div class="fill ${cls}" style="width:${Math.max(0,n)/max*100}%"></div></div><strong>${number(n)}</strong></div>`).join("")}</div>`;
}
function render(raw) {
  const {scenario:s,base:b,status,priceFloorCents,targetPriceCents,breakEvenQuantityPacks,
    stresses,inventory:i,inventoryStress:stress,quote:q} = analyze(raw);
  const desc = status === "meets_target"
    ? "Under the stated synthetic inputs, this order exceeds the target contribution margin."
    : "The quote requires review under the stated synthetic inputs.";
  const stockDesc = i.reorderTriggered
    ? "The inventory position has reached the modeled reorder point."
    : "The modeled reorder condition is not triggered.";
  const feeApplied = a => Object.entries(a).map(([k,v])=>({priceCents:"Price",productCostCents:"Product",freightCents:"Freight"}[k]||k)+": "+money(v)).join("; ");
  const costRows = [["Net sales",money(b.revenueCents)],["Product acquisition",money(b.productCents)]].map(x=>tr(...x)).join("") +
    tr("Gross profit (sales − product)",money(b.grossProfitCents),"total") +
    [["Packaging",money(b.packagingCents)],["Outbound freight",money(b.freightCents)],["Order handling",money(b.handlingCents)],["Channel fee",money(b.channelFeeCents)]].map(x=>tr(...x)).join("") +
    tr("Contribution before overhead",money(b.contributionCents),"total");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Wholesale Margin &amp; Reorder Lab</title><style>${css}</style></head>
<body><header><div class="wrap"><p class="eyebrow">Portfolio case study / reproducible commercial analytics</p><h1>Wholesale Margin<br>&amp; Reorder Lab</h1><p>Hospitality tea order economics, pricing sensitivity and transparent inventory planning. Every calculation is deterministic and traceable to a fictional scenario.</p><span class="tag">SYNTHETIC SCENARIO • NOT A REAL QUOTE OR ORDER</span></div></header>
<main><p class="kicker">01 / Decision overview</p><div class="decision"><span class="status ${status==="meets_target"?"":"hold"}">${escape(safeLabel(status))}</span><span class="status ${i.reorderTriggered?"hold":""}">${escape(safeLabel(i.stockRisk))}</span></div>
<p>${escape(desc)} ${escape(stockDesc)}</p><p class="note">${escape(s.name)} · SKU ${escape(s.sku)} · ${number(s.quantityPacks)} packs × ${number(s.bagsPerPack)} tea bags = ${number(b.servings)} modeled cups (one bag per cup). Net amounts exclude VAT.</p>
<div class="summary">${metric("Net order sales",money(b.revenueCents),money(s.priceCents)+" per pack")}${metric("Gross margin",pct(b.grossMarginPct),money(b.grossProfitCents)+" gross profit")}${metric("Contribution margin",pct(b.contributionMarginPct),money(b.contributionCents)+" before overhead")}${metric("Reorder suggestion",number(i.suggestedPacks)+" packs","Planning only; lot size "+number(s.orderMultiplePacks))}</div>
<div class="grid"><section class="panel"><p class="kicker">02 / Cost anatomy</p><h2>From sales to retained contribution</h2>${costChart(b)}<table aria-label="Order economics"><thead><tr><th>Line item</th><th class="num">EUR, excl. VAT</th></tr></thead><tbody>${costRows}</tbody></table>
<p class="formula">Gross profit excludes packaging and outbound/channel costs. Contribution subtracts these additional order costs. Neither equals business net profit.</p></section>
<section class="panel"><p class="kicker">03 / Pricing guardrails</p><h2>What this order can support</h2><table><thead><tr><th>Measure</th><th class="num">Value</th></tr></thead><tbody>${tr("Net revenue per modeled cup",perBag(b.revenuePerBagCents))}${tr("Acquisition cost per modeled cup",perBag(b.productPerBagCents))}${tr("Contribution per modeled cup",perBag(b.contributionPerBagCents))}${tr("Minimum break-even unit price",money(priceFloorCents))}${tr("Unit price for target "+(s.targetContributionBps/100).toFixed(1)+"%",money(targetPriceCents))}${tr("Minimum break-even volume",breakEvenQuantityPacks===null?"No positive unit margin / not feasible":number(breakEvenQuantityPacks)+" packs")}</tbody></table><p class="formula">Price floors solve integer-cent order arithmetic including rounded channel fees. They are planning boundaries, not market prices or approved tariffs. Volume break-even assumes identical unit economics and fixed per-order freight and handling.</p><p class="note">Target contribution margin: ${(s.targetContributionBps/100).toFixed(1)}%. Price floor search covers €0.01–€10,000 per pack and order-volume search covers 1–100,000 packs; unachievable scenarios are flagged.</p></section></div>
<section class="panel"><p class="kicker">04 / Sensitivity</p><h2>How adverse assumptions change contribution</h2><p class="note">One-variable stresses and a combined scenario. Applied inputs are displayed because monetary changes round to cents. Stresses are illustrative, not probabilities, forecasts or real market quotes; increased inputs are capped at the engine limit.</p>
<div class="table-scroll"><table class="scrollwide"><thead><tr><th>Scenario / actual changes</th><th class="num">Contribution</th><th class="num">Margin</th><th>Target</th></tr></thead><tbody><tr class="total"><th scope="row">Base</th><td class="num">${escape(money(b.contributionCents))}</td><td class="num">${pct(b.contributionMarginPct)}</td><td>${b.targetMet?"Met":"Not met"}</td></tr>
${stresses.map(t=>`<tr><th scope="row">${escape(t.name)}<br><span class="note">${escape(feeApplied(t.applied))}</span></th><td class="num ${t.contributionCents<0?"negative":""}">${escape(money(t.contributionCents))}</td><td class="num">${pct(t.contributionMarginPct)}</td><td>${t.targetMet?"Met":"Not met"}</td></tr>`).join("")}</tbody></table></div></section>
<section class="panel"><p class="kicker">05 / Inventory policy</p><h2>When to review a reorder</h2><p class="note">Deterministic periodic review with lead-time demand and safety-days buffer. Not a forecast, service-level model, procurement authorization or expiration-date optimization.</p>
<div class="inputs"><div><h3>Inventory position versus thresholds (packs)</h3>${stockBars(i)}<p class="formula">Position = on hand + on order − backorders. Negative positions have zero bar length but their signed number is preserved.</p></div><div><h3>Base versus demand / lead-time stress</h3><div class="table-scroll"><table><thead><tr><th>Measure</th><th class="num">Base</th><th class="num">Stress</th></tr></thead><tbody>
${[["Demand per day",s.demandPacksPerDay,stress.demandPacksPerDay],["Lead time (days)",s.leadTimeDays,stress.leadTimeDays],["Inventory position",i.inventoryPositionPacks,stress.inventoryPositionPacks],["Reorder point",i.reorderPointPacks,stress.reorderPointPacks],["Order-up-to level",i.orderUpToPacks,stress.orderUpToPacks],["Raw gap",i.rawGapPacks,stress.rawGapPacks],["Rounded reorder",i.suggestedPacks,stress.suggestedPacks]].map(([label,a,b])=>`<tr><th scope="row">${label}</th><td class="num">${number(a)}</td><td class="num">${number(b)}</td></tr>`).join("")}</tbody></table></div></div></div>
<p class="formula">Reorder point = demand × (lead + safety days); order-up-to adds review-period demand. If position ≤ reorder point and demand &gt; 0, round positive stock gap up to supplier minimum and lot multiple. Zero demand suppresses the automated suggestion and requires manual review of any backorders.</p></section>
<aside class="quote"><p class="kicker">06 / Fictional quote preview</p><strong>${escape(safeLabel(q.status))}</strong><p>${escape(q.customer)} — ${escape(q.sku)} · ${number(q.quantityPacks)} packs at ${escape(money(q.pricePerPackCents))}/pack · Net total ${escape(money(q.totalNetCents))} (VAT excluded).</p><p class="note">Preview only. No customer coordinates, payment terms, fulfillment commitment, approval, sending or order creation. A positive contribution does not mean that a quote is commercially suitable.</p></aside>
<section class="panel"><p class="kicker">07 / Assumptions ledger</p><h2>Reproduce the scenario</h2><p class="note">All inputs originate in <code>data/scenario.json</code>. Replace them with authorized hypothetical values and regenerate using <code>node report.js data/scenario.json &gt; demo-report.html</code>. No external dependencies or API keys.</p><div class="inputs"><div><h3>Order and cost assumptions</h3><table><tbody>${[["Quantity, packs",number(s.quantityPacks)],["Tea bags per pack",number(s.bagsPerPack)],["Net price per pack",money(s.priceCents)],["Product cost per pack",money(s.productCostCents)],["Outgoing packaging per pack",money(s.packagingCostCents)],["Outbound freight per order",money(s.freightCents)],["Handling per order",money(s.handlingCents)],["Channel fee on net sales",(s.channelFeeBps/100).toFixed(2)+"%"],["Contribution target",(s.targetContributionBps/100).toFixed(2)+"%"]].map(x=>tr(...x)).join("")}</tbody></table></div><div><h3>Inventory assumptions</h3><table><tbody>${[["Demand per day (packs)",s.demandPacksPerDay],["Lead days",s.leadTimeDays],["Safety buffer days",s.safetyDays],["Review cycle days",s.reviewDays],["On hand packs",s.onHandPacks],["On order packs",s.onOrderPacks],["Backorder packs",s.backorderPacks],["Minimum supplier order packs",s.minOrderPacks],["Order multiple packs",s.orderMultiplePacks]].map(([k,v])=>tr(k,number(v))).join("")}</tbody></table></div></div><p class="formula">Currency inputs use integer euro cents; rate inputs basis points; channel fee rounded half up at order level. No inbound freight, storage, overhead, returns, promotions, tax, expiry, order-level capacity, or demand uncertainty is modeled unless explicitly included as one of the defined cost inputs. No health or commercial product claims.</p></section></main>
<footer><div class="wrap footer-text">Original AI-assisted portfolio implementation. All company names, SKU values, costs, stock and order figures in this example are invented and do not represent any supplier, customer or real business activity. Inspect the deterministic implementation and regression tests in the repository. This report is analytical education, not financial or procurement advice.</div></footer></body></html>`;
}
module.exports = {render, escape};
if (require.main === module) {
  try {
    const path = process.argv[2] || "data/scenario.json";
    process.stdout.write(render(JSON.parse(require("node:fs").readFileSync(path,"utf8"))));
  } catch(error) {
    console.error("Scenario rejected:", error.message);
    process.exitCode = 1;
  }
}
