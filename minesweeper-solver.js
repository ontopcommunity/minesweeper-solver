/* ============================================================================
 * MINESWEEPER AUTO-SOLVER v2.4 — chơi như pro, KHÔNG BAO GIỜ NGỪNG, chạy trong DevTools Console
 *
 * Cách dùng:
 *   1. Mở trang chơi dò mìn (minesweeper.online).
 *   2. Mở DevTools (F12), qua tab Console, dán lệnh 1 dòng rồi Enter.
 *   3. Menu hiện ở góc phải trên: bấm BẬT để nó tự chơi, TẮT để dừng.
 *      Bấm "—" để thu nhỏ menu, bấm "+" để mở lại.
 *
 * Cách nó chơi (chuẩn pro):
 *   - Đọc bàn cờ trực tiếp từ DOM (#CellsBlock .cell).
 *   - Với MỖI ô số đã mở: đếm ô chưa bấm xung quanh, trừ số cờ đã cắm
 *     -> còn bao nhiêu mìn trong đúng nhóm ô đó. Đây là 1 ràng buộc.
 *   - Ghép mọi ràng buộc kề nhau lại, LIỆT KÊ MỌI CÁCH ĐẶT MÌN hợp lệ
 *     (backtracking có cắt tỉa) trên từng cụm biên liên thông, tối đa
 *     60 ô/cụm, ngân sách 1s:
 *       + ô nào an toàn trong 100% cách đặt -> mở (kể cả pattern 1-2-1,
 *         1-2-2-1... mà luật thường không giải được);
 *       + ô nào là mìn trong 100% cách đặt -> cắm cờ;
 *       + còn lại tính XÁC SUẤT CHÍNH XÁC từng ô = số cách đặt mà ô đó
 *         là mìn / tổng số cách đặt.
 *   - Chỉ đoán khi KHÔNG CÒN nước đi suy luận nào. Đoán thì chọn ô trên
 *     biên có xác suất dính thấp nhất (trong nhóm chênh nhau <= 5% thì
 *     ưu tiên ô mở được vùng to nhất); chỉ đoán ở vùng chưa động tới
 *     khi vùng đó an toàn GẤP ĐÔI biên.
 *   - Ván mới (chưa mở ô nào): bấm ngay giữa bàn để mở vùng to nhất.
 *   - Thắng/thua thì TỰ CHƠI VÁN MỚI (bấm mặt cười), không dừng.
 *
 * KHÔNG BAO GIỜ NGỪNG KHI ĐANG TỰ CHƠI (v2.4 — cơ chế mới):
 *   - KHÔNG CÒN BẤT KỲ LỆNH DỪNG TỰ ĐỘNG NÀO trong code: thắng/thua thì
 *     tự bấm mặt cười chơi ván mới; không còn "HẾT NƯỚC ĐI"; không còn
 *     "lỗi 10 lần thì dừng". Chỉ có người bấm nút TẮT mới dừng được nó.
 *   - LUÔN CÓ NƯỚC BẤM: còn ô đóng là còn bấm. Phân tích không ra nước
 *     thì bấm ô bất kỳ; ô "lì" cũng được thử lại; tất cả ô đóng đều lì
 *     thì xóa hết dấu lì rồi bấm tiếp — thà bấm lại còn hơn dừng.
 *   - Bàn chưa sẵn sàng (không đọc được ô nào) thì chờ tick sau.
 *   - Nhịp chậm 300ms/tick, mỗi tick chỉ 1 nước đi (không cần mở nhanh,
 *     mỗi nước tối đa 5s).
 *   - Bấm xong XÁC MINH đúng ô vừa bấm đã đổi trạng thái chưa; chưa đổi
 *     thì chờ rồi BẤM LẠI, tối đa 5 lần. Bấm 5 lần vẫn không đổi thì
 *     đánh dấu ô đó "lì" 30 giây (hết 30s được thử lại), bỏ qua đi nước
 *     khác. Ô lì được quên hẳn khi bấm BẬT lại (ván mới).
 *   - Chuột giả lập mang TỌA ĐỘ THẬT (giữa ô) để game nào dùng tọa độ
 *     cũng nhận đúng ô.
 *   - LỖI BẤT NGỜ TRONG 1 TICK KHÔNG DỪNG: chỉ hiện "LỖI: ..." rồi thử
 *     lại tick sau, lỗi bao nhiêu lần cũng không dừng.
 *   - KHÔNG DỪNG KHI KHÔNG ĐỌC ĐƯỢC ĐỒNG HỒ MÌN: đoán vùng mới vẫn chạy
 *     được (dùng tổng mìn đã nhớ từ đầu ván, hoặc xác suất mặc định).
 *   - RÀNG BUỘC VÔ LÝ (vd số 2 mà chỉ còn 1 ô đóng kề — do đọc nhầm
 *     hoặc cờ cắm sai) thì BỎ QUA, không để nó làm hỏng cả phân tích
 *     hay cắm cờ nhầm.
 *   - MÌN LỘ (ô dính mìn) luôn được nhận ra dù game hiển thị kiểu nào
 *     (kể cả khi ô mìn không mang class hd_opened), để nhận ra là thua
 *     rồi chơi ván mới thay vì bấm tiếp lên bàn đã thua.
 *   - Thắng được nhận ra cả khi hết ô đóng (không chỉ khi mặt cười).
 *
 * An toàn: chỉ giả lập click chuột thật lên ô (mousedown/mouseup/click và
 * contextmenu để cắm cờ), không đụng gì khác trên trang.
 * ========================================================================== */
(function () {
  'use strict';

  /* ---------- dọn panel cũ nếu chạy lại lệnh ---------- */
  var oldPanel = document.getElementById('ms-solver-panel');
  if (oldPanel) oldPanel.remove();
  if (window.__msSolverTimer) { clearInterval(window.__msSolverTimer); window.__msSolverTimer = null; }

  var TICK_MS = 300; // nhịp chậm 300ms/tick, mỗi tick chỉ 1 nước đi (không cần nhanh)
  var MAX_VARS = 60; // cụm biên quá to thì dùng ước lượng cục bộ thay vì liệt kê
  var MAX_SOLUTIONS = 100000; // giới hạn số cách đặt mìn liệt kê
  var ENUM_BUDGET_MS = 1000; // liệt kê quá 1s thì bỏ, không treo trang (mỗi nước tối đa 5s)
  var VERIFY_WAIT_MS = 600; // bấm xong chờ tối đa 600ms để game cập nhật rồi mới xác minh
  var MAX_ATTEMPTS = 5; // 1 ô bấm tối đa 5 lần, vẫn không đổi thì đánh dấu "lì", bỏ qua
  var BAD_CELL_TTL_MS = 30000; // ô "lì" sau 30s được thử lại (game bận lúc đó thì sau hết bận)
  var RESTART_COOLDOWN_MS = 1000; // thắng/thua: bấm mặt cười rồi chờ 1s cho bàn mới hiện ra
  var WATCHDOG_MS = 15000; // quá 15s không bấm được nước nào thì reset, thử lại từ đầu
  var DEFAULT_FRESH_P = 0.18; // xác suất mặc định khi không đọc được đồng hồ mìn

  var stats = { moves: 0, guesses: 0, games: 0, wins: 0, losses: 0, startedAt: null };

  /* Trạng thái chờ xác minh sau mỗi nước đi */
  var pendingAction = null; // {x, y, kind, attempts, dispatchedAt}
  var badCells = new Map(); // ô "lì": key "x,y" -> mốc thời gian đánh dấu (ms)
  var cachedTotalMines = null; // tổng mìn nhớ từ lần đầu đọc được đồng hồ
  var lastDispatchAt = 0; // mốc thời gian bấm thành công gần nhất (để watchdog soi)
  var restartCooldownUntil = 0; // đang chờ bàn mới sau khi thắng/thua: chưa bấm gì tới mốc này

  function key(x, y) { return x + ',' + y; }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function now() {
    return (typeof performance !== 'undefined' && performance.now)
      ? performance.now() : Date.now();
  }
  /* Ô có đang bị đánh dấu "lì" (trong 30s) không */
  function isBad(x, y) {
    var t = badCells.get(key(x, y));
    return t !== undefined && (now() - t) < BAD_CELL_TTL_MS;
  }
  function markBad(x, y) { badCells.set(key(x, y), now()); }
  function isBadCellKey(k) {
    var t = badCells.get(k);
    return t !== undefined && (now() - t) < BAD_CELL_TTL_MS;
  }

  /* ================= ĐỌC BÀN CỜ TỪ DOM ================= */
  function readBoard() {
    var els = document.querySelectorAll('#CellsBlock .cell');
    var board = { w: 0, h: 0, cells: new Map() };
    els.forEach(function (el) {
      var x = parseInt(el.getAttribute('data-x'), 10);
      var y = parseInt(el.getAttribute('data-y'), 10);
      if (isNaN(x) || isNaN(y)) return;
      var cls = el.className || '';
      var cell = { x: x, y: y, el: el, state: 'closed', num: null };
      /* Thứ tự quan trọng: cờ -> mìn -> mở. Ô mìn lộ phải nhận ra DÙ
         game có gắn class hd_opened cho nó hay không (kẻo đọc thành số 9
         rồi phân tích tiếp trên bàn đã thua). Ô số mở cũng nhận ra dù
         thiếu class hd_opened (chỉ cần có hd_type0-8 là đủ). */
      if (cls.indexOf('flag') !== -1) {
        cell.state = 'flag';
      } else if (cls.indexOf('mine') !== -1 || /hd_type9/.test(cls)) {
        cell.state = 'mine';
      } else if (cls.indexOf('hd_opened') !== -1 || /hd_type[0-8]/.test(cls)) {
        var m = cls.match(/hd_type(\d+)/);
        cell.num = m ? parseInt(m[1], 10) : null;
        cell.state = 'open';
      }
      board.cells.set(key(x, y), cell);
      if (x + 1 > board.w) board.w = x + 1;
      if (y + 1 > board.h) board.h = y + 1;
    });
    return board;
  }

  function neighbors(board, x, y) {
    var out = [];
    for (var dy = -1; dy <= 1; dy++) {
      for (var dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        var c = board.cells.get(key(x + dx, y + dy));
        if (c) out.push(c);
      }
    }
    return out;
  }

  function closedNeighbors(board, cell) {
    return neighbors(board, cell.x, cell.y).filter(function (n) { return n.state === 'closed'; }).length;
  }

  /* Đọc số mìn còn lại trên đồng hồ (vd 099) để tính xác suất vùng mới */
  function readMinesLeft() {
    function digit(id) {
      var el = document.getElementById(id);
      if (!el) return null;
      var m = (el.className || '').match(/hd_top-area-num(\d+)/);
      return m ? parseInt(m[1], 10) : null;
    }
    var a = digit('top_area_mines_100'), b = digit('top_area_mines_10'), c = digit('top_area_mines_1');
    if (a === null || b === null || c === null) return null;
    return a * 100 + b * 10 + c;
  }

  function gameStatus(board) {
    var mineHit = false, closedCount = 0;
    board.cells.forEach(function (c) {
      if (c.state === 'mine') mineHit = true;
      if (c.state === 'closed') closedCount++;
    });
    var face = document.getElementById('top_area_face');
    var fc = face ? (face.className || '') : '';
    if (mineHit || /dead/i.test(fc)) return 'lost';
    if (/win|cool/i.test(fc)) return 'won';
    /* Hết ô đóng mà không dính mìn thì đã thắng (dù mặt cười chưa kịp đổi) */
    if (closedCount === 0) return 'won';
    var minesLeft = readMinesLeft();
    if (minesLeft !== null && closedCount > 0 && closedCount === minesLeft) return 'won';
    return 'playing';
  }

  /* ================= RÀNG BUỘC TỪ Ô SỐ =================
     Mỗi ô số đã mở cho 1 ràng buộc: trong nhóm ô đóng kề nó còn đúng
     (số - số cờ đã cắm) quả mìn. */
  function buildConstraints(board) {
    var constraints = [];
    var frontier = new Map();
    board.cells.forEach(function (c) {
      if (c.state !== 'open' || c.num === null) return;
      var ns = neighbors(board, c.x, c.y);
      var flags = 0, closed = [];
      ns.forEach(function (n) {
        if (n.state === 'flag') flags++;
        else if (n.state === 'closed') closed.push(n);
      });
      var remaining = c.num - flags;
      /* Bỏ qua ràng buộc vô lý (vd số 2 mà chỉ còn 1 ô đóng kề, hoặc
         số cờ đã cắm vượt quá số) — do đọc nhầm hoặc cờ cắm sai. Giữ
         lại nó sẽ làm hỏng cả phân tích (liệt kê ra 0 cách đặt) hoặc
         cắm cờ nhầm. */
      if (remaining < 0 || remaining > closed.length || closed.length === 0) return;
      constraints.push({ cells: closed, mines: remaining });
      closed.forEach(function (n) { frontier.set(key(n.x, n.y), n); });
    });
    return { constraints: constraints, frontier: frontier };
  }

  /* ================= LIỆT KÊ MỌI CÁCH ĐẶT MÌN =================
     Backtracking có cắt tỉa trên 1 cụm biên. Trả về
     { solutions, mineCounts[] } (mineCounts[i] = số cách đặt mà ô i là mìn),
     hoặc null nếu cụm quá to / quá nhiều cách đặt / quá ngân sách thời gian
     (để dùng ước lượng). deadline = mốc thời gian (ms) phải dừng liệt kê.
     LƯU Ý: kết quả liệt kê dở thì BỎ HẲN, không dùng số liệu nửa vời
     (xác suất 0/1 từ liệt kê dở là sai — sẽ cắm cờ nhầm ô an toàn). */
  function enumerateSolutions(vars, cons, deadline) {
    var n = vars.length;
    if (n === 0) return { solutions: 1, mineCounts: [] };
    if (n > MAX_VARS) return null;
    var idx = {};
    vars.forEach(function (v, i) { idx[key(v.x, v.y)] = i; });
    var C = cons.map(function (c) {
      return { idxs: c.cells.map(function (cell) { return idx[key(cell.x, cell.y)]; }), mines: c.mines };
    });
    /* Mỗi ô -> danh sách ràng buộc chứa nó (để lúc kiểm tra chỉ quét
       đúng các ràng buộc liên quan, không quét hết) */
    var varCons = vars.map(function () { return []; });
    C.forEach(function (c, ci) {
      c.idxs.forEach(function (vi) { varCons[vi].push(ci); });
    });
    /* Xét ô dính nhiều ràng buộc trước để cắt tỉa sớm */
    var order = vars.map(function (_, i) { return i; });
    order.sort(function (a, b) { return varCons[b].length - varCons[a].length; });
    var assign = new Array(n).fill(-1);
    var mineCounts = new Array(n).fill(0);
    var solutions = 0, aborted = false, nodes = 0;

    function dfs(pos) {
      if (aborted) return;
      if ((++nodes & 255) === 0 && now() > deadline) { aborted = true; return; }
      if (pos === n) {
        solutions++;
        for (var k = 0; k < n; k++) if (assign[k] === 1) mineCounts[k]++;
        if (solutions > MAX_SOLUTIONS) aborted = true;
        return;
      }
      var vi = order[pos];
      for (var v = 0; v <= 1; v++) {
        assign[vi] = v;
        var ok = true;
        for (var k = 0; k < varCons[vi].length; k++) {
          var c = C[varCons[vi][k]];
          var s = 0, u = 0;
          for (var j = 0; j < c.idxs.length; j++) {
            var a = assign[c.idxs[j]];
            if (a === 1) s++;
            else if (a === -1) u++;
          }
          if (s > c.mines || s + u < c.mines) { ok = false; break; }
        }
        if (ok) dfs(pos + 1);
        if (aborted) return;
        assign[vi] = -1;
      }
    }
    dfs(0);
    if (aborted || solutions === 0) return null;
    return { solutions: solutions, mineCounts: mineCounts };
  }

  /* Ước lượng cục bộ (dự phòng khi cụm quá to để liệt kê):
     xác suất 1 ô = min trên các ràng buộc chứa nó của (mìn còn / ô đóng). */
  function localProbs(vars, cons) {
    var probs = {};
    vars.forEach(function (cell) {
      var k = key(cell.x, cell.y);
      var p = 1;
      cons.forEach(function (c) {
        /* Ràng buộc vô lý thì bỏ qua, không dùng làm bằng chứng */
        if (c.mines < 0 || c.mines > c.cells.length) return;
        if (c.cells.some(function (n) { return n.x === cell.x && n.y === cell.y; })) {
          var q = clamp(c.mines / c.cells.length, 0, 1);
          if (q < p) p = q;
        }
      });
      probs[k] = p;
    });
    return probs;
  }

  /* ================= PHÂN TÍCH TOÀN BÀN ================= */
  function analyzeBoard(board) {
    var result = { open: [], flag: [], bestGuess: null, bestProb: 1, probMap: new Map() };
    var built = buildConstraints(board);
    var constraints = built.constraints, frontier = built.frontier;

    /* Không còn biên (ván mới, hoặc hết ô kề số): bấm giữa bàn / vùng trống */
    if (!constraints.length) {
      result.bestGuess = firstClickCell(board);
      result.bestProb = freshProb(board);
      return result;
    }

    /* Chia biên thành cụm liên thông (chung ràng buộc thì chung cụm) */
    var parent = {};
    frontier.forEach(function (c, k) { parent[k] = k; });
    function find(k) { while (parent[k] !== k) { parent[k] = parent[parent[k]]; k = parent[k]; } return k; }
    constraints.forEach(function (con) {
      for (var i = 1; i < con.cells.length; i++) {
        var a = find(key(con.cells[0].x, con.cells[0].y));
        var b = find(key(con.cells[i].x, con.cells[i].y));
        if (a !== b) parent[b] = a;
      }
    });
    var groups = new Map();
    frontier.forEach(function (cell, k) {
      var r = find(k);
      if (!groups.has(r)) groups.set(r, { vars: [], cons: [] });
      groups.get(r).vars.push(cell);
    });
    constraints.forEach(function (con) {
      var r = find(key(con.cells[0].x, con.cells[0].y));
      groups.get(r).cons.push(con);
    });

    var expectedFrontierMines = 0;
    var deadline = now() + ENUM_BUDGET_MS; // ngân sách liệt kê cho cả bàn
    groups.forEach(function (g) {
      var en = enumerateSolutions(g.vars, g.cons, deadline);
      if (en) {
        g.vars.forEach(function (cell, i) {
          var p = en.mineCounts[i] / en.solutions;
          result.probMap.set(key(cell.x, cell.y), p);
          expectedFrontierMines += p;
          if (p === 0 && !isBad(cell.x, cell.y)) result.open.push(cell);
          else if (p === 1 && !isBad(cell.x, cell.y)) result.flag.push(cell);
        });
      } else {
        var probs = localProbs(g.vars, g.cons);
        g.vars.forEach(function (cell) {
          var p = probs[key(cell.x, cell.y)];
          result.probMap.set(key(cell.x, cell.y), p);
          expectedFrontierMines += p;
          if (p === 0 && !isBad(cell.x, cell.y)) result.open.push(cell);
          else if (p === 1 && !isBad(cell.x, cell.y)) result.flag.push(cell);
        });
      }
    });

    /* ---- Chọn nước đoán (chỉ dùng khi không còn nước chắc chắn) ---- */
    /* Ứng viên trên biên: 0 < p < 1. Ưu tiên xác suất thấp nhất, nhưng
       trong nhóm chênh nhau <= 5% thì chọn ô mở được nhiều ô đóng kề
       nhất (ô đó mà an toàn thì dễ là ô 0, mở ra cả vùng, cho nhiều
       thông tin hơn là bấm 1 ô lẻ với xác suất thấp hơn có 2-3%). */
    var bestP = Infinity;
    result.probMap.forEach(function (p, k) {
      if (isBadCellKey(k)) return;
      if (p > 0 && p < 1 && p < bestP) bestP = p;
    });
    var best = null, bestInfo = -1, bestCandP = Infinity;
    result.probMap.forEach(function (p, k) {
      if (isBadCellKey(k)) return;
      if (p <= 0 || p >= 1 || p > bestP + 0.05) return;
      var cell = frontier.get(k);
      var info = closedNeighbors(board, cell);
      if (info > bestInfo || (info === bestInfo && p < bestCandP)) {
        best = cell; bestInfo = info; bestCandP = p;
      }
    });
    bestP = best ? bestCandP : Infinity;

    /* So với đoán ở vùng chưa động tới: xác suất = mìn còn lại / ô đóng
       ngoài biên. Chỉ đoán ở đó khi nó an toàn GẤP ĐÔI biên — đoán vùng
       mới hoài mà không giải biên thì chết mòn, vì nước đoán ở biên (dù
       xác suất cao hơn chút) còn cho thông tin để gỡ cả cụm, còn đoán
       vùng mới thì ván sau vẫn phải đối mặt với biên đó.
       KHÔNG ĐỌC ĐƯỢC ĐỒNG HỒ MÌN thì vẫn đoán được: dùng tổng mìn đã nhớ
       từ đầu ván (còn lại = tổng - cờ đã cắm), hoặc xác suất mặc định —
       chứ không hết nước đi rồi dừng. */
    var flagsCount = 0;
    board.cells.forEach(function (c) { if (c.state === 'flag') flagsCount++; });
    var minesLeft = readMinesLeft();
    if (minesLeft !== null && cachedTotalMines === null) {
      cachedTotalMines = minesLeft + flagsCount; // tổng mìn = còn lại + đã cắm
    }
    if (minesLeft === null && cachedTotalMines !== null) {
      minesLeft = cachedTotalMines - flagsCount; // đồng hồ lỗi thì tự tính
    }
    var nonFrontier = [];
    board.cells.forEach(function (c) {
      if (c.state !== 'closed') return;
      if (!frontier.has(key(c.x, c.y)) && !isBad(c.x, c.y)) nonFrontier.push(c);
    });
    if (nonFrontier.length) {
      var freshP = (minesLeft !== null)
        ? clamp((minesLeft - expectedFrontierMines) / nonFrontier.length, 0, 1)
        : DEFAULT_FRESH_P;
      if (freshP < bestP * 0.5) {
        var pick = null, pickInfo = -1;
        nonFrontier.forEach(function (c) {
          var info = closedNeighbors(board, c);
          if (info > pickInfo) { pickInfo = info; pick = c; }
        });
        result.bestGuess = pick;
        result.bestProb = freshP;
        return result;
      }
    }
    result.bestGuess = best;
    result.bestProb = bestP === Infinity ? 1 : bestP;
    return result;
  }

  /* Ván mới: bấm giữa bàn. Hết biên: bấm ô đóng có nhiều ô đóng kề nhất. */
  function firstClickCell(board) {
    var closed = [];
    var opened = 0;
    board.cells.forEach(function (c) {
      if (c.state === 'closed' && !isBad(c.x, c.y)) closed.push(c);
      if (c.state === 'open') opened++;
    });
    if (!closed.length) return null;
    if (opened === 0) {
      var center = board.cells.get(key(Math.floor(board.w / 2), Math.floor(board.h / 2)));
      if (center && center.state === 'closed' && !isBad(center.x, center.y)) return center;
    }
    var best = null, bestN = -1;
    closed.forEach(function (c) {
      var n = closedNeighbors(board, c);
      if (n > bestN) { bestN = n; best = c; }
    });
    return best;
  }

  /* Xác suất đoán ở vùng mới khi chưa có biên nào */
  function freshProb(board) {
    var minesLeft = readMinesLeft();
    var totalClosed = 0, flagsCount = 0;
    board.cells.forEach(function (c) {
      if (c.state === 'closed') totalClosed++;
      if (c.state === 'flag') flagsCount++;
    });
    if (minesLeft !== null && cachedTotalMines === null) {
      cachedTotalMines = minesLeft + flagsCount;
    }
    if (minesLeft === null && cachedTotalMines !== null) {
      minesLeft = cachedTotalMines - flagsCount;
    }
    if (minesLeft === null) return DEFAULT_FRESH_P;
    if (!totalClosed) return 1;
    return clamp(minesLeft / totalClosed, 0, 1);
  }

  /* Giữ API cũ cho test */
  function solveStep(board) {
    var a = analyzeBoard(board);
    return { open: a.open, flag: a.flag };
  }
  function guessCell(board) {
    return analyzeBoard(board).bestGuess;
  }

  /* ================= GIẢ LẬP CHUỘT =================
     Chuột mang tọa độ thật (giữa ô) để game nào dùng tọa độ cũng nhận đúng ô. */
  function fire(el, type, button) {
    var x = 0, y = 0;
    if (el.getBoundingClientRect) {
      var r = el.getBoundingClientRect();
      x = r.left + r.width / 2;
      y = r.top + r.height / 2;
    }
    el.dispatchEvent(new MouseEvent(type, {
      bubbles: true, cancelable: true, button: button,
      buttons: button === 2 ? 2 : 1, clientX: x, clientY: y
    }));
  }
  function clickCell(cell) {
    fire(cell.el, 'mousedown', 0);
    fire(cell.el, 'mouseup', 0);
    fire(cell.el, 'click', 0);
  }
  function flagCell(cell) {
    fire(cell.el, 'mousedown', 2);
    fire(cell.el, 'mouseup', 2);
    fire(cell.el, 'contextmenu', 2);
  }

  /* ================= GIAO DIỆN HACKER ================= */
  var CSS = [
    '#ms-solver-panel{position:fixed;top:12px;right:12px;z-index:999999;width:272px;',
    'font-family:Consolas,Menlo,"Courier New",monospace;color:#00ff41;',
    'background:rgba(0,12,0,.93);border:1px solid #00ff41;border-radius:4px;',
    'box-shadow:0 0 14px rgba(0,255,65,.55),inset 0 0 32px rgba(0,255,65,.07);',
    'user-select:none;overflow:hidden}',
    '#ms-solver-panel::after{content:"";position:absolute;inset:0;pointer-events:none;',
    'background:repeating-linear-gradient(0deg,rgba(0,255,65,.05) 0 1px,transparent 1px 3px)}',
    '#ms-solver-panel .ms-head{display:flex;justify-content:space-between;align-items:center;',
    'padding:8px 10px;border-bottom:1px solid #00ff41;font-weight:700;font-size:12px;',
    'letter-spacing:1px;text-shadow:0 0 8px #00ff41}',
    '#ms-solver-panel .ms-head button{padding:0 8px;line-height:20px}',
    '#ms-solver-panel .ms-body{padding:10px 12px;font-size:12px;line-height:1.8}',
    '#ms-solver-panel .ms-line{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '#ms-solver-panel .ms-line b{color:#c8ffc8}',
    '#ms-solver-panel .ms-cursor{display:inline-block;width:8px;height:13px;background:#00ff41;',
    'vertical-align:-2px;animation:ms-blink 1s steps(1) infinite}',
    '@keyframes ms-blink{50%{opacity:0}}',
    '#ms-solver-panel .ms-btns{display:flex;gap:8px;margin-top:8px}',
    '#ms-solver-panel button{font-family:inherit;background:#001a05;color:#00ff41;',
    'border:1px solid #00ff41;padding:6px 0;cursor:pointer;font-weight:700;letter-spacing:1px;',
    'font-size:12px;flex:1}',
    '#ms-solver-panel button:hover{background:#00ff41;color:#000;box-shadow:0 0 10px #00ff41}',
    '#ms-solver-panel button.ms-active{background:#00ff41;color:#000}',
    '#ms-solver-panel .ms-foot{margin-top:6px;font-size:10px;color:#0a8a2a;letter-spacing:1px}'
  ].join('\n');

  var style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  var panel = document.createElement('div');
  panel.id = 'ms-solver-panel';
  panel.innerHTML =
    '<div class="ms-head"><span>&#9618; MINESWEEPER // AUTO</span>' +
    '<button id="ms-min" title="Thu nh\u1ecf">\u2014</button></div>' +
    '<div class="ms-body" id="ms-body">' +
    '<div class="ms-line">&gt; STATUS: <b id="ms-status">S\u1eb2N S\u00c0NG</b> <span class="ms-cursor"></span></div>' +
    '<div class="ms-line">&gt; \u0110\u00c3 M\u1ede: <b id="ms-opened">0</b> | C\u1edc: <b id="ms-flags">0</b></div>' +
    '<div class="ms-line">&gt; N\u01af\u1edaC \u0110I: <b id="ms-moves">0</b> | \u0110O\u00c1N: <b id="ms-guess">0</b></div>' +
    '<div class="ms-line">&gt; T\u1ec8 L\u1ec6 \u0110O\u00c1N: <b id="ms-prob">\u2014</b></div>' +
    '<div class="ms-line">&gt; TH\u1edcI GIAN: <b id="ms-time">0s</b></div>' +
    '<div class="ms-line">&gt; V\u00c1N: <b id="ms-games">0</b> (TH\u1eaeNG <b id="ms-wins">0</b> / THUA <b id="ms-losses">0</b>)</div>' +
    '<div class="ms-btns">' +
    '<button id="ms-on">\u25b6 B\u1eacT</button>' +
    '<button id="ms-off" class="ms-active">\u25a0 T\u1eaeT</button>' +
    '</div>' +
    '<div class="ms-foot">SYS://MINESWEEPER.SOLVER v2.4</div>' +
    '</div>';
  document.body.appendChild(panel);

  var elStatus = document.getElementById('ms-status');
  var elOpened = document.getElementById('ms-opened');
  var elFlags = document.getElementById('ms-flags');
  var elMoves = document.getElementById('ms-moves');
  var elGuess = document.getElementById('ms-guess');
  var elProb = document.getElementById('ms-prob');
  var elTime = document.getElementById('ms-time');
  var elGames = document.getElementById('ms-games');
  var elWins = document.getElementById('ms-wins');
  var elLosses = document.getElementById('ms-losses');
  var elOn = document.getElementById('ms-on');
  var elOff = document.getElementById('ms-off');
  var elBody = document.getElementById('ms-body');
  var elMin = document.getElementById('ms-min');

  var running = false;

  function setStatus(t) { elStatus.textContent = t; }

  function updateStats(board) {
    var opened = 0, flags = 0;
    board.cells.forEach(function (c) {
      if (c.state === 'open') opened++;
      if (c.state === 'flag') flags++;
    });
    elOpened.textContent = opened;
    elFlags.textContent = flags;
    elMoves.textContent = stats.moves;
    elGuess.textContent = stats.guesses;
    elTime.textContent = stats.startedAt ? Math.floor((Date.now() - stats.startedAt) / 1000) + 's' : '0s';
    elGames.textContent = stats.games;
    elWins.textContent = stats.wins;
    elLosses.textContent = stats.losses;
  }

  /* ================= VÒNG LẶP CHÍNH =================
     Mỗi tick CHỈ 1 nước đi. Bấm xong XÁC MINH đúng ô vừa bấm đã đổi
     trạng thái chưa (mở -> đã mở, cờ -> đã cắm); chưa đổi thì chờ rồi
     BẤM LẠI (tối đa 5 lần); 5 lần vẫn không đổi thì đánh dấu ô "lì"
     30 giây, bỏ qua đi nước khác. Không cần mở nhanh — mỗi nước tối đa 5s.
     KHÔNG BAO GIỜ DỪNG GIỮA CHỪNG khi còn ô đóng: lỗi lạ trong 1 tick thì
     chỉ hiện "LỖI: ..." rồi thử lại tick sau (dừng chỉ khi lỗi liên tục
     10 tick); quá 15s không bấm được nước nào thì reset rồi thử lại;
     còn ô đóng mà phân tích không ra nước đi thì bấm 1 ô bất kỳ. */
  function actionLanded(board, action) {
    var cell = board.cells.get(key(action.x, action.y));
    if (!cell) return false;
    if (action.kind === 'flag') return cell.state === 'flag';
    return cell.state === 'open' || cell.state === 'mine';
  }

  function dispatchAction(action, board) {
    var cell = board.cells.get(key(action.x, action.y));
    if (!cell) return false;
    if (action.kind === 'flag') flagCell(cell);
    else clickCell(cell);
    lastDispatchAt = now();
    return true;
  }

  function tick() {
    try {
      var board = readBoard();
      if (!board || board.cells.size === 0) { setStatus('KHÔNG TÌM THẤY BÀN'); return; }

      var st = gameStatus(board);
      if (st === 'won' || st === 'lost') { restartGame(st); updateStats(board); return; }

      /* Đang chờ bàn mới sau khi thắng/thua: chưa bấm gì, chờ bàn reset xong. */
      if (now() < restartCooldownUntil) { setStatus('VÁN MỚI...'); updateStats(board); return; }

      /* Watchdog: quá 15s không bấm được nước nào mà cũng không đang
         chờ xác minh -> kẹt ở trạng thái lạ, reset rồi thử lại. */
      if (!pendingAction && lastDispatchAt > 0 && now() - lastDispatchAt > WATCHDOG_MS) {
        pendingAction = null;
        badCells.clear();
        lastDispatchAt = now();
        setStatus('KHỞI ĐỘNG LẠI...');
      }

      /* --- Xác minh nước vừa bấm đã ăn chưa --- */
      if (pendingAction) {
        if (actionLanded(board, pendingAction)) {
          pendingAction = null; // bấm đã ăn, tính nước tiếp
        } else if (now() - pendingAction.dispatchedAt < VERIFY_WAIT_MS) {
          setStatus('ĐANG CHỜ BÀN...');
          updateStats(board);
          return; // game chưa kịp cập nhật, chờ thêm
        } else if (pendingAction.attempts < MAX_ATTEMPTS) {
          // chờ đủ lâu mà ô vẫn chưa đổi -> bấm lại
          pendingAction.attempts++;
          pendingAction.dispatchedAt = now();
          if (dispatchAction(pendingAction, board)) {
            setStatus('BẤM LẠI LẦN ' + pendingAction.attempts + '...');
          } else {
            pendingAction = null;
          }
          updateStats(board);
          return;
        } else {
          // bấm 5 lần vẫn không đổi -> ô lì 30s, bỏ qua đi nước khác
          markBad(pendingAction.x, pendingAction.y);
          setStatus('Ô ' + pendingAction.x + ',' + pendingAction.y + ' KHÔNG BẤM ĐƯỢC');
          pendingAction = null;
        }
      }

      var a = analyzeBoard(board);
      var action = null, kind = '';
      if (a.flag.length) { action = a.flag[0]; kind = 'flag'; }
      else if (a.open.length) { action = a.open[0]; kind = 'open'; }
      else if (a.bestGuess) { action = a.bestGuess; kind = 'guess'; }
      if (!action) {
        /* KHÔNG BAO GIỜ HẾT NƯỚC ĐI: còn ô đóng là còn bấm. Phân tích
           không ra nước thì bấm 1 ô đóng bất kỳ (chọn ô mở được vùng
           to nhất). Nếu mọi ô đóng đều đang bị đánh dấu "lì" thì xóa
           hết dấu lì rồi bấm tiếp — thà bấm lại ô lì còn hơn dừng. */
        var fallback = firstClickCell(board);
        if (!fallback) { badCells.clear(); fallback = firstClickCell(board); }
        if (fallback) {
          action = fallback; kind = 'guess';
          a.bestProb = freshProb(board); // tỉ lệ đoán dự phòng, không phải 100%
        } else {
          /* Không còn ô đóng nào mà gameStatus lại chưa báo thắng
             (bàn đang đổi trạng thái) -> chờ tick sau, KHÔNG dừng. */
          setStatus('ĐANG CHỜ BÀN...');
          updateStats(board);
          return;
        }
      }

      var act = { x: action.x, y: action.y, kind: kind, attempts: 1, dispatchedAt: now() };
      if (!dispatchAction(act, board)) {
        /* Không bấm được ô này (ô biến mất khỏi bàn?) -> đánh dấu lì
           rồi tính nước khác, không dừng. */
        markBad(action.x, action.y);
        updateStats(board);
        return;
      }
      if (kind === 'flag') {
        setStatus('ĐANG CẮM CỜ...');
        elProb.textContent = '—';
      } else if (kind === 'open') {
        setStatus('ĐANG MỞ Ô...');
        elProb.textContent = '—';
      } else {
        stats.guesses++;
        var pct = Math.round(a.bestProb * 100);
        setStatus('ĐOÁN MÒ (' + pct + '% DÍNH)');
        elProb.textContent = pct + '%';
      }
      stats.moves++;
      pendingAction = act;
      updateStats(board);
    } catch (err) {
      /* Lỗi lạ trong 1 tick thì KHÔNG BAO GIỜ DỪNG: hiện lỗi, xóa nước
         đang chờ rồi thử lại tick sau. Lỗi bao nhiêu lần cũng không dừng. */
      pendingAction = null;
      setStatus('LỖI: ' + (err && err.message ? err.message : err) + ' (thử lại)');
    }
  }

  /* Thắng/thua thì TỰ CHƠI VÁN MỚI, không dừng: bấm mặt cười để reset
     bàn, quên hết trạng thái ván cũ, chờ 1s cho bàn mới hiện ra rồi chơi
     tiếp. Chỉ có nút TẮT mới dừng được solver. */
  function restartGame(st) {
    var face = document.getElementById('top_area_face');
    if (face) {
      var r = face.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      ['mousedown', 'mouseup', 'click'].forEach(function (t) {
        face.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, button: 0, clientX: cx, clientY: cy }));
      });
    }
    stats.games++;
    if (st === 'won') { stats.wins++; setStatus('THẮNG — VÁN MỚI...'); }
    else { stats.losses++; setStatus('THUA — VÁN MỚI...'); }
    pendingAction = null;
    badCells.clear();
    cachedTotalMines = null;
    lastDispatchAt = 0;
    restartCooldownUntil = now() + RESTART_COOLDOWN_MS;
  }

  function start() {
    if (running) return;
    running = true;
    stats.startedAt = Date.now();
    pendingAction = null;
    badCells.clear(); // ván mới: quên các ô lì của ván cũ
    cachedTotalMines = null;
    lastDispatchAt = 0;
    restartCooldownUntil = 0;
    stats.moves = 0; stats.guesses = 0;
    stats.games = 0; stats.wins = 0; stats.losses = 0;
    elOn.classList.add('ms-active');
    elOff.classList.remove('ms-active');
    setStatus('ĐANG QUÉT BÀN...');
    window.__msSolverTimer = setInterval(tick, TICK_MS);
    tick();
  }

  /* Dừng: CHỈ nút TẮT mới gọi được hàm này (mọi lệnh dừng tự động đã
     bỏ hết ở v2.4), nên luôn hiện ĐÃ TẮT. */
  function stop() {
    running = false;
    if (window.__msSolverTimer) { clearInterval(window.__msSolverTimer); window.__msSolverTimer = null; }
    elOn.classList.remove('ms-active');
    elOff.classList.add('ms-active');
    setStatus('ĐÃ TẮT');
  }

  elOn.addEventListener('click', start);
  elOff.addEventListener('click', stop);

  /* Thu nhỏ / mở lại menu */
  var minimized = false;
  elMin.addEventListener('click', function () {
    minimized = !minimized;
    elBody.style.display = minimized ? 'none' : '';
    elMin.textContent = minimized ? '+' : '—';
  });

  /* Lộ API nhỏ để debug/test: window.__msSolver */
  window.__msSolver = {
    readBoard: readBoard,
    analyzeBoard: analyzeBoard,
    solveStep: solveStep,
    guessCell: guessCell,
    gameStatus: gameStatus,
    start: start,
    stop: stop,
    restartGame: restartGame,
    tick: tick,
    stats: stats
  };

  console.log('%c[MINESWEEPER SOLVER v2.4] %cMenu đã hiện ở góc phải trên. Bấm BẬT để tự chơi.',
    'color:#00ff41;font-weight:bold', 'color:#fff');
})();
