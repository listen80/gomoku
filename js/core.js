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

function tableScore(count, open) {
  if (count >= 5) return 1000000;
  if (count === 4) return open === 2 ? 100000 : open === 1 ? 10000 : 1000;
  if (count === 3) return open === 2 ? 8000 : open === 1 ? 800 : 80;
  if (count === 2) return open === 2 ? 500 : open === 1 ? 60 : 10;
  return open === 2 ? 30 : 4;
}

// 统计过中心、候选落子为 side 的最佳连子型（连子数 + 两端开放度）
export function pattern(board, x, y, side) {
  var best = 0;
  for (var d = 0; d < DIRS.length; d++) {
    var dx = DIRS[d][0], dy = DIRS[d][1];
    var count = 1;
    var open = 0;

    var nx = x + dx, ny = y + dy;
    while (inBoard(nx, ny) && board[ny][nx] === side) { count++; nx += dx; ny += dy; }
    if (inBoard(nx, ny) && board[ny][nx] === 0) open++;

    nx = x - dx; ny = y - dy;
    while (inBoard(nx, ny) && board[ny][nx] === side) { count++; nx -= dx; ny -= dy; }
    if (inBoard(nx, ny) && board[ny][nx] === 0) open++;

    best = Math.max(best, tableScore(count, open));
  }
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
