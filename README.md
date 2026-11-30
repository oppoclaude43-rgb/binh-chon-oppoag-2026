# Web bình chọn OPPO Award 2026

Web tĩnh (GitHub Pages) để PG bình chọn 4 hạng mục. Phiếu được lưu vào **Google Sheet riêng của BTC** qua Google Apps Script.
Repo này **không chứa** MSNV, tên đề cử hay số liệu: tất cả nằm trong Google Sheet.

## PG bầu như thế nào
1. Mở link web và đăng nhập bằng **MSNV**, mật khẩu mặc định **123456**.
2. Lần đầu đăng nhập, PG phải **đổi mật khẩu** để người khác không bầu thay được (tắt được ở tab `Cài đặt`).
3. Web hiện 4 hạng mục. Mỗi hạng mục có tên thật của 5 đề cử thuộc các team khác; đề cử của team mình không hiện ra. Mỗi hạng mục chọn đúng 1 người.
4. Xem lại rồi gửi phiếu. Mỗi MSNV chỉ gửi được 1 lần.

## Máy chủ tự kiểm soát
- **Team của người bầu** lấy theo cột `Team` của MSNV trong tab `Cử tri`; PG không tự khai được. Phiếu có đề cử cùng team bị từ chối, kể cả khi ai đó sửa web để gửi.
- Mỗi MSNV chỉ bầu được 1 lần. Cột `Đã bầu lúc` tự điền khi gửi phiếu, sau đó MSNV đó không đăng nhập bầu lại được.
- Mỗi hạng mục phải có đúng 1 phiếu; không được bỏ trống.
- Sai mật khẩu 5 lần thì MSNV đó bị khóa 15 phút.
- Mật khẩu PG tự đặt được lưu dạng mã hóa; BTC cũng không đọc được.
- Thứ tự đề cử được xáo ngẫu nhiên cho từng người.

## 1. Tạo Google Sheet (máy chủ)
1. Điền **MSNV** cho từng PG trong tab `Cử tri` của file `Google_Sheet_binh_chon (BAO MAT).xlsx` (hoặc gửi danh sách cho người phụ trách để nhập). Cột `Team` phải là 1 trong 6 team ở tab `Đề cử`.
2. Tải file lên Google Drive, rồi chọn **Mở bằng Google Trang tính** và **Tệp > Lưu dưới dạng Google Trang tính**.
3. Trong Google Sheet: **Tiện ích mở rộng > Apps Script**. Xóa code mẫu, dán toàn bộ `apps-script/Code.gs`, rồi lưu.
4. Bấm **Triển khai > Tùy chọn triển khai mới**, loại **Ứng dụng web**:
   - Thực thi dưới dạng: **Tôi**
   - Người có quyền truy cập: **Bất kỳ ai**
   - Bấm Triển khai, cấp quyền, rồi copy **URL ứng dụng web** (kết thúc bằng `/exec`).
5. Tải lại Google Sheet. Trên thanh menu xuất hiện **OPPO Award > Kiểm tra dữ liệu**: chạy mục này để bắt các lỗi MSNV trùng hoặc trống, team gõ sai.

> Khi sửa Code.gs: **Triển khai > Quản lý triển khai > ✏️ > Phiên bản mới**. Làm vậy thì URL giữ nguyên.

## 2. Gắn URL vào web
Mở `config.js`, dán URL vào `window.VOTE_API_URL = '...'`, rồi commit và push.
Khi để trống, web chạy **chế độ DEMO** (MSNV `DEMO`, mật khẩu `123456`, dữ liệu giả).

## 3. Bật GitHub Pages
Vào repo trên GitHub, chọn **Settings > Pages > Source: Deploy from a branch > main / (root)**, rồi Save.
Sau 1–2 phút web có địa chỉ `https://<tài-khoản>.github.io/<tên-repo>/`.

## 4. Hỗ trợ PG
- **Quên mật khẩu:** xóa ô `Mật khẩu` của MSNV đó trong tab `Cử tri`, mật khẩu trở về 123456.
- **Đăng nhập báo "chưa được gán team":** điền cột `Team` cho MSNV đó.
- **Theo dõi ai đã bầu:** xem cột `Đã bầu lúc`.

## 5. Chốt phiếu
Đổi `Cài đặt > Trạng thái` thành `ĐÓNG`. Copy dữ liệu tab `Phiếu` (từ dòng 2, cột A–H), rồi dán vào sheet **Phiếu PG**, ô A4, của file `OPPO_Award_4_giai_co_che_binh_chon.xlsx`.
Sheet **Bảng điểm** sẽ tự tính kết quả.
