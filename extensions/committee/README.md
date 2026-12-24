# DMX | Post-offer operating model and committee review

[**Conditional EraBlue dilution and Q3 carrying bridge**](erablue-2026-12/README.md): 45% vs a hypothetical 40.5%, 11.11% investee earnings break-even and zero DMX subscription cash. The December financing proposal is separate; no change to the July valuation.

## Reviewed edition · 24 Dec 2026

Continuing value accounts for 63.72% of EV. At a marginal return equal to WACC, modeled value falls from VND 89,196 to 81,776 per share.

**Try it** · Terminal B9 → B12:B14 → Sensitivity

[Updated workbook and Power BI](DMX-review.zip) · [Desktop checks](delivery/verified-desktop.csv) · [Excel tests](delivery/DMX.review.csv)

Check InputAudit before using the results. A failed sync leaves the prior snapshot visible. The original test inputs and desktop.csv remain for comparison.

[Download Excel and Power BI together](DMX-review.zip) · [Review PDF](delivery/DMX.pdf) · [Excel](delivery/DMX.xlsx) · [PBIP](delivery/PowerBI/Finance.pbip)

![Executive review](delivery/DMX.png)

## Hội đồng đầu tư

Giải nén ZIP, mở **Committee.html** và dùng phím mũi tên để trình chiếu 7 trang. Bản trình chiếu và ghi chú phản ánh kịch bản tại thời điểm đóng gói. Excel và Power BI hỗ trợ đổi giả định. Mô hình gốc giữ nguyên mốc khóa dữ liệu.

Với giả định tháng 12 đạt 11.800 tỷ đồng, doanh thu năm 2026 trong mô hình là 135.585 tỷ đồng. Lãi ròng quý IV ngầm định khoảng 2.682 tỷ. Hạ biên EBIT đồng đều khoảng 0,87 điểm phần trăm trong giai đoạn dự báo đưa DCF về mức giá IPO 80.000 đồng. Giá trị cuối kỳ chiếm 63,7% EV. Ưu tiên kiểm tra tiền gửi thực sự khả dụng, nợ sau IPO, biên lợi nhuận và nhu cầu vốn lưu động. Chưa đủ cơ sở suy ra giá mục tiêu MWG.

## October actual use of IPO proceeds

[Đối soát IPO theo 6 ngân hàng + phí, kèm CSV và kiểm tra](ipo-proceeds-2026-10/README.md). The October disclosures reconcile VND 13,315.08bn gross to VND 13,206.64706bn of issuer bank repayments and VND 108.43294bn of issue costs. This post-freeze supplementary evidence does not rewrite the July valuation or the packaged Excel/BI snapshot.

## Evidence and controls

- [Reported statements](../../data/processed/dmx_three_statement_facts.csv) and [normalization](../../data/processed/dmx_normalization_adjustments.csv) preserve the historical boundary. FY23 comparatives are expressly unaudited. Management figures use a different perimeter.
- [MWG issue close](https://mwg.vn/tin-tuc/dien-may-xanh-hoan-tat-thuong-vu-ipo-lich-su-thu-hon-13-300-ty-von-dieu-le-tang-len-12-677-ty-dong-5002486), July 1. Use actual placement and [existing offer bridge](../../reports/RESEARCH_REPORT.md). Only the issuer receives the primary proceeds. Fees in the frozen packaged model are assumptions; use the October supplement above for the subsequently reported use of proceeds.
- [9M and 10M observations](../../bi/issuer_updates.csv). [December 7 issuer update](https://www.dmx.vn/tin-tuc/doanh-thu-11-thang-dat-123785-ty-dong-dmx-ve-dich-ke-hoach-nam-som-mot-thang-5002745) reports 123,785 billion of eleven-month revenue, 28% comparable-store growth and 3,007 domestic sites. December and the FY27–31 store cohorts are scenarios. Site payback uses contribution before working capital. Check the fiscal-year close before relying on margins.
- [US industry benchmarks](https://pages.stern.nyu.edu/~adamodar/New_Home_Page/datafile/vebitda.html), Aswath Damodaran, January 2026. Three retail segments, EV/EBITDA for positive EBITDA firms. A hypothetical 25% haircut addresses imperfect comparability only as a sensitivity. Lease, geography and reporting conventions differ.
- Five linked annual periods follow the FY26 bridge. Core EBIT excludes financial items and JV income. Carry the joint venture at FY25 book value once. Monte Carlo shocks are fixed normal variates, seed 260707. Valuation intervals are hypothetical. The reverse margin shift holds reinvestment constant. [Sibling and parent cases](../../scripts/build_financial_model.py) retain illustrative ownership, discounts and debt. No current trading price, market upside, or investment recommendation is implied.

## Local review

Extract the entire ZIP to a short writable path on Windows. Open **DMX.xlsx** in Excel Desktop. The first tab shows the decision, Guide explains the assumptions and gold cells are planning inputs. Keep sheet names, keys and row order fixed.

Run **Start-Planning.cmd** once per session with Power BI Desktop and Windows PowerShell available. Keep the minimized watcher running and save the workbook. Wait for SYNC OK in Planning-sync.log and switch pages if a visual remains cached. The script recalculates a temporary copy and updates the local model. Opening the PBIP alone uses the packaged snapshot. Changes are local to the session. No Python or hosted refresh is needed. Keep a clean copy of the package.

## Verification

18 worksheets · 7 report pages · 28 miniature KPI charts · 2,249 numeric comparisons in Power BI Desktop. [Excel controls and shocks](delivery/DMX.test.json) · [DAX checks](delivery/checks.json) · [Desktop results](delivery/desktop.csv) · [Cell map](delivery/mapping.json) · [Source fingerprints](sources.csv).

The Desktop run validates the local engine, workbook synchronization and DAX results. Automated schema and geometry checks cover report definitions. Pixel appearance in Power BI is outside these tests.
