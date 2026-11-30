# Web bình chọn OPPO Award 2026

Web tĩnh (GitHub Pages) để PG bình chọn 4 hạng mục. Phiếu được lưu vào **Google Sheet riêng của BTC** qua Google Apps Script.
Repo này **không chứa** tên đề cử, mã bầu hay số liệu: tất cả nằm trong Google Sheet.

Luật áp dụng (máy chủ tự kiểm tra):
- Mỗi mã bầu dùng được 1 lần.
- 4 hạng mục = 4 phiếu: mỗi hạng mục bầu đúng 1 người, không bỏ trống.
- Không thấy và không bầu được cho đề cử của team mình.
- Thứ tự đề cử hiển thị được xáo ngẫu nhiên cho từng người, để không ai được lợi vì đứng đầu danh sách.
- BTC đóng hoặc mở cổng ở tab `Cài đặt`.

## 1. Tạo Google Sheet (máy chủ)
1. Tải file `Google_Sheet_binh_chon (BAO MAT).xlsx` lên Google Drive, rồi chọn **Mở bằng Google Trang tính** và **Tệp > Lưu dưới dạng Google Trang tính**.
2. Trong Google Sheet: **Tiện ích mở rộng > Apps Script**. Xóa code mẫu, dán toàn bộ `apps-script/Code.gs`, rồi lưu.
3. Bấm **Triển khai > Tùy chọn triển khai mới**, loại **Ứng dụng web**:
   - Thực thi dưới dạng: **Tôi**
   - Người có quyền truy cập: **Bất kỳ ai**
   - Bấm Triển khai, cấp quyền, rồi copy **URL ứng dụng web** (kết thúc bằng `/exec`).
4. Mở URL đó trên trình duyệt: thấy `{"ok":true,...}` là máy chủ đã chạy.

> Khi sửa Code.gs: **Triển khai > Quản lý triển khai > ✏️ > Phiên bản mới**. Làm vậy thì URL giữ nguyên.

## 2. Gắn URL vào web
Mở `config.js`, dán URL vào `window.VOTE_API_URL = '...'`, rồi commit và push.
Khi để trống, web chạy **chế độ DEMO** (mã thử `DEMO01`, dữ liệu giả).

## 3. Bật GitHub Pages
Vào repo trên GitHub, chọn **Settings > Pages > Source: Deploy from a branch > main / (root)**, rồi Save.
Sau 1–2 phút web có địa chỉ `https://<tài-khoản>.github.io/<tên-repo>/`.

## 4. Phát mã và theo dõi
- Tab `Cử tri` có mã bầu của từng PG. Mỗi người nhận mã của mình qua tin nhắn riêng; không gửi cả danh sách vào nhóm chung.
- Cột `Đã bầu lúc` tự điền khi PG gửi phiếu, nên BTC biết ai đã bầu mà không cần xem nội dung phiếu.
- PG mất mã: BTC tra lại trong tab `Cử tri`. Lộ mã: đổi mã mới trong ô đó, nếu người đó chưa bầu.

## 5. Chốt phiếu
Đổi `Cài đặt > Trạng thái` thành `ĐÓNG`. Copy toàn bộ dữ liệu tab `Phiếu` (từ dòng 2, cột A–H), rồi dán vào sheet **Phiếu PG**, ô A4, của file `OPPO_Award_4_giai_co_che_binh_chon.xlsx`.
Thứ tự cột hai bên giống nhau. Sheet **Bảng điểm** sẽ tự tính kết quả.
