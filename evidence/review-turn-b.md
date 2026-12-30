# Kết quả Review — Lượt B (Hội thoại mới / Ngữ cảnh độc lập)

- **Commit được review:** `576b1c2` (`feat: add room capacity filter`)
- **Thời gian thực hiện:** ~4 phút 3 giây (10:52:28 – 10:56:31)

---

# Review commit `HEAD` (`576b1c2` - `feat: add room capacity filter`)

## 1. Tổng quan & đối chiếu yêu cầu (`feature-request.md`)
- **Commit được review:** `576b1c2b6f2ec3d410de3a10df7ffe21cd15dc66` (`feat: add room capacity filter`) trong `starter-booking-app`.
- **Các file thay đổi:** `server/index.js`, `src/RoomsView.jsx`, `src/roomFilter.js`, `src/styles.css`, `tests/room-capacity-filter.test.js`, `evidence/test-after-feature.txt`.
- **Đối chiếu yêu cầu của chị Linh:**
  - Lọc phòng theo số người dự họp ở màn `Phòng họp`: **Đạt** (`RoomsView.jsx` + `GET /api/rooms?minCapacity=...`).
  - Nhập `8` chỉ hiện phòng chứa được từ `8` người (`capacity >= 8`): **Đạt** (truy vấn SQL `WHERE capacity >= ?`).
  - Để trống hiện tất cả: **Đạt** (`''`, khoảng trắng, `null`, `undefined` -> `value: null`, không lọc).
  - Nhập số âm hoặc chữ báo lại cho người dùng, không để màn hình trắng: **Đạt ở luồng cơ bản** (client chặn gọi API và hiện thông báo lỗi `role="alert"`, server trả `400` kèm `{error}`, giữ nguyên tiêu đề và thanh lọc).
- **Kiểm tra bộ test hiện tại:** Chạy `npm test` (read-only với repo, `tests/server-helper.js` dùng SQLite tạm trong `tmpdir`) -> **40/40 tests pass** (6 suites).

---

## 2. Danh sách các phát hiện chi tiết

### Phát hiện 1: Thông báo lỗi sai ngữ nghĩa khi nhập số nguyên quá lớn vượt `Number.MAX_SAFE_INTEGER`
1. **Vị trí:** `src/roomFilter.js`, dòng 16–23, hàm `parseMinCapacity`
2. **Mô tả vấn đề:**
   Điều kiện `if (!Number.isSafeInteger(value) || value < 1)` gộp chung 2 trường hợp hoàn toàn khác nhau (nhập `0` và nhập số nguyên quá lớn vượt `Number.MAX_SAFE_INTEGER`, ví dụ `99999999999999999999`) rồi đều trả về cùng một thông báo `'Số người dự họp phải lớn hơn 0'`. Nếu người dùng nhập số quá lớn, hệ thống báo "phải lớn hơn 0" là sai sự thật và gây khó hiểu. Cần tách riêng điều kiện để trả về thông báo phù hợp (ví dụ: `'Số người dự họp quá lớn'`).
3. **Mức độ nghiêm trọng:** Trung bình (Medium)
4. **Tự kiểm chứng:** Đã kiểm chứng bằng lệnh:
   `node --input-type=module -e "import {parseMinCapacity} from '../starter-booking-app/src/roomFilter.js'; console.log(parseMinCapacity('99999999999999999999'));"`
   **Kết quả:** Trả về `{ valid: false, value: null, error: 'Số người dự họp phải lớn hơn 0' }`, xác nhận lỗi có thật.

---

### Phát hiện 2: Khi API `/api/rooms` lỗi (mất mạng / HTTP 500), UI hiển thị dữ liệu cũ (stale data) hoặc hiện đồng thời thông báo lỗi và thông báo "Không có phòng..." mâu thuẫn
1. **Vị trí:** `src/RoomsView.jsx`, dòng 40–42 (`catch` trong `useEffect`) và dòng 83–99 (phần render JSX)
2. **Mô tả vấn đề:**
   - Trong `catch`, component chỉ gọi `setError(err.message)` mà không kiểm tra `error` ở nhánh render danh sách phòng bên dưới:
     `loading ? (...) : !capacityFilter.valid ? null : rooms.length === 0 ? (...) : (<div className="card-grid">...</div>)`
   - Dẫn đến 2 lỗi hiển thị:
     1. Nếu `rooms` đang rỗng (ví dụ lần tải đầu thất bại do lỗi mạng/server), UI hiển thị **đồng thời** thông báo lỗi `"Không tải được danh sách phòng"` và dòng `"Không có phòng họp nào."` (hoặc `"Không có phòng nào chứa được từ X người."`), gây mâu thuẫn vì thực tế request bị lỗi chứ không phải không có phòng.
     2. Nếu trước đó đã tải danh sách phòng (ví dụ cả 3 phòng, có `Phòng Sen` 6 người) rồi người dùng nhập `8` đúng lúc server lỗi/mất mạng, UI báo lỗi nhưng **vẫn hiển thị 3 phòng cũ bên dưới** (gồm cả phòng 6 người không khớp bộ lọc `8`).
   - Nên kiểm tra `activeError` (hoặc `error`) trước khi render trạng thái rỗng/danh sách phòng (ví dụ `!capacityFilter.valid || error ? null : ...`).
3. **Mức độ nghiêm trọng:** Trung bình (Medium)
4. **Tự kiểm chứng:** Đã kiểm chứng bằng đọc và phân tích luồng state (`loading`, `error`, `rooms`, `activeError`, `capacityFilter`) trong `src/RoomsView.jsx` dòng 6–100. (Chưa chạy E2E trên trình duyệt để giả lập mất mạng; tuy nhiên phân tích tĩnh từ code xác nhận chắc chắn nhánh render dòng 89–99 không kiểm tra `error`.)

---

### Phát hiện 3: Gọi API trên mỗi phím gõ (không debounce) và không dùng `AbortController` để hủy request cũ
1. **Vị trí:** `src/RoomsView.jsx`, dòng 14–51 (`useEffect`) và dòng 75 (`onChange`)
2. **Mô tả vấn đề:**
   Mỗi lần người dùng gõ một chữ số (ví dụ gõ `20` gồm `2` rồi `0`), `capacityFilter.value` thay đổi ngay lập tức và kích hoạt `fetch('/api/rooms?...')` cho từng phím gõ, đồng thời `setLoading(true)` làm giao diện nháy `"Đang tải danh sách phòng..."` liên tục. Dù đã có biến `cancelled` để tránh cập nhật state từ response cũ (tránh race condition ở UI), các request HTTP trước đó vẫn không bị hủy bằng `AbortController`, gây dư thừa request mạng và truy vấn SQLite.
3. **Mức độ nghiêm trọng:** Thấp (Low)
4. **Tự kiểm chứng:** Đã kiểm chứng bằng đọc trực tiếp `src/RoomsView.jsx` dòng 14–51 và 70–79: xác nhận `useEffect` chạy thẳng `fetch` theo `capacityFilter.value` mà không có debounce hay `AbortController`.

---

### Phát hiện 4: Hàm `filterRoomsByCapacity` là dead code trong production và thiếu kiểm tra đầu vào an toàn
1. **Vị trí:** `src/roomFilter.js`, dòng 27–31, hàm `filterRoomsByCapacity`
2. **Mô tả vấn đề:**
   - Hàm `filterRoomsByCapacity` được tạo mới và export nhưng **không được dùng ở bất kỳ file production nào** (`server/index.js` lọc bằng SQL `WHERE capacity >= ?`, `src/RoomsView.jsx` chỉ import `parseMinCapacity`). Hàm chỉ được gọi trong `tests/room-capacity-filter.test.js`.
   - Ngoài ra, hàm thiếu kiểm tra an toàn: nếu `rooms` chứa phần tử `null`/`undefined` sẽ ném `TypeError`; nếu `minCapacity` là chuỗi không hợp lệ (như `'abc'`) sẽ âm thầm trả về `[]`.
3. **Mức độ nghiêm trọng:** Thấp (Low)
4. **Tự kiểm chứng:**
   - Đã chạy `git grep -n "filterRoomsByCapacity"` -> chỉ xuất hiện ở `src/roomFilter.js` và `tests/room-capacity-filter.test.js`.
   - Đã chạy Node kiểm thử: `filterRoomsByCapacity([{id:1, capacity:6}], 'abc')` trả về `[]`; `filterRoomsByCapacity([null], 8)` ném `TypeError: Cannot read properties of null (reading 'capacity')`.

---

### Phát hiện 5: Xóa viền focus mặc định (`outline: none`) trên ô nhập số người mà không có chỉ báo focus thay thế (Accessibility)
1. **Vị trí:** `src/styles.css`, dòng 116–129 (`.capacity-filter-input` và `.capacity-filter`)
2. **Mô tả vấn đề:**
   `.capacity-filter-input` đặt `outline: none;` (dòng 119) nhưng không có style `:focus-within` trên `.capacity-filter` hay `:focus-visible` trên input. Người dùng điều hướng bằng phím `Tab` sẽ không nhìn thấy ô `Số người:` đang được focus.
3. **Mức độ nghiêm trọng:** Thấp (Low)
4. **Tự kiểm chứng:** Đã kiểm chứng bằng đọc toàn bộ `src/styles.css` (dòng 100–130): xác nhận có `outline: none` ở dòng 119 và không có rule `:focus` / `:focus-visible` / `:focus-within` nào đi kèm.

---

### Phát hiện 6: Thiếu kiểm thử tự động cho tầng giao diện `RoomsView.jsx` và edge case query parameter bị lặp ở API
1. **Vị trí:** `tests/room-capacity-filter.test.js` (dòng 1–113) và `server/index.js` (dòng 77)
2. **Mô tả vấn đề:**
   - Bộ test mới chỉ kiểm thử unit cho `src/roomFilter.js` và integration cho API `GET /api/rooms`, chưa có test kiểm chứng hành vi render của `RoomsView.jsx` (hiện lỗi khi nhập số âm/chữ, không bị màn hình trắng, hiện empty state khi lọc quá sức chứa tối đa, xóa trắng để hiện lại tất cả).
   - Ở `server/index.js` dòng 77, `url.searchParams.get('minCapacity')` chỉ đọc giá trị đầu tiên nếu URL có tham số lặp (ví dụ `/api/rooms?minCapacity=8&minCapacity=abc` sẽ bỏ qua `abc` và trả `200`).
3. **Mức độ nghiêm trọng:** Thấp / Gợi ý cải thiện (Low / Info)
4. **Tự kiểm chứng:** Đã đọc toàn bộ `tests/room-capacity-filter.test.js` và `server/index.js`, đồng thời chạy `npm test` (40/40 tests pass, xác nhận 8 test mới chỉ cover `roomFilter` và `GET /api/rooms`).

---

## 3. Kết luận
Commit `576b1c2` đáp ứng đúng các yêu cầu cốt lõi trong `feature-request.md`, có phân tách logic parse rõ ràng, bảo vệ được cả phía client lẫn API (dùng parameterized SQL query, không có lỗ hổng SQL injection) và 40/40 tests pass. Tuy nhiên nên xử lý trước **Phát hiện 1** (thông báo lỗi sai khi nhập số quá lớn) và **Phát hiện 2** (tránh hiển thị dữ liệu cũ hoặc thông báo rỗng mâu thuẫn khi API lỗi), đồng thời cân nhắc dọn `filterRoomsByCapacity` hoặc bổ sung focus style / debounce cho hoàn thiện hơn.
