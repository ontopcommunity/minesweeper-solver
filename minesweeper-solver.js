/* ============================================================================
 * MINESWEEPER AUTO-SOLVER — chạy trong DevTools Console (F12 > Console)
 *
 * Cách dùng:
 *   1. Mở trang chơi dò mìn (minesweeper.online).
 *   2. Mở DevTools (F12), qua tab Console, dán lệnh 1 dòng rồi Enter.
 *   3. Menu hiện ở góc phải trên: bấm BẬT để nó tự chơi, TẮT để dừng.
 *      Bấm "—" để thu nhỏ menu, bấm "+" để mở lại.
 *
 * Cách nó chơi:
 *   - Đọc bàn cờ trực tiếp từ DOM (#CellsBlock .cell).
 *   - Luật chắc chắn: số cờ quanh 1 ô số == số đó -> mở hết ô còn lại;
 *     số cờ + số ô đóng == số đó -> cắm cờ hết ô còn lại.
 *   - Suy luận tập con (subset): so 2 ô số kề nhau để suy ra ô an toàn/mìn.
 *   - Bí thì đoán mò ô có xác suất dính mìn thấp nhất (tính theo từng ô số).
 *   - Tự dừng khi thắng/thua. Ván mới (chưa mở ô nào) thì bấm ngẫu nhiên 1 ô.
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

  var stats = { moves: 0, guesses: 0, startedAt: null };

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
      board.cells.set(x + ',' + y, cell);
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
        var c = board.cells.get((x + dx) + ',' + (y + dy));
        if (c) out.push(c);
      }
    }
    return out;
  }

  /* Đọc số mìn còn lại trên đồng hồ (vd 099) để nhận biết thắng */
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

  /* ================= SUY LUẬN ================= */
  function solveStep(board) {
    var toOpen = new Map(), toFlag = new Map();
    var constraints = [];

    board.cells.forEach(function (c) {
      if (c.state !== 'open' || c.num === null) return;
      var ns = neighbors(board, c.x, c.y);
      var flags = ns.filter(function (n) { return n.state === 'flag'; }).length;
      var closed = ns.filter(function (n) { return n.state === 'closed'; });
      var remaining = c.num - flags;
      if (remaining < 0 || closed.length === 0) return;
      constraints.push({ cells: closed, mines: remaining });
      if (remaining === 0) {
        closed.forEach(function (n) { toOpen.set(n.x + ',' + n.y, n); });
      } else if (remaining === closed.length) {
        closed.forEach(function (n) { toFlag.set(n.x + ',' + n.y, n); });
      }
    });

    /* Suy luận tập con: nếu ô đóng của ràng buộc A nằm gọn trong B
       thì phần chênh lệch B - A chứa đúng (mìn B - mìn A) quả mìn. */
    for (var i = 0; i < constraints.length; i++) {
      for (var j = 0; j < constraints.length; j++) {
        if (i === j) continue;
        var A = constraints[i], B = constraints[j];
        if (A.cells.length >= B.cells.length) continue;
        var bKeys = {};
        B.cells.forEach(function (c) { bKeys[c.x + ',' + c.y] = true; });
        if (!A.cells.every(function (c) { return bKeys[c.x + ',' + c.y]; })) continue;
        var diff = B.cells.filter(function (c) {
          return !A.cells.some(function (a) { return a.x === c.x && a.y === c.y; });
        });
        var diffMines = B.mines - A.mines;
        if (diff.length === 0) continue;
        if (diffMines === 0) {
          diff.forEach(function (n) { toOpen.set(n.x + ',' + n.y, n); });
        } else if (diffMines === diff.length) {
          diff.forEach(function (n) { toFlag.set(n.x + ',' + n.y, n); });
        }
      }
    }

    /* 1 ô không thể vừa mở vừa cắm cờ -> bỏ cả 2 (phòng khi đọc bàn lệch) */
    toFlag.forEach(function (v, k) {
      if (toOpen.has(k)) { toOpen.delete(k); toFlag.delete(k); }
    });

    return { open: Array.from(toOpen.values()), flag: Array.from(toFlag.values()) };
  }

  /* Đoán mò: chọn ô đóng kề ô số có xác suất dính mìn thấp nhất */
  function guessCell(board) {
    var frontier = new Map();
    board.cells.forEach(function (c) {
      if (c.state !== 'open' || c.num === null) return;
      var ns = neighbors(board, c.x, c.y);
      var flags = ns.filter(function (n) { return n.state === 'flag'; }).length;
      var closed = ns.filter(function (n) { return n.state === 'closed'; });
      if (!closed.length) return;
      var p = (c.num - flags) / closed.length;
      closed.forEach(function (n) {
        var k = n.x + ',' + n.y;
        var cur = frontier.get(k);
        frontier.set(k, cur === undefined ? p : Math.min(cur, p));
      });
    });
    if (frontier.size) {
      var best = Infinity, cands = [];
      frontier.forEach(function (p, k) {
        if (p < best - 1e-9) { best = p; cands = [k]; }
        else if (Math.abs(p - best) < 1e-9) cands.push(k);
      });
      var pick = cands[Math.floor(Math.random() * cands.length)];
      return board.cells.get(pick);
    }
    /* Không còn biên (ván mới hoặc bí hẳn): bấm ngẫu nhiên 1 ô đóng */
    var closedAll = Array.from(board.cells.values()).filter(function (c) { return c.state === 'closed'; });
    if (!closedAll.length) return null;
    return closedAll[Math.floor(Math.random() * closedAll.length)];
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
    '<div class="ms-line">&gt; TH\u1edcI GIAN: <b id="ms-time">0s</b></div>' +
    '<div class="ms-btns">' +
    '<button id="ms-on">\u25b6 B\u1eacT</button>' +
    '<button id="ms-off" class="ms-active">\u25a0 T\u1eaeT</button>' +
    '</div>' +
    '<div class="ms-foot">SYS://MINESWEEPER.SOLVER v1.0</div>' +
    '</div>';
  document.body.appendChild(panel);

  var elStatus = document.getElementById('ms-status');
  var elOpened = document.getElementById('ms-opened');
  var elFlags = document.getElementById('ms-flags');
  var elMoves = document.getElementById('ms-moves');
  var elGuess = document.getElementById('ms-guess');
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

    var step = solveStep(board);
    if (step.flag.length || step.open.length) {
      step.flag.forEach(function (f) { flagCell(f); stats.moves++; });
      step.open.forEach(function (o) { clickCell(o); stats.moves++; });
      setStatus(step.flag.length ? 'ĐANG CẮM CỜ...' : 'ĐANG MỞ Ô...');
    } else {
      var g = guessCell(board);
      if (!g) { setStatus('HẾT NƯỚC ĐI'); stop(); return; }
      clickCell(g);
      stats.moves++; stats.guesses++;
      setStatus('BÍ — ĐOÁN MÒ...');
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
    solveStep: solveStep,
    guessCell: guessCell,
    gameStatus: gameStatus,
    start: start,
    stop: stop,
    tick: tick,
    stats: stats
  };

  console.log('%c[MINESWEEPER SOLVER] %cMenu đã hiện ở góc phải trên. Bấm BẬT để tự chơi.',
    'color:#00ff41;font-weight:bold', 'color:#fff');
})();
