# DMX | Post-IPO reviewer guide

**Keep the review open. Do not reprice the July model.** In the nine months to 30 September 2026, operating cash flow fell **VND 3,482bn** year on year despite **VND 4,058bn** more operating cash before working capital. A **VND 6,394bn adverse working-capital swing**, concentrated in inventory and payables, explains the disconnect. Separately, reconcile September issuance cash to October’s documented use before adjusting post-IPO cash and debt.

[**Filing workpaper XLSX**](DMX_Post_IPO_Workpaper.xlsx) · [**Editable treasury XLSX**](DMX_Treasury_Stress.xlsx) · [**Read the deal lead memo**](DMX_POST_IPO_DESK_REVIEW.md) · [Issuer cash-flow statement](https://cdnv2-tmdt.dmx.vn/dmxvn/investorrelations/files/posts/2026/10/0/82/b2/82b2fe1d541c25fd1fa2e939988dc70f.pdf#page=10)

**Review on GitHub (no setup).** From 30 June to 30 September 2026, comparing the same balance-sheet lines (cash and equivalents plus short-term investments) shows a **VND 6,774.043bn increase**. Reconstructing the issuer headline comparison instead shows a **VND 6,541.037bn fall** because the June headline includes restricted IPO escrow. Neither comparison proves cash available for debt. [See the dated evidence and limits in the deal memo](DMX_POST_IPO_DESK_REVIEW.md#1-separate-the-plan-accounting-cutoff-and-use-of-proceeds). For valuation, [see why the peer median is withheld](DMX_POST_IPO_DESK_REVIEW.md#peer-screen-why-the-trading-median-is-withheld).

**Local browser preview only:** [Deals portfolio](web/deals-portfolio.html) · [Interactive liquidity brief](web/dmx-ipo-liquidity.html) · [Read-only workbook viewer](web/dmx-workbook.html)

[Download the current draft branch ZIP](https://codeload.github.com/susayold/mwg-dmx-ipo-valuation/zip/refs/heads/portfolio/dmx-post-ipo-review) and extract it. In the extracted repository, open `deals-work-sample/web/deals-portfolio.html` in a desktop browser; no terminal, server or build is needed. Both workbooks are in `deals-work-sample/`: `DMX_Post_IPO_Workpaper.xlsx` and `DMX_Treasury_Stress.xlsx`. The GitHub file view shows source, not the runnable pages. In the DMX brief, switch the June balance basis, then follow the highlighted worksheet cells into the filing-workpaper viewer. The viewer shows saved values and formulas. It does not edit or recalculate the workbook.

The [payment-date test](web/dmx-treasury-stress.html) and [editable treasury workbook](DMX_Treasury_Stress.xlsx) use the same read-only September figures. In Excel, change the four scenario inputs in `Treasury Stress!C9:C12`. Try moving deposit eligibility from 35% to 20% in `C11` to turn modeled headroom of 331.058bn into a modeled gap of 3,026.057bn. Neither scenario changes the July valuation or confirms a payment date.

**Power BI draft (Windows Desktop):** The [report handoff and acceptance checklist](powerbi/README.md) cover cash conversion and the two liquidity comparison bases. Use the full draft ZIP for the Power BI project; it is separate from the browser preview. Native opening, refresh and visual acceptance are not yet verified.

### Verify locally (optional)

From the repository root, run these read-only checks with Node.js 24 and Python 3. No packages or local server are needed.

```sh
node deals-work-sample/web/check-liquidity.mjs
node deals-work-sample/web/check-treasury-stress.mjs
node deals-work-sample/web/check-workbook-navigation.mjs --self-test
python3 deals-work-sample/web/check-workbook-viewer.py --self-test
python3 deals-work-sample/web/check-treasury-viewer.py --self-test
python3 deals-work-sample/web/check-treasury-xlsx.py
```

These checks cover liquidity and scenario logic, viewer links and downloads, and saved Excel values and formulas. They do not recalculate Excel or verify browser layout.

> The [public workbook viewer](https://susayold.github.io/mwg-dmx-ipo-valuation/public/downloads/deals-work-sample/dmx-post-ipo.html) is an earlier published snapshot. The draft filing-workpaper viewer and its XLSX include the verified Note 5 source correction.

![Keep the review open: illustrated decision summary](preview/decision.svg)

[01 · Follow the cash](#01-follow-the-cash) · [02 · Use the workbook](#02-use-the-workbook) · [03 · Decide what evidence to request](#03-evidence-before-repricing)

> Independent public-source desk review. DMX consolidated; September actuals and a separately dated October proceeds report. This is not a PwC work product or a valuation update.

[![Actual Excel Review tab with proceeds bases, September liquidity and open review gates](preview/review.jpg)](preview/review.jpg)

## 01 Follow the cash

| 9M 2026 minus 9M 2025 | Impact on CFO, VND bn |
|:---|---:|
| Higher operating cash before WC changes | +4,058.070 |
| Higher cash absorption from inventory | **−4,331.051** |
| Lower cash contribution from payables | **−2,535.811** |
| Receivables +441.932 and prepayments +31.124 | +473.056 |
| Higher interest paid | −383.034 |
| Higher cash tax paid | −763.180 |
| **Operating cash flow change** | **−3,481.949** |

Source: [DMX interim consolidated cash flow, lines 08–20](https://cdnv2-tmdt.dmx.vn/dmxvn/investorrelations/files/posts/2026/10/0/82/b2/82b2fe1d541c25fd1fa2e939988dc70f.pdf#page=10). Values rounded independently. Working capital absorbed **4,993.468bn** in 9M 2026 versus providing **1,400.337bn** the previous year.

**What is proven:** stock absorbed more cash while payables supplied less incremental cash. Payables still contributed cash in both periods; the negative figure is the change in that contribution. Inventory and payables account for **6,866.862bn** of gross deterioration, partly offset by receivables and prepayments. Inventory alone explains **68%** of the net working-capital deterioration. Both 9M CFO bridges reconcile with a zero residual before rounding.

**What is not proven:** whether this was a seasonal and reversible build, whether sell-through slowed, or whether suppliers shortened terms. Before a recovery goes into the forecast, segment inventory by category and age, compare receipts and sell-through with the same selling season, and reconcile supplier terms and actual payment days. Compare October/November sell-through and gross margins for September stock against prior-year matched promotional weeks. For payables, match vendor, category and invoice cohort; a shift in settlement dates alone does not prove worse terms. Use a separate forecast if aged stock requires markdowns or effective payment periods have persistently shortened.

## 02 Use the workbook

[![Actual Excel Cash Conversion tab: the inventory and payable movements and the tie to reported CFO](preview/cash-conversion.jpg)](preview/cash-conversion.jpg)

1. **Review → IPO Bridge:** compare gross proceeds, the July allocation plan, September issue cash and October use. Keep definitions and cutoff dates separate.
2. **Cash Conversion:** follow rows 16–24 including reported CFO. Rows 26–31 are a balance-sheet proxy, not a substitute for the cash-flow evidence.
3. **Sources and Checks:** green numbers link to source inputs; dark formulas calculate results. Amber flags show items still needing review. Follow source IDs to the filing and page.
4. **Controlled edit:** in a copy, change the offer price in **Sources!C8** from 80,000 to 81,000. Calculated gross proceeds change and the gross tie fails; the September cash line does not change. Reopen the original for the public-source record.

Use the filing workpaper as evidence for the signed period, not as a template for a new period. Arithmetic checks do not verify that all source figures are present. In an edited copy, formulas can read a blank source cell as zero.

**Note 5 lending:** The 31 December 2025 opening figure in `Sources!D23` is total short-term lending despite the narrower row label: **VND 4,248.516bn** includes **4,035.037bn** to securities companies and **213.479bn** to finance companies. Use the [signed Note 5 split (PDF p. 25)](https://cdnv2-tmdt.dmx.vn/dmxvn/investorrelations/files/posts/2026/10/0/82/b2/82b2fe1d541c25fd1fa2e939988dc70f.pdf#page=25) for securities-only comparisons; `Cash and Debt!D14` correctly shows the total.

## 03 Evidence before repricing

- **Settlement:** map escrow and bank value dates, the general ledger and lender confirmations. Do not infer that differences across reporting bases are fees; do not count the IPO or repayment twice.
- **Cash availability:** separate cash from deposits, bonds and loans. Obtain maturity, restriction and realizability evidence before treating short-term investments as cash-like. Use confirmed deposit value dates and verified debt due dates to check the minimum operating cash floor after each dated step. Count each deposit release only if it is not already in opening cash. Keep unconfirmed timing open. The original [Note 5 scan](https://cdnv2-tmdt.dmx.vn/dmxvn/investorrelations/files/posts/2026/10/0/82/b2/82b2fe1d541c25fd1fa2e939988dc70f.pdf#page=25) resolves the VND 18,000 extract discrepancy as a transcription error, not an issuer error.
- **Forecast:** compare like-season inventory and supplier terms before using a cash-recovery assumption. The decision is whether the working-capital pressure unwinds, not whether a spreadsheet can hold a higher revenue forecast.

**QA:** 12 arithmetic ties pass on the corrected draft workbook; diligence requests remain open. Source links and formulas were checked on the saved workbook. Microsoft Excel Desktop was not tested.
