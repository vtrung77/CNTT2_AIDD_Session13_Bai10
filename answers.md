# S13 Bài 09 - Tách phần lịch ra file riêng (`server/bookings.js`)

## 1. Danh sách API phần lịch & các trường hợp chưa có test

Trước khi viết bổ sung test giữ hành vi (characterization tests), toàn bộ các route xử lý lịch trong `server/index.js` gồm 4 nhóm endpoint:

| Endpoint | Phương thức | Các trường hợp (edge cases) chưa có test trước đó | Đã chọn viết test? |
| --- | --- | --- | --- |
| `/api/bookings` | `GET` | Gọi không truyền `owner` để lấy toàn bộ lịch của nhiều người dùng (`Nam`, `Hà`), kiểm tra cấu trúc field trả về và thứ tự sắp xếp (`date ASC, start_time ASC, id ASC`); gọi `?owner=<không tồn tại>` trả về `200 []`. | **Có (Test #1)** |
| `/api/bookings` | `POST` | Lặp hàng tuần (`repeatWeekly: true`) khi **tất cả các tuần đều bị trùng** (`availableDates.length === 0`) trả về `409` (cả khi `skipConflicts: false` lẫn `true`); truyền `weeks > 12` hoặc không phải số nguyên (`2.5`, `'3'`) trả về `400`. | **Có (Test #2)** |
| `/api/bookings` | `POST` | `owner` rỗng hoặc toàn dấu cách (`'   '`). | Chưa chọn (giữ phạm vi trọng tâm) |
| `/api/bookings/:id/cancel` | `POST` / `PATCH` | Gọi bằng phương thức **`POST`** (thay vì `PATCH`) với **body rỗng** (mặc định `scope = 'single'`), và hủy lại một lịch tương lai đã ở trạng thái `cancelled` (trả về `200` với `cancelledIds: []`). | **Có (Test #3)** |
| `/api/bookings/:id/cancel` | `PATCH` / `POST` | Hủy chuỗi lặp (`scope: 'following'`) khi **tất cả các buổi `booked` từ ngày chọn trở đi đều đã bắt đầu/đã qua** trả về `409` và giữ nguyên trạng thái `booked`. | **Có (Test #4)** |
| `/api/bookings/:id/cancel` | `PATCH` / `POST` | Truyền `scope: 'following'` cho lịch đơn lẻ (`seriesId = null`) rơi về nhánh hủy đơn lẻ; hoặc hủy chuỗi khi mọi buổi đã `cancelled` sẵn (`candidates.length === 0`). | Chưa chọn |
| `/api/bookings/:id/reschedule` | `PATCH` | Gửi **JSON lỗi cú pháp** (`{invalid-json`) trả về `400 {error: 'Dữ liệu không hợp lệ'}`; và khi đổi giờ hợp lệ kiểm tra đầy đủ payload trả về `{ok: true, id, startTime, endTime}` cùng dữ liệu cập nhật ở `/api/bookings` và `/api/rooms?date=...`. | **Có (Test #5)** |

### 5 trường hợp đã chọn bổ sung (trong `tests/booking.characterization.test.js`)

1. **Test #1 (`GET /api/bookings`)**: Kiểm tra lấy danh sách không truyền `owner` (có nhiều chủ sở hữu, đúng schema các trường, đúng thứ tự `date ASC, start_time ASC, id ASC`) và `?owner=KhongTonTai` trả về `200 []`.
2. **Test #2 (`POST /api/bookings` - recurring)**: Kiểm tra `weeks` ngoài khoảng `[2, 12]` hoặc không nguyên (`13`, `2.5`, `'3'`) trả về `400`; và khi toàn bộ các tuần đều trùng giờ trả về `409` dù `skipConflicts` là `false` hay `true`.
3. **Test #3 (`POST /api/bookings/:id/cancel`)**: Kiểm tra phương thức `POST` với body rỗng mặc định hủy đơn lẻ, và gọi hủy lần hai trên lịch tương lai đã `cancelled` trả về `200` với `cancelledIds: []`.
4. **Test #4 (`PATCH /api/bookings/:id/cancel` - `scope: 'following'`)**: Kiểm tra khi mọi buổi trong chuỗi đã qua/đã bắt đầu thì trả về `409 {error: 'Không thể hủy lịch đã bắt đầu hoặc đã qua'}` và không đổi trạng thái lịch nào.
5. **Test #5 (`PATCH /api/bookings/:id/reschedule`)**: Kiểm tra JSON hỏng trả về `400 {error: 'Dữ liệu không hợp lệ'}`, và khi đổi giờ thành công trả về đúng `{ok: true, id, startTime, endTime}` đồng thời phản ánh trên `/api/bookings` và `/api/rooms?date=...`.

---

## 2. Bảng so sánh kết quả chạy test

| Giai đoạn | Số suite | Tổng số test | Pass | Fail | File bằng chứng |
| --- | :---: | :---: | :---: | :---: | --- |
| **Trước khi thêm test** | 3 | 27 | 27 | 0 | `evidence/test-before.txt` |
| **Sau khi thêm test (commit `7dc3d59`)** | 4 | 32 | 32 | 0 | `evidence/test-after-adding.txt` |
| **Sau khi refactor (commit `cb51443`)** | 4 | 32 | 32 | 0 | `evidence/test-after-refactor.txt` |

---

## 3. Danh sách file thay đổi trong commit refactor

Commit refactor: `cb51443` — `refactor: extract booking routes to server/bookings.js` (xem chi tiết tại `evidence/git-summary.txt`):

| File | Trạng thái | Thay đổi |
| --- | --- | --- |
| `server/bookings.js` | Thêm mới | Chứa toàn bộ route & logic xử lý lịch (`handleBookingRoutes`) được tách từ `server/index.js` (+239 dòng). |
| `server/index.js` | Chỉnh sửa | Import và gọi `handleBookingRoutes(request, response, url, send)`; xóa logic lịch cũ (-202 / +3 dòng). |
| `evidence/test-after-refactor.txt` | Thêm mới | Lưu output chạy `npm test` sau khi refactor (+52 dòng). |

> **Xác nhận:** Không có bất kỳ file test nào trong thư mục `tests/` bị chỉnh sửa trong commit refactor.

---

## 4. Các hành vi lạ phát hiện trong code cũ (chỉ ghi nhận, KHÔNG sửa)

Trong quá trình đọc `server/index.js` và viết characterization tests, phát hiện các hành vi đáng chú ý sau (đều được giữ nguyên 100% khi tách sang `server/bookings.js`):

1. **`POST /api/bookings` cho phép đặt lịch trong quá khứ:** Không có bước kiểm tra `isBookingNotStarted` khi tạo mới, dù `cancel` và `reschedule` đều chặn lịch đã bắt đầu/đã qua (và bộ test hiện có cũng tận dụng điều này để tạo dữ liệu quá khứ kiểm thử).
2. **`POST /api/bookings` không `trim()` giá trị `owner` và `title` khi lưu:** Code chỉ kiểm tra `value.trim() !== ''`, nên nếu chuỗi có khoảng trắng ở đầu/cuối thì vẫn được lưu nguyên trạng vào SQLite.
3. **`POST /api/bookings` kiểm tra phòng bằng `Number(roomId) || 0` nhưng lưu `roomId` gốc:** Khi kiểm tra tồn tại phòng dùng `Number(roomId) || 0`, nhưng lúc kiểm tra trùng lịch và `INSERT` lại truyền thẳng `roomId` từ body (có thể là chuỗi số như `"1"`).
4. **Hủy lại lịch đã `cancelled` nhưng nằm trong quá khứ trả về `409` thay vì `200`:** Ở nhánh hủy đơn lẻ, `isBookingNotStarted(existing, current)` được kiểm tra trước `existing.status === 'booked'`, nên cùng là lịch đã hủy nhưng lịch tương lai trả `200` (`cancelledIds: []`) còn lịch quá khứ trả `409`.
5. **`PATCH /api/bookings/:id/reschedule` không kiểm tra giờ mới có nằm trong quá khứ hay không:** Chỉ kiểm tra lịch hiện tại chưa bắt đầu (`isBookingNotStarted(existing, now)`), chưa kiểm tra khung giờ mới `{date: existing.date, startTime}` có bị lùi về trước thời điểm hiện tại trong cùng ngày hay không.

---

## 5. Kiểm thử thủ công trên web (Checklist xác nhận)

Chạy `npm run server` và `npm run dev` (hoặc build `npm run build` rồi chạy `npm start`), sau đó xác nhận các thao tác sau trên trình duyệt:

- [ ] **Đặt lịch:** Tạo lịch họp mới ở màn `Đặt phòng` thành công, hiển thị ở màn `Lịch của tôi` với trạng thái `Đã đặt` và hiện khung giờ đã đặt ở màn `Phòng họp` (định dạng ngày `DD/MM/YYYY`).
- [ ] **Hủy một lịch:** Bấm `Hủy lịch` trên một thẻ `Đã đặt`, hộp thoại xác nhận tiếng Việt xuất hiện; chọn đồng ý thì thẻ đổi sang `Đã hủy` (vẫn giữ thẻ khi tải lại trang) và khung giờ được mở lại để đặt mới.
- [ ] **Hủy một chuỗi lặp:** Tạo một lịch lặp hàng tuần (ví dụ 3 tuần), chọn hủy từ một buổi trở đi (`Hủy buổi này và các buổi sau`), xác nhận các buổi chưa bắt đầu từ buổi đó trở đi đổi sang `Đã hủy`, các buổi trước đó vẫn giữ `Đã đặt`.
