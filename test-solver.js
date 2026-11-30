/* Test solver logic với DOM giả lập — chạy bằng: node test-solver.js */
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/minesweeper-solver.js', 'utf8');

let passed = 0, failed = 0;
function assert(cond, name) {
  if (cond) { passed++; console.log('  PASS', name); }
  else { failed++; console.log('  FAIL', name); }
}

/* ---------- DOM giả lập tối thiểu ---------- */
class FakeEl {
  constructor(tag) {
    this.tagName = (tag || 'div').toUpperCase();
    this.className = '';
    this.style = {};
    this.children = [];
    this.listeners = {};
    this.attrs = {};
    this.textContent = '';
    this.events = []; // các event đã dispatch (để kiểm tra click/flag)
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] === undefined ? null : this.attrs[k]; }
  addEventListener(t, fn) { (this.listeners[t] = this.listeners[t] || []).push(fn); }
  appendChild(c) { this.children.push(c); return c; }
  dispatchEvent(ev) { this.events.push(ev.type + ':' + ev.button); return true; }
  set innerHTML(v) {
    this._html = v;
    // phân tích id="..." trong HTML để getElementById tìm được các nút
    const re = /id="([^"]+)"/g;
    let m;
    while ((m = re.exec(v))) {
      const child = new FakeEl('div');
      child.setAttribute('id', m[1]);
      this.children.push(child);
      if (global.__idRegistry) global.__idRegistry[m[1]] = child;
    }
  }
  get innerHTML() { return this._html || ''; }
}

function makeBoard(cellsSpec, w, h) {
  // cellsSpec: map "x,y" -> className (mặc định hd_closed)
  const cells = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const el = new FakeEl('div');
      el.setAttribute('data-x', x);
      el.setAttribute('data-y', y);
      el.className = 'cell size34 ' + (cellsSpec[`${x},${y}`] || 'hd_closed');
      cells.push(el);
    }
  }
  return cells;
}

function makeDocument(cells, faceClass) {
  const byId = {};
  const face = new FakeEl('div');
  face.className = faceClass || 'top-area-face zoomable hd_top-area-face-unpressed';
  byId['top_area_face'] = face;
  // đồng hồ mìn 099 (đủ để gameStatus không báo thắng oan)
  ['top_area_mines_100', 'top_area_mines_10', 'top_area_mines_1'].forEach((id, i) => {
    const el = new FakeEl('div');
    el.className = 'top-area-num pull-left zoomable hd_top-area-num' + [0, 9, 9][i];
    byId[id] = el;
  });
  const head = new FakeEl('head');
  const body = new FakeEl('body');
  global.__idRegistry = byId;
  return {
    _cells: cells, _byId: byId, head, body,
    querySelectorAll(sel) { return sel === '#CellsBlock .cell' ? this._cells : []; },
    getElementById(id) { return this._byId[id] || global.__idRegistry[id] || null; },
    createElement(tag) { return new FakeEl(tag); },
  };
}

// Stub toàn cục rồi eval file solver
function loadSolver(cells, faceClass) {
  global.document = makeDocument(cells, faceClass);
  global.MouseEvent = class { constructor(type, opts) { this.type = type; this.button = opts.button; } };
  global.setInterval = () => 1;
  global.clearInterval = () => {};
  global.window = global;
  delete global.__msSolver;
  delete global.__msSolverTimer;
  eval(src);
  return global.__msSolver;
}

/* ---------- TEST 1: luật mở ô an toàn ----------
   Bàn 3x3, ô giữa (1,1) số 1, ô (0,0) đã cắm cờ -> các ô còn lại quanh nó đều an toàn. */
console.log('TEST 1: số 1 đã đủ cờ -> mở hết ô kề còn lại');
{
  const cells = makeBoard({ '1,1': 'hd_opened hd_type1', '0,0': 'hd_flag' }, 3, 3);
  const S = loadSolver(cells);
  const board = S.readBoard();
  assert(board.cells.size === 9, 'đọc đủ 9 ô');
  assert(board.cells.get('1,1').num === 1, 'ô (1,1) là số 1');
  assert(board.cells.get('0,0').state === 'flag', 'ô (0,0) là cờ');
  const step = S.solveStep(board);
  assert(step.open.length === 7, 'mở 7 ô còn lại (nhận ' + step.open.length + ')');
  assert(step.flag.length === 0, 'không cắm thêm cờ');
}

/* ---------- TEST 2: luật cắm cờ ----------
   Bàn 3x3, mìn thật ở (0,2),(1,2),(2,2) — số đã tính đúng theo layout này:
   (1,1)=3, (0,1)=2, (2,1)=2, hàng 0 toàn 0. Chỉ còn 3 ô đóng -> cả 3 là mìn. */
console.log('TEST 2: số 3, còn đúng 3 ô đóng -> cắm cờ cả 3');
{
  const cells = makeBoard({
    '1,1': 'hd_opened hd_type3', '0,1': 'hd_opened hd_type2', '2,1': 'hd_opened hd_type2',
    '0,0': 'hd_opened hd_type0', '1,0': 'hd_opened hd_type0', '2,0': 'hd_opened hd_type0',
  }, 3, 3);
  const S = loadSolver(cells);
  const board = S.readBoard();
  const step = S.solveStep(board);
  assert(step.flag.length === 3, 'cắm cờ 3 ô (nhận ' + step.flag.length + ')');
  assert(step.open.length === 0, 'không mở thêm ô');
}

/* ---------- TEST 3: suy luận tập con ----------
   Bàn 5x2, mìn thật ở (0,1) và (2,1) — số đã tính đúng theo layout này:
   (0,0)=1, (1,0)=2, (2,0)=1, còn lại đóng.
   Ràng buộc A từ (0,0): 1 mìn trong {(0,1),(1,1)}.
   Ràng buộc B từ (1,0): 2 mìn trong {(0,1),(1,1),(2,1)}.
   A ⊂ B, chênh lệch (2,1) chứa 2-1=1 mìn, chỉ có 1 ô -> (2,1) là mìn.
   Luật thường không suy ra được (A: 1/2, B: 2/3), chỉ có tập con mới ra. */
console.log('TEST 3: suy luận tập con -> (2,1) là mìn');
{
  const cells = makeBoard({
    '0,0': 'hd_opened hd_type1', '1,0': 'hd_opened hd_type2', '2,0': 'hd_opened hd_type1',
  }, 5, 2);
  const S = loadSolver(cells);
  const board = S.readBoard();
  const step = S.solveStep(board);
  const flagged = step.flag.map(c => c.x + ',' + c.y);
  assert(flagged.includes('2,1'), 'cắm cờ (2,1), thực tế: [' + flagged.join(',') + ']');
}

/* ---------- TEST 4: đoán mò chọn ô xác suất thấp nhất ----------
   Bàn 3x3: (0,0) số 1 kề 3 ô đóng (xác suất 1/3), (2,2) số 1 kề 3 ô đóng,
   nhưng ô (1,1) kề cả 2 số -> xác suất min(1/3,1/3)=1/3... làm khác biệt:
   (0,0)=1 kề {(0,1),(1,0),(1,1)}; (2,0)=2 kề {(1,0),(1,1),(2,1)} -> (1,0),(1,1) p=min(1/3,2/3)=1/3,
   (0,1) p=1/3, (2,1) p=2/3. Guess phải tránh (2,1). */
console.log('TEST 4: đoán mò tránh ô xác suất cao');
{
  const cells = makeBoard({ '0,0': 'hd_opened hd_type1', '2,0': 'hd_opened hd_type2' }, 3, 3);
  const S = loadSolver(cells);
  const board = S.readBoard();
  const seen = {};
  for (let i = 0; i < 50; i++) {
    const g = S.guessCell(board);
    seen[g.x + ',' + g.y] = (seen[g.x + ',' + g.y] || 0) + 1;
  }
  assert(!seen['2,1'], 'không bao giờ đoán (2,1) p=2/3; đã đoán: ' + JSON.stringify(seen));
}

/* ---------- TEST 5: ván mới toàn ô đóng -> đoán ngẫu nhiên 1 ô ---------- */
console.log('TEST 5: ván mới -> guess trả về 1 ô đóng');
{
  const cells = makeBoard({}, 3, 3);
  const S = loadSolver(cells);
  const board = S.readBoard();
  const g = S.guessCell(board);
  assert(g && g.state === 'closed', 'guess là ô đóng');
}

/* ---------- TEST 6: tick() thực thi click + flag thật lên DOM giả ---------- */
console.log('TEST 6: tick() mở ô an toàn qua dispatchEvent');
{
  const cells = makeBoard({ '1,1': 'hd_opened hd_type1', '0,0': 'hd_flag' }, 3, 3);
  const S = loadSolver(cells);
  S.tick();
  const clicked = cells.filter(c => c.events.length > 0);
  assert(clicked.length === 7, '7 ô nhận event click (nhận ' + clicked.length + ')');
  assert(clicked.every(c => c.events.includes('mousedown:0')), 'toàn bộ là click trái');
}

/* ---------- TEST 7: thua khi dính mìn -> gameStatus lost ---------- */
console.log('TEST 7: mặt chết / ô mìn -> lost');
{
  const cells = makeBoard({ '1,1': 'hd_opened hd_type9' }, 3, 3);
  const S = loadSolver(cells, 'top-area-face zoomable hd_top-area-face-dead');
  const board = S.readBoard();
  assert(S.gameStatus(board) === 'lost', 'status = lost');
}

console.log(`\nKẾT QUẢ: ${passed} pass, ${failed} fail`);
process.exit(failed ? 1 : 0);
