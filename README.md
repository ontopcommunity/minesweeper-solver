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

## Nó chơi kiểu gì

- **Đọc bàn trực tiếp từ DOM** (`#CellsBlock .cell`, theo `data-x`/`data-y`).
- **Luật chắc chắn:** số cờ quanh 1 ô số bằng số đó → mở hết ô còn lại; số cờ + số ô đóng bằng số đó → cắm cờ hết ô còn lại.
- **Suy luận tập con (subset):** so 2 ô số kề nhau để suy ra ô an toàn/mìn mà luật thường không ra.
- **Đoán mò khi bí:** chọn ô đóng có xác suất dính mìn thấp nhất (tính theo từng ô số kề nó).
- **Tự dừng** khi thắng/thua. Ván mới (chưa mở ô nào) thì bấm ngẫu nhiên 1 ô.
- Chỉ giả lập click chuột thật lên ô (`mousedown`/`mouseup`/`click`, `contextmenu` để cắm cờ), không đụng gì khác trên trang.

## Menu

Giao diện hacker (đen + xanh lá, monospace), hiển thị: trạng thái (`ĐANG QUÉT / ĐANG MỞ Ô / ĐANG CẮM CỜ / BÍ — ĐOÁN MÒ / THẮNG / THUA`), số ô đã mở, số cờ, số nước đi, số lần đoán, thời gian chạy.

## Test

Logic solver đã test bằng board giả lập trên Node (`test-solver.js`): 13/13 pass — luật mở, luật cắm cờ, suy luận tập con, đoán mò theo xác suất, ván mới, phát hiện thắng/thua.

```bash
node test-solver.js
```
