/* ============================================================================
 * MINESWEEPER AUTO-SOLVER v2.0 — chơi như pro, chạy trong DevTools Console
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
 *     (backtracking có cắt tỉa) trên từng cụm biên liên thông:
 *       + ô nào an toàn trong 100% cách đặt -> mở (kể cả pattern 1-2-1,
 *         1-2-2-1... mà luật thường không giải được);
 *       + ô nào là mìn trong 100% cách đặt -> cắm cờ;
 *       + còn lại tính XÁC SUẤT CHÍNH XÁC từng ô = số cách đặt mà ô đó
 *         là mìn / tổng số cách đặt.
 *   - Chỉ đoán khi KHÔNG CÒN nước đi suy luận nào. Đoán cũng không bừa:
 *     chọn ô có xác suất dính mìn THẤP NHẤT, kể cả so với việc đoán ở
 *     vùng chưa động tới (nếu vùng mới an toàn hơn cả 50/50 trên biên
 *     thì đoán ở vùng mới). Hòa xác suất thì ưu tiên ô mở được vùng to.
 *   - Ván mới (chưa mở ô nào): bấm ngay giữa bàn để mở vùng to nhất.
 *   - Tự dừng khi thắng/thua.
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

  var TICK_MS = 120; // quét bàn mỗi 120ms
  var MAX_VARS = 30; // cụm biên quá to thì dùng ước lượng cục bộ thay vì liệt kê
  var MAX_SOLUTIONS = 100000; // giới hạn số cách đặt mìn liệt kê

  var stats = { moves: 0, guesses: 0, startedAt: null };

  function key(x, y) { return x + ',' + y; }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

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
      if (cls.indexOf('flag') !== -1) {
        cell.state = 'flag';
      } else if (cls.indexOf('hd_opened') !== -1) {
        var m = cls.match(/hd_type(\d+)/);
        cell.num = m ? parseInt(m[1], 10) : null;
        if (cell.num === 9 || cls.indexOf('mine') !== -1) cell.state = 'mine';
        else cell.state = 'open';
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
      if (remaining < 0 || closed.length === 0) return;
      constraints.push({ cells: closed, mines: remaining });
      closed.forEach(function (n) { frontier.set(key(n.x, n.y), n); });
    });
    return { constraints: constraints, frontier: frontier };
  }

  /* ================= LIỆT KÊ MỌI CÁCH ĐẶT MÌN =================
     Backtracking có cắt tỉa trên 1 cụm biên. Trả về
     { solutions, mineCounts[] } (mineCounts[i] = số cách đặt mà ô i là mìn),
     hoặc null nếu cụm quá to / quá nhiều cách đặt (để dùng ước lượng). */
  function enumerateSolutions(vars, cons) {
    var n = vars.length;
    if (n === 0) return { solutions: 1, mineCounts: [] };
    if (n > MAX_VARS) return null;
    var idx = {};
    vars.forEach(function (v, i) { idx[key(v.x, v.y)] = i; });
    var C = cons.map(function (c) {
      return { idxs: c.cells.map(function (cell) { return idx[key(cell.x, cell.y)]; }), mines: c.mines };
    });
    /* Xét ô dính nhiều ràng buộc trước để cắt tỉa sớm */
    var order = vars.map(function (_, i) { return i; });
    order.sort(function (a, b) {
      var da = 0, db = 0;
      C.forEach(function (c) {
        if (c.idxs.indexOf(a) !== -1) da++;
        if (c.idxs.indexOf(b) !== -1) db++;
      });
      return db - da;
    });
    var assign = new Array(n).fill(-1);
    var mineCounts = new Array(n).fill(0);
    var solutions = 0, aborted = false;

    function dfs(pos) {
      if (aborted) return;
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
        for (var ci = 0; ci < C.length; ci++) {
          var c = C[ci];
          if (c.idxs.indexOf(vi) === -1) continue;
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
        if (c.cells.some(function (n) { return n.x === cell.x && n.y === cell.y; })) {
          var q = c.mines / c.cells.length;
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
    groups.forEach(function (g) {
      var en = enumerateSolutions(g.vars, g.cons);
      if (en) {
        g.vars.forEach(function (cell, i) {
          var p = en.mineCounts[i] / en.solutions;
          result.probMap.set(key(cell.x, cell.y), p);
          expectedFrontierMines += p;
          if (p === 0) result.open.push(cell);
          else if (p === 1) result.flag.push(cell);
        });
      } else {
        var probs = localProbs(g.vars, g.cons);
        g.vars.forEach(function (cell) {
          var p = probs[key(cell.x, cell.y)];
          result.probMap.set(key(cell.x, cell.y), p);
          expectedFrontierMines += p;
          if (p === 0) result.open.push(cell);
          else if (p === 1) result.flag.push(cell);
        });
      }
    });

    /* ---- Chọn nước đoán (chỉ dùng khi không còn nước chắc chắn) ---- */
    /* Ứng viên trên biên: 0 < p < 1, xác suất thấp nhất; hòa thì ưu tiên
       ô mở được nhiều ô đóng kề nhất (thông tin nhiều nhất). */
    var best = null, bestP = Infinity, bestInfo = -1;
    result.probMap.forEach(function (p, k) {
      if (p <= 0 || p >= 1) return;
      var cell = frontier.get(k);
      var info = closedNeighbors(board, cell);
      if (p < bestP - 1e-9 || (Math.abs(p - bestP) < 1e-9 && info > bestInfo)) {
        bestP = p; best = cell; bestInfo = info;
      }
    });

    /* So với đoán ở vùng chưa động tới: xác suất = mìn còn lại / ô đóng
       ngoài biên. Nếu vùng mới an toàn hơn thì đoán ở đó. */
    var minesLeft = readMinesLeft();
    var totalClosed = 0, nonFrontier = [];
    board.cells.forEach(function (c) {
      if (c.state !== 'closed') return;
      totalClosed++;
      if (!frontier.has(key(c.x, c.y))) nonFrontier.push(c);
    });
    if (minesLeft !== null && nonFrontier.length) {
      var freshP = clamp((minesLeft - expectedFrontierMines) / nonFrontier.length, 0, 1);
      if (freshP < bestP - 1e-9) {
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
      if (c.state === 'closed') closed.push(c);
      if (c.state === 'open') opened++;
    });
    if (!closed.length) return null;
    if (opened === 0) {
      var center = board.cells.get(key(Math.floor(board.w / 2), Math.floor(board.h / 2)));
      if (center && center.state === 'closed') return center;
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
    var totalClosed = 0;
    board.cells.forEach(function (c) { if (c.state === 'closed') totalClosed++; });
    if (minesLeft === null || !totalClosed) return 1;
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

  /* ================= GIẢ LẬP CHUỘT ================= */
  function fire(el, type, button) {
    el.dispatchEvent(new MouseEvent(type, {
      bubbles: true, cancelable: true, button: button,
      buttons: button === 2 ? 2 : 1, clientX: 0, clientY: 0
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
    '<div class="ms-btns">' +
    '<button id="ms-on">\u25b6 B\u1eacT</button>' +
    '<button id="ms-off" class="ms-active">\u25a0 T\u1eaeT</button>' +
    '</div>' +
    '<div class="ms-foot">SYS://MINESWEEPER.SOLVER v2.0</div>' +
    '</div>';
  document.body.appendChild(panel);

  var elStatus = document.getElementById('ms-status');
  var elOpened = document.getElementById('ms-opened');
  var elFlags = document.getElementById('ms-flags');
  var elMoves = document.getElementById('ms-moves');
  var elGuess = document.getElementById('ms-guess');
  var elProb = document.getElementById('ms-prob');
  var elTime = document.getElementById('ms-time');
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
  }

  /* ================= VÒNG LẶP CHÍNH ================= */
  function tick() {
    var board = readBoard();
    if (!board || board.cells.size === 0) { setStatus('KHÔNG TÌM THẤY BÀN'); return; }

    var st = gameStatus(board);
    if (st === 'won') { setStatus('THẮNG RỒI!'); updateStats(board); stop(); return; }
    if (st === 'lost') { setStatus('THUA — DÍNH MÌN'); updateStats(board); stop(); return; }

    var a = analyzeBoard(board);
    if (a.flag.length || a.open.length) {
      a.flag.forEach(function (f) { flagCell(f); stats.moves++; });
      a.open.forEach(function (o) { clickCell(o); stats.moves++; });
      setStatus(a.flag.length ? 'ĐANG CẮM CỜ...' : 'ĐANG MỞ Ô...');
      elProb.textContent = '—';
    } else if (a.bestGuess) {
      clickCell(a.bestGuess);
      stats.moves++; stats.guesses++;
      var pct = Math.round(a.bestProb * 100);
      setStatus('ĐOÁN MÒ (' + pct + '% DÍNH)');
      elProb.textContent = pct + '%';
    } else {
      setStatus('HẾT NƯỚC ĐI');
      stop();
      return;
    }
    updateStats(board);
  }

  function start() {
    if (running) return;
    running = true;
    stats.startedAt = Date.now();
    elOn.classList.add('ms-active');
    elOff.classList.remove('ms-active');
    setStatus('ĐANG QUÉT BÀN...');
    window.__msSolverTimer = setInterval(tick, TICK_MS);
    tick();
  }

  function stop() {
    running = false;
    if (window.__msSolverTimer) { clearInterval(window.__msSolverTimer); window.__msSolverTimer = null; }
    elOn.classList.remove('ms-active');
    elOff.classList.add('ms-active');
    if (elStatus.textContent.indexOf('THẮNG') !== 0 && elStatus.textContent.indexOf('THUA') !== 0) {
      setStatus('ĐÃ TẮT');
    }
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
    tick: tick,
    stats: stats
  };

  console.log('%c[MINESWEEPER SOLVER v2.0] %cMenu đã hiện ở góc phải trên. Bấm BẬT để tự chơi.',
    'color:#00ff41;font-weight:bold', 'color:#fff');
})();
