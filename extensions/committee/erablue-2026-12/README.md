# EraBlue: what changes for DMX if CDH subscribes?

**Evidence cut: 25 December 2026.** Keep the July pricing study frozen. This is a post-cutoff committee overlay, not a revaluation or an accounting entry.

## 1. Start with a filed number, not a price

At 30 September DMX's consolidated carrying amount for the equity-accounted joint venture was **VND 530,536,106,994**. It is not the market value of EraBlue.

| Nine months ended 30 September 2026 | VND |
|---|---:|
| Opening carrying amount | 371,159,064,528 |
| Additional capital DMX contributed | 122,390,357,255 |
| DMX share of joint venture's profit | 36,986,685,211 |
| Closing carrying amount | **530,536,106,994** |

Second tie-out: cost **513,794,797,484** plus accumulated post-investment profits **16,741,309,510** equals the same closing amount. The profit row is the investor's recognized share for nine months; not EraBlue's annual NPAT. The same source reports a 45% stake and voting rights at both year-end 2025 and September 2026. [DMX Q3 consolidated statements, note 15, printed p.30 / PDF p.32](https://cdnv2-tmdt.dmx.vn/dmxvn/investorrelations/files/posts/2026/10/0/82/b2/82b2fe1d541c25fd1fa2e939988dc70f.pdf#page=32)

## 2. A signed primary subscription is not a completed sale

In its [17 December announcement](https://www.dmx.vn/tin-tuc/cdh-investments-tro-thanh-co-dong-moi-cua-erablue-dong-hanh-cung-erajaya-digital-va-dmx-trong-giai-doan-tang-toc-5002756), DMX reported an agreement for CDH to subscribe for **up to 10% of EraBlue**. Closing was **expected** in Q1 2027. The issuing company is EraBlue and it receives the investment; DMX sells no shares and receives **zero subscription cash**. DMX says the equity method continues. No final stake, subscribed cash amount, fair value, post-close carrying amount or accounting gain is recognized in this extension. Additional ESOP dilution is possible but not quantified here.

| Hypothetical CDH post-money stake | DMX ownership | DMX share if EraBlue's profit stays at 100 | EraBlue profit needed to preserve DMX's 45-unit share |
|---:|---:|---:|---:|
| 0% | 45.00% | 45.00 | 100.00 |
| 5% | 42.75% | 42.75 | 105.26 |
| 10% | 40.50% | 40.50 | 111.11 |

**Decision rule:** assuming equal ordinary economic rights, no other dilution and a positive base profit, a 10% post-money subscription requires **11.11% earnings growth at EraBlue** for DMX's share of earnings to stay level. This is an earnings sensitivity, not a forecast or the issuer's valuation. The separate [management target for 2030](https://www.dmx.vn/eng/news/cdh-investments-backs-erablues-rapid-expansion-joining-erajaya-digital-and-dmx-as-a-new-shareholder-5002757) of about US$40m EraBlue NPAT is aspirational and not an input to this calculation. The issuer's investee-level growth statement is not the DMX reporting-currency equity-method profit growth series; neither is assumed to be a normalized run rate. Do not reduce the filed carrying amount by 10%, book a gain from a press release, put investee cash in DMX's net-cash bridge, or count future JV earnings and a separate appraisal of the same interest twice.

## 3. Keep the warrant-bond proposal separate

DMX's corrected resolution proposes a **VND 100bn** warrant-linked bond placement to refinance part of a **VND 113,908,003,638** MUFG loan. Those are a proposed source and use, not cash received, principal repaid, warrants exercised or an automatic VND 100bn net-debt reduction. This is neither EraBlue's CDH subscription nor the already-reported October IPO proceeds. [Corrected DMX resolution 30, use of proceeds, item 5](https://static2.vietstock.vn/data/HOSE/2026/NGHI%20QUYET%20HDQT/VN/20261217___dmx___dinh_chinh_nghi_quyet_so_30_ve_viec_trien_khai_phuong_an_chao_ban_trai_phieu_kem_chung_quyen.pdf#page=13)

**To move from scenario to actual:** obtain the closing filing/date, subscribed stake and consideration, updated ownership including ESOP, and later DMX financial-statement treatment. For the separate bond event, obtain placement results and evidence of use of funds.

**Reproduce:** from this directory run `python scenario.py --test` or `python scenario.py --subscription-pct 5`. Percentages are on a 0–10 scale; resulting ownership and earnings indices are conditional. No dependencies, no changes to the frozen workbook or Power BI report.
