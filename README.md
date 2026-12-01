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

## Nó chơi kiểu gì (v2.3 — chơi như pro, không bao giờ dừng giữa chừng)

- **Đọc bàn trực tiếp từ DOM** (`#CellsBlock .cell`, theo `data-x`/`data-y`).
- **Phân tích từ từng ô số đã mở:** với mỗi ô số, đếm ô chưa bấm xung quanh, trừ số cờ đã cắm → còn bao nhiêu mìn trong đúng nhóm ô đó. Đây là 1 ràng buộc.
- **Liệt kê mọi cách đặt mìn hợp lệ:** ghép mọi ràng buộc kề nhau lại, liệt kê hết các cách đặt mìn thỏa tất cả ràng buộc (backtracking có cắt tỉa, theo từng cụm biên liên thông, tối đa 60 ô/cụm, ngân sách 1s):
  - ô an toàn trong 100% cách đặt → mở (kể cả pattern 1-2-1, 1-2-2-1... mà luật thường không giải được);
  - ô là mìn trong 100% cách đặt → cắm cờ;
  - còn lại tính **xác suất chính xác** từng ô = số cách đặt mà ô đó là mìn / tổng số cách đặt.
- **Không đoán bừa:** chỉ đoán khi không còn nước đi suy luận nào. Đoán thì chọn ô trên biên có xác suất dính thấp nhất (trong nhóm chênh nhau <= 5% thì ưu tiên ô mở được vùng to nhất); chỉ đoán ở vùng chưa động tới khi vùng đó an toàn **gấp đôi** biên.
- **Ván mới:** bấm ngay giữa bàn để mở vùng to nhất.
- **Tự dừng** khi thắng/thua. Menu hiện luôn tỉ lệ đoán của nước đoán gần nhất.
- Chỉ giả lập click chuột thật lên ô (`mousedown`/`mouseup`/`click`, `contextmenu` để cắm cờ), không đụng gì khác trên trang.

## Không bao giờ dừng giữa chừng (v2.3 — soi lại từng dòng, sửa triệt để)

Tao đọc lại hết mã nguồn và tìm ra 6 chỗ làm nó dừng giữa chừng:

1. **Lỗi lạ trong 1 tick là dừng luôn** — mà dòng trạng thái còn bị ghi đè thành "ĐÃ TẮT" nên không biết lỗi gì. Giờ lỗi lẻ thì chỉ hiện "LỖI: ..." rồi thử lại tick sau, dừng chỉ khi lỗi liên tục 10 tick. Dừng vì "HẾT NƯỚC ĐI" hay "LỖI" thì menu giữ nguyên dòng đó.
2. **Không đọc được đồng hồ mìn thì hết nước đi** — đoán vùng mới cần số mìn còn lại. Giờ dùng tổng mìn đã nhớ từ đầu ván (còn lại = tổng − cờ đã cắm), hoặc xác suất mặc định, nên vẫn đoán được.
3. **Ràng buộc vô lý làm hỏng phân tích** — vd số 3 mà chỉ còn 1 ô đóng kề (do đọc nhầm hoặc cờ cắm sai). Trước đây nó tính xác suất 3/1 rồi cắm cờ nhầm. Giờ bỏ qua ràng buộc vô lý.
4. **Mìn lộ đọc nhầm thành ô đóng** — ô dính mìn có khi không mang class `hd_opened`. Trước đây solver không nhận ra đã thua, bấm tiếp lên bàn đã thua rồi kẹt. Giờ mìn lộ luôn được nhận ra dù game hiển thị kiểu nào.
5. **Hết ô đóng mà không nhận là thắng** — mặt cười chưa kịp đổi thì solver tưởng còn chơi, phân tích không ra nước đi rồi dừng. Giờ hết ô đóng (không dính mìn) là thắng.
6. **Ô "lì" bị loại vĩnh viễn** — trước đây ô bấm 5 lần không đổi thì bị loại hẳn. Giờ chỉ loại 30 giây, hết 30s được thử lại (game bận lúc đó thì sau hết bận).

Thêm 2 lớp dự phòng: còn ô đóng mà phân tích không ra nước đi thì bấm 1 ô bất kỳ thay vì dừng; quá 15s không bấm được nước nào thì reset rồi thử lại. Nhịp vẫn chậm 300ms/tick, mỗi tick 1 nước, bấm xong xác minh + bấm lại tối đa 5 lần, chuột mang tọa độ thật.

## Menu

Giao diện hacker (đen + xanh lá, monospace), hiển thị: trạng thái (`ĐANG QUÉT / ĐANG MỞ Ô / ĐANG CẮM CỜ / BÍ — ĐOÁN MÒ / THẮNG / THUA`), số ô đã mở, số cờ, số nước đi, số lần đoán, thời gian chạy.

## Test

Logic solver đã test bằng board giả lập trên Node (`test-solver.js`): 52/52 pass — luật mở, luật cắm cờ, liệt kê toàn bộ cách đặt mìn (pattern mà luật thường + tập con không giải được), xác suất chính xác 50/50, đoán vùng mới khi an toàn gấp đôi, ván mới bấm giữa bàn, 1 nước/tick + chờ bàn đổi, cụm biên lớn không liệt kê tới đơ, xác minh cú bấm + bấm lại sau 600ms, ô lì sau 5 lần thì bỏ qua 30s rồi thử lại, click mang tọa độ thật, mìn lộ (chỉ hd_type9) nhận ra là thua, ràng buộc vô lý không cắm cờ nhầm, mất đồng hồ mìn vẫn đoán vùng mới, stop() giữ nguyên dòng trạng thái cuối, hết ô đóng là thắng, thắng/thua.

Mô phỏng chơi full ván với game Minesweeper thật (`test-play.js`, mở/flood/cắm cờ y như game): 3 cấp độ, 7 ván — không tick nào quá 36ms, không thua vì nước suy luận sai (chỉ thua khi đoán mò), không kẹt giữa chừng. Tỉ lệ thắng đo trên 10 ván/cấp: Beginner 10/10, Intermediate 8/10, Expert 5/10 (trung bình chỉ đoán 1–4 lần/ván).

```bash
node test-solver.js
```
