'use strict';

const AI = (() => {
  function evaluate(stateClone) {
    const { board, boardSize } = stateClone;
    let score = 0;
    const center = boardSize / 2;

    for (let r = 0; r < boardSize; r++) {
      for (let c = 0; c < boardSize; c++) {
        const cell = board[r][c];
        if (!cell) continue;

        const pieceValue = cell.isKing ? 3 : 1;
        // Position bonus: center control
        const distCenter = Math.abs(r - center) + Math.abs(c - center);
        const posBonus = (boardSize - distCenter) * 0.05;

        if (cell.player === 2) {
          score += pieceValue + posBonus;
          // Advancement bonus for non-kings (moving toward row 0)
          if (!cell.isKing) score += (boardSize - 1 - r) * 0.1;
        } else {
          score -= pieceValue + posBonus;
          // Advancement bonus for non-kings (moving toward last row)
          if (!cell.isKing) score -= r * 0.1;
        }
      }
    }

    // Mobility bonus
    const gs = window.GameState;
    const savedState = gs.deepClone();
    gs.restoreClone(stateClone);
    const p2Moves = gs.getAllValidMoves(2).length;
    const p1Moves = gs.getAllValidMoves(1).length;
    gs.restoreClone(savedState);

    score += (p2Moves - p1Moves) * 0.03;

    return score;
  }

  function minimax(stateClone, depth, alpha, beta, maximizing) {
    const gs = window.GameState;
    const savedState = gs.deepClone();

    gs.restoreClone(stateClone);
    const result = gs.checkGameOver();
    const moves = gs.getPlayerValidMoves(stateClone.currentPlayer);
    gs.restoreClone(savedState);

    if (result === 'player1') return -100;
    if (result === 'player2') return 100;
    if (depth === 0 || moves.length === 0) return evaluate(stateClone);

    if (maximizing) {
      let best = -Infinity;
      for (const move of moves) {
        const next = gs.simulateMove(stateClone, move.fromRow, move.fromCol, move.toRow, move.toCol);
        if (!next) continue;
        const val = minimax(next, depth - 1, alpha, beta, next.currentPlayer === 2);
        best = Math.max(best, val);
        alpha = Math.max(alpha, best);
        if (beta <= alpha) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (const move of moves) {
        const next = gs.simulateMove(stateClone, move.fromRow, move.fromCol, move.toRow, move.toCol);
        if (!next) continue;
        const val = minimax(next, depth - 1, alpha, beta, next.currentPlayer === 2);
        best = Math.min(best, val);
        beta = Math.min(beta, best);
        if (beta <= alpha) break;
      }
      return best;
    }
  }

  function getBestMove(difficulty) {
    const gs = window.GameState;
    const moves = gs.getPlayerValidMoves(2);
    if (!moves || moves.length === 0) return null;

    if (difficulty === 'easy') {
      return moves[Math.floor(Math.random() * moves.length)];
    }

    const depth = difficulty === 'hard' ? 5 : 3;
    const stateClone = gs.deepClone();

    let bestScore = -Infinity;
    let bestMove = null;

    // Shuffle for variety at equal scores
    const shuffled = [...moves].sort(() => Math.random() - 0.5);

    for (const move of shuffled) {
      const next = gs.simulateMove(stateClone, move.fromRow, move.fromCol, move.toRow, move.toCol);
      if (!next) continue;
      const score = minimax(next, depth - 1, -Infinity, Infinity, next.currentPlayer === 2);
      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
    }

    return bestMove || moves[0];
  }

  return { getBestMove, evaluate };
})();

window.AI = AI;
