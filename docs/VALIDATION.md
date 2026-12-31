# Kiểm chứng Caro 3D V1

## Nâng cấp máy Vừa và Khó · 31/12/2026

Bản Pages [ce39b72](https://github.com/truongvukt2000/onlinecaro/commit/ce39b72) và Worker `148c050f` dùng mã nguồn [fe98d27](https://github.com/truongvukt2000/onlinecaro/commit/fe98d27). Cả 30 tệp công khai trùng từng byte với bản phát hành.

Vừa và Khó dùng bộ tìm nước mới `src/ai/solver.ts`, cả khi chơi đơn và trong phòng online. Dễ giữ nguyên. Cho bản mới đấu với bản cũ (d1c6afc) trên máy phát triển. Mỗi thế mở màn có 4 quân đặt sẵn, đánh hai lần để đổi bên, nửa số ván theo mỗi luật.

| Cặp đấu | Thời gian mỗi nước | Thắng – thua – hòa |
| --- | --- | ---: |
| Khó mới – Khó cũ | 1.500 ms | 23 – 1 – 0 |
| Vừa mới – Khó cũ | Vừa vài ms, Khó cũ 1.500 ms | 14 – 10 – 0 |
| Khó mới – Vừa mới | 1.500 ms | 23 – 1 – 0 |
| Vừa mới – Dễ | vài ms | 75 – 5 – 0 |
| Vừa cũ – Dễ (mốc so sánh) | rút còn 120 ms | 17 – 43 – 0 |
| Khó online mới – Khó online cũ | giới hạn của máy chủ | 122 – 35 – 3 |
| Khó online mới – Vừa online mới | giới hạn của máy chủ | 88 – 11 – 1 |

- Trên 3.000 thế cờ ngẫu nhiên, máy không đi vào ô có quân, không bỏ lỡ nước thắng ngay và không bỏ sót ô chặn duy nhất.
- Phòng một người với 15 máy Khó, đo trên máy phát triển: một lượt tính cho mọi bàn mất trung bình 2,4 ms, 99% dưới 6 ms (bản cũ 2,8 ms và 7,2 ms). Vài lượt đầu sau khi khởi động có thể lên khoảng 11–18 ms (bản cũ 7–14 ms).
- Trên Cloudflare thì nặng hơn bản cũ: ba phòng cùng lúc, mỗi phòng 15 máy Khó, một lượt tính cho mọi bàn mất 6 ms ở trung vị, khoảng 20 ms ở mức 99%, cao nhất 23 ms (bản cũ 3, 10 và 16 ms). Cả 197 lượt ghi được đều thành công, không lần nào bị ngắt.
- Vitest đạt 102/102. Playwright đạt 33/33 trên Node, 27/27 trên Worker cục bộ và 40/40 trên Pages với Worker thật. Lần đầu trên Worker cục bộ có một bài không đạt vì bài kiểm thử bấm đúng ô máy vừa đi, đã sửa và chạy lại tám lần đều đạt.
- Số ván ở thời gian thật còn ít, nên tỉ số cho thấy bên nào mạnh hơn chứ không phải tỉ lệ thắng chính xác. Chưa đo với người chơi và chưa thử trên điện thoại thật.

## Sáu câu thoại trong chat · 31/12/2026

Đã kiểm tra [Caro 3D trên GitHub Pages](https://truongvukt2000.github.io/onlinecaro/) với [mã nguồn 81582a6](https://github.com/truongvukt2000/onlinecaro/commit/81582a6), [bản phát hành fc2078d](https://github.com/truongvukt2000/onlinecaro/commit/fc2078d) và Worker `12521181`. Cả 30 tệp công khai trả về HTTP 200 và trùng từng byte với bản build và nhánh gh-pages. Sáu MP3 có tổng dung lượng 105.006 byte.

Trong một phòng riêng trên bản công khai, chủ phòng đã gửi lần lượt sáu câu. Hai phiên Chromium độc lập đóng vai đối thủ và khán giả. Mỗi phiên nhận đúng một tin cho mỗi câu. Playwright ghi thời lượng sau giải mã, kiểm tra tín hiệu âm thanh và đo từ lúc gọi `start()` đến sự kiện `ended` theo đồng hồ Web Audio. Cả 12 lượt phát đều trọn câu. Đây là phép đo trong trình duyệt, chưa đo đầu ra loa vật lý.

| Câu thoại | Tệp sau giải mã | Đối thủ | Khán giả |
| --- | ---: | ---: | ---: |
| Gà vãi! | 964 ms | 968 ms | 968 ms |
| Nhanh cái tay lên! | 1181 ms | 1189 ms | 1181 ms |
| Lêu lêu | 1331 ms | 1339 ms | 1339 ms |
| Suy nghĩ lâu thế! | 1566 ms | 1571 ms | 1571 ms |
| Chết mày nè | 861 ms | 869 ms | 869 ms |
| Thua đi cưng | 1219 ms | 1221 ms | 1221 ms |

- **Nghe thử và gửi** – Cả sáu câu đều nghe thử được trên máy người chọn. Đối thủ và khán giả chỉ nghe sau khi người chọn bấm **Gửi**. Bản nháp còn nguyên. Bấm nghe lại chỉ phát trên máy vừa bấm. Gõ “Gà vãi!” bằng bàn phím tạo tin chữ bình thường.
- **Quyền và âm thanh** – Khán giả gửi được câu thoại. Tắt riêng giọng chat hoặc tắt loa game đều ngừng phát và vẫn hiện chữ. Lựa chọn tắt tiếng được giữ sau khi tải lại. Máy chủ từ chối lần gửi tiếp theo nếu chưa đủ 3 giây.
- **Hai bàn cùng chơi** – Người đã đấu xong và người nghỉ vòng sang xem bàn 2. Khi hai người gửi gần như đồng thời, cả hai câu phát lần lượt ở bàn 2. Bàn 1 im lặng. Đổi bàn rồi quay lại hoặc tải lại trang không tự phát lịch sử.
- **Điện thoại** – Đã mô phỏng thao tác chạm trên Chromium. Ở chiều rộng 320, 360 và 390 px, nút **Gửi** nằm trọn trong khung nhìn và trang không tràn ngang.

TypeScript, ESLint, Prettier, hai bản build và 92/92 bài Vitest đều đạt. Playwright đạt 33 bài trên Node.js và 27/27 bài trên Cloudflare cục bộ, gồm 8 bài dành riêng cho Worker. Trên bản công khai, cả 9 bài trong `chat.spec.ts` và `online.spec.ts` cùng bài kiểm tra WebSocket `match chat` trong `cloud.spec.ts` đều đạt.

[Bảng chọn trên máy tính](screenshots/chat-voice-picker.png) · [Bảng chọn trên điện thoại](screenshots/chat-voice-mobile.png) · [Góc nhìn khán giả](screenshots/chat-voice-table.png)

## Bố cục trận đấu và khung chat · 31/12/2026

Đã đối chiếu [mã nguồn 5309360](https://github.com/truongvukt2000/onlinecaro/commit/5309360) và [bản phát hành ac9f2aa](https://github.com/truongvukt2000/onlinecaro/commit/ac9f2aa). [GitHub Pages](https://truongvukt2000.github.io/onlinecaro/) trả về HTTP 200. Cả 24 tệp công khai trùng từng byte với bản build và nhánh gh-pages. Máy chủ phòng không thay đổi.

Trong trận BO1 hai người, Playwright đo chiều cao vùng đọc tin (`.chat-log`) và cạnh bàn 2D (`.flat`) bằng `getBoundingClientRect()`. Số liệu làm tròn đến pixel CSS gần nhất. Cột trước đo trên bản cũ chạy cục bộ, cột sau đo trên GitHub Pages.

| Cửa sổ | Chat trước | Chat sau | Cạnh bàn trước và sau |
| --- | ---: | ---: | ---: |
| 1755 × 954 | 153 px | 337 px | 679 px |
| 1440 × 900 | 144 px | 299 px | 628 px |
| 1366 × 768 | 123 px | 270 px | 504 px |
| 761 × 740 | 118 px | 260 px | 379 px |

- Ở các chiều rộng đã thử từ 1200 px trở lên, tâm bảng tỉ số khớp với tâm bàn và tâm nút **Xếp hạng** khớp với tâm cột phải, sai số dưới 1 px. **Đầu hàng** nằm cạnh đồng hồ. Đã hủy xác nhận đầu hàng, mở xếp hạng và trở lại đúng ván đang chơi.
- Đang đọc tin mới, thu nhỏ cửa sổ vẫn thấy trọn tin cuối. Đã cuộn lên đọc tin cũ thì khung chat không kéo người đọc xuống cuối. Đổi từ máy tính sang bố cục điện thoại rồi quay lại vẫn giữ đủ bảy tin và bản nháp.
- Ở chiều rộng tối đa 760 px, tỉ số và các nút nằm dưới bàn cờ. Chat mở từ biểu tượng ở đầu trang. Đã mô phỏng cảm ứng ở các chiều rộng 320, 360 và 390 px.

TypeScript, ESLint, Prettier và cả hai bản build đều đạt. Vitest đạt 90/90. Playwright đạt 32 bài trên Node.js, 8 bài dành riêng cho Worker được chạy trong bộ 26/26 bài trên Cloudflare cục bộ. Trên GitHub Pages, cả 8 bài trong `chat.spec.ts` và `online.spec.ts` đều đạt, bao gồm xem bàn khác khi nghỉ vòng hoặc đã đấu xong, chọn lượt giữa các ván và bắt đầu lại giải.

[Bố cục BO1 ở 1755 × 954](screenshots/online-bo1-layout.png) · [Trận có chat](screenshots/chat-player.png) · [Khán giả](screenshots/chat-viewer.png) · [Người chơi xem bàn khác](screenshots/online-watch-player.png) · [Điện thoại](screenshots/chat-mobile.png)

## Chat và emoji theo bàn · 31/12/2026

Đã kiểm tra [Caro 3D trên GitHub Pages](https://truongvukt2000.github.io/onlinecaro/) với [mã nguồn 2edbe0b](https://github.com/truongvukt2000/onlinecaro/commit/2edbe0b), [bản phát hành f198e60](https://github.com/truongvukt2000/onlinecaro/commit/f198e60) và Worker `65bed81c`. Trang trả về HTTP 200. Cả 24 tệp HTML, CSS, JavaScript và phông chữ trùng từng byte với bản build và nhánh gh-pages.

| Tình huống | Kết quả |
| --- | --- |
| Hai người đấu BO3 và một khán giả | Ba phiên trình duyệt nhận đủ tin chữ và emoji. Bấm gửi nhanh vẫn giữ bản nháp. Tin đến không xóa ô đang chọn trên bàn cảm ứng. Đổi bên ở ván 2 vẫn giữ hội thoại, mở lại giải thì khung chat trống. |
| Năm người, hai bàn, một khán giả | Người được nghỉ và người vừa thắng BO1 vào xem bàn 2, cùng trò chuyện với người đang thi đấu. Tin ở bàn 2 không đến bàn 1. Đổi bàn không mang bản nháp theo. Chung kết có cuộc trò chuyện mới. |
| Phân quyền và đồng hồ | Máy chủ tự gắn tác giả và vai trò. Người còn thi đấu không thể theo dõi chat bàn khác. Khán giả được chat, không thể đặt quân hay thay đổi thể thức. Chat không thay đổi hạn đi quân và không công bố tay oẳn tù tì đang giấu. |
| Mất kết nối | Ngắt WebSocket tại trình duyệt của chủ phòng rồi gửi emoji từ khán giả. Sau khi nối lại, chủ phòng nhận đủ tin cũ và tin vừa bỏ lỡ, không lặp tin, giữ được bản nháp và đánh tiếp. Thu gọn chat báo một tin mới và mở lại xóa chỉ báo. |
| Màn hình hẹp | Playwright mô phỏng cảm ứng với chiều rộng 320, 360 và 390 px. Nút gửi nằm trong màn hình và trang không tràn ngang. |

TypeScript, ESLint, bản build Node.js và Pages đều đạt. Vitest đạt 90/90, gồm giới hạn 40 tin, độ dài, chống gửi dồn và kiểm tra Unicode. Playwright trên Node.js đạt 32 bài, 8 bài riêng cho Worker được chạy trong bộ 26/26 bài trên Worker cục bộ. Trên bản công khai, 8 bài trình duyệt và 2 bài giao thức đều đạt. Đã thử thêm WebRTC trực tiếp trên bản build cục bộ với chủ phòng, khách và khán giả.

[Người thi đấu](screenshots/chat-player.png) · [Điện thoại](screenshots/chat-mobile.png) · [Khán giả](screenshots/chat-viewer.png)

## Chọn thể thức giải · 30/12/2026

[Mã nguồn 5404dcc](https://github.com/truongvukt2000/onlinecaro/commit/5404dcc) và [bản Pages 0bb22f0](https://github.com/truongvukt2000/onlinecaro/commit/0bb22f0) dùng Worker `543efb2c`. Đã đối chiếu đủ 24 tệp công khai với bản build Pages và nhánh phát hành.

- Đã thử [tạo phòng](screenshots/online-format-create.png), thắng [BO1 sau 9 nước](screenshots/online-bo1-win.png), mở lại với cùng mã mời, chuyển sang [BO3 trên điện thoại](screenshots/online-format-duel.png), tải lại và quay về mặc định.
- Giải bốn người với BO1 và BO3 giữ đúng thể thức suốt vòng Thụy Sĩ, lịch đấu, đồng hồ chuyển vòng và [chung kết](screenshots/online-bo3-finals.png). Giải mặc định giữ chung kết BO5.
- TypeScript, ESLint và hai bản build đạt. Vitest đạt 86/86. Playwright đạt 30 trên Node.js, 23 trên Worker cục bộ và 7 tình huống online trên GitHub Pages. Thử thêm màn hình rộng từ 320 đến 1440 px và điều khiển bằng bàn phím.

## Xem bàn khác trong giải, BO3, chung kết BO5 và chơi lại · 30/12/2026

Bản [GitHub Pages](https://truongvukt2000.github.io/onlinecaro/) tại [d5478ea](https://github.com/truongvukt2000/onlinecaro/commit/d5478ea) dùng [mã nguồn 43f306d](https://github.com/truongvukt2000/onlinecaro/commit/43f306d) và Worker `caro-3d-rooms` phiên bản `d2cc6c13`. Trang trả về HTTP 200. Đã so sánh trực tiếp 24/24 tệp HTML, CSS, JavaScript và phông chữ trên web với nhánh phát hành và bản build Pages, nội dung trùng từng byte.

| Tình huống | Kết quả quan sát |
| --- | --- |
| 5 người, 2 bàn và 1 lượt nghỉ | Người nghỉ được 1 điểm, chuyển giữa hai bàn. Người đã đánh xong BO3 với tỉ số 2–0 có thể mở bàn còn lại, trở về bàn của mình rồi xem tiếp. Cả ba người đang chờ nhận được 12 nước đi ở bàn này. Khi sang vòng 2, người vừa nghỉ trở lại màn hình oẳn tù tì. |
| 4 người, 2 vòng BO3 và 1 khán giả | Chỉ hai người đứng đầu đấu BO5. Người đứng thứ hai thắng chung kết 3–0, đứng thứ nhất chung cuộc. Điểm và Buchholz của các vòng trước giữ nguyên. Hai người còn lại được xem chung kết. |
| 2 người | Vào thẳng BO5. Hòa oẳn tù tì rồi ra lại, tải lại trang giữa chừng, thắng bằng 5 quân, bên thua chọn đi trước ở ván 2 và đi sau ở ván 3. Chủ phòng mở lại giải với cùng người và mã phòng, tỉ số về 0–0. |
| Quyền xem | Thử vào từ danh sách, nhập mã và mở link xem bằng trình duyệt có ghế. Không lộ tay chưa công bố. Máy chủ từ chối khán giả quản lý phòng, ra tay, đặt quân, đầu hàng, chọn bên và mở lại giải. |
| Đồng hồ và kết nối | Không có thao tác vẫn hết giờ từng ván, chọn bên tự động và chuyển vòng. Thử ngắt kết nối giữa ván, tải lại trong lúc chọn bên, bấm logo rồi vào lại đúng ghế. |
| Chơi trên cùng máy | Bấm logo bằng chuột và bàn phím, thoát oẳn tù tì và tiếp tục ván đang lưu. Thử 2D, WebGL, chuyển camera, điều khiển cảm ứng mô phỏng và mất ngữ cảnh WebGL. |

TypeScript, ESLint, build Node và build Pages đều đạt. Vitest đạt 79/79, gồm BO3 kết thúc 2–1, BO5 kết thúc 3–2, hòa đủ 225 ô, hết giờ, chống thao tác từ ván cũ và bảo toàn điểm khi đổi X/O.

| Môi trường Playwright | Kết quả | Phạm vi |
| --- | --- | --- |
| Node.js và Socket.IO | 27 đạt, 7 bỏ qua | Kiểm tra bàn, đấu máy, chơi cùng máy và phòng online. Bảy bài riêng cho Worker chạy ở dòng dưới. |
| Cloudflare Worker cục bộ | 20 đạt | Nhóm online, phòng, oẳn tù tì và giao thức Worker. 16 người chơi và 16 khán giả đồng thời xem đủ 8 bàn. Kết nối khán giả thứ 17 được từ chối. |
| GitHub Pages và Worker thật | 33 đạt, 1 bỏ qua | Tất cả các bài trừ bài tạo đồng thời 33 kết nối chỉ chạy cục bộ. Có chờ đủ hai phút để kiểm tra việc xóa phòng vắng người. |

### Ảnh từ Playwright trên Pages

- [Nghỉ vòng](screenshots/online-bye.png) · [Đấu xong BO3](screenshots/online-watch-next.png) · [Xem bàn khác](screenshots/online-watch-player.png) · [Màn hình hẹp](screenshots/online-watch-bye.png)
- [Chọn lượt](screenshots/online-choose.png) · [Khán giả ngoài giải](screenshots/online-spectator.png) · [Vô địch và bắt đầu lại](screenshots/online-results.png)

Kiểm thử tự động dùng các phiên Chromium tách biệt trên một máy, cùng một kết nối Internet. Giao diện cảm ứng được mô phỏng. Người tham gia giải dùng luôn ghế hiện tại để xem trận khác.

## Máy trong phòng online, danh sách phòng và xóa phòng trống · 30/12/2026

Bản Pages [35c38e6](https://github.com/truongvukt2000/onlinecaro/commit/35c38e6) dùng mã nguồn [be911b6](https://github.com/truongvukt2000/onlinecaro/commit/be911b6).

- Typecheck, lint, build và 66/66 Vitest đạt. Playwright đạt 24/24 trên Node và 15/15 cho nhóm online, Worker, oẳn tù tì và phòng với Worker cục bộ, và 29/29 trên Pages với Worker thật, gồm cả lần chờ đủ 2 phút để phòng bị xóa.
- Máy: thử thêm, loại, đủ 16 chỗ, tên trùng, mức độ khó giả và chủ phòng rời đi khi chỉ còn máy. Một người với 15 máy Khó, 2 vòng, xong sau 35 giây khi người chơi đầu hàng sớm. Trên máy phát triển, Khó tính một nước trung bình khoảng 1 ms, 99% dưới 10 ms. Cho các mức online tự đấu có đối xứng bên: Vừa thắng Dễ 303–65, Khó thắng Vừa 68–40. Trên Cloudflare, ba phòng cùng lúc, mỗi phòng 15 máy Khó: một lượt tính cho mọi bàn mất 3 ms ở trung vị, 10 ms ở mức 99%, cao nhất 16 ms, không lần nào bị ngắt. Hai máy Khó có thể đấu đến đầy bàn, khi đó người đã xong ván chờ tối đa khoảng 45 giây.
- Danh sách: phòng ẩn không xuất hiện, phòng đang chơi không vào được, trang lạ không đọc được danh sách. Tên người chơi được nhớ cho lần sau.
- Xóa phòng: rời phòng chờ thì xóa ngay, đóng trang thì phòng rời danh sách ngay và bị xóa sau thời gian chờ, tải lại trang vẫn giữ ghế. Một kết nối im lặng mà không đóng được phát hiện sau 180 giây, kết nối bình thường không bị ảnh hưởng.
- [Danh sách phòng](screenshots/online-rooms.png) · [Phòng chờ](screenshots/online-lobby.png). Đã xem ở 1440, 1024, 390 và 360 px, không tràn ngang. Chưa thử trên điện thoại thật.

## Oẳn tù tì chọn người đi trước · 30/12/2026

Người thắng cầm X và đi trước. Dùng cho đấu máy, hai người cùng máy và giải online. Bản Pages [69119cd](https://github.com/truongvukt2000/onlinecaro/commit/69119cd) dùng mã nguồn [544f9f7](https://github.com/truongvukt2000/onlinecaro/commit/544f9f7).

- Typecheck, lint, build và 56/56 Vitest đạt. Playwright đạt 21/21 trên Node, 12/12 cho nhóm online, Worker và oẳn tù tì với Worker chạy cục bộ, và 26/26 trên Pages với Worker thật.
- Đã thử đủ chín cặp tay, hòa rồi ra lại, hòa 5 lần, một người hoặc cả hai không chọn trong 15 giây, đổi ý, gửi muộn, gửi dữ liệu sai, đi quân trước khi có kết quả và tải lại trang giữa chừng.
- Máy chủ không gửi lựa chọn của đối thủ trước khi cả hai đã chọn, có kiểm tra trên gói tin thật. Ván lưu và phòng tạo trước khi có tính năng vẫn chơi tiếp được.
- [Màn hình oẳn tù tì](screenshots/online-toss.png) ở viewport 390 × 844. Chưa thử trên điện thoại thật.

## Phòng online trên Cloudflare · 30/12/2026

Bản Pages [0e5f1ad](https://github.com/truongvukt2000/onlinecaro/commit/0e5f1ad) dùng Worker `caro-3d-rooms`, thay cho WebRTC. Hai máy chủ TURN mặc định của PeerJS không còn bản ghi DNS, nên WebRTC không có đường trung chuyển khi hai mạng không nối thẳng được.

- Typecheck, lint, build và 40/40 Vitest đạt. Playwright đạt 16/16 trên Node và 20/20 trên Pages với Worker thật.
- Đã thử chặn trang lạ, mã phòng sai, vé giả, hết giờ khi không có tin nhắn nào, tự chuyển vòng, đổi chủ phòng sau 15 giây, rớt kết nối giữa ván và khởi động lại Worker cục bộ giữa ván.
- Trên link thật, giải 16 người 3 vòng và giải 3 người có lượt nghỉ đều kết thúc đúng, mọi người nhận cùng một bảng xếp hạng. Nước đi tới màn hình đối thủ sau khoảng 0,13 giây.
- Các phiên tự động chạy từ cùng một máy và một mạng. Chủ dự án đã thử tay giữa hai mạng khác nhau và kết nối được.

## Đặt quân trực tiếp · 30/12/2026

[Bản phát hành 35cf5c7](https://github.com/truongvukt2000/onlinecaro/actions/runs/52670673892) dùng mã nguồn [b295572](https://github.com/truongvukt2000/onlinecaro/commit/b295572). Đã kiểm tra HTTP 200 và tệp `index-SYIbEnIv.js` trên Pages.

- Typecheck, lint, build và 40/40 Vitest đạt. Playwright đạt [16/16 trên Node](direct-node.txt) và [16/16 trên Pages](direct-pages.txt) với Chromium. Chạy `npm run test:e2e` ở máy cục bộ hoặc đặt `$env:TEST_PAGES='1'` trước lệnh này để kiểm tra trang công khai.
- Đã thử nhấp trực tiếp trên 2D, 3D, cửa sổ hẹp, thiết lập cũ ở cả hai trạng thái, tiếp tục ván và hoàn tác. [Hai nhân vật](screenshots/mascots.png) chỉ hiển thị trạng thái. [Cảm ứng giả lập](screenshots/mobile.png) vẫn cho đổi ô trước khi xác nhận.
- Đấu máy, hai người và giải online đều dùng cùng cách đặt quân. Thử sai lượt, tải lại trang khách, chơi hết ván và chuyển vòng trong giải bốn người trên cùng máy. Chưa kiểm tra điện thoại vật lý.

## Bản online trên GitHub Pages

- [Game công khai](https://truongvukt2000.github.io/onlinecaro/) · [Lần phát hành 7a25f50](https://github.com/truongvukt2000/onlinecaro/actions/runs/52668144040) thành công. HTTP 200 và đúng tệp JS của bản build.
- Node 24.24.0, npm 12.2.2. Typecheck, lint, build và 40/40 Vitest đạt. Kiểm tra ghép cặp đến 16 người, điểm, hệ số, lượt nghỉ, sai lượt, hết giờ và hòa sau 225 nước.
- [14/14 Playwright](online-node.txt) trên bản production cục bộ dùng Socket.IO. Chạy bằng `npm run test:e2e` sau build.
- [2/2 Playwright trên URL Pages](online-pages.txt) dùng PeerJS và WebRTC với trình duyệt chủ phòng. Để kiểm tra lại trong PowerShell, đặt `$env:TEST_PAGES='1'` rồi chạy `npm run test:e2e -- online`. Bỏ biến này khi quay về kiểm thử cục bộ.
- Hai phiên chơi đến thắng, thử tải lại khách, chặn đánh sai lượt và kiểm tra 5 ô thắng. Bốn phiên thi đấu hai vòng, dùng đầu hàng để kết thúc từng bàn, kiểm tra cùng nhận bảng xếp hạng với người dẫn đầu 2 điểm. [Sảnh](screenshots/online-lobby.png) · [Trận](screenshots/online-match.png) · [Màn hình nhỏ](screenshots/online-mobile.png) · [Kết quả](screenshots/online-results.png).
- Các phiên Chromium độc lập trên cùng máy Windows, có viewport 390 × 844. Chưa đo trên điện thoại thật, qua nhiều mạng/NAT hay với 16 thiết bị đồng thời. Chủ phòng WebRTC cần giữ tab hoạt động. Các mốc dưới đây là kết quả các bản trước.

Ngày 14/12/2026, Windows x64, Intel Core i7-13700H, Intel Iris Xe, Node 24.22.3, npm 12.2.2. Thư mục đầu vào chỉ chứa hai tài liệu, không có Git. Không triển khai online.

## Lịch sử phiên bản Mèo X và Thỏ O trước khi đổi cách đặt quân

Chạy lại typecheck, lint, 29/29 Vitest, build và [12/12 Playwright](mascots.txt) sau khi thêm hai nhân vật. [Hoạt ảnh ở bản cũ](screenshots/throw.png). Số đo Edge bên dưới thuộc lần nghiệm thu MVP trước khi thêm nhân vật.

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
