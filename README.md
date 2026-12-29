# Wholesale Margin & Reorder Lab

[![Offline verification](https://github.com/sakshianil/wholesale-margin-reorder-lab/workflows/Offline%20verification/badge.svg?branch=main)](https://github.com/sakshianil/wholesale-margin-reorder-lab/actions/workflows/ci.yml)

**Original commercial analytics portfolio project • Node.js • offline scenario engine • reproducible tests**

A hospitality tea-wholesale planning exercise: can an order meet a contribution target after product, packaging, freight, handling and channel fees, and when should inventory be reviewed for a reorder?

The project is inspired by the general principle of reliable financial software: do the deterministic arithmetic first, expose assumptions, then explain the decision. It does not use or copy another portfolio project's code. This is an AI-assisted original educational implementation.

**Every SKU, customer name, cost, volume and inventory number is synthetic.** The example is not a real supplier contract, LOVEMEER accounting, product quote, forecast or procurement recommendation.

## Quick start

Requires Node.js 18+; no npm packages, API keys, paid models, internet or database are needed.

```bash
node margin.js data/scenario.json
node report.js data/scenario.json > demo-report.html
node --test tests/*.test.js
```

Open [demo-report.html](demo-report.html) in a browser to read the generated static report. Edit a copy of [data/scenario.json](data/scenario.json) to model new hypothetical conditions and rerun. The engine rejects invalid or ambiguous inputs; report generation escapes scenario text and does not include JavaScript, requests or external assets.

## What the sample demonstrates

| Measure | Observed synthetic result |
|---|---:|
| Net sales | €345.60 (48 packs × €7.20) |
| Gross profit | €196.80 / 56.9% |
| Contribution before overhead | €149.83 / 43.4% |
| Net sales / modeled cup | €0.3000 |
| Contribution / modeled cup | €0.1301 |
| Break-even unit price at 48 packs | €3.99 |
| Minimum unit price for 20% contribution target | €5.02 |
| Break-even order volume at €7.20 | 5 packs |
| Inventory position / reorder point | 23 / 33 packs |
| Rounded reorder suggestion | 60 packs (96 under demand/lead-time stress) |

The order meets the example contribution target, yet stock position is below the modeled reorder point. Both outputs come from the same deterministic engine. They are illustrative decisions for the specified assumptions, **not business performance or live stock**.

## How it works

```mermaid
flowchart LR
  A["Synthetic scenario JSON"] --> B["Validated units (cents, bps, packs, days)"]
  B --> C["Order arithmetic & exact price floors"]
  B --> D["Inventory planning policy"]
  C --> E["Risk classification & fictional quote preview"]
  D --> F["Base and stress reorder comparison"]
  E --> G["JSON + responsive HTML report"]
  F --> G
```

### Order economics

- Net sales = packs × net unit price; all currency values are integer euro cents.
- Gross profit = sales − acquisition cost (product only).
- Contribution = gross profit − packaging − outbound freight − order handling − channel fee.
- Channel fee is calculated from net sales in basis points and rounded half up **once per order**. Contribution margin is undefined when revenue is zero; it is not shown as a misleading percentage.
- One tea bag per modeled cup. Per-bag values are displayed to four decimals in euros; no brewing waste or downstream retail price is modeled.
- Break-even unit price and target-price floor search exact integer cents after a continuous optimistic bound, scanning the fee-rounding interval. Targets at or above the sustainable residual margin and prices beyond the bounded search range return unavailable. Break-even volume uses monotonic nonnegative contribution under positive unit economics; without positive unit economics it returns unavailable.
- The fictional quote is hold-for-review for negative contribution, break-even-only, below-target or no-revenue scenarios. A passing margin merely permits a draft for human review, never a transaction.

### Inventory scenario (not a forecast)

Inventory position = on hand + on order − backorders. Reorder point = daily demand × (lead days + safety days); order-up-to level adds demand over the review interval.

When position is at or below reorder point and demand is positive, calculate the gap to order-up-to, apply the minimum order and round up to the lot multiple. Zero modeled demand suppresses the reorder suggestion; outstanding backorders require manual review.

The stress case increases daily integer demand by 30% (rounded upward) and lead time by three days. This is a deterministic stress comparison, not observed demand or a statistical service-level model. Input caps and stress rounding are disclosed in the report.

## Tests

`node --test tests/*.test.js` covers:
- 19 deterministic tests including manually reconciled base order and stress calculations;
- exact fee rounding and minimum break-even/target prices against brute force small edge cases;
- 5-pack break-even, base/stress reorder and lot/MOQ rounding;
- insufficient margin, zero revenue, zero demand, invalid types, bounded arithmetic and impossible targets;
- HTML escaping, synthetic disclaimers, exact report values and no embedded external requests or script.

The test suite was executed under Node v24.24.0, both in memory and against the actual saved project files: 19/19 passed. CLI and report output were regenerated and matched the saved JSON and HTML byte-for-byte (SHA-256 verified). The report parsed as HTML with six tables, one H1, a responsive viewport and no script tags. The responsive CSS uses direct labels, tabular alternatives and no hover-only data; actual desktop/mobile browser rendering and visual QA remain pending.

## Repository structure

| File | Role |
|---|---|
| `margin.js` | Validated deterministic engine and JSON CLI |
| `report.js` | Static responsive HTML renderer |
| `data/scenario.json` | Clearly fictional input ledger |
| `tests/margin.test.js` | Independent arithmetic and edge regression cases |
| `demo-report.html` | Generated example report (no hosting needed) |
| `demo-result.json` | Actual example engine output |
| `package.json` | Optional npm script shortcuts, no dependencies |

## Limits

This is a small educational planning tool with a single SKU and order. The model omits business-level overhead, taxes/VAT, expiry/FEFO, real demand variability, fulfillment capacity, supplier terms, returns, promotional adjustments and inventory financing. Acquisition and packaging costs must be defined consistently to avoid double counting. Gross profit and contribution are **not net profit**. No actual costs or product claims are included.

No live orders, customer communications, purchases, supplier contracts or production deployment are performed. No model generates the arithmetic. Further work could add independent scenario validation, multi-SKU aggregation, expiry-aware inventory and controlled forecasting only after obtaining authorized data and testing against observed outcomes.
