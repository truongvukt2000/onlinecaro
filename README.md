# Caro 3D

**[Chơi trên GitHub Pages](https://truongvukt2000.github.io/onlinecaro/)**

Bàn 15 × 15, giao diện tiếng Việt. Chơi giải Thụy Sĩ online, đấu máy đơn hoặc chơi hai người cùng thiết bị. Không cần đăng ký.

## Tạo giải online

1. Chọn **Giải Thụy Sĩ online → Tạo phòng**. Nhập tên hiển thị, chọn luật và thời gian mỗi nước (30, 60 hoặc 90 giây).
2. Bấm **Mở phòng**, sao chép liên kết và gửi cho bạn bè. Khách mở liên kết, nhập tên và chọn **Tham gia**, hoặc dùng **Vào phòng** với mã 6 ký tự. Mỗi người dùng một trình duyệt hoặc hồ sơ riêng. Muốn vào nhanh, chọn **Vào** ở mục **Phòng đang mở**. Ai cũng thấy tên chủ phòng trong danh sách này. Bỏ chọn **Hiện phòng trong danh sách** khi tạo nếu chỉ muốn mời bằng liên kết.
3. Chủ phòng có thể **Thêm máy** Dễ, Vừa hoặc Khó, kể cả khi chơi một mình. Khi có đủ 2–16 người và máy, và mọi người đều đã kết nối, chủ phòng chọn số vòng và bấm **Bắt đầu giải**. Hai người chơi một ván. Giải 16 người mặc định 5 vòng.
4. Trước mỗi ván, hai người oẳn tù tì trong 15 giây. Ai thắng cầm X và đi trước. Hòa thì ra lại, ai chưa kịp chọn thì đối thủ đi trước. Đồng hồ tính lại sau từng nước. Hết giờ hoặc đầu hàng thì thua ván đó. Không hoàn tác trong giải. Có thể xem xếp hạng khi đang chơi, đồng hồ vẫn chạy.
5. Khi tất cả bàn đã xong, vòng kế tiếp tự bắt đầu sau 12 giây. Xem **Kết quả giải** để biết người vô địch, điểm và lịch ghép cặp từng vòng.

Vòng đầu bốc thăm. Các vòng sau ưu tiên tránh lặp cặp, ghép gần điểm và cân bằng số lượt X/O. Nếu oẳn tù tì hòa 5 lần hoặc không ai ra tay, ván giữ quân X/O theo lượt ghép này. Nếu lẻ người, ưu tiên người chưa nghỉ, ở nhóm cuối bảng. Thắng hoặc nghỉ được 1 điểm, hòa 0,5, thua 0. Xếp lần lượt theo điểm, Buchholz (tổng điểm hiện tại của các đối thủ đã đấu, bỏ lượt nghỉ), số trận thắng rồi thứ tự bốc thăm. Đây là quy ước của game.

**Trên GitHub Pages**, phòng chạy trên Cloudflare nên người chơi có thể ở các mạng khác nhau. Máy chủ giữ trạng thái, đồng hồ và kiểm tra từng nước đi. Nếu mất kết nối, game tự vào lại, hoặc mở lại đúng link bằng trình duyệt cũ. Vé vào lại nằm trong localStorage, xóa dữ liệu trang có thể làm mất ghế. Phòng rời danh sách ngay khi không còn ai kết nối và bị xóa sau 2 phút, kể cả khi còn máy hoặc giải chưa xong. Khoảng chờ này để tải lại trang không mất phòng. Mất mạng hoặc khóa điện thoại mà không báo thì được tính là đã rời sau khoảng 3 phút.

![Kết quả giải bốn người](docs/screenshots/online-results.png)

![Thiết lập ván](docs/screenshots/menu.png)

## Chạy tại máy

Dùng Node.js 24 (đã thử 24.24.0, npm 12.2.2). Các nhánh Node được khai báo trong `package.json` theo yêu cầu của [Vite](https://vite.dev/guide/), Vue và các gói kiểm thử trong lockfile.

```sh
npm ci
npm run dev
```

Mở địa chỉ Vite in ra. Sau khi build, dùng `npm start` để chạy bản Node.js tại http://127.0.0.1:4173/. `npm run preview` dùng cho kiểm tra tạm thời. Để tạo lại và kiểm tra từ đầu, chạy lần lượt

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

- Chọn chế độ, luật và góc nhìn trên màn hình có bàn minh họa. Đấu máy cho chọn độ khó.
- **Ai đi trước**: mặc định oẳn tù tì, ai thắng cầm X và đi trước. Hai người dùng chung máy thì chọn lần lượt, lựa chọn của Người 1 được giấu đến khi Người 2 chọn xong. Muốn bỏ qua, chọn thẳng X hoặc O khi đấu máy, hoặc Người 1 khi chơi hai người. Khi máy cầm X, máy mở giữa bàn.
- Mèo X và Thỏ O cho biết lượt hiện tại và ăn mừng khi thắng. Đặt quân trực tiếp trên bàn cờ.
- Desktop mặc định nhìn nghiêng. Rê chuột xem ô, nhấp để đi, kéo để xoay. Dùng nút mũi tên tròn dưới bàn để đặt lại camera. Chọn **Trên cao** hoặc **2D** bất cứ lúc nào.
- Màn hình cảm ứng hoặc cửa sổ mở ở chiều rộng dưới 700 px mặc định nhìn từ trên. Trên màn hình cảm ứng, chạm để chọn, chạm ô khác để sửa rồi nhấn **Đặt quân**. Kính lúp phóng to bàn, khi đó có thể cuộn để xem các vùng khác. Ở 2D, Tab vào bàn, dùng mũi tên và Enter hoặc phím cách.
- Xanh ngọc là X, đỏ san hô là O. Khung đậm đánh dấu nước gần nhất, vàng là chuỗi thắng. Âm thanh tổng hợp có thể tắt bằng nút loa. Hoạt ảnh tôn trọng tùy chọn giảm chuyển động của hệ thống.
- **Caro 5 quân** cần đúng 5 quân liên tiếp ngang, dọc hoặc chéo, hai đầu không đồng thời bị đối phương chặn. Mép bàn không tính là chặn. Chuỗi dài hơn vẫn hợp lệ nhưng không thắng ở hướng đó. **Tự do** chấp nhận mọi chuỗi từ 5 trở lên. Chỉ cần thắng một hướng. Đầy bàn mà chưa ai thắng thì hòa.
- **Hoàn tác** lùi một nước khi chơi hai người. Đấu máy lùi về trước lượt người gần nhất, kể cả khi máy đang tính hoặc ván đã kết thúc. Nước khai cuộc của máy được giữ.
- **Về menu** tạm dừng ván. **Tiếp tục ván** dùng cấu hình đã lưu. Để đổi luật, bên hoặc độ khó, chọn lại tại menu và bắt đầu ván mới. Ứng dụng hỏi trước khi bỏ ván dở có nước đi.
- Một ván được tự lưu tại khóa `caro3d` trong localStorage của từng origin. Trạng thái âm thanh dùng `caroSound`. Bản lưu lỗi sẽ có cảnh báo. Khi trình duyệt chặn ghi, chỉ nên dựa vào phiên đang mở. Nếu WebGL 2 không dùng được, trò chơi tự chuyển sang 2D.

## Mã nguồn

| Đường dẫn | Trách nhiệm |
| --- | --- |
| `src/game` | Engine TypeScript thuần, kiểm tra luật, phát lại, vị trí hoàn tác, ghép cặp và oẳn tù tì |
| `src/components`, `src/App.vue`, `src/style.css` | Vue 3, hai bàn, menu, lượt, kết quả và cài đặt |
| `src/rendering` | Three.js, camera trực giao, raycasting, hình học dùng lại và dựng hình khi có thay đổi |
| `src/stores`, `src/persistence` | Pinia, vòng đời worker, xác thực cấu hình và phát lại lịch sử |
| `src/ai` | Xếp nước, tìm kiếm, giao thức Web Worker |
| `tests` | Vitest, Playwright và thế cờ đủ 225 nước |

Máy xét thắng ngay và chặn nguy cơ tức thời theo luật hiện tại trước khi giới hạn ứng viên gần quân. Dễ chọn có trọng số trong nhóm tốt, Vừa tìm nông, Khó dùng negamax với alpha–beta và tăng dần độ sâu. Ngân sách lần lượt là 200, 600 và 1.500 ms. Nếu worker lỗi hoặc chờ khoảng 2 giây, ứng dụng dùng ô giữa nếu trống hoặc ô trống đầu tiên. Đây là dự phòng hợp lệ, có thể bỏ sót chiến thuật. Máy không bảo đảm thắng và có thể không chặn hết nhiều đe dọa độc lập.

Trong phòng online, máy chủ tính nước cho máy (`src/ai/quick.ts`, `src/game/bots.ts`) và chỉ có vài mili giây, nên giới hạn bằng số bước thay cho thời gian. Dễ giống khi chơi đơn, Vừa luôn chọn ô điểm cao nhất, Khó tìm thêm chuỗi bốn liên tiếp dẫn tới thắng cho mình và cho đối thủ. Khó online yếu hơn Khó khi chơi đơn.

## Vận hành máy chủ riêng

`npm run build` tạo `dist/` và `dist-server/main.mjs`. Máy chủ cần cả hai, Node và các gói production từ `npm ci --omit=dev`. Chạy `npm start` từ gốc dự án. Cấu hình `HOST`, `PORT`, `CARO_DATA` theo môi trường. Để thử LAN, đặt `$env:HOST='0.0.0.0'` trong PowerShell rồi chạy `npm start` và truy cập qua IP LAN. Khi đưa lên Internet cần HTTPS, proxy WebSocket cùng origin, giữ nguyên Host và chuyển tiếp /socket.io/ cùng /rooms. Dùng một tiến trình với ổ đĩa riêng. Máy chủ tự xác thực lượt và tính kết quả bằng engine dùng chung. Bản ghi phòng chứa vé bí mật, mặc định ở `~/.caro-3d/rooms`, ngoài thư mục web. Phòng không còn ai kết nối bị xóa sau 2 phút, đổi bằng `EMPTY_SECONDS`. Sau khi khởi động lại, người chơi cũng có 2 phút để vào lại. Dev và preview mặc định lưu trong RAM.

Các phòng Node.js dùng Socket.IO, độc lập với phòng Cloudflare trên Pages. Các file liên quan gồm `src/game/swiss.ts`, `src/game/lobby.ts`, `src/stores/online.ts`, `server/rooms.ts` và `src/components/Tournament.vue`.

## Phòng online trên Cloudflare

`worker/` là một Cloudflare Worker, mỗi mã phòng là một Durable Object. Phòng được lưu trong bộ nhớ SQLite của Durable Object, báo thức của nó xử lý hết giờ và chuyển vòng, nên phòng có thể tạm nghỉ mà không mất kết nối. Một Durable Object khác, `CaroLobby`, giữ danh sách phòng đang mở và trả về ở `/rooms`. `src/network/cloud.ts` là phía trình duyệt.

```sh
npx wrangler login --scopes account:read user:read workers:write workers_scripts:write
npm run worker:deploy
```

- `worker/wrangler.jsonc`: `ORIGINS` là danh sách trang được phép mở phòng, cách nhau bằng dấu phẩy. `EMPTY_SECONDS` là số giây giữ phòng sau khi người cuối cùng rời đi.
- `.env.pages`: `VITE_ROOMS_URL` là địa chỉ Worker mà bản Pages kết nối tới.
- Kiểm thử với Worker chạy trên máy: đặt `$env:TEST_CLOUD='1'` rồi chạy `npx playwright test online cloud toss rooms`. Cần để trống cổng 8787 và 4184.
- Kiểm thử trên link thật: đặt thêm `$env:TEST_PAGES='1'`, `$env:ROOMS_URL='wss://caro-3d-rooms.caro-3d.workers.dev'` và `$env:ROOMS_ORIGIN='https://truongvukt2000.github.io'`.
- Gói miễn phí có [giới hạn mỗi ngày](https://developers.cloudflare.com/durable-objects/platform/pricing/). Khi vượt mức, phòng online báo lỗi đến 7 giờ sáng hôm sau (giờ Việt Nam).

## Đưa lên host tĩnh

Chạy `npm run build:pages`, đưa toàn bộ **nội dung** `dist-pages/` lên cùng một thư mục web, giữ nguyên cây `assets/`. Cấu hình trang mặc định `index.html`, phục vụ JavaScript và phông chữ đúng MIME qua HTTP(S), cho phép worker cùng origin. Đường dẫn tài nguyên tương đối hỗ trợ thư mục con. Mở bằng HTTP(S) để worker tải được. `vite preview` chỉ dùng kiểm tra cục bộ. GitHub Pages dùng thư mục gốc của nhánh `gh-pages` có `.nojekyll`. Khi phát hành lại, cập nhật nhánh này bằng nội dung `dist-pages/` sau khi build, độc lập với nhánh mã nguồn `main`. Nếu dùng tên miền khác, thêm tên miền đó vào `ORIGINS` rồi deploy lại Worker. Khi build không có `VITE_ROOMS_URL`, game dùng WebRTC trên `*.github.io` hoặc khi đặt `VITE_DIRECT=1`. Cách này cần chủ phòng giữ tab mở và thường không nối được giữa hai mạng khác nhau. Cách này không có danh sách phòng. Giải offline dành cho V2.
