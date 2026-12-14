/**
 * 五子棋 DOM / 视图层：渲染、输入、流程编排；纯逻辑见 core.js
 * 流程：Title → 对局 → 结算（胜 / 负 / 平）→ 再来一局
 */
import { LINES, PLAYER, AI, createBoard, checkWin, classifyMove, isForbiddenMove, aiMoveSearch } from './core.js';
import { blip } from './sound.js';

// ---------- 渲染常量 ----------
var CELL = 44;
var PAD = 44;
var SIZE = (LINES - 1) * CELL + PAD * 2;

var STAR = [[3, 3], [3, 11], [11, 3], [11, 11], [7, 7]];

// ---------- DOM ----------
var canvas = document.getElementById('board');
var ctx = canvas.getContext('2d');
canvas.width = SIZE;
canvas.height = SIZE;

var statusEl = document.getElementById('status');
var titleEl = document.getElementById('title');
var endEl = document.getElementById('end');
var endTitleEl = document.getElementById('end-title');
var endDescEl = document.getElementById('end-desc');

// ---------- 状态 ----------
var board = createBoard();
var phase = 'title';           // title | play | over
var aiThinking = false;
var token = 0;                 // 代次令牌：重开后丢弃在途 AI 结果
var last = null;
var winLine = null;
var moveCount = 0;
var history = [];              // 棋谱：{ x, y, side } 按落子顺序

// ---------- 几何 ----------
function px(x) { return PAD + x * CELL; }
function py(y) { return PAD + y * CELL; }

function resetBoard() {
  board = createBoard();
  last = null;
  winLine = null;
  moveCount = 0;
  history = [];
  aiThinking = false;
}

// 按棋谱重放重建局面（悔棋后调用）
function rebuild() {
  board = createBoard();
  history.forEach(function (m) { board[m.y][m.x] = m.side; });
  last = history.length ? [history[history.length - 1].x, history[history.length - 1].y] : null;
  winLine = null;
  moveCount = history.length;
  drawBoard();
}

// ---------- 渲染 ----------
function drawBoard() {
  ctx.clearRect(0, 0, SIZE, SIZE);

  ctx.fillStyle = '#dec7a5';
  ctx.fillRect(0, 0, SIZE, SIZE);

  ctx.strokeStyle = '#6b5331';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (var i = 0; i < LINES; i++) {
    ctx.moveTo(px(0), py(i));
    ctx.lineTo(px(LINES - 1), py(i));
    ctx.moveTo(px(i), py(0));
    ctx.lineTo(px(i), py(LINES - 1));
  }
  ctx.stroke();

  ctx.fillStyle = '#6b5331';
  STAR.forEach(function (p) {
    ctx.beginPath();
    ctx.arc(px(p[0]), py(p[1]), 4, 0, Math.PI * 2);
    ctx.fill();
  });

  for (var y = 0; y < LINES; y++) {
    for (var x = 0; x < LINES; x++) {
      if (board[y][x]) drawStone(x, y, board[y][x]);
    }
  }

  if (winLine) {
    ctx.strokeStyle = 'rgba(232, 182, 76, 0.9)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(px(winLine[0][0]), py(winLine[0][1]));
    ctx.lineTo(px(winLine[winLine.length - 1][0]), py(winLine[winLine.length - 1][1]));
    ctx.stroke();
  }

  if (last && !winLine) {
    ctx.strokeStyle = '#1976f3';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(px(last[0]), py(last[1]), CELL * 0.32, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawStone(x, y, side) {
  var isBlack = side === PLAYER;
  var grd = ctx.createRadialGradient(px(x) - 4, py(y) - 4, 2, px(x), py(y), CELL * 0.42);
  grd.addColorStop(0, isBlack ? '#777' : '#eee');
  grd.addColorStop(1, isBlack ? '#111' : '#fff');
  ctx.fillStyle = grd;
  ctx.beginPath();
  ctx.arc(px(x), py(y), CELL * 0.38, 0, Math.PI * 2);
  ctx.fill();
}

// ---------- 走子 ----------
function place(x, y, side) {
  board[y][x] = side;
  last = [x, y];
  moveCount++;
  history.push({ x: x, y: y, side: side });
  blip('move');
  drawBoard();
}

function afterMove(side) {
  var line = checkWin(board, last[0], last[1], side);
  if (line) {
    winLine = line;
    drawBoard();
    blip(side === PLAYER ? 'win' : 'lose');
    return side === PLAYER ? endGame('win') : endGame('lose');
  }
  // 黑方长连（≥6）判负；普通禁手在落子前已拦截
  var shape = classifyMove(board, last[0], last[1], side);
  if (side === PLAYER && shape.overline) { blip('lose'); return endGame('lose', 'overline'); }
  if (moveCount >= LINES * LINES) return endGame('draw');
  return null;
}

function playerMove(x, y) {
  if (phase !== 'play' || aiThinking) return;
  if (x < 0 || x >= LINES || y < 0 || y >= LINES || board[y][x] !== 0) return;
  if (isForbiddenMove(board, x, y, PLAYER)) { blip('forbidden'); setStatus('forbidden'); return; }

  place(x, y, PLAYER);
  if (afterMove(PLAYER)) return;

  aiThinking = true;
  setStatus('thinking');
  var myToken = token;

  setTimeout(function () {
    if (myToken !== token || phase !== 'play') return;
    var mv = aiMoveSearch(board, 2);
    aiThinking = false;
    if (!mv) return endGame('draw');
    place(mv[0], mv[1], AI);
    afterMove(AI);
    if (phase === 'play') setStatus('play');
  }, 120);
}

// ---------- 流程 ----------
function setStatus(kind) {
  statusEl.className = 'status';
  if (kind === 'thinking') {
    statusEl.classList.add('thinking');
    statusEl.textContent = 'AI 思考中…';
  } else if (kind === 'play') {
    statusEl.textContent = '轮到你（黑）';
  } else if (kind === 'forbidden') {
    statusEl.classList.add('thinking');
    statusEl.textContent = '禁手：黑方不能在此落子（三三 / 四四 / 长连）';
  } else if (kind === 'over') {
    statusEl.classList.add('over');
  } else {
    statusEl.textContent = '五子棋';
  }
}

function startGame() {
  token++;
  resetBoard();
  phase = 'play';
  titleEl.classList.add('hidden');
  endEl.classList.add('hidden');
  setStatus('play');
  drawBoard();
}

function endGame(result, note) {
  phase = 'over';
  aiThinking = false;
  setStatus('over');
  var titles = { win: '你赢了！', lose: 'AI 获胜', draw: '平局' };
  var descs = {
    win: '五子连珠，漂亮的一局。',
    lose: note === 'resign' ? '你认输了，下一局再扳回来。'
      : note === 'overline' ? '黑方长连六子及以上，按禁手判负。'
      : '棋差一着，再来一局扳回来。',
    draw: '棋盘下满，不分胜负。'
  };
  endTitleEl.textContent = titles[result];
  endDescEl.textContent = descs[result];
  statusEl.textContent = titles[result];
  endEl.classList.remove('hidden');
}

// 悔棋：撤回一整回合（AI 应招 + 玩家落子）
function undo() {
  if (phase !== 'play' || aiThinking || history.length === 0) return;
  if (history[history.length - 1].side === AI) history.pop();
  if (history.length && history[history.length - 1].side === PLAYER) history.pop();
  rebuild();
  setStatus('play');
}

// 玩家认输
function resign() {
  if (phase !== 'play' || aiThinking) return;
  blip('lose');
  endGame('lose', 'resign');
}

// 导出棋谱为 txt（列 A–O 跳过 I，行 1–15 自上而下）
function exportRecord() {
  if (history.length === 0) return;
  var cols = 'ABCDEFGHJKLMNOP';
  var lines = history.map(function (m, i) {
    var col = cols[m.x];
    var row = LINES - m.y;
    var label = m.side === PLAYER ? '黑' : '白';
    var prefix = m.side === PLAYER ? (Math.floor(i / 2) + 1) + '. 黑' : '   白';
    return prefix + ' ' + col + row;
  });
  var text = '五子棋棋谱\n共 ' + history.length + ' 手\n\n' + lines.join('\n');
  var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'gomoku-record.txt';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(a.href);
}

function backToTitle() {
  token++;
  resetBoard();
  phase = 'title';
  endEl.classList.add('hidden');
  titleEl.classList.remove('hidden');
  setStatus('');
  drawBoard();
}

// ---------- 输入 ----------
function eventCell(e) {
  var rect = canvas.getBoundingClientRect();
  var cx = (e.clientX - rect.left) / rect.width * SIZE;
  var cy = (e.clientY - rect.top) / rect.height * SIZE;
  var x = Math.round((cx - PAD) / CELL);
  var y = Math.round((cy - PAD) / CELL);
  return (x >= 0 && x < LINES && y >= 0 && y < LINES) ? [x, y] : null;
}

canvas.addEventListener('pointerdown', function (e) {
  e.preventDefault();
  var cell = eventCell(e);
  if (cell) playerMove(cell[0], cell[1]);
});

document.getElementById('start').addEventListener('click', startGame);
document.getElementById('again').addEventListener('click', startGame);
document.getElementById('restart').addEventListener('click', startGame);
document.getElementById('back-title').addEventListener('click', backToTitle);
document.getElementById('undo').addEventListener('click', undo);
document.getElementById('resign').addEventListener('click', resign);
document.getElementById('export').addEventListener('click', exportRecord);

resetBoard();
drawBoard();
