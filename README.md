# Minesweeper Auto-Solver

Tự chơi dò mìn ngay trong DevTools Console. Đọc bàn cờ từ DOM, suy luận rồi tự bấm — không cần cài gì thêm.

## Lệnh 1 dòng (dán vào Console, F12)

```js
fetch('https://raw.githubusercontent.com/ontopcommunity/minesweeper-solver/main/minesweeper-solver.js').then(r=>r.text()).then(t=>eval(t))
```

## Cách dùng

1. Mở trang chơi dò mìn (minesweeper.online).
2. Mở DevTools (`F12`), qua tab **Console**, dán lệnh trên rồi Enter.
3. Menu hiện ở góc phải trên: bấm **BẬT** để nó tự chơi, **TẮT** để dừng. Bấm **—** để thu nhỏ menu, **+** để mở lại.

## Nó chơi kiểu gì (v2.1 — chơi như pro, không đơ)

- **Đọc bàn trực tiếp từ DOM** (`#CellsBlock .cell`, theo `data-x`/`data-y`).
- **Phân tích từ từng ô số đã mở:** với mỗi ô số, đếm ô chưa bấm xung quanh, trừ số cờ đã cắm → còn bao nhiêu mìn trong đúng nhóm ô đó. Đây là 1 ràng buộc.
- **Liệt kê mọi cách đặt mìn hợp lệ:** ghép mọi ràng buộc kề nhau lại, liệt kê hết các cách đặt mìn thỏa tất cả ràng buộc (backtracking có cắt tỉa, theo từng cụm biên liên thông, tối đa 60 ô/cụm):
  - ô an toàn trong 100% cách đặt → mở (kể cả pattern 1-2-1, 1-2-2-1... mà luật thường không giải được);
  - ô là mìn trong 100% cách đặt → cắm cờ;
  - còn lại tính **xác suất chính xác** từng ô = số cách đặt mà ô đó là mìn / tổng số cách đặt.
- **Không đoán bừa:** chỉ đoán khi không còn nước đi suy luận nào. Đoán thì chọn ô trên biên có xác suất dính thấp nhất (trong nhóm chênh nhau <= 5% thì ưu tiên ô mở được vùng to nhất); chỉ đoán ở vùng chưa động tới khi vùng đó an toàn **gấp đôi** biên (đoán vùng mới hoài mà không giải biên thì chết mòn).
- **Ván mới:** bấm ngay giữa bàn để mở vùng to nhất.
- **Tự dừng** khi thắng/thua. Menu hiện luôn tỉ lệ đoán của nước đoán gần nhất.
- Chỉ giả lập click chuột thật lên ô (`mousedown`/`mouseup`/`click`, `contextmenu` để cắm cờ), không đụng gì khác trên trang.

## Chống đơ (v2.1 — sửa lỗi đơ ở v2.0)

v2.0 bấm cả loạt ô trong 1 tick theo ảnh bàn cũ + liệt kê không giới hạn cụm lớn, nên sau vài lần mở thì đơ/kẹt. v2.1 sửa 3 chỗ:

- **Mỗi tick chỉ 1 nước đi, bấm xong chờ game cập nhật bàn rồi mới tính nước tiếp** — không bấm lại ô game chưa kịp mở (thành chord), không cắm cờ lại ô đã cắm (thành gỡ cờ).
- **Liệt kê có ngân sách thời gian 30ms** — cụm nào liệt kê quá lâu thì bỏ, dùng ước lượng cục bộ thay vì treo cả trang. Lỗi bất ngờ trong 1 tick thì dừng an toàn.
- **Cụm biên liệt kê tới 60 ô** (v2.0 chỉ 22 ô nên trên bàn Intermediate/Expert nó gần như không bao giờ liệt kê, toàn phải đoán mò rồi chết) — ngân sách 30ms là cái chặn thật, không phải số ô.

## Menu

Giao diện hacker (đen + xanh lá, monospace), hiển thị: trạng thái (`ĐANG QUÉT / ĐANG MỞ Ô / ĐANG CẮM CỜ / BÍ — ĐOÁN MÒ / THẮNG / THUA`), số ô đã mở, số cờ, số nước đi, số lần đoán, thời gian chạy.

## Test

Logic solver đã test bằng board giả lập trên Node (`test-solver.js`): 32/32 pass — luật mở, luật cắm cờ, liệt kê toàn bộ cách đặt mìn (pattern mà luật thường + tập con không giải được), xác suất chính xác 50/50, đoán vùng mới khi an toàn gấp đôi, ván mới bấm giữa bàn, 1 nước/tick + chờ bàn đổi, cụm biên lớn không liệt kê tới đơ, thắng/thua.

Mô phỏng chơi full ván với game Minesweeper thật (`test-play.js`, mở/flood/cắm cờ y như game): 3 cấp độ, 7 ván — không tick nào quá 36ms, không thua vì nước suy luận sai (chỉ thua khi đoán mò), không kẹt giữa chừng. Tỉ lệ thắng đo trên 10 ván/cấp: Beginner 10/10, Intermediate 8/10, Expert 5/10 (trung bình chỉ đoán 1–4 lần/ván).

```bash
node test-solver.js
```
