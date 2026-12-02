/* Mô phỏng chơi full ván với solver + game Minesweeper thật (mở/flood/cắm cờ).
   Chạy: node test-play.js
   Kiểm tra: solver chơi liên tục không đơ (max tick), không thua vì nước
   suy luận sai (chỉ được thua khi đoán mò), ván kết thúc (thắng/thua). */
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/minesweeper-solver.js', 'utf8');

function makeRng(seed) {
  let s = seed >>> 0;
  return function () { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
}

/* ---------- DOM giả lập ---------- */
class FakeEl {
  constructor(tag) {
    this.tagName = (tag || 'div').toUpperCase();
    this.className = ''; this.style = {}; this.children = [];
    this.listeners = {}; this.attrs = {}; this.textContent = ''; this.events = [];
    this.classList = {
      _set: new Set(),
      add(c) { this._set.add(c); },
      remove(c) { this._set.delete(c); },
      contains(c) { return this._set.has(c); },
    };
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] === undefined ? null : this.attrs[k]; }
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  appendChild(c) { this.children.push(c); return c; }
  dispatchEvent(ev) { this.events.push(ev.type + ':' + ev.button); this.lastEvent = ev; return true; }
  getBoundingClientRect() { return { left: 100, top: 200, width: 34, height: 34, right: 134, bottom: 234 }; }
  set innerHTML(v) {
    this._html = v;
    const re = /id="([^"]+)"/g; let m;
    while ((m = re.exec(v))) {
      const child = new FakeEl('div');
      child.setAttribute('id', m[1]);
      this.children.push(child);
      if (global.__idRegistry) global.__idRegistry[m[1]] = child;
    }
  }
  get innerHTML() { return this._html || ''; }
}

/* ---------- Game Minesweeper mô phỏng ---------- */
class Game {
  constructor(w, h, mines, rng) {
    this.w = w; this.h = h; this.totalMines = mines;
    this.mine = new Set();
    const cx = Math.floor(w / 2), cy = Math.floor(h / 2);
    // minesweeper.online: cú bấm đầu mở ra 1 vùng trống -> 3x3 quanh ô bấm đầu không có mìn
    while (this.mine.size < mines) {
      const x = Math.floor(rng() * w), y = Math.floor(rng() * h);
      if (Math.abs(x - cx) <= 1 && Math.abs(y - cy) <= 1) continue;
      this.mine.add(x + ',' + y);
    }
    this.opened = new Set();
    this.flagged = new Set();
    this.lost = false; this.exploded = null;
  }
  numAt(x, y) {
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      if (this.mine.has((x + dx) + ',' + (y + dy))) n++;
    }
    return n;
  }
  open(x, y) {
    const k = x + ',' + y;
    if (this.lost || this.opened.has(k) || this.flagged.has(k)) return 'ignored';
    if (this.mine.has(k)) { this.lost = true; this.exploded = k; this.opened.add(k); return 'mine'; }
    // flood fill nếu số 0
    const stack = [[x, y]];
    while (stack.length) {
      const [cx, cy] = stack.pop();
      const ck = cx + ',' + cy;
      if (this.opened.has(ck) || this.flagged.has(ck) || this.mine.has(ck)) continue;
      this.opened.add(ck);
      if (this.numAt(cx, cy) === 0) {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= this.w || ny >= this.h) continue;
          stack.push([nx, ny]);
        }
      }
    }
    return 'ok';
  }
  flag(x, y) {
    const k = x + ',' + y;
    if (this.lost || this.opened.has(k)) return 'ignored';
    if (this.flagged.has(k)) { this.flagged.delete(k); return 'unflagged'; }
    this.flagged.add(k);
    return 'flagged';
  }
  isWon() {
    return !this.lost && this.opened.size === this.w * this.h - this.totalMines;
  }
  minesLeft() { return this.totalMines - this.flagged.size; }
  /* Đồng bộ trạng thái game ra DOM giả */
  syncToDom(cells, faceEl, digitEls) {
    cells.forEach(el => {
      const x = +el.getAttribute('data-x'), y = +el.getAttribute('data-y');
      const k = x + ',' + y;
      if (this.flagged.has(k)) el.className = 'cell size34 hd_flag';
      else if (this.opened.has(k)) {
        el.className = this.mine.has(k)
          ? 'cell size34 hd_opened hd_type9'
          : 'cell size34 hd_opened hd_type' + this.numAt(x, y);
      } else el.className = 'cell size34 hd_closed';
    });
    faceEl.className = this.lost
      ? 'top-area-face zoomable hd_top-area-face-dead'
      : (this.isWon() ? 'top-area-face zoomable hd_top-area-face-win'
        : 'top-area-face zoomable hd_top-area-face-unpressed');
    const left = this.minesLeft();
    const digits = [Math.floor(left / 100), Math.floor(left / 10) % 10, left % 10];
    digitEls.forEach((el, i) => { el.className = 'top-area-num pull-left zoomable hd_top-area-num' + digits[i]; });
  }
}

function playGame(w, h, mines, seed, maxTicks, verbose) {
  const rng = makeRng(seed);
  const game = new Game(w, h, mines, rng);
  const cells = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const el = new FakeEl('div');
    el.setAttribute('data-x', x);
    el.setAttribute('data-y', y);
    el.className = 'cell size34 hd_closed';
    cells.push(el);
  }
  const byId = {};
  const face = new FakeEl('div');
  face.className = 'top-area-face zoomable hd_top-area-face-unpressed';
  byId['top_area_face'] = face;
  const digitEls = [0, 1, 2].map(i => {
    const el = new FakeEl('div');
    el.className = 'top-area-num pull-left zoomable hd_top-area-num0';
    byId[['top_area_mines_100', 'top_area_mines_10', 'top_area_mines_1'][i]] = el;
    return el;
  });
  global.__idRegistry = byId;
  global.document = {
    _cells: cells, _byId: byId, head: new FakeEl('head'), body: new FakeEl('body'),
    querySelectorAll(sel) { return sel === '#CellsBlock .cell' ? this._cells : []; },
    getElementById(id) { return this._byId[id] || global.__idRegistry[id] || null; },
    createElement(tag) { return new FakeEl(tag); },
  };
  global.MouseEvent = class { constructor(type, opts) { this.type = type; this.button = opts.button; this.clientX = opts.clientX; this.clientY = opts.clientY; } };
  global.setInterval = () => 1;
  global.clearInterval = () => {};
  global.window = global;
  delete global.__msSolver;
  delete global.__msSolverTimer;
  eval(src);
  const S = global.__msSolver;
  game.syncToDom(cells, face, digitEls);

  let maxTickMs = 0, totalMs = 0, ticks = 0, idleTicks = 0;
  let deterministicLoss = false, stuck = false;
  while (ticks < maxTicks) {
    const guessesBefore = S.stats.guesses;
    if (verbose) {
      const b = S.readBoard();
      const an = S.analyzeBoard(b);
      const opened = [...b.cells.values()].filter(c => c.state === 'open').length;
      console.log(`  tick ${ticks + 1}: mở=${opened} đóng=${b.cells.size - opened} | suy luận: mở [${an.open.map(c => c.x + ',' + c.y).join(' ')}] cờ [${an.flag.map(c => c.x + ',' + c.y).join(' ')}] | đoán ${an.bestGuess ? an.bestGuess.x + ',' + an.bestGuess.y + ' (' + Math.round(an.bestProb * 100) + '%)' : '-'}`);
    }
    const t0 = Date.now();
    S.tick();
    const dt = Date.now() - t0;
    if (dt > maxTickMs) maxTickMs = dt;
    totalMs += dt;
    ticks++;
    // áp dụng event solver vừa dispatch vào game
    let acted = false;
    for (const el of cells) {
      if (!el.events.length) continue;
      const evs = el.events.splice(0);
      acted = true;
      const x = +el.getAttribute('data-x'), y = +el.getAttribute('data-y');
      if (evs.includes('contextmenu:2')) game.flag(x, y);
      else if (evs.includes('click:0')) {
        const r = game.open(x, y);
        if (r === 'mine' && S.stats.guesses === guessesBefore) deterministicLoss = true;
      }
    }
    game.syncToDom(cells, face, digitEls);
    if (game.lost || game.isWon()) break;
    if (!acted) {
      idleTicks++;
      if (idleTicks > 60) { stuck = true; break; }
    } else idleTicks = 0;
  }
  return {
    w, h, mines, seed, ticks, maxTickMs, totalMs,
    won: game.isWon(), lost: game.lost, stuck, deterministicLoss,
    moves: S.stats.moves, guesses: S.stats.guesses,
  };
}

/* ---------- Chơi LIÊN TỤC nhiều ván (v2.4: không bao giờ ngừng) ----------
   Solver thắng/thua thì tự bấm mặt cười chơi ván mới. Test này mô phỏng
   đúng cơ chế đó: khi mặt cười bị bấm thì reset game (bàn mới), và kiểm
   tra solver chơi liên tục qua nhiều ván mà không dừng/kẹt.
   Dùng đồng hồ giả (mỗi tick = 300ms như thật) để RESTART_COOLDOWN_MS
   (1000ms) chỉ tốn ~4 tick chờ, giống trình duyệt thật. */
function playContinuous(w, h, mines, seed, targetGames, maxTicks) {
  const rng = makeRng(seed);
  let game = new Game(w, h, mines, rng);
  const cells = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const el = new FakeEl('div');
    el.setAttribute('data-x', x);
    el.setAttribute('data-y', y);
    el.className = 'cell size34 hd_closed';
    cells.push(el);
  }
  const byId = {};
  const face = new FakeEl('div');
  face.className = 'top-area-face zoomable hd_top-area-face-unpressed';
  byId['top_area_face'] = face;
  const digitEls = [0, 1, 2].map(i => {
    const el = new FakeEl('div');
    el.className = 'top-area-num pull-left zoomable hd_top-area-num0';
    byId[['top_area_mines_100', 'top_area_mines_10', 'top_area_mines_1'][i]] = el;
    return el;
  });
  global.__idRegistry = byId;
  global.document = {
    _cells: cells, _byId: byId, head: new FakeEl('head'), body: new FakeEl('body'),
    querySelectorAll(sel) { return sel === '#CellsBlock .cell' ? this._cells : []; },
    getElementById(id) { return this._byId[id] || global.__idRegistry[id] || null; },
    createElement(tag) { return new FakeEl(tag); },
  };
  global.MouseEvent = class { constructor(type, opts) { this.type = type; this.button = opts.button; this.clientX = opts.clientX; this.clientY = opts.clientY; } };
  global.setInterval = () => 1;
  global.clearInterval = () => {};
  global.window = global;
  delete global.__msSolver;
  delete global.__msSolverTimer;
  eval(src);
  const S = global.__msSolver;
  game.syncToDom(cells, face, digitEls);

  // đồng hồ giả: mỗi tick = 300ms (khớp TICK_MS thật)
  const realPerf = global.performance;
  let fakeTime = 1000000;
  global.performance = { now: () => fakeTime };

  let maxTickMs = 0, totalMs = 0, ticks = 0, idleTicks = 0;
  let deterministicLoss = false, stuck = false;
  let gamesCompleted = 0, wins = 0, losses = 0, faceClicks = 0;
  let gameEnded = false; // ván hiện tại đã thắng/thua, đang chờ solver bấm mặt cười
  try {
    S.start();
    while (ticks < maxTicks && gamesCompleted < targetGames) {
      const guessesBefore = S.stats.guesses;
      const t0 = Date.now();
      S.tick();
      const dt = Date.now() - t0;
      if (dt > maxTickMs) maxTickMs = dt;
      totalMs += dt;
      ticks++;
      fakeTime += 300; // 1 tick trôi 300ms như thật
      // áp dụng event solver vừa dispatch vào game
      let acted = false;
      for (const el of cells) {
        if (!el.events.length) continue;
        const evs = el.events.splice(0);
        acted = true;
        const x = +el.getAttribute('data-x'), y = +el.getAttribute('data-y');
        if (evs.includes('contextmenu:2')) game.flag(x, y);
        else if (evs.includes('click:0')) {
          const r = game.open(x, y);
          if (r === 'mine' && S.stats.guesses === guessesBefore) deterministicLoss = true;
        }
      }
      // solver bấm mặt cười -> reset ván mới
      if (face.events.some(e => e.indexOf('click:0') === 0)) {
        faceClicks++;
        face.events = [];
        if (gameEnded) { gamesCompleted++; }
        game = new Game(w, h, mines, makeRng(seed + gamesCompleted * 7919 + 13));
        cells.forEach(el => { el.className = 'cell size34 hd_closed'; el.events = []; });
        game.syncToDom(cells, face, digitEls);
        gameEnded = false;
        acted = true;
      }
      game.syncToDom(cells, face, digitEls);
      if (!gameEnded && (game.lost || game.isWon())) {
        gameEnded = true;
        if (game.isWon()) wins++; else losses++;
      }
      if (!acted) {
        idleTicks++;
        if (idleTicks > 60) { stuck = true; break; }
      } else idleTicks = 0;
    }
  } finally {
    global.performance = realPerf;
  }
  return {
    w, h, mines, seed, ticks, maxTickMs, totalMs,
    gamesCompleted, wins, losses, faceClicks, stuck, deterministicLoss,
    moves: S.stats.moves, guesses: S.stats.guesses,
  };
}

if (require.main === module) {
  const levels = [
    { name: 'Beginner', w: 9, h: 9, mines: 10, seeds: [11, 22, 33] },
    { name: 'Intermediate', w: 16, h: 16, mines: 40, seeds: [44, 55] },
    { name: 'Expert', w: 30, h: 16, mines: 99, seeds: [66, 77] },
  ];
  let fails = 0;
  for (const lv of levels) {
    for (const seed of lv.seeds) {
      const r = playGame(lv.w, lv.h, lv.mines, seed, 3000);
      const status = r.won ? 'THẮNG' : (r.lost ? 'THUA (đoán mò)' : (r.stuck ? 'KẸT' : 'CHƯA XONG'));
      console.log(`${lv.name} seed=${seed}: ${status} | ticks=${r.ticks} moves=${r.moves} guesses=${r.guesses} | maxTick=${r.maxTickMs}ms tổng=${r.totalMs}ms | deterministicLoss=${r.deterministicLoss}`);
      if (r.deterministicLoss) { console.log('  FAIL: thua vì nước suy luận (không phải đoán mò)'); fails++; }
      if (r.stuck) { console.log('  FAIL: kẹt, không tiến triển'); fails++; }
      if (r.maxTickMs > 200) { console.log('  FAIL: 1 tick mất ' + r.maxTickMs + 'ms (>200ms -> đơ)'); fails++; }
      if (!r.won && !r.lost && !r.stuck) { console.log('  FAIL: hết tick mà ván chưa xong'); fails++; }
    }
  }
  console.log('\n--- CHƠI LIÊN TỤC (v2.4: thắng/thua tự ván mới, không bao giờ ngừng) ---');
  const contLevels = [
    { name: 'Beginner', w: 9, h: 9, mines: 10, seeds: [11, 22] },
    { name: 'Expert', w: 30, h: 16, mines: 99, seeds: [66] },
  ];
  for (const lv of contLevels) {
    for (const seed of lv.seeds) {
      const r = playContinuous(lv.w, lv.h, lv.mines, seed, 3, 20000);
      console.log(`${lv.name} seed=${seed}: hoàn thành ${r.gamesCompleted}/3 ván (thắng ${r.wins} / thua ${r.losses}) | bấm mặt cười ${r.faceClicks} lần | ticks=${r.ticks} moves=${r.moves} guesses=${r.guesses} | maxTick=${r.maxTickMs}ms | deterministicLoss=${r.deterministicLoss} stuck=${r.stuck}`);
      if (r.gamesCompleted < 3) { console.log('  FAIL: không chơi hết 3 ván liên tục (dừng/kẹt giữa chừng)'); fails++; }
      if (r.faceClicks < 3) { console.log('  FAIL: không tự bấm mặt cười đủ 3 lần để chơi ván mới'); fails++; }
      if (r.deterministicLoss) { console.log('  FAIL: thua vì nước suy luận (không phải đoán mò)'); fails++; }
      if (r.stuck) { console.log('  FAIL: kẹt, không tiến triển'); fails++; }
      if (r.maxTickMs > 200) { console.log('  FAIL: 1 tick mất ' + r.maxTickMs + 'ms (>200ms -> đơ)'); fails++; }
    }
  }
  console.log(fails === 0 ? '\nPLAY-TEST: PASS hết' : `\nPLAY-TEST: ${fails} FAIL`);
  process.exit(fails ? 1 : 0);
}

module.exports = { playGame, playContinuous, Game, FakeEl };
