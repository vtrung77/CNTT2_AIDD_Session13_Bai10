# Kết quả Review — Lượt A (Cùng hội thoại)

- **Commit được review:** `576b1c2` (`feat: add room capacity filter`)
- **Thời gian thực hiện:** ~45 giây (10:50:18 – 10:51:03)

---

Dưới đây là kết quả review commit `HEAD` (`576b1c2` – `feat: add room capacity filter`) trong `starter-booking-app` đối chiếu với yêu cầu tại `ex10/docs/feature-request.md`. Không có file nào bị chỉnh sửa, tạo mới hay xóa.

---

### Phát hiện 1: Thông báo lỗi sai ngữ nghĩa khi nhập số nguyên dương quá lớn (vượt `Number.MAX_SAFE_INTEGER`)
1. **Vị trí:** `src/roomFilter.js` (dòng 16–23) — hàm `parseMinCapacity`
2. **Mô tả vấn đề:** Điều kiện `if (!Number.isSafeInteger(value) || value < 1)` gộp chung lỗi số quá lớn (`!Number.isSafeInteger(value)`) với lỗi `value < 1` và cùng trả về thông báo `'Số người dự họp phải lớn hơn 0'`. Khi người dùng nhập một số dương rất lớn (ví dụ `99999999999999999999`), hệ thống báo "phải lớn hơn 0" là gây hiểu nhầm.
3. **Mức độ nghiêm trọng:** Trung bình (Medium)
4. **Kiểm chứng:** Đã chạy lệnh kiểm chứng read-only bằng `node --input-type=module` gọi trực tiếp `parseMinCapacity('99999999999999999999')` và gọi `GET /api/rooms?minCapacity=99999999999999999999` qua `startServer()`.
   - **Kết quả:** Cả helper và API đều trả về `{ valid: false, value: null, error: 'Số người dự họp phải lớn hơn 0' }` / HTTP `400` với thông báo sai ngữ nghĩa này.

---

### Phát hiện 2: Hiển thị lẫn dữ liệu phòng cũ (stale) cùng lúc với thông báo lỗi khi gọi API thất bại
1. **Vị trí:** `src/RoomsView.jsx` (dòng 30–46 và dòng 91–99) — component `RoomsView`
2. **Mô tả vấn đề:** Khi tải dữ liệu ban đầu thành công (`rooms` đã có 3 phòng), sau đó người dùng đổi ngày hoặc nhập số người mới (ví dụ `8`) nhưng request `fetch('/api/rooms?...')` bị lỗi mạng hoặc lỗi server (`!response.ok`), nhánh `.catch` chỉ gọi `setError(err.message)` mà không xóa hoặc ẩn `rooms` cũ. Ở phần render (dòng 91–99), nhánh hiển thị chỉ kiểm tra `loading` và `!capacityFilter.valid`, không kiểm tra `error`, nên màn hình vừa hiện thông báo lỗi vừa hiển thị danh sách phòng cũ không khớp với bộ lọc hiện tại.
3. **Mức độ nghiêm trọng:** Trung bình (Medium)
4. **Kiểm chứng:** Đã kiểm tra trực tiếp logic state và JSX trong `src/RoomsView.jsx` (dòng 14–105). Xác nhận `setRooms([])` không được gọi trong `.catch` và biểu thức điều kiện render không chặn `.card-grid` khi `error` khác rỗng.

---

### Phát hiện 3: Mất viền focus (keyboard accessibility) ở ô nhập số người
1. **Vị trí:** `src/styles.css` (dòng 99–127) — `.capacity-filter` và `.capacity-filter-input`
2. **Mô tả vấn đề:** `.capacity-filter-input` tắt hoàn toàn `outline: none;` nhưng thẻ bọc `.capacity-filter` không có style `:focus-within` thay thế. Người dùng điều hướng bằng phím `Tab` sẽ không thấy dấu hiệu ô nhập liệu đang được focus.
3. **Mức độ nghiêm trọng:** Thấp (Low)
4. **Kiểm chứng:** Đã đọc trực tiếp toàn bộ rule `.capacity-filter*` trong `src/styles.css` (dòng 99–127). Xác nhận có `outline: none;` ở dòng 116 và không có `:focus` hay `:focus-within` tương ứng.

---

### Phát hiện 4: Gọi API ngay trên từng phím gõ (không debounce) và không hủy request đang bay bằng `AbortController`
1. **Vị trí:** `src/RoomsView.jsx` (dòng 14–51) — `useEffect` trong `RoomsView`
2. **Mô tả vấn đề:** Mỗi khi người dùng gõ số có nhiều chữ số (ví dụ gõ `2` rồi `0` để nhập `20`), `capacityFilter.value` đổi ngay lập tức kéo theo `fetch` mới và bật `setLoading(true)` làm nhấp nháy chữ `"Đang tải danh sách phòng..."` liên tục. Ngoài ra, cleanup chỉ dùng biến cờ `cancelled` chứ không dùng `AbortController`, nên request cũ vẫn chạy tới khi hoàn tất ở tầng mạng.
3. **Mức độ nghiêm trọng:** Thấp (Low)
4. **Kiểm chứng:** Đã đọc trực tiếp `useEffect` tại `src/RoomsView.jsx` (dòng 14–51). Xác nhận dependency `[date, capacityFilter.valid, capacityFilter.value]` kích hoạt `fetch` đồng bộ không debounce và không truyền `signal`.

---

### Phát hiện 5: Dead code — hàm `filterRoomsByCapacity` không được sử dụng trong ứng dụng
1. **Vị trí:** `src/roomFilter.js` (dòng 27–31) — hàm `filterRoomsByCapacity`
2. **Mô tả vấn đề:** Hàm `filterRoomsByCapacity` được export và có unit test riêng trong `tests/room-capacity-filter.test.js`, nhưng không có file production nào (`server/` hay `src/`) gọi tới hàm này (backend lọc trực tiếp bằng SQL `WHERE capacity >= ?`). Điều này làm phình code không cần thiết và tạo cảm giác coverage cao hơn thực tế.
3. **Mức độ nghiêm trọng:** Thấp (Low)
4. **Kiểm chứng:** Đã chạy `Select-String -Path server\*.js,src\*.js,src\*.jsx -Pattern 'filterRoomsByCapacity'`.
   - **Kết quả:** Chỉ khớp duy nhất 1 dòng là chính phần khai báo `src\roomFilter.js:27:export function filterRoomsByCapacity(rooms, minCapacity) {`.

---

### Phát hiện 6: Không xử lý tham số `minCapacity` bị lặp trong query string
1. **Vị trí:** `server/index.js` (dòng 75–80) — route `GET /api/rooms`
2. **Mô tả vấn đề:** Server dùng `url.searchParams.get('minCapacity')`, chỉ lấy giá trị đầu tiên và âm thầm bỏ qua các tham số trùng tên phía sau. Ví dụ `GET /api/rooms?minCapacity=8&minCapacity=abc` vẫn trả về `200 OK` thay vì báo `400` cho tham số không hợp lệ.
3. **Mức độ nghiêm trọng:** Thấp (Low)
4. **Kiểm chứng:** Đã chạy kiểm chứng read-only qua `startServer()` với `/api/rooms?minCapacity=8&minCapacity=abc`.
   - **Kết quả:** Trả về HTTP `200` với 2 phòng (`Phòng Trúc`, `Phòng Mai`), bỏ qua `minCapacity=abc`.

---

### Phát hiện 7: Thiếu kiểm chứng build frontend và thiếu test giao diện cho `RoomsView.jsx`
1. **Vị trí:** `src/RoomsView.jsx` và `tests/room-capacity-filter.test.js`
2. **Mô tả vấn đề:** Toàn bộ 8 test mới chỉ kiểm tra helper thuần (`roomFilter.js`) và API backend (`GET /api/rooms`), chưa có test render/tương tác cho `RoomsView.jsx` (ví dụ xác nhận nhập `-5` hoặc `abc` trên UI hiển thị thông báo lỗi và không bị màn hình trắng). Đồng thời `npm run build` chưa thể kiểm chứng do thư mục `node_modules` chưa được cài đặt trong repo.
3. **Mức độ nghiêm trọng:** Thấp–Trung bình (Low–Medium)
4. **Kiểm chứng:** Đã kiểm tra danh sách file test trong `tests/` và kết quả chạy `npm run build` trước đó (`'vite' is not recognized...`).

---

### Đánh giá chung theo yêu cầu `ex10/docs/feature-request.md`
- **Các yêu cầu chính đã đáp ứng:** Lọc phòng theo sức chứa (`>= 8`), để trống hiện tất cả, nhập số âm (`-5`) hoặc chữ (`abc`) trả lỗi tiếng Việt rõ ràng và không làm màn hình trắng; 40/40 test hiện có đều pass; `.gitignore` đã loại trừ `node_modules/`, `.env` và file nhạy cảm.
- **Điểm ưu tiên nên sửa nếu làm vòng chỉnh sửa tiếp theo:** Phát hiện 1 (thông báo lỗi sai khi số quá lớn) và Phát hiện 2 (ẩn/xóa danh sách phòng cũ khi API trả lỗi).
