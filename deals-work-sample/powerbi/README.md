# DMX | Post-IPO review in Power BI

Keep the review open. **No July valuation repricing, adjusted net debt, proof of fund availability, or settlement instruction.** This add-on is separate from the repository’s existing FY/Q1 Financial Analytics Studio and does not change that suite, either Excel workpaper, or the website.

## Open and review (Windows Power BI Desktop)

1. Download and extract the complete draft. Open [DMX_Post_IPO_Desk_Review.pbip](project/DMX_Post_IPO_Desk_Review.pbip) in current Power BI Desktop with enhanced PBIR/TMDL, and select **Refresh**. Keep the report and semantic model directories adjacent. It imports a reviewed snapshot embedded in the source, not a web endpoint, login, Power BI Service report or custom visual.
2. **01 Cash conversion.** For the same consolidated 9M periods, cash from operations fell **3,481.949 VND bn**. Pre-working-capital cash improved **4,058.070 VND bn**, but signed WC components swung **−6,393.805 VND bn** and interest and tax paid also increased. CFO divided by reported PAT for 9M26 is **19.0%**. The driver chart excludes statutory CFO and PAT totals to avoid double counting. Code 11 covers aggregate payables, not supplier payables alone. Investigation: request inventory aging and reconcile the payables subledger before attributing the change to suppliers; 9M cash effects are not standalone Q3 or end-of-period balance changes.
3. **02 Liquidity on two bases.** Same-lines reported cash and short-term investments rise **6,774.043 VND bn**. Reconstruct the issuer headline including restricted June IPO escrow, and it falls **6,541.037 VND bn**. The **13,315.080 VND bn** comparison-basis difference is restricted June escrow, not an incremental September cash deduction or proof of where IPO cash was used. Read the alternative bases as separate comparisons, not additive amounts. Note 5 trace distinguishes time deposits, bonds, lending and INFY contracts; require availability/restriction/proceeds evidence before treating assets as cash usable for debt.
4. Native acceptance remains **OPEN**: confirm Desktop loads, Refresh brings all source tables, both tabs render, the chart excludes non-incremental subtotal rows, amounts/units/rounding match above, and the note/opposite sign comparison is legible at Fit to page. This stage has not executed native M/DAX or Desktop rendering.

## Rebuild / source

From the repository root, Python 3.10+ and the standard library:

    python -B deals-work-sample/powerbi/build.py --check deals-work-sample/powerbi/project
    python -B deals-work-sample/powerbi/qa.py --repo .
    python -B deals-work-sample/powerbi/build.py --write new-dmx-postipo-powerbi

The read-only `--check` compares the expected output and rejects unexpected native report or model definition files, such as a stale visual left in the project folder. It does not delete files or flag local Desktop cache and notes outside the definition folders.

The builder reads exact raw **VND** from the verified saved original workpaper viewer packet and the existing liquidity view’s documented June inputs, checks the workbook identity/basis, ties both independent CFS20 totals, cross-checks September subtotals, and converts VND to VND bn once. For the cash-conversion feed, it also checks each selected amount, source code, role and reporting basis against the local filed workpaper. It checks September cash (BS 110) directly against the filed workpaper, and short-term investments (BS 120) against the four validated Note 5 categories. Both retain their balance-sheet source labels. An unchanged total cannot validate offsetting changes within either feed. For this fixed reporting snapshot, the builder checks each June web input against the reviewed filing at its original VND precision (codes 110, 120 and 165); an unchanged total does not excuse offsetting changes to those source lines. To refresh a changed reporting period, update the filed workpaper and matching viewer packet together, and verify the reporting scope and reviewed source anchors, then regenerate and reopen the PBIP. Report truth is not inferred from the size of a chart.

Provenance:
- [DMX signed consolidated Q3 financial statements, physical p. 10](https://cdnv2-tmdt.dmx.vn/dmxvn/investorrelations/files/posts/2026/10/0/82/b2/82b2fe1d541c25fd1fa2e939988dc70f.pdf#page=10) — CFS codes 08–20 for 9M26/9M25. [Physical p. 9](https://cdnv2-tmdt.dmx.vn/dmxvn/investorrelations/files/posts/2026/10/0/82/b2/82b2fe1d541c25fd1fa2e939988dc70f.pdf#page=9) — reported profit, code 60; [p. 5](https://cdnv2-tmdt.dmx.vn/dmxvn/investorrelations/files/posts/2026/10/0/82/b2/82b2fe1d541c25fd1fa2e939988dc70f.pdf#page=5) — balance-sheet lines 110/120; [p. 25](https://cdnv2-tmdt.dmx.vn/dmxvn/investorrelations/files/posts/2026/10/0/82/b2/82b2fe1d541c25fd1fa2e939988dc70f.pdf#page=25) — investment disaggregation, Note 5.
- [Reviewed signed H1 statements, physical p. 8](https://static2.vietstock.vn/vietstock/2026/9/3/20260828___dmx___bctc_hop_nhat__da_kiem_toan__v___esign.pdf#page=8) — June balance-sheet codes 110, 120, 165. [Note 4.2, physical p. 27](https://static2.vietstock.vn/vietstock/2026/9/3/20260828___dmx___bctc_hop_nhat__da_kiem_toan__v___esign.pdf#page=27) — restricted deposit. The two comparison definitions match the [existing liquidity evidence page](../web/dmx-ipo-liquidity.html); accounting workbook has a different year-opening column and it is **not** used as June data.
- [Original workpaper](../DMX_Post_IPO_Workpaper.xlsx) and [desk memo](../DMX_POST_IPO_DESK_REVIEW.md) — source-cell evidence, change-of-basis and no-repricing boundary.

Design: owner’s Credit Portfolio Monitoring / SME corporate visual reference, Segoe UI, 1440×900 desktop, explicit status text besides color. Microsoft [Power BI projects](https://learn.microsoft.com/power-bi/developer/projects/projects-overview) and [enhanced PBIR](https://learn.microsoft.com/power-bi/developer/projects/projects-report).

