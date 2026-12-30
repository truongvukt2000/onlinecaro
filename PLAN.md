# Caro 3D V1
1. Đạt 16 test luật và PvP Chromium. Engine và PvP 2D → kiểm thử luật, replay.
2. Đạt 4 luồng Chromium gồm mất WebGL và touch giả lập. Three.js → kiểm tra picking, camera, chuyển bàn.
3. Đạt typecheck, lint và 28 test Vitest. AI → kiểm thử chiến thuật, hủy, undo, lưu.
4. Cài sạch và build đạt. 29/29 Vitest, 11/11 Playwright, 7 ảnh và số đo tại [docs/VALIDATION.md](docs/VALIDATION.md). Chưa đo điện thoại vật lý.

Ô i = hàng × 15 + cột. Move = { i, side: 'X' | 'O' }. Config = { mode: 'local' | 'bot', human: Side, level: 'easy' | 'medium' | 'hard', rule: 'five' | 'free' }. Engine thuần trả Position { board, turn, lines, done }. Renderer nhận Position, last và phát chỉ số ô. Worker nhận board, turn, rule, level kèm gameId, revision, requestId và trả ba mã cùng i. Pinia sở hữu lịch sử, phát lại khi undo và đọc bản lưu. V1 bổ sung giải online 2–16 người trên Pages qua WebRTC và trên máy chủ Node qua Socket.IO. 40 kiểm thử Vitest, 14 Playwright cục bộ và 2 trên Pages đã qua. Giải AI và giải offline để V2.
