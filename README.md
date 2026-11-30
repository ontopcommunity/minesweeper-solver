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

## Nó chơi kiểu gì (v2.0 — chơi như pro)

- **Đọc bàn trực tiếp từ DOM** (`#CellsBlock .cell`, theo `data-x`/`data-y`).
- **Phân tích từ từng ô số đã mở:** với mỗi ô số, đếm ô chưa bấm xung quanh, trừ số cờ đã cắm → còn bao nhiêu mìn trong đúng nhóm ô đó. Đây là 1 ràng buộc.
- **Liệt kê mọi cách đặt mìn hợp lệ:** ghép mọi ràng buộc kề nhau lại, liệt kê hết các cách đặt mìn thỏa tất cả ràng buộc (backtracking có cắt tỉa, theo từng cụm biên liên thông):
  - ô an toàn trong 100% cách đặt → mở (kể cả pattern 1-2-1, 1-2-2-1... mà luật thường không giải được);
  - ô là mìn trong 100% cách đặt → cắm cờ;
  - còn lại tính **xác suất chính xác** từng ô = số cách đặt mà ô đó là mìn / tổng số cách đặt.
- **Không đoán bừa:** chỉ đoán khi không còn nước đi suy luận nào. Đoán cũng chọn ô có xác suất dính mìn **thấp nhất**, kể cả so với việc đoán ở vùng chưa động tới (nếu vùng mới an toàn hơn cả 50/50 trên biên thì đoán ở vùng mới). Hòa xác suất thì ưu tiên ô mở được vùng to nhất.
- **Ván mới:** bấm ngay giữa bàn để mở vùng to nhất.
- **Tự dừng** khi thắng/thua. Menu hiện luôn tỉ lệ đoán của nước đoán gần nhất.
- Chỉ giả lập click chuột thật lên ô (`mousedown`/`mouseup`/`click`, `contextmenu` để cắm cờ), không đụng gì khác trên trang.

## Menu

Giao diện hacker (đen + xanh lá, monospace), hiển thị: trạng thái (`ĐANG QUÉT / ĐANG MỞ Ô / ĐANG CẮM CỜ / BÍ — ĐOÁN MÒ / THẮNG / THUA`), số ô đã mở, số cờ, số nước đi, số lần đoán, thời gian chạy.

## Test

Logic solver đã test bằng board giả lập trên Node (`test-solver.js`): 26/26 pass — luật mở, luật cắm cờ, liệt kê toàn bộ cách đặt mìn (pattern mà luật thường + tập con không giải được), xác suất chính xác 50/50, đoán vùng mới khi an toàn hơn biên, ván mới bấm giữa bàn, thắng/thua.

```bash
node test-solver.js
```
