# Caro 3D

Chơi hai người trên cùng thiết bị hoặc đấu máy ngay trong trình duyệt. Giao diện tiếng Việt, bàn 15 × 15. V1 chạy phía máy khách, không cần tài khoản, khóa API hay dịch vụ AI.

![Thiết lập ván](docs/screenshots/menu.png)

## Chạy tại máy

Dùng Node.js 24 (đã thử 24.22.3, npm 12.2.2). Các nhánh Node được khai báo trong `package.json` theo yêu cầu của [Vite](https://vite.dev/guide/), Vue và các gói kiểm thử trong lockfile.

```sh
npm ci
npm run dev
```

Mở địa chỉ Vite in ra. Để xem bản phát hành đã tạo sẵn, chạy `npm run preview` sau khi cài thư viện. Để tạo lại và kiểm tra từ đầu, chạy lần lượt

```sh
npm run typecheck
npm run lint
npm run test:unit
npm run build
npx playwright install chromium --only-shell
npm run test:e2e
```

Playwright tự phục vụ `dist/` trên 127.0.0.1 cổng 4183. Cần để trống cổng này. Xem [báo cáo và ảnh kiểm tra](docs/VALIDATION.md).

## Chơi một ván

- Chọn chế độ, luật và góc nhìn trên màn hình có bàn minh họa. Đấu máy cho chọn quân và độ khó. X đi trước, máy mở giữa bàn khi bạn chọn O.
- **Bốc quân** bằng cách bấm vào Mèo X hoặc Thỏ O khi đến lượt. Bấm lại nhân vật để trả quân. Chọn ô trống để nhân vật đưa quân xuống bàn. Nếu muốn đánh trực tiếp, bật **Cài đặt → Đánh nhanh**. Tùy chọn này được nhớ tại khóa `caroQuick`.
- Desktop mặc định nhìn nghiêng. Rê chuột xem ô, nhấp để đi, kéo để xoay. Dùng nút mũi tên tròn dưới bàn để đặt lại camera. Chọn **Trên cao** hoặc **2D** bất cứ lúc nào.
- Màn hình cảm ứng hoặc cửa sổ mở ở chiều rộng dưới 700 px mặc định nhìn từ trên. Chạm để chọn, chạm ô khác để sửa rồi nhấn **Đặt quân**. Kính lúp phóng to bàn, khi đó có thể cuộn để xem các vùng khác. Ở 2D, Tab vào bàn, dùng mũi tên và Enter hoặc phím cách.
- Xanh ngọc là X, đỏ san hô là O. Khung đậm đánh dấu nước gần nhất, vàng là chuỗi thắng. Âm thanh tổng hợp có thể tắt bằng nút loa. Hoạt ảnh tôn trọng tùy chọn giảm chuyển động của hệ thống.
- **Caro 5 quân** cần đúng 5 quân liên tiếp ngang, dọc hoặc chéo, hai đầu không đồng thời bị đối phương chặn. Mép bàn không tính là chặn. Chuỗi dài hơn vẫn hợp lệ nhưng không thắng ở hướng đó. **Tự do** chấp nhận mọi chuỗi từ 5 trở lên. Chỉ cần thắng một hướng. Đầy bàn mà chưa ai thắng thì hòa.
- **Hoàn tác** lùi một nước khi chơi hai người. Đấu máy lùi về trước lượt người gần nhất, kể cả khi máy đang tính hoặc ván đã kết thúc. Nước khai cuộc của máy được giữ.
- **Về menu** tạm dừng ván. **Tiếp tục ván** dùng cấu hình đã lưu. Để đổi luật, bên hoặc độ khó, chọn lại tại menu và bắt đầu ván mới. Ứng dụng hỏi trước khi bỏ ván dở có nước đi.
- Một ván được tự lưu tại khóa `caro3d` trong localStorage của từng origin. Trạng thái âm thanh dùng `caroSound`. Bản lưu lỗi sẽ có cảnh báo. Khi trình duyệt chặn ghi, chỉ nên dựa vào phiên đang mở. Nếu WebGL 2 không dùng được, trò chơi tự chuyển sang 2D.

## Mã nguồn

| Đường dẫn | Trách nhiệm |
| --- | --- |
| `src/game` | Engine TypeScript thuần, kiểm tra luật, phát lại và vị trí hoàn tác |
| `src/components`, `src/App.vue`, `src/style.css` | Vue 3, hai bàn, menu, lượt, kết quả và cài đặt |
| `src/rendering` | Three.js, camera trực giao, raycasting, hình học dùng lại và dựng hình khi có thay đổi |
| `src/stores`, `src/persistence` | Pinia, vòng đời worker, xác thực cấu hình và phát lại lịch sử |
| `src/ai` | Xếp nước, tìm kiếm, giao thức Web Worker |
| `tests` | Vitest, Playwright và thế cờ đủ 225 nước |

Máy xét thắng ngay và chặn nguy cơ tức thời theo luật hiện tại trước khi giới hạn ứng viên gần quân. Dễ chọn có trọng số trong nhóm tốt, Vừa tìm nông, Khó dùng negamax với alpha–beta và tăng dần độ sâu. Ngân sách lần lượt là 200, 600 và 1.500 ms. Nếu worker lỗi hoặc chờ khoảng 2 giây, ứng dụng dùng ô giữa nếu trống hoặc ô trống đầu tiên. Đây là dự phòng hợp lệ, có thể bỏ sót chiến thuật. Máy không bảo đảm thắng và có thể không chặn hết nhiều đe dọa độc lập.

## Đưa lên host tĩnh

Chạy `npm run build`, đưa toàn bộ **nội dung** `dist/` lên cùng một thư mục web, giữ nguyên cây `assets/`. Cấu hình trang mặc định `index.html`, phục vụ JavaScript và phông chữ đúng MIME qua HTTP(S), cho phép worker cùng origin. Đường dẫn tài nguyên tương đối hỗ trợ thư mục con. Mở bằng HTTP(S) để worker tải được. `vite preview` chỉ dùng kiểm tra cục bộ. Dự án chưa xuất bản công khai và không gồm online V2.
