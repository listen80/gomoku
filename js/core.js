/**
 * 五子棋纯逻辑层（无 DOM、无浏览器依赖，可在 Node 直接单测）
 * 坐标：x ∈ [0,14] 列，y ∈ [0,14] 行；board[y][x]：0 空 / PLAYER=1 黑 / AI=-1 白
 */

export const LINES = 15;
export const PLAYER = 1;
export const AI = -1;

export const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];

export function createBoard() {
  var board = [];
  for (var y = 0; y < LINES; y++) board.push(new Array(LINES).fill(0));
  return board;
}

export function inBoard(x, y) {
  return x >= 0 && x < LINES && y >= 0 && y < LINES;
}

// 以 (x,y) 刚落下的棋子为中心检查五连，返回连线坐标数组或 null
export function checkWin(board, x, y, side) {
  for (var d = 0; d < DIRS.length; d++) {
    var dx = DIRS[d][0], dy = DIRS[d][1];
    var line = [[x, y]];

    var nx = x + dx, ny = y + dy;
    while (inBoard(nx, ny) && board[ny][nx] === side) {
      line.push([nx, ny]);
      nx += dx; ny += dy;
    }
    nx = x - dx; ny = y - dy;
    while (inBoard(nx, ny) && board[ny][nx] === side) {
      line.unshift([nx, ny]);
      nx -= dx; ny -= dy;
    }

    if (line.length >= 5) return line;
  }
  return null;
}

// ---------- 黑方禁手判定（连珠规则：长连 / 双四 / 双活三；五连胜不算禁手） ----------

// 沿方向取中心 ±3 格的状态：1 己子 / 0 空 / -1 阻挡（对方子或出界）
function windowStates(board, x, y, side, dx, dy) {
  var R = 3, st = [];
  for (var i = -R; i <= R; i++) {
    var nx = x + dx * i, ny = y + dy * i;
    if (!inBoard(nx, ny)) st.push(-1);
    else if (board[ny][nx] === side) st.push(1);
    else if (board[ny][nx] === 0) st.push(0);
    else st.push(-1);
  }
  return st;
}

// 沿方向分析以 (x,y) 为中心（该格已落己子）的棋型：
// count 连续己子数、open 开放端数、jump 是否跳活三（XX_X / X_XX，内部一格间隙且两端开放）
function analyzeLine(board, x, y, side, dx, dy) {
  var count = 1, open = 0;
  var nx = x + dx, ny = y + dy;
  while (inBoard(nx, ny) && board[ny][nx] === side) { count++; nx += dx; ny += dy; }
  if (inBoard(nx, ny) && board[ny][nx] === 0) open++;
  nx = x - dx; ny = y - dy;
  while (inBoard(nx, ny) && board[ny][nx] === side) { count++; nx -= dx; ny -= dy; }
  if (inBoard(nx, ny) && board[ny][nx] === 0) open++;

  var st = windowStates(board, x, y, side, dx, dy);
  var jump = false;
  for (var s = 0; s <= 2; s++) {
    var win = st.slice(s, s + 4);
    var ones = win.filter(function (v) { return v === 1; }).length;
    if (ones !== 3) continue;
    var gap = win.indexOf(0);
    if (gap === 0 || gap === 3) continue; // 间隙必须在内部，否则只是边端散子
    var before = s - 1 >= 0 ? st[s - 1] : -1;
    var after = s + 4 < st.length ? st[s + 4] : -1;
    if (before === 0 && after === 0) jump = true;
  }
  return { count: count, open: open, jump: jump };
}

// 落子后各方向棋型汇总：five=五连, overline=长连(≥6), fours=四的条数, openThrees=活三(含跳活三)条数
export function classifyMove(board, x, y, side) {
  var fours = 0, openThrees = 0, overline = false, five = false;
  for (var d = 0; d < DIRS.length; d++) {
    var s = analyzeLine(board, x, y, side, DIRS[d][0], DIRS[d][1]);
    if (s.count >= 6) overline = true;
    else if (s.count === 5) five = true;
    else if (s.count === 4 && s.open >= 1) fours++;
    else if ((s.count === 3 && s.open === 2) || s.jump) openThrees++;
  }
  return { five: five, overline: overline, fours: fours, openThrees: openThrees };
}

// 黑方禁手：长连（≥6）、双四、双活三；白方无禁手。临时落子试判后还原
export function isForbiddenMove(board, x, y, side) {
  if (side !== PLAYER) return false;
  if (!inBoard(x, y) || board[y][x] !== 0) return true;
  board[y][x] = side;
  var shape = classifyMove(board, x, y, side);
  board[y][x] = 0;
  return shape.overline || shape.fours >= 2 || shape.openThrees >= 2;
}

function tableScore(count, open) {
  if (count >= 5) return 1000000;
  if (count === 4) return open === 2 ? 100000 : open === 1 ? 10000 : 1000;
  if (count === 3) return open === 2 ? 8000 : open === 1 ? 800 : 80;
  if (count === 2) return open === 2 ? 500 : open === 1 ? 60 : 10;
  return open === 2 ? 30 : 4;
}

// 统计过中心、候选落子为 side 的最佳连子型（连子数 + 两端开放度，含跳活三）
export function pattern(board, x, y, side) {
  if (board[y][x] !== 0) return 0;
  board[y][x] = side;
  var best = 0;
  for (var d = 0; d < DIRS.length; d++) {
    var s = analyzeLine(board, x, y, side, DIRS[d][0], DIRS[d][1]);
    var sc = tableScore(s.count, s.open);
    if (s.jump) sc = Math.max(sc, 7000);
    best = Math.max(best, sc);
  }
  board[y][x] = 0;
  return best;
}

// 空位得分：进攻分 + 压制对方潜在连子分 + 靠近天元的小加成
export function cellScore(board, x, y) {
  var offense = pattern(board, x, y, AI);
  var defense = pattern(board, x, y, PLAYER);
  var centerBias = 14 - (Math.abs(x - 7) + Math.abs(y - 7));
  return offense + defense * 0.9 + centerBias;
}

// 选最佳空位；棋盘已满返回 null（单层启发式兜底）
export function aiMove(board) {
  var best = null, bestScore = -Infinity;
  for (var y = 0; y < LINES; y++) {
    for (var x = 0; x < LINES; x++) {
      if (board[y][x] !== 0) continue;
      var s = cellScore(board, x, y);
      if (s > bestScore) {
        bestScore = s;
        best = [x, y];
      }
    }
  }
  return best;
}

// ---------- 浅层搜索（Minimax + Alpha-Beta） ----------

export const WIN_SCORE = 1000000000;

// 邻域半径内是否已有棋子（剪枝候选点，避免全盘 225 点展开）
function hasNeighbor(board, x, y, r) {
  for (var dy = -r; dy <= r; dy++) {
    for (var dx = -r; dx <= r; dx++) {
      if (dx === 0 && dy === 0) continue;
      var nx = x + dx, ny = y + dy;
      if (inBoard(nx, ny) && board[ny][nx] !== 0) return true;
    }
  }
  return false;
}

// 候选空位：邻域 2 格内有子，按启发分降序取前 limit 个；空盘返回天元
export function candidateCells(board, limit) {
  var near = [];
  for (var y = 0; y < LINES; y++) {
    for (var x = 0; x < LINES; x++) {
      if (board[y][x] !== 0) continue;
      if (hasNeighbor(board, x, y, 2)) near.push([x, y]);
    }
  }
  if (near.length === 0) return [[7, 7]];
  near.sort(function (a, b) {
    return cellScore(board, b[0], b[1]) - cellScore(board, a[0], a[1]);
  });
  return limit ? near.slice(0, limit) : near;
}

// 叶子估值：AI 棋型分 - 玩家棋型分（玩家侧按 0.9 权重）
function evaluate(board) {
  var cells = candidateCells(board, 12);
  var score = 0;
  for (var i = 0; i < cells.length; i++) {
    var x = cells[i][0], y = cells[i][1];
    score += pattern(board, x, y, AI) - pattern(board, x, y, PLAYER) * 0.9;
  }
  return score;
}

function search(board, depth, alpha, beta, turn) {
  if (depth === 0) return evaluate(board);
  var cells = candidateCells(board, 8);
  if (turn === AI) {
    var best = -Infinity;
    for (var i = 0; i < cells.length; i++) {
      var x = cells[i][0], y = cells[i][1];
      board[y][x] = AI;
      var v = checkWin(board, x, y, AI) ? WIN_SCORE : search(board, depth - 1, alpha, beta, PLAYER);
      board[y][x] = 0;
      if (v > best) best = v;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best === -Infinity ? evaluate(board) : best;
  }
  var bestP = Infinity;
  for (var j = 0; j < cells.length; j++) {
    var px2 = cells[j][0], py2 = cells[j][1];
    // 模拟黑方应手时剔除禁手点，与规则层判定一致
    if (isForbiddenMove(board, px2, py2, PLAYER)) continue;
    board[py2][px2] = PLAYER;
    var vp = checkWin(board, px2, py2, PLAYER) ? -WIN_SCORE : search(board, depth - 1, alpha, beta, AI);
    board[py2][px2] = 0;
    if (vp < bestP) bestP = vp;
    if (bestP < beta) beta = bestP;
    if (beta <= alpha) break;
  }
  return bestP === Infinity ? evaluate(board) : bestP;
}

// AI 根节点搜索：depth=2 表示 AI 走一步 + 预判玩家一手；返回 [x,y]
export function aiMoveSearch(board, depth) {
  depth = depth || 2;
  var cells = candidateCells(board, 8);
  var best = null, bestV = -Infinity;
  var alpha = -Infinity, beta = Infinity;
  for (var i = 0; i < cells.length; i++) {
    var x = cells[i][0], y = cells[i][1];
    board[y][x] = AI;
    var v = checkWin(board, x, y, AI) ? WIN_SCORE : search(board, depth - 1, alpha, beta, PLAYER);
    board[y][x] = 0;
    if (v > bestV) { bestV = v; best = [x, y]; }
    if (v > alpha) alpha = v;
  }
  return best || aiMove(board);
}
