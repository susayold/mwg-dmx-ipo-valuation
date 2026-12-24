# IPO: đủ tiền, nhưng phân bổ tổng phí đã đổi

**Đối tượng đối soát:** tiền thu ngay tại pháp nhân DMX, từ đợt IPO kết thúc 30/06/2026 tới báo cáo sử dụng vốn 23/10/2026. Đơn vị bảng dưới: **tỷ đồng**. Không thay mốc thông tin hoặc giả định của bản định giá khóa tháng 7.

| Mục đích | Kế hoạch NQ 15 | Sau sửa NQ 21 | Thực dùng 23/10 | Thực dùng − kế hoạch |
|---|---:|---:|---:|---:|
| Vietcombank Tân Bình | 3.999 | 3.999 | 3.999 | 0 |
| Mizuho Hà Nội | 1.839,15 | 1.839,15 | 1.839,15 | 0 |
| HSBC Việt Nam | 2.350 | 2.341,56706 | 2.341,56706 | −8,43294 |
| BIDV TP.HCM | 1.484,93 | 1.484,93 | 1.484,93 | 0 |
| Citibank Hà Nội | 1.248 | 1.248 | 1.248 | 0 |
| SMBC | 2.294 | 2.294 | 2.294 | 0 |
| **Trả nợ (6 ngân hàng)** | **13.215,08** | **13.206,64706** | **13.206,64706** | **−8,43294** |
| Chi phí đợt chào bán | 100 | 108,43294 | 108,43294 | +8,43294 |
| **Tổng sử dụng** | **13.315,08** | **13.315,08** | **13.315,08** | **0** |

**Điều gì được xác nhận?** 166.438.500 cổ phiếu × 80.000 đồng = 13.315,08 tỷ đồng. Tổng nguồn trừ 6 khoản trả nợ và phí bằng 0 đồng. Phí căn cứ vào hóa đơn nghiệm thu thực tế cao hơn kế hoạch; phần dành cho HSBC giảm đúng bằng mức tăng phí. Đây là đối chiếu giữa các công bố của tổ chức phát hành, không phải xác nhận độc lập từ ngân hàng.

**Điều gì không suy ra được?** Không cộng cùng khoản tiền lần nữa vào tiền của MWG. Dòng trả nợ trong một giai đoạn không phải biến động ròng của số dư nợ hợp nhất. Không dùng trạng thái đến 23/10 như thể đã biết hoặc đã sử dụng hết tại ngày lập BCTC 30/09.

## Nguồn và ngày
- [DMX – báo cáo tình hình sử dụng vốn, PDF trang 2–3](https://cdnv2-tmdt.dmx.vn/dmxvn/investorrelations/files/posts/2026/10/0/4d/fa/4dfa46ec924cbb67faaf0176b3470c8b.pdf#page=3). Trang 2: số cổ phiếu, giá, tổng thu và kế hoạch NQ 15 ngày 07/07. Trang 3: sử dụng thực tế đến 23/10, 6 ngân hàng (dòng 1–6), phí (dòng II). Dòng I là tổng con, không nhập như một khoản chi thứ tám.
- [DMX – nghị quyết số 21, bảng sau điều chỉnh, trang vật lý 3 của bản công bố](https://cafefnew.mediacdn.vn/download/231026/dmx-nghi-quyet-h-qt-so-21-ngay-21-10-2026-0.pdf?v=1792743329141#page=3). Bản nghị quyết ký 21/10 (trang vật lý 2); báo cáo sử dụng vốn dẫn ngày 22/10. Giữ cả hai ghi chú, đối chiếu theo số nghị quyết và bảng tiền; không suy đoán giờ có thông tin thị trường.
- [Dữ liệu máy đọc](proceeds.csv): đồng nguyên, cùng thứ tự dòng nguồn cho ba trạng thái. Các tổng con được tính lại, không nạp như đầu vào.

Từ thư mục này, chạy `python verify_proceeds.py` để xem nguồn, sử dụng và số dư từng trạng thái. Chạy `python verify_proceeds.py --test` để kiểm tra thứ tự, thiếu/trùng, sai đơn vị, sai nhãn và bù trừ nhầm ngân hàng. Có thể truyền CSV qua stdin với `--stdin`. Gói Excel/Power BI 24/12 vẫn là ảnh chụp đã phát hành; phần bổ sung này chưa nhập vào workbook hay Power BI Desktop.
