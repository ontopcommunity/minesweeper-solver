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

function makeDocument(cells, faceClass, minesDigits) {
  const byId = {};
  const face = new FakeEl('div');
  face.className = faceClass || 'top-area-face zoomable hd_top-area-face-unpressed';
  byId['top_area_face'] = face;
  // đồng hồ mìn (mặc định 099, test có thể truyền số khác, vd [0,0,2] = 2 mìn)
  const digits = minesDigits || [0, 9, 9];
  ['top_area_mines_100', 'top_area_mines_10', 'top_area_mines_1'].forEach((id, i) => {
    const el = new FakeEl('div');
    el.className = 'top-area-num pull-left zoomable hd_top-area-num' + digits[i];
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
function loadSolver(cells, faceClass, minesDigits) {
  global.document = makeDocument(cells, faceClass, minesDigits);
  global.MouseEvent = class { constructor(type, opts) { this.type = type; this.button = opts.button; this.clientX = opts.clientX; this.clientY = opts.clientY; } };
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

/* Tạo board từ layout mìn thật: số của ô mở được tính đúng theo mìn xung quanh,
   đảm bảo board nhất quán (tránh test sai do tự nghĩ số). */
function makeBoardFromMines(w, h, mines, openList) {
  const mineSet = new Set(mines);
  function numAt(x, y) {
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      if (mineSet.has((x + dx) + ',' + (y + dy))) n++;
    }
    return n;
  }
  const spec = {};
  openList.forEach(k => {
    const [x, y] = k.split(',').map(Number);
    spec[k] = 'hd_opened hd_type' + numAt(x, y);
  });
  return makeBoard(spec, w, h);
}

/* ---------- TEST 3: liệt kê toàn bộ cách đặt mìn (v1 bó tay) ----------
   Bàn 6x5, mìn thật ở (1,1),(2,1). Mở: (2,2)=2, (3,2)=1, (1,2)=2 và 4 ô 0.
   Ràng buộc chính: A={(1,1),(2,1),(3,1)} 2 mìn; B={(2,1),(3,1),(4,1),(4,2)} 1 mìn;
   F={(0,1),(1,1),(2,1)} 2 mìn. Không ràng buộc nào là tập con của nhau,
   luật thường không suy ra gì. Liệt kê hết chỉ có 2 cách đặt, trong cả 2:
   (1,1) luôn là mìn, (4,1),(4,2) luôn an toàn, còn (2,1),(3,1),(0,1) là 50/50. */
console.log('TEST 3: liệt kê toàn bộ -> (1,1) là mìn, (4,1)/(4,2) an toàn');
{
  const cells = makeBoardFromMines(6, 5, ['1,1', '2,1'],
    ['2,2', '3,2', '1,2', '1,3', '2,3', '3,3', '4,3']);
  const S = loadSolver(cells);
  const board = S.readBoard();
  const step = S.solveStep(board);
  const flagged = step.flag.map(c => c.x + ',' + c.y);
  const opened = step.open.map(c => c.x + ',' + c.y);
  assert(flagged.includes('1,1'), 'cắm cờ (1,1), thực tế: [' + flagged.join(',') + ']');
  assert(flagged.length === 1, 'chỉ cắm đúng 1 cờ (nhận ' + flagged.length + ')');
  assert(opened.includes('4,1') && opened.includes('4,2'), 'mở (4,1),(4,2) an toàn');
  assert(!opened.includes('2,1') && !opened.includes('3,1') && !opened.includes('0,1'), 'không mở bừa ô 50/50');
}

/* ---------- TEST 4: liệt kê -> mở ô an toàn, cắm cờ ô mìn, đoán 50/50 ----------
   Bàn 3x3: (0,0)=1, (2,0)=2. Liệt kê chỉ có 2 cách đặt:
   (0,1) an toàn 100% -> mở; (2,1) là mìn 100% -> cắm cờ;
   (1,0) và (1,1) mỗi ô 50% -> đoán 1 trong 2, không bao giờ đoán (2,1). */
console.log('TEST 4: liệt kê -> mở (0,1), cắm cờ (2,1), đoán 50/50');
{
  const cells = makeBoard({ '0,0': 'hd_opened hd_type1', '2,0': 'hd_opened hd_type2' }, 3, 3);
  const S = loadSolver(cells);
  const board = S.readBoard();
  const step = S.solveStep(board);
  assert(step.open.map(c => c.x + ',' + c.y).includes('0,1'), 'mở (0,1) an toàn 100%');
  assert(step.flag.map(c => c.x + ',' + c.y).includes('2,1'), 'cắm cờ (2,1) là mìn 100%');
  const seen = {};
  for (let i = 0; i < 50; i++) {
    const g = S.guessCell(board);
    seen[g.x + ',' + g.y] = (seen[g.x + ',' + g.y] || 0) + 1;
  }
  assert(!seen['2,1'], 'không bao giờ đoán (2,1); đã đoán: ' + JSON.stringify(seen));
  assert(seen['1,0'] || seen['1,1'], 'chỉ đoán trong 2 ô 50/50');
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

/* ---------- TEST 6: tick() 1 nước/tick, chờ bàn đổi mới bấm tiếp ----------
   Mô phỏng game: sau mỗi tick, ô nào vừa nhận click thì mở ra (type0).
   Solver phải mở hết 7 ô, mỗi tick đúng 1 ô, không bấm ồ ạt 1 lúc. */
console.log('TEST 6: tick() 1 nước/tick, mở dần 7 ô an toàn');
{
  const cells = makeBoard({ '1,1': 'hd_opened hd_type1', '0,0': 'hd_flag' }, 3, 3);
  const S = loadSolver(cells);
  let opened = 0;
  for (let i = 0; i < 20 && opened < 7; i++) {
    S.tick();
    cells.forEach(c => {
      if (c.events.length > 0 && c.className.indexOf('hd_opened') === -1) {
        c.className = 'cell size34 hd_opened hd_type0'; // game mở ô
        opened++;
      }
    });
  }
  const clicked = cells.filter(c => c.events.length > 0);
  assert(clicked.length === 7, '7 ô nhận event click (nhận ' + clicked.length + ')');
  assert(clicked.every(c => c.events.includes('mousedown:0')), 'toàn bộ là click trái');
  assert(opened === 7, 'game đã mở hết 7 ô (nhận ' + opened + ')');
  assert(clicked.every(c => c.lastEvent && c.lastEvent.clientX > 0 && c.lastEvent.clientY > 0),
    'click mang tọa độ thật (giữa ô), không phải (0,0)');
}

/* ---------- TEST 7: thua khi dính mìn -> gameStatus lost ---------- */
console.log('TEST 7: mặt chết / ô mìn -> lost');
{
  const cells = makeBoard({ '1,1': 'hd_opened hd_type9' }, 3, 3);
  const S = loadSolver(cells, 'top-area-face zoomable hd_top-area-face-dead');
  const board = S.readBoard();
  assert(S.gameStatus(board) === 'lost', 'status = lost');
}

/* ---------- TEST 8: xác suất chính xác 50/50 ----------
   Bàn 2x3: mở (0,0)=1 và (0,1)=1. (0,2),(1,2) an toàn 100% -> mở.
   Còn lại 1 mìn trong {(1,0),(1,1)} -> mỗi ô đúng 50%, đoán 1 trong 2. */
console.log('TEST 8: xác suất chính xác 50/50');
{
  const cells = makeBoard({ '0,0': 'hd_opened hd_type1', '0,1': 'hd_opened hd_type1' }, 2, 3);
  const S = loadSolver(cells);
  const board = S.readBoard();
  const a = S.analyzeBoard(board);
  assert(a.open.map(c => c.x + ',' + c.y).includes('0,2'), 'mở (0,2) an toàn 100%');
  assert(a.open.map(c => c.x + ',' + c.y).includes('1,2'), 'mở (1,2) an toàn 100%');
  assert(a.probMap.get('1,0') === 0.5, 'xác suất (1,0) = 0.5, nhận ' + a.probMap.get('1,0'));
  assert(a.probMap.get('1,1') === 0.5, 'xác suất (1,1) = 0.5, nhận ' + a.probMap.get('1,1'));
  const g = S.guessCell(board);
  assert(g.x + ',' + g.y === '1,0' || g.x + ',' + g.y === '1,1', 'đoán 1 trong 2 ô 50/50, nhận ' + g.x + ',' + g.y);
}

/* ---------- TEST 9: đoán vùng mới khi an toàn hơn biên 50/50 ----------
   Bàn 10x3, chỉ mở (0,0)=1 và (0,1)=1 (như TEST 8), còn 2 mìn trên bàn
   (đồng hồ mìn = 002): 1 mìn trong cặp 50/50 ở biên, 1 mìn ở vùng mới.
   Xác suất vùng mới = (2-1)/24 ≈ 4% < 50% -> phải đoán ở vùng mới, không đoán biên. */
console.log('TEST 9: đoán vùng mới (4%) thay vì biên 50/50');
{
  const cells = makeBoard({ '0,0': 'hd_opened hd_type1', '0,1': 'hd_opened hd_type1' }, 10, 3);
  const S = loadSolver(cells, undefined, [0, 0, 2]);
  const board = S.readBoard();
  const g = S.guessCell(board);
  const frontier = ['1,0', '1,1', '0,2', '1,2'];
  assert(!frontier.includes(g.x + ',' + g.y), 'đoán ở vùng mới, không phải biên; nhận ' + g.x + ',' + g.y);
  const a = S.analyzeBoard(board);
  assert(a.bestProb < 0.1, 'xác suất đoán < 10%, nhận ' + a.bestProb);
}

/* ---------- TEST 10: cụm biên lớn -> dùng ước lượng, không liệt kê tới đơ ----------
   Bàn expert 30x16, mở vùng giữa 10x6 như sau cú bấm đầu. Biên là 1 vành
   lớn, liệt kê toàn bộ sẽ rất lâu -> solver phải trả về nhanh bằng ước lượng. */
console.log('TEST 10: bàn expert, phân tích phải xong nhanh (<500ms)');
{
  const W = 30, H = 16;
  const mineSet = new Set();
  let seed = 999;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  while (mineSet.size < 99) {
    const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H);
    if (x >= 10 && x <= 19 && y >= 5 && y <= 10) continue;
    mineSet.add(x + ',' + y);
  }
  const numAt = (x, y) => {
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      if (mineSet.has((x + dx) + ',' + (y + dy))) n++;
    }
    return n;
  };
  const spec = {};
  for (let y = 5; y <= 10; y++) for (let x = 10; x <= 19; x++) {
    spec[x + ',' + y] = 'hd_opened hd_type' + numAt(x, y);
  }
  const cells = makeBoard(spec, W, H);
  const S = loadSolver(cells);
  const board = S.readBoard();
  const t0 = Date.now();
  const a = S.analyzeBoard(board);
  const dt = Date.now() - t0;
  assert(dt < 500, 'phân tích xong trong ' + dt + 'ms (<500ms)');
  assert(a && Array.isArray(a.open) && Array.isArray(a.flag), 'trả về kết quả phân tích');
}

/* ---------- TEST 11: bấm xong mà bàn chưa đổi -> tick sau chờ, không bấm lại ----------
   Đây là lỗi gây đơ/kẹt ở v2.0: game chưa kịp cập nhật DOM mà solver đã
   bấm lại ô cũ (thành chord) hoặc cắm cờ lại ô đã cắm (thành gỡ cờ). */
console.log('TEST 11: chờ bàn đổi, không bấm lại ô cũ');
{
  const cells = makeBoard({ '1,1': 'hd_opened hd_type1', '0,0': 'hd_flag' }, 3, 3);
  const S = loadSolver(cells);
  S.tick(); // bấm 1 ô
  const clickedAfter1 = cells.filter(c => c.events.length > 0).length;
  assert(clickedAfter1 === 1, 'tick 1 bấm đúng 1 ô (nhận ' + clickedAfter1 + ')');
  S.tick(); // bàn chưa đổi (game chưa cập nhật) -> phải chờ, không bấm thêm
  const clickedAfter2 = cells.filter(c => c.events.length > 0).length;
  assert(clickedAfter2 === 1, 'tick 2 chờ, không bấm thêm (nhận ' + clickedAfter2 + ')');
  cells.forEach(c => { if (c.events.length > 0) c.className = 'cell size34 hd_opened hd_type0'; });
  S.tick(); // bàn đã đổi -> bấm tiếp ô thứ 2
  const clickedAfter3 = cells.filter(c => c.events.length > 0).length;
  assert(clickedAfter3 === 2, 'tick 3 bấm tiếp ô thứ 2 (nhận ' + clickedAfter3 + ')');
}

/* ---------- TEST 12: bấm xong game chưa nhận -> chờ đủ 600ms thì bấm lại ----------
   Dùng đồng hồ giả để điều khiển thời gian: tick 1 bấm ô, tick 2 chưa đủ
   600ms thì chờ, tăng đồng hồ quá 600ms mà ô vẫn chưa đổi thì bấm lại. */
console.log('TEST 12: game chưa nhận cú bấm -> bấm lại sau 600ms');
{
  const cells = makeBoard({ '1,1': 'hd_opened hd_type1', '0,0': 'hd_flag' }, 3, 3);
  const S = loadSolver(cells);
  const realPerf = global.performance;
  let fakeTime = 1000000;
  global.performance = { now: () => fakeTime };
  try {
    S.tick(); // bấm ô đầu tiên (lần 1)
    const firstCell = cells.find(c => c.events.length > 0);
    assert(firstCell, 'tick 1 bấm 1 ô');
    const firstCount = firstCell.events.length;
    S.tick(); // chưa đủ 600ms -> chờ, không bấm lại
    assert(firstCell.events.length === firstCount, 'chưa đủ 600ms thì chờ, không bấm lại');
    fakeTime += 700; // quá 600ms, ô vẫn chưa đổi
    S.tick(); // -> bấm lại lần 2
    assert(firstCell.events.length > firstCount, 'quá 600ms mà ô chưa đổi thì bấm lại (nhận ' + firstCell.events.length + ' event, trước ' + firstCount + ')');
  } finally {
    global.performance = realPerf;
  }
}

/* ---------- TEST 13: ô bấm 5 lần vẫn không đổi -> đánh dấu lì, đi nước khác ----------
   Game KHÔNG BAO GIỜ mở ô đầu tiên: solver bấm lại tới 5 lần rồi bỏ ô đó,
   bấm ô khác. Ô lì không bị bấm thêm nữa. */
console.log('TEST 13: ô lì sau 5 lần bấm -> bỏ qua, bấm ô khác');
{
  const cells = makeBoard({ '1,1': 'hd_opened hd_type1', '0,0': 'hd_flag' }, 3, 3);
  const S = loadSolver(cells);
  const realPerf = global.performance;
  let fakeTime = 2000000;
  global.performance = { now: () => fakeTime };
  try {
    S.tick(); // bấm ô đầu tiên (lần 1)
    const firstCell = cells.find(c => c.events.length > 0);
    assert(firstCell, 'tick 1 bấm 1 ô');
    for (let i = 0; i < 10; i++) {
      fakeTime += 700;
      S.tick();
      const clickedKeys = new Set(cells.filter(c => c.events.length > 0)
        .map(c => c.getAttribute('data-x') + ',' + c.getAttribute('data-y')));
      if (clickedKeys.size > 1) break; // đã bỏ ô lì, bấm ô khác
    }
    const clickedKeys = cells.filter(c => c.events.length > 0)
      .map(c => c.getAttribute('data-x') + ',' + c.getAttribute('data-y'));
    assert(clickedKeys.length > 1, 'sau 5 lần bấm không đổi thì bỏ ô lì, bấm ô khác; các ô đã bấm: [' + clickedKeys.join(' ') + ']');
    assert(firstCell.events.length <= 15, 'ô lì chỉ bị bấm tối đa 5 lần (nhận ' + firstCell.events.length + ' event)');
  } finally {
    global.performance = realPerf;
  }
}

/* ---------- TEST 14: mìn lộ không mang class hd_opened vẫn nhận ra là thua ----------
   Ô dính mìn có thể chỉ mang class hd_type9 (không có hd_opened) — trước
   đây solver đọc nhầm thành ô đóng, không nhận ra đã thua, bấm tiếp lên
   bàn đã thua rồi kẹt. */
console.log('TEST 14: ô mìn lộ (chỉ hd_type9, không hd_opened) -> thua');
{
  const cells = makeBoard({ '1,1': 'hd_type9', '0,0': 'hd_opened hd_type1' }, 3, 3);
  const S = loadSolver(cells);
  const b = S.readBoard();
  assert(b.cells.get('1,1').state === 'mine', 'ô hd_type9 đọc thành mine (nhận ' + b.cells.get('1,1').state + ')');
  assert(S.gameStatus(b) === 'lost', 'gameStatus = lost (nhận ' + S.gameStatus(b) + ')');
}

/* ---------- TEST 15: ràng buộc vô lý thì bỏ qua, không cắm cờ nhầm ----------
   Ô số 3 mà chỉ còn 1 ô đóng kề (do đọc nhầm/cờ sai) là ràng buộc vô lý
   (3 mìn trong 1 ô). Trước đây localProbs tính q=3/1=3 -> p=1 -> cắm cờ
   nhầm ô an toàn. Giờ bỏ qua, không cắm cờ. */
console.log('TEST 15: ràng buộc vô lý (số 3, 1 ô đóng kề) -> không cắm cờ nhầm');
{
  const cells = makeBoard({ '2,2': 'hd_opened hd_type3' }, 5, 5);
  // chỉ (1,1) là ô đóng, còn lại đều mở (không số) -> (2,2) chỉ có 1 ô đóng kề
  cells.forEach(c => {
    const k = c.getAttribute('data-x') + ',' + c.getAttribute('data-y');
    if (k !== '1,1' && k !== '2,2') c.className = 'cell size34 hd_opened';
  });
  const S = loadSolver(cells);
  const b = S.readBoard();
  const s = S.solveStep(b);
  assert(s.flag.length === 0, 'không cắm cờ nhầm từ ràng buộc vô lý (nhận ' + s.flag.length + ' cờ)');
  assert(s.open.length === 0, 'không mở nhầm từ ràng buộc vô lý (nhận ' + s.open.length + ' ô mở)');
}

/* ---------- TEST 16: không đọc được đồng hồ mìn vẫn đoán vùng mới được ----------
   Xóa đồng hồ mìn khỏi DOM -> readMinesLeft = null. Trước đây solver hết
   nước đi rồi dừng. Giờ vẫn đoán vùng mới (xác suất mặc định) thay vì dừng. */
console.log('TEST 16: mất đồng hồ mìn -> vẫn đoán vùng mới, không dừng');
{
  const cells = makeBoard({
    '2,2': 'hd_opened hd_type2',
    '1,1': 'hd_closed', '1,2': 'hd_closed', '1,3': 'hd_closed',
    '4,4': 'hd_closed', '4,3': 'hd_closed', '3,4': 'hd_closed',
  }, 5, 5);
  // các ô còn lại mở (không số) để không tạo thêm ràng buộc
  cells.forEach(c => {
    if (c.className === 'cell size34 hd_closed' && !['1,1', '1,2', '1,3', '4,4', '4,3', '3,4'].includes(c.getAttribute('data-x') + ',' + c.getAttribute('data-y'))) {
      c.className = 'cell size34 hd_opened';
    }
  });
  const S = loadSolver(cells);
  // xóa đồng hồ mìn khỏi DOM giả
  delete global.__idRegistry['top_area_mines_100'];
  delete global.__idRegistry['top_area_mines_10'];
  delete global.__idRegistry['top_area_mines_1'];
  const g = S.guessCell(S.readBoard());
  const frontierKeys = ['1,1', '1,2', '1,3'];
  assert(g, 'vẫn có nước đoán khi mất đồng hồ mìn');
  assert(g && !frontierKeys.includes(g.x + ',' + g.y),
    'đoán ở vùng mới (không phải biên 67%), nhận ' + (g ? g.x + ',' + g.y : 'null'));
}

/* ---------- TEST 17: stop() (chỉ nút TẮT gọi) luôn hiện ĐÃ TẮT ----------
   v2.4 bỏ hết lệnh dừng tự động nên stop() chỉ còn nút TẮT gọi, không còn
   giữ dòng trạng thái cuối nữa — bấm TẮT là ĐÃ TẮT. */
console.log('TEST 17: stop() luôn hiện "ĐÃ TẮT" (chỉ nút TẮT mới dừng được)');
{
  const cells = makeBoard({ '1,1': 'hd_opened hd_type1', '0,0': 'hd_flag' }, 3, 3);
  const S = loadSolver(cells);
  const elStatus = global.document.getElementById('ms-status');
  elStatus.textContent = 'ĐANG MỞ Ô...';
  S.stop();
  assert(elStatus.textContent === 'ĐÃ TẮT', 'bấm TẮT thì hiện "ĐÃ TẮT" (nhận "' + elStatus.textContent + '")');
  elStatus.textContent = 'THẮNG — VÁN MỚI...';
  S.stop();
  assert(elStatus.textContent === 'ĐÃ TẮT', 'kể cả đang thắng cũng về "ĐÃ TẮT" khi bấm TẮT (nhận "' + elStatus.textContent + '")');
}

/* ---------- TEST 19: hết ô đóng (không dính mìn) thì là thắng ----------
   Trước đây chỉ nhận thắng qua mặt cười hoặc closed == minesLeft. Nếu
   mặt cười chưa kịp đổi mà đã hết ô đóng thì solver tưởng còn chơi, phân
   tích không ra nước đi rồi dừng với HẾT NƯỚC ĐI. Giờ nhận là thắng. */
console.log('TEST 19: hết ô đóng -> thắng');
{
  const cells = [];
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) {
    const el = new FakeEl('div');
    el.setAttribute('data-x', x);
    el.setAttribute('data-y', y);
    el.className = 'cell size34 hd_opened hd_type1';
    cells.push(el);
  }
  const S = loadSolver(cells);
  assert(S.gameStatus(S.readBoard()) === 'won', 'gameStatus = won khi hết ô đóng');
}

/* ---------- TEST 20: ô "lì" sau 30s được thử lại ----------
   Ô bị đánh dấu lì chỉ bị loại 30 giây. Hết 30s thì phân tích lại tính
   nó như bình thường (game bận lúc đó thì sau hết bận). */
console.log('TEST 20: ô lì hết 30s thì được thử lại');
{
  const cells = makeBoard({ '1,1': 'hd_opened hd_type1', '0,0': 'hd_flag' }, 3, 3);
  const S = loadSolver(cells);
  const realPerf = global.performance;
  let fakeTime = 3000000;
  global.performance = { now: () => fakeTime };
  try {
    S.tick(); // bấm ô đầu tiên
    const firstCell = cells.find(c => c.events.length > 0);
    assert(firstCell, 'tick 1 bấm 1 ô');
    const fk = firstCell.getAttribute('data-x') + ',' + firstCell.getAttribute('data-y');
    // game không bao giờ mở ô này -> bấm lại tới 5 lần -> đánh dấu lì
    for (let i = 0; i < 6; i++) { fakeTime += 700; S.tick(); }
    const openBefore = S.analyzeBoard(S.readBoard()).open.map(c => c.x + ',' + c.y);
    assert(!openBefore.includes(fk), 'ô lì bị loại khỏi nước mở (mở được: [' + openBefore.join(' ') + '])');
    fakeTime += 31000; // quá 30s
    const openAfter = S.analyzeBoard(S.readBoard()).open.map(c => c.x + ',' + c.y);
    assert(openAfter.includes(fk), 'hết 30s thì ô lì lại được tính (mở được: [' + openAfter.join(' ') + '])');
  } finally {
    global.performance = realPerf;
  }
}

/* ---------- TEST 21: thắng -> tự bấm mặt cười chơi ván mới, không dừng ----------
   v2.4: thắng thì restartGame() bấm mặt cười, đếm ván/thắng, timer vẫn chạy. */
console.log('TEST 21: thắng -> tự bấm mặt cười chơi ván mới, không dừng');
{
  // bàn thắng: mìn (2,2) đã cắm cờ, mọi ô còn lại đã mở
  const cells = makeBoardFromMines(3, 3, ['2,2'], ['0,0', '1,0', '2,0', '0,1', '1,1', '2,1', '0,2', '1,2']);
  const flagCell = cells.find(c => c.getAttribute('data-x') === '2' && c.getAttribute('data-y') === '2');
  flagCell.className = 'cell size34 hd_flag';
  const S = loadSolver(cells);
  const face = global.document.getElementById('top_area_face');
  S.start();
  assert(face.events.some(e => e.indexOf('click:0') === 0), 'thắng thì bấm mặt cười để chơi ván mới (events: [' + face.events.join(' ') + '])');
  assert(S.stats.games === 1, 'đếm 1 ván (nhận ' + S.stats.games + ')');
  assert(S.stats.wins === 1, 'đếm 1 thắng (nhận ' + S.stats.wins + ')');
  assert(global.__msSolverTimer === 1, 'timer vẫn chạy (không dừng) sau khi thắng');
  const elStatus = global.document.getElementById('ms-status');
  assert(elStatus.textContent.indexOf('THẮNG') === 0, 'hiện "THẮNG — VÁN MỚI..." (nhận "' + elStatus.textContent + '")');
}

/* ---------- TEST 22: thua -> tự bấm mặt cười chơi ván mới, không dừng ---------- */
console.log('TEST 22: thua -> tự bấm mặt cười chơi ván mới, không dừng');
{
  // bàn thua: ô (2,2) dính mìn lộ
  const cells = makeBoard({ '2,2': 'hd_opened hd_type9', '1,1': 'hd_opened hd_type1' }, 3, 3);
  const S = loadSolver(cells);
  const face = global.document.getElementById('top_area_face');
  S.start();
  assert(face.events.some(e => e.indexOf('click:0') === 0), 'thua thì bấm mặt cười để chơi ván mới (events: [' + face.events.join(' ') + '])');
  assert(S.stats.games === 1, 'đếm 1 ván (nhận ' + S.stats.games + ')');
  assert(S.stats.losses === 1, 'đếm 1 thua (nhận ' + S.stats.losses + ')');
  assert(global.__msSolverTimer === 1, 'timer vẫn chạy (không dừng) sau khi thua');
  const elStatus = global.document.getElementById('ms-status');
  assert(elStatus.textContent.indexOf('THUA') === 0, 'hiện "THUA — VÁN MỚI..." (nhận "' + elStatus.textContent + '")');
}

/* ---------- TEST 23: mọi ô đóng đều "lì" -> xóa dấu lì, bấm tiếp, không dừng ----------
   Bàn không bao giờ cập nhật (game không mở ô nào): solver bấm lại 5 lần
   rồi đánh dấu lì, lặp cho hết ô. Khi mọi ô đều lì thì tick() phải xóa
   hết dấu lì rồi bấm tiếp — không bao giờ dừng. */
console.log('TEST 23: mọi ô đóng đều lì -> xóa dấu lì, bấm tiếp, không dừng');
{
  const cells = makeBoard({ '1,1': 'hd_opened hd_type1', '0,0': 'hd_flag' }, 3, 3);
  const S = loadSolver(cells);
  const realPerf = global.performance;
  let fakeTime = 3000000;
  global.performance = { now: () => fakeTime };
  try {
    S.start();
    // game không bao giờ mở ô nào -> bấm lại 5 lần rồi đánh dấu lì, lặp cho hết 7 ô
    for (let i = 0; i < 60; i++) { fakeTime += 700; S.tick(); }
    cells.forEach(c => { c.events = []; });
    fakeTime += 700;
    S.tick();
    const clicked = cells.find(c => c.events.length > 0);
    assert(clicked, 'hết ô lì thì xóa dấu lì và bấm 1 ô thay vì dừng');
    assert(global.__msSolverTimer === 1, 'timer vẫn chạy (không dừng) khi hết nước phân tích');
    const elStatus = global.document.getElementById('ms-status');
    assert(elStatus.textContent !== 'ĐÃ TẮT' && elStatus.textContent.indexOf('HẾT') !== 0, 'không hiện ĐÃ TẮT / HẾT NƯỚC ĐI (nhận "' + elStatus.textContent + '")');
  } finally {
    global.performance = realPerf;
  }
}

/* ---------- TEST 24: lỗi liên tục 15 tick vẫn không dừng ----------
   v2.4 bỏ hẳn MAX_CONSEC_ERRORS: lỗi bao nhiêu lần cũng chỉ hiện LỖI
   rồi thử lại, timer không bao giờ bị tắt. */
console.log('TEST 24: lỗi liên tục 15 tick vẫn không dừng');
{
  const cells = makeBoard({ '1,1': 'hd_opened hd_type1' }, 3, 3);
  const S = loadSolver(cells);
  const doc = global.document;
  const origQSA = doc.querySelectorAll.bind(doc);
  doc.querySelectorAll = () => { throw new Error('test boom'); };
  try {
    S.start();
    for (let i = 0; i < 15; i++) S.tick();
    assert(global.__msSolverTimer === 1, 'timer vẫn chạy sau 15 tick lỗi liên tiếp (không dừng)');
    const elStatus = global.document.getElementById('ms-status');
    assert(elStatus.textContent.indexOf('LỖI:') === 0, 'hiện dòng LỖI chứ không dừng (nhận "' + elStatus.textContent + '")');
  } finally {
    doc.querySelectorAll = origQSA;
  }
}

console.log(`\nKẾT QUẢ: ${passed} pass, ${failed} fail`);
process.exit(failed ? 1 : 0);
