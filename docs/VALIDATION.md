# Kiểm chứng Caro 3D V1

Ngày 14/12/2026, Windows x64, Intel Core i7-13700H, Intel Iris Xe, Node 24.22.3, npm 12.2.2. Thư mục đầu vào chỉ chứa hai tài liệu, không có Git. Không triển khai online.

## Cập nhật Mèo X và Thỏ O

Chạy lại typecheck, lint, 29/29 Vitest, build và [12/12 Playwright](mascots.txt) sau khi thêm hai nhân vật. Kiểm tra bốc và trả quân, khóa lượt, hoàn tác giữa hoạt ảnh, giảm chuyển động, đánh nhanh, hai camera, bàn phím và cảm ứng giả lập. [Hai nhân vật](screenshots/mascots.png) · [Đang đưa quân xuống bàn](screenshots/throw.png). Số đo Edge bên dưới thuộc lần nghiệm thu MVP trước khi thêm nhân vật.

## Bản production ban đầu

| Lệnh đã chạy | Kết quả |
| --- | --- |
| `npm ci --no-audit` | Cài sạch 191 gói theo lockfile. Không chạy audit bảo mật. |
| `npm run typecheck` | vue-tsc strict đạt |
| `npm run lint` | ESLint đạt |
| `npm run test:unit` | 29/29 qua trên Vitest |
| `npm run build` | Vite 8.4.2 tạo dist, có worker riêng và các gói giao diện, hình học, WebGL |
| `npx playwright install chromium --only-shell` | Đã cài Chromium Headless Shell |
| `npm run test:e2e` | 11/11 qua trong 34,4 giây trên Chromium 160.0.8195.19. Playwright chạy vite preview trên cổng 4183 |
| `$env:EDGE_GPU='1'; npm run test:e2e -- motion` | 2/2 qua khi đo lại với Edge 158.0.4370.61 dùng GPU |

[Nhật ký kiểm tra sạch](clean.txt) · [Nhật ký Edge](edge.txt). Cảnh báo biến màu terminal của Node và thống kê thời gian đóng gói worker không làm hỏng build. Các bài kiểm tra canvas hai góc và ván đấu máy trọn vẹn có bắt lỗi console và ngoại lệ trang, không ghi nhận lỗi trong các luồng đó.

## Luật, AI và trạng thái

- Hai bộ luật được thử trên bốn hướng, góc bàn, chuỗi đứt, chặn 0–2 đầu, chuỗi 6, hai hướng giao nhau và nước không hợp lệ. Fixture 225 nước xen kẽ theo mẫu (cột + 2 × hàng) mod 4, phát lại từ đầu để kiểm tra hòa và một biến thể thắng ở ô cuối.
- Vitest kiểm tra thắng trước chặn, mối đe dọa duy nhất và nhiều mối đe dọa, nguồn ngẫu nhiên cố định, deadline, undo, dữ liệu hỏng, lỗi và timeout worker bằng đồng hồ giả. Chủ động gọi lại callback đã hủy sau undo, restore và ván mới.
- Trên trình duyệt, chơi hết ván PvP ở cả 3D và 2D, thử bàn phím, chơi hết ván đấu máy, tải lại khi đã thắng và hoàn tác. Chọn O để máy mở tâm, chọn X ở cả ba mức. Thử hủy bằng ván mới và hoàn tác, tải lại khi máy còn tính rồi tiếp tục, xác nhận chỉ một phản hồi. Ép bộ nhớ từ chối ghi và thử bản lưu hỏng.
- Đo trên Chromium từ gửi postMessage đến nhận message, mỗi trường hợp một mẫu, gồm thời gian khởi động còn lại của worker. Khi chọn O, máy khai cuộc sau 40,5 ms. Khi X đi giữa, máy đáp ở mức Dễ sau 12,2 ms, Vừa 38,0 ms, Khó 1.514,5 ms. Mức Khó vượt mục tiêu tìm kiếm 1.500 ms khoảng 14,5 ms tính cả giao tiếp, vẫn dưới watchdog 2 giây. Không dùng nước dự phòng trong các mẫu này.

## Canvas và hình ảnh

- Sau resize từ 1440 × 900 xuống 1240 × 810, nhấp theo phép chiếu tâm ô trên canvas WebGL 2 tại bốn góc, tâm và giữa bốn cạnh. Kiểm tra ảnh chụp, sau đó so sánh danh sách chín quân X/O với ô tương ứng khi chuyển về 2D. Kéo rồi đặt lại camera không thêm nước. Thử mất ngữ cảnh qua WEBGL_lose_context cả khi đang chờ máy, và ép getContext trả null lúc khởi tạo.
- Giả lập cảm ứng 390 × 844, phóng to, chạm đổi ô, kiểm tra nút xác nhận, xoay ngang 844 × 390 rồi trở lại dọc. Không dùng điện thoại vật lý. Đã kiểm tra nút âm thanh, chưa thẩm định chất lượng tiếng qua loa thật.
- [Menu desktop](screenshots/menu.png) · [Menu cảm ứng](screenshots/menu-mobile.png) · [Đang chơi trên màn hình nhỏ](screenshots/mobile.png)
- [Góc nghiêng](screenshots/angle.png) · [Trên cao](screenshots/top.png) · [X thắng](screenshots/win.png) · [Kết quả đấu máy](screenshots/result.png)

## Hiệu năng

Dựng lại 160 nước hợp lệ, xoay camera nghiêng qua sự kiện con trỏ tổng hợp theo từng requestAnimationFrame. Đếm lần WebGL clear khi dựng khung hình chia cho thời gian thực, DPR 1. Đây là tốc độ ứng dụng gửi khung hình trong bài thử, không đo trực tiếp tốc độ quét màn hình.

| Trình duyệt và renderer | Viewport | Canvas | Khung / thời gian | FPS |
| --- | --- | --- | --- | ---: |
| Edge, Iris Xe D3D11 | 1440 × 900 | 668 × 668 | 211 / 3,512 s | 60,1 |
| Edge, Iris Xe D3D11 | 390 × 844 giả lập | 390 × 390 | 209 / 3,502 s | 59,7 |
| Chromium, SwiftShader | 1440 × 900 | 668 × 668 | 93 / 3,546 s | 26,2 |
| Chromium, SwiftShader | 390 × 844 giả lập | 390 × 390 | 76 / 3,502 s | 21,7 |

Đạt mục tiêu desktop trên GPU Intel. Kết xuất phần mềm SwiftShader thấp hơn mục tiêu, có thể chuyển sang bàn 2D. Không suy ra FPS điện thoại từ viewport giả lập. Để xác minh mốc 30 FPS trên điện thoại, cần mở bản build trên thiết bị thật và đo lại khi xoay bàn nhiều quân. Chưa thử Safari, Firefox hay tab chạy nền.
