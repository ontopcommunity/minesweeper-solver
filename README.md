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

## Nó chơi kiểu gì (v2.4 — chơi như pro, KHÔNG BAO GIỜ NGỪNG)

- **Đọc bàn trực tiếp từ DOM** (`#CellsBlock .cell`, theo `data-x`/`data-y`).
- **Phân tích từ từng ô số đã mở:** với mỗi ô số, đếm ô chưa bấm xung quanh, trừ số cờ đã cắm → còn bao nhiêu mìn trong đúng nhóm ô đó. Đây là 1 ràng buộc.
- **Liệt kê mọi cách đặt mìn hợp lệ:** ghép mọi ràng buộc kề nhau lại, liệt kê hết các cách đặt mìn thỏa tất cả ràng buộc (backtracking có cắt tỉa, theo từng cụm biên liên thông, tối đa 60 ô/cụm, ngân sách 1s):
  - ô an toàn trong 100% cách đặt → mở (kể cả pattern 1-2-1, 1-2-2-1... mà luật thường không giải được);
  - ô là mìn trong 100% cách đặt → cắm cờ;
  - còn lại tính **xác suất chính xác** từng ô = số cách đặt mà ô đó là mìn / tổng số cách đặt.
- **Không đoán bừa:** chỉ đoán khi không còn nước đi suy luận nào. Đoán thì chọn ô trên biên có xác suất dính thấp nhất (trong nhóm chênh nhau <= 5% thì ưu tiên ô mở được vùng to nhất); chỉ đoán ở vùng chưa động tới khi vùng đó an toàn **gấp đôi** biên.
- **Ván mới:** bấm ngay giữa bàn để mở vùng to nhất.
- **Thắng/thua thì tự chơi ván mới** (tự bấm mặt cười), không dừng — cứ thế chơi hết ván này tới ván khác, chỉ có bấm **TẮT** mới dừng được nó. Menu hiện luôn tỉ lệ đoán của nước đoán gần nhất và số ván đã chơi (thắng/thua).
- Chỉ giả lập click chuột thật lên ô (`mousedown`/`mouseup`/`click`, `contextmenu` để cắm cờ), không đụng gì khác trên trang.

## KHÔNG BAO GIỜ NGỪNG (v2.4 — sửa lại cơ chế)

v2.3 vẫn còn 3 chỗ dừng tự động. v2.4 bỏ sạch, chỉ còn nút **TẮT** mới dừng được nó:

1. **Thắng/thua thì tự chơi ván mới** — trước đây thắng/thua là dừng luôn. Giờ thắng/thua thì tự bấm mặt cười (`#top_area_face`), quên hết trạng thái ván cũ, chờ 1s cho bàn mới hiện ra rồi chơi tiếp. Menu đếm số ván đã chơi (thắng/thua).
2. **Không còn "HẾT NƯỚC ĐI"** — trước đây phân tích không ra nước đi mà ô dự phòng cũng không có thì dừng. Giờ còn ô đóng là còn bấm: phân tích không ra nước thì bấm ô bất kỳ; mọi ô đóng đều đang "lì" thì **xóa hết dấu lì rồi bấm tiếp** — thà bấm lại ô lì còn hơn dừng. Không còn ô đóng mà chưa nhận là thắng (bàn đang đổi trạng thái) thì chờ tick sau.
3. **Lỗi bao nhiêu lần cũng không dừng** — trước đây lỗi liên tục 10 tick thì dừng. Giờ bỏ hẳn đếm lỗi: lỗi lạ trong 1 tick chỉ hiện "LỖI: ..." rồi thử lại tick sau, lỗi bao nhiêu lần cũng không dừng.

Giữ nguyên từ v2.3: không đọc được đồng hồ mìn vẫn đoán được (dùng tổng mìn đã nhớ hoặc xác suất mặc định); ràng buộc vô lý thì bỏ qua; mìn lộ luôn nhận ra dù game hiển thị kiểu nào; hết ô đóng là thắng; ô "lì" chỉ loại 30 giây; còn ô đóng mà phân tích không ra nước đi thì bấm 1 ô bất kỳ; quá 15s không bấm được nước nào thì reset rồi thử lại. Nhịp vẫn chậm 300ms/tick, mỗi tick 1 nước, bấm xong xác minh + bấm lại tối đa 5 lần, chuột mang tọa độ thật.

## Menu

Giao diện hacker (đen + xanh lá, monospace), hiển thị: trạng thái (`ĐANG QUÉT / ĐANG MỞ Ô / ĐANG CẮM CỜ / BÍ — ĐOÁN MÒ / THẮNG — VÁN MỚI... / THUA — VÁN MỚI...`), số ô đã mở, số cờ, số nước đi, số lần đoán, thời gian chạy, số ván đã chơi (thắng/thua).

## Test

Logic solver đã test bằng board giả lập trên Node (`test-solver.js`): **66/66 pass** — luật mở, luật cắm cờ, liệt kê toàn bộ cách đặt mìn (pattern mà luật thường + tập con không giải được), xác suất chính xác 50/50, đoán vùng mới khi an toàn gấp đôi, ván mới bấm giữa bàn, 1 nước/tick + chờ bàn đổi, cụm biên lớn không liệt kê tới đơ, xác minh cú bấm + bấm lại sau 600ms, ô lì sau 5 lần thì bỏ qua 30s rồi thử lại, click mang tọa độ thật, mìn lộ (chỉ hd_type9) nhận ra là thua, ràng buộc vô lý không cắm cờ nhầm, mất đồng hồ mìn vẫn đoán vùng mới, hết ô đóng là thắng, thắng/thua. Thêm test v2.4: thắng/thua tự bấm mặt cười chơi ván mới (timer vẫn chạy), mọi ô đóng đều lì thì xóa dấu lì bấm tiếp, lỗi liên tục 15 tick vẫn không dừng, stop() luôn hiện ĐÃ TẮT.

Mô phỏng chơi full ván với game Minesweeper thật (`test-play.js`, mở/flood/cắm cờ y như game): 3 cấp độ, 7 ván — không tick nào quá 36ms, không thua vì nước suy luận sai (chỉ thua khi đoán mò), không kẹt giữa chừng. Tỉ lệ thắng đo trên 10 ván/cấp: Beginner 10/10, Intermediate 8/10, Expert 5/10 (trung bình chỉ đoán 1–4 lần/ván).

Chơi liên tục nhiều ván (`test-play.js`, hàm `playContinuous`, v2.4): Beginner 2 seed và Expert 1 seed, mỗi seed chơi **3 ván liên tiếp** (thắng/thua tự bấm mặt cười chơi ván mới) — hoàn thành **3/3 ván** cả 3 seed, bấm mặt cười đủ 3 lần, không kẹt, không thua vì nước suy luận sai, không tick nào quá 2ms.

```bash
node test-solver.js
```
