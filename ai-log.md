# AI Work Log — S13 Bài 09 (Tách phần lịch ra file riêng)

## Thông tin chung
- **Dự án:** `starter-booking-app`
- **Mục tiêu:** Viết characterization tests cho các route đặt/hủy/đổi giờ lịch, sau đó refactor tách toàn bộ logic xử lý lịch từ `server/index.js` sang `server/bookings.js` mà không làm thay đổi bất kỳ hành vi nào của API.
- **Nguyên tắc tuân thủ:** Commit test trước commit refactor; không sửa file test trong commit refactor; không sửa các hành vi lạ phát hiện trong code cũ (chỉ ghi nhận vào `answers.md`); đảm bảo `.gitignore` loại trừ `node_modules/`, `.env` và file nhạy cảm.

---

## Nhật ký thực hiện

### Bước 1: Khảo sát hiện trạng & chạy bộ test gốc
- **Hành động:**
  - Liệt kê cấu trúc thư mục dự án, kiểm tra trạng thái git (chưa khởi tạo repo).
  - Đọc `package.json`, `.gitignore`, `server/db.js`, `server/index.js` và toàn bộ các file test (`tests/booking.api.test.js`, `tests/safety.api.test.js`, `tests/date.test.js`, `tests/server-helper.js`).
  - Chạy `npm test` (`node --test`) và lưu kết quả gốc vào `evidence/test-before.txt`.
- **Kết quả kiểm chứng:**
  - 3 suites, **27/27 tests PASS**, 0 fail.
  - Xác định server sử dụng `node:http` thuần (ESM) với 4 nhóm route lịch: `GET /api/bookings`, `POST /api/bookings`, `PATCH|POST /api/bookings/:id/cancel`, `PATCH /api/bookings/:id/reschedule`.

### Bước 2: Viết bổ sung characterization tests & commit riêng phần test
- **Hành động:**
  - Cập nhật `.gitignore` bổ sung `.env`, `.env.*`, `*.key`, `*.pem`.
  - Tạo file `tests/booking.characterization.test.js` bổ sung **5 trường hợp test giữ hành vi** cho các nhánh chưa có test (GET toàn bộ không lọc `owner` + `owner` không tồn tại; recurring trùng toàn bộ tuần & `weeks` không hợp lệ; `POST /cancel` body rỗng + hủy lại lịch đã hủy; `PATCH /cancel` `scope: 'following'` khi toàn bộ chuỗi đã qua; `PATCH /reschedule` JSON hỏng + kiểm tra payload trả về và dữ liệu lưu DB).
  - Chạy `npm test` và lưu kết quả vào `evidence/test-after-adding.txt`.
  - Khởi tạo git (`git init -b main`) và commit: `test: add characterization tests for booking routes` (`7dc3d59`).
- **Kết quả kiểm chứng:**
  - 4 suites, **32/32 tests PASS**, 0 fail.
  - Không thay đổi bất kỳ dòng code production nào trong commit này.

### Bước 3: Refactor tách phần lịch sang `server/bookings.js`
- **Hành động:**
  - Tạo `server/bookings.js` export hàm `handleBookingRoutes(request, response, url, send)` chứa nguyên vẹn logic của 4 nhóm route lịch từ `server/index.js`.
  - Cập nhật `server/index.js` import và gọi `handleBookingRoutes(request, response, url, send)`, gỡ các import thừa đã chuyển sang `server/bookings.js`.
  - Chạy `npm test` và lưu kết quả vào `evidence/test-after-refactor.txt`.
  - Kiểm tra `git status --short` xác nhận không có file test nào bị chỉnh sửa.
  - Commit: `refactor: extract booking routes to server/bookings.js` (`cb51443`).
- **Kết quả kiểm chứng:**
  - 4 suites, **32/32 tests PASS**, 0 fail.
  - `git diff --stat HEAD~1 HEAD` chỉ gồm 3 file: `server/bookings.js`, `server/index.js`, `evidence/test-after-refactor.txt`.

### Bước 4: Tổng hợp bằng chứng, viết `answers.md`, `ai-log.md` & đẩy lên GitHub
- **Hành động:**
  - Chạy `git log --oneline -n 5` và `git diff --stat HEAD~1 HEAD`, lưu vào `evidence/git-summary.txt`.
  - Viết đầy đủ `answers.md` (bảng API chưa test, 5 case đã chọn, bảng so sánh test, danh sách file commit refactor, 5 hành vi lạ ghi nhận, checklist kiểm thử thủ công) và `ai-log.md`.
  - Commit tài liệu: `docs: add answers.md, ai-log.md and test evidence`.
  - Kiểm tra `git status`, cấu hình remote `github` và push toàn bộ branch lên GitHub.
