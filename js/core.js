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

// 选最佳空位；棋盘已满返回 null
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
