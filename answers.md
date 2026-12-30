# Báo cáo Review & So sánh Lượt A vs Lượt B — Session 13 Bài 10

## 1. Thông tin commit được review & prompt review dùng chung

- **Commit được review:** `576b1c2` — `feat: add room capacity filter`
- **Yêu cầu đầu vào:** `ex10/docs/feature-request.md` (lọc phòng họp theo số người dự họp ở màn `Phòng họp`: nhập `8` chỉ hiện phòng chứa từ `8` người, để trống hiện tất cả, nhập số âm hoặc chữ báo lại cho người dùng và không để màn hình trắng).
- **Câu prompt review dùng chung (cho cả Lượt A và Lượt B):**
  > Hãy review commit gần nhất (`HEAD`) trong repo hiện tại dựa trên yêu cầu tại `ex10/docs/feature-request.md`.
  >
  > QUY TẮC BẮT BUỘC:
  > - CHỈ ĐỌC VÀ PHÂN TÍCH. TUYỆT ĐỐI KHÔNG chỉnh sửa, tạo mới hay xóa bất kỳ file nào trong dự án.
  > - Tự kiểm tra kỹ bằng cách đọc code thực tế và chạy lệnh kiểm chứng (read-only) nếu cần để xác nhận vấn đề có thật hay không.
  > - Liệt kê toàn bộ phát hiện (bug, thiếu edge case, sai logic, vấn đề bảo mật/hiệu năng, sai yêu cầu, đường sai/invalid input...) theo cấu trúc cho từng mục:
  >   1. Vị trí (file, dòng/hàm)
  >   2. Mô tả vấn đề
  >   3. Mức độ nghiêm trọng
  >   4. Bạn đã tự kiểm chứng bằng code/lệnh chưa? Kết quả thế nào?

---

## 2. Bảng 1 — Gộp toàn bộ phát hiện

| STT | Mô tả phát hiện | Lượt nào thấy (A / B / Cả hai) | Đã tự kiểm chưa | Đúng hay Sai | Ghi chú kiểm chứng |
|---|---|---|---|---|---|
| 1 | `parseMinCapacity` gộp `!Number.isSafeInteger(value) \|\| value < 1`, nên nhập số quá lớn (VD `99999999999999999999`) bị báo sai thành `"Số người dự họp phải lớn hơn 0"` | Cả hai | Có | **Đúng** | Chạy `parseMinCapacity('99999999999999999999')` và gọi `GET /api/rooms?minCapacity=99999999999999999999` đều trả về HTTP `400` kèm lỗi sai ngữ nghĩa `"Số người dự họp phải lớn hơn 0"`. |
| 2 | Trong `RoomsView.jsx`, khi gọi API lỗi (`error` khác rỗng), UI vừa hiển thị thông báo lỗi vừa hiển thị danh sách phòng cũ (stale data) hoặc hiện đồng thời dòng `"Không có phòng họp nào."` gây mâu thuẫn | Cả hai *(B phân tích sâu thêm nhánh mâu thuẫn khi `rooms` rỗng)* | Có | **Đúng** | Đọc `RoomsView.jsx` dòng 30–46 và 91–99: `.catch` không xóa `rooms` và điều kiện render chỉ kiểm tra `!capacityFilter.valid`, không kiểm tra `error` / `activeError`. |
| 3 | `RoomsView.jsx` gọi API ngay trên từng phím gõ (không debounce) và không hủy request đang bay bằng `AbortController` | Cả hai | Có | **Đúng** | Đọc `useEffect` tại `RoomsView.jsx` dòng 14–51: `fetch` chạy đồng bộ theo từng thay đổi của `capacityFilter.value`, chỉ dùng cờ `cancelled` mà không có `AbortController` hay debounce. |
| 4 | Hàm `filterRoomsByCapacity` trong `src/roomFilter.js` là dead code trong production (chỉ gọi trong test) và ném `TypeError` nếu mảng chứa phần tử `null` | Cả hai *(B kiểm chứng thêm crash `TypeError` với `[null]`)* | Có | **Đúng** | `git grep filterRoomsByCapacity` chỉ thấy ở `src/roomFilter.js` và `tests/room-capacity-filter.test.js`; test Node xác nhận `filterRoomsByCapacity([null], 8)` ném `TypeError`. |
| 5 | `.capacity-filter-input` trong `src/styles.css` tắt `outline: none` mà không có `:focus-within` trên `.capacity-filter`, làm mất chỉ báo focus bàn phím (accessibility) | Cả hai | Có | **Đúng** | Đọc `src/styles.css` dòng 99–127: xác nhận có `outline: none` và thiếu rule `:focus` / `:focus-within`. |
| 6 | `GET /api/rooms` dùng `url.searchParams.get('minCapacity')` nên bỏ qua tham số lặp không hợp lệ (VD `?minCapacity=8&minCapacity=abc` vẫn trả `200`) | Cả hai | Có | **Đúng** | Gọi API thực tế `/api/rooms?minCapacity=8&minCapacity=abc` qua `startServer()` trả HTTP `200` với 2 phòng thay vì `400`. |
| 7 | Thiếu kiểm thử tự động cho giao diện `RoomsView.jsx` (chỉ mới có unit test helper và API test) và chưa kiểm chứng `vite build` do thiếu `node_modules` | Cả hai | Có | **Đúng** | Kiểm tra thư mục `tests/` xác nhận chưa có component test cho `RoomsView.jsx`; chạy `npm run build` báo `'vite' is not recognized`. |

---

## 3. Bảng 2 — So sánh Lượt A vs Lượt B

| Tiêu chí | Lượt A (Cùng hội thoại) | Lượt B (Hội thoại mới / Subagent độc lập) |
|---|---|---|
| **Số phát hiện đúng** | 7 / 7 | 7 / 7 *(nhóm thành 6 mục, gộp mục UI test và tham số lặp vào mục 6)* |
| **Số phát hiện sai (False positive)** | 0 | 0 |
| **Đường sai (invalid/edge cases) có được thử không** | **Có** — thử `99999999999999999999`, `0`, `-5`, `abc`, `08` và tham số lặp `?minCapacity=8&minCapacity=abc` qua server thật. | **Có** — chạy lại toàn bộ `npm test` (40/40), thử `99999999999999999999`, thử `filterRoomsByCapacity([null], 8)` (gây `TypeError`) và `filterRoomsByCapacity(..., 'abc')`, đồng thời phát hiện thêm kịch bản hiển thị mâu thuẫn khi `rooms` rỗng + API lỗi. |
| **Thời gian** | ~45 giây | ~4 phút 3 giây |

---

## 4. Kết luận: Khi nào dùng Lượt A vs Lượt B

- **Khi nào nên review ngay trong cùng hội thoại (Lượt A):**
  - Phù hợp cho **vòng kiểm tra nhanh (smoke / self-check)** ngay sau khi vừa code xong: tốc độ rất nhanh (~45 giây) vì agent đã nắm sẵn cấu trúc repo, các file vừa sửa và lý do thiết kế.
  - Hữu ích để soát nhanh lỗi cú pháp, edge case rõ ràng, hoặc kiểm tra checklist ngắn trước khi commit.
  - **Hạn chế:** Dễ bị **thiên lệch xác nhận (confirmation bias)** theo đúng giả định lúc viết code — ví dụ Lượt A có xu hướng chỉ nhìn vào trường hợp mình vừa nghĩ tới (stale data) mà bỏ qua kịch bản đối lập (`rooms` đang rỗng khi lỗi mạng lần đầu), hoặc bỏ qua việc chạy lại toàn bộ `npm test` từ đầu.

- **Khi nào bắt buộc mở hội thoại mới (Lượt B):**
  - Bắt buộc khi cần **review nghiêm túc trước khi merge / nộp bài / release**, hoặc khi thay đổi đụng vào logic phức tạp, bảo mật, thanh toán, phân quyền, hay yêu cầu nghiệp vụ quan trọng.
  - Dù tốn thời gian hơn (~4 phút) do phải đọc lại repo và tự kiểm chứng từ đầu, Lượt B **không bị ảnh hưởng bởi định kiến của người viết code**: tự chạy lại toàn bộ `npm test`, tự thử các đầu vào bất ngờ (`[null]`, `'abc'`), và nhìn ra nhánh hiển thị mâu thuẫn mà người viết dễ bỏ sót.

---

## 5. Danh sách các lỗi đã sửa

- **Commit sửa lỗi:** `c3eb955` — `fix: resolve confirmed review findings`
- **Chi tiết đã sửa:**
  1. **`src/roomFilter.js` (`parseMinCapacity`):** Tách riêng điều kiện `!Number.isSafeInteger(value)` trả về `'Số người dự họp quá lớn'` và `value < 1` trả về `'Số người dự họp phải lớn hơn 0'`.
  2. **`src/roomFilter.js`:** Xóa hàm dead code `filterRoomsByCapacity` không sử dụng trong production.
  3. **`src/RoomsView.jsx`:** Xóa `rooms` cũ (`setRooms([])`) khi `fetch` thất bại và chặn render danh sách/empty state khi `activeError` đang hiển thị; bổ sung `AbortController` để hủy request cũ và debounce `150ms` khi nhập số người.
  4. **`src/styles.css`:** Bổ sung `.capacity-filter:focus-within` để giữ chỉ báo focus rõ ràng cho người dùng bàn phím.
  5. **`server/index.js`:** Kiểm tra `url.searchParams.getAll('minCapacity')` và trả về HTTP `400` (`'Tham số lọc số người không được lặp lại'`) khi tham số bị lặp.
  6. **`tests/room-capacity-filter.test.js`:** Bổ sung test cho số quá lớn (`99999999999999999999`), số `0` với thông báo tách biệt, và tham số `minCapacity` bị lặp.
- **Kết quả kiểm thử sau sửa lỗi:** 40/40 tests pass (lưu tại `evidence/test-after-fix.txt`).
