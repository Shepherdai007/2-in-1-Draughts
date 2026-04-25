'use strict';

const GameState = (() => {
  let board = [];
  let currentPlayer = 1;
  let mode = 'draughts'; // 'draughts' | 'checkers'
  let boardSize = 10;
  let gameOver = false;
  let selectedPiece = null;
  let validMoves = [];
  let mustCapture = false;
  let chainPiece = null; // piece that must continue capturing

  function createPiece(row, col, player) {
    return { row, col, player, isKing: false };
  }

  function initGame(gameMode) {
    mode = gameMode;
    boardSize = mode === 'draughts' ? 10 : 8;
    gameOver = false;
    selectedPiece = null;
    validMoves = [];
    mustCapture = false;
    chainPiece = null;
    currentPlayer = 1;
    board = [];

    for (let r = 0; r < boardSize; r++) {
      board.push(new Array(boardSize).fill(null));
    }

    if (mode === 'draughts') {
      // Player 1: rows 0-3, dark squares
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < boardSize; c++) {
          if ((r + c) % 2 === 1) {
            board[r][c] = createPiece(r, c, 1);
          }
        }
      }
      // Player 2: rows 6-9, dark squares
      for (let r = 6; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          if ((r + c) % 2 === 1) {
            board[r][c] = createPiece(r, c, 2);
          }
        }
      }
    } else {
      // Checkers 8x8
      // Player 1: rows 0-2, dark squares
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < boardSize; c++) {
          if ((r + c) % 2 === 1) {
            board[r][c] = createPiece(r, c, 1);
          }
        }
      }
      // Player 2: rows 5-7, dark squares
      for (let r = 5; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          if ((r + c) % 2 === 1) {
            board[r][c] = createPiece(r, c, 2);
          }
        }
      }
    }
  }

  function inBounds(r, c) {
    return r >= 0 && r < boardSize && c >= 0 && c < boardSize;
  }

  // Get valid moves for a piece on a cloned board (for chain capture simulation)
  function getValidMovesOnBoard(piece, boardArr, capturedSet, isChain) {
    const moves = [];
    const captures = [];

    if (piece.isKing && mode === 'draughts') {
      // Flying king
      const dirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
      for (const [dr, dc] of dirs) {
        let r = piece.row + dr;
        let c = piece.col + dc;
        let foundEnemy = null;

        while (inBounds(r, c)) {
          const cell = boardArr[r][c];
          if (cell === null) {
            if (foundEnemy) {
              // Landing square after capture
              const captureKey = foundEnemy.row + ',' + foundEnemy.col;
              if (!capturedSet.has(captureKey)) {
                captures.push({
                  toRow: r,
                  toCol: c,
                  captures: [{ row: foundEnemy.row, col: foundEnemy.col }]
                });
              }
            } else {
              if (!isChain) {
                moves.push({ toRow: r, toCol: c, captures: [] });
              }
            }
          } else if (cell.player !== piece.player) {
            if (foundEnemy) break; // Can't jump over two pieces in same direction
            foundEnemy = cell;
          } else {
            break; // Own piece blocks
          }
          r += dr;
          c += dc;
        }
      }
    } else if (piece.isKing && mode === 'checkers') {
      // Checkers king: 1 square in any direction
      const dirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
      for (const [dr, dc] of dirs) {
        const r = piece.row + dr;
        const c = piece.col + dc;
        if (!inBounds(r, c)) continue;
        const cell = boardArr[r][c];
        if (cell === null && !isChain) {
          moves.push({ toRow: r, toCol: c, captures: [] });
        } else if (cell && cell.player !== piece.player) {
          const lr = r + dr;
          const lc = c + dc;
          if (inBounds(lr, lc) && boardArr[lr][lc] === null) {
            const captureKey = r + ',' + c;
            if (!capturedSet.has(captureKey)) {
              captures.push({
                toRow: lr,
                toCol: lc,
                captures: [{ row: r, col: c }]
              });
            }
          }
        }
      }
    } else {
      // Regular piece
      const forwardDir = piece.player === 1 ? 1 : -1;
      const moveDirs = [[forwardDir, -1], [forwardDir, 1]];
      const captureDirs = mode === 'draughts'
        ? [[-1, -1], [-1, 1], [1, -1], [1, 1]] // international draughts: capture in all directions
        : [[forwardDir, -1], [forwardDir, 1]];   // checkers: capture forward only

      if (!isChain) {
        for (const [dr, dc] of moveDirs) {
          const r = piece.row + dr;
          const c = piece.col + dc;
          if (inBounds(r, c) && boardArr[r][c] === null) {
            moves.push({ toRow: r, toCol: c, captures: [] });
          }
        }
      }

      for (const [dr, dc] of captureDirs) {
        const mr = piece.row + dr;
        const mc = piece.col + dc;
        const lr = piece.row + dr * 2;
        const lc = piece.col + dc * 2;
        if (!inBounds(lr, lc)) continue;
        const mid = boardArr[mr][mc];
        const land = boardArr[lr][lc];
        if (mid && mid.player !== piece.player && land === null) {
          const captureKey = mr + ',' + mc;
          if (!capturedSet.has(captureKey)) {
            captures.push({
              toRow: lr,
              toCol: lc,
              captures: [{ row: mr, col: mc }]
            });
          }
        }
      }
    }

    return { moves, captures };
  }

  // Recursively find all capture chains, returns array of full capture sequences
  function findCaptureChains(piece, boardArr, capturedSet, pathCaptures) {
    const { captures } = getValidMovesOnBoard(piece, boardArr, capturedSet, true);
    if (captures.length === 0) {
      if (pathCaptures.length > 0) {
        return [{ toRow: piece.row, toCol: piece.col, captures: [...pathCaptures] }];
      }
      return [];
    }

    const results = [];
    for (const cap of captures) {
      // Clone board, move piece, remove captured
      const newBoard = boardArr.map(row => row.map(cell => cell ? { ...cell } : null));
      const newCaptured = new Set(capturedSet);

      // Remove captured pieces
      for (const c of cap.captures) {
        newCaptured.add(c.row + ',' + c.col);
        newBoard[c.row][c.col] = null;
      }

      const movedPiece = { ...piece, row: cap.toRow, col: cap.toCol };

      // Per official International Draughts rules, a piece is NOT promoted mid-chain
      // even if it passes through the back row. Promotion only happens at the end of
      // the full turn. Kings retain their status throughout; regular pieces stay regular.
      newBoard[piece.row][piece.col] = null;
      newBoard[cap.toRow][cap.toCol] = movedPiece;

      const newPath = [...pathCaptures, ...cap.captures];
      const chains = findCaptureChains(movedPiece, newBoard, newCaptured, newPath);
      if (chains.length > 0) {
        results.push(...chains);
      } else {
        results.push({ toRow: cap.toRow, toCol: cap.toCol, captures: newPath });
      }
    }
    return results;
  }

  function getValidMoves(piece) {
    const { moves } = getValidMovesOnBoard(piece, board, new Set(), false);
    const captureChains = findCaptureChains(piece, board, new Set(), []);
    return { moves, captures: captureChains };
  }

  function getAllValidMoves(player) {
    const all = [];
    for (let r = 0; r < boardSize; r++) {
      for (let c = 0; c < boardSize; c++) {
        const cell = board[r][c];
        if (cell && cell.player === player) {
          const { moves, captures } = getValidMoves(cell);
          for (const m of captures) {
            all.push({ fromRow: r, fromCol: c, ...m });
          }
          for (const m of moves) {
            all.push({ fromRow: r, fromCol: c, ...m });
          }
        }
      }
    }
    return all;
  }

  function getMandatoryCaptures(player) {
    const all = getAllValidMoves(player);
    return all.filter(m => m.captures && m.captures.length > 0);
  }

  function getMaxCaptureMoves(player) {
    const captures = getMandatoryCaptures(player);
    if (captures.length === 0) return [];
    const maxLen = Math.max(...captures.map(m => m.captures.length));
    return captures.filter(m => m.captures.length === maxLen);
  }

  function getPlayerValidMoves(player) {
    if (mode === 'draughts') {
      const max = getMaxCaptureMoves(player);
      if (max.length > 0) return max;
    } else {
      const mandatory = getMandatoryCaptures(player);
      if (mandatory.length > 0) return mandatory;
    }
    return getAllValidMoves(player);
  }

  function selectPiece(row, col) {
    if (row < 0 || col < 0 || row >= boardSize || col >= boardSize) {
      selectedPiece = null;
      validMoves = [];
      return false;
    }
    const piece = board[row][col];
    if (!piece || piece.player !== currentPlayer) {
      selectedPiece = null;
      validMoves = [];
      return false;
    }

    const playerMoves = getPlayerValidMoves(currentPlayer);
    const pieceMoves = playerMoves.filter(m => m.fromRow === row && m.fromCol === col);

    if (pieceMoves.length === 0) {
      selectedPiece = null;
      validMoves = [];
      return false;
    }

    selectedPiece = { row, col };
    validMoves = pieceMoves;
    return true;
  }

  function makeMove(fromRow, fromCol, toRow, toCol) {
    const piece = board[fromRow][fromCol];
    if (!piece) return false;

    const rawMoves = chainPiece
      ? (() => {
          const { captures } = getValidMoves(piece);
          return captures.map(m => ({ fromRow, fromCol, ...m }));
        })()
      : getPlayerValidMoves(currentPlayer);

    const move = rawMoves.find(
      m => m.fromRow === fromRow && m.fromCol === fromCol &&
           m.toRow === toRow && m.toCol === toCol
    );

    if (!move) return false;

    // Remove captured pieces
    if (move.captures) {
      for (const cap of move.captures) {
        board[cap.row][cap.col] = null;
      }
    }

    // Move piece
    board[fromRow][fromCol] = null;
    piece.row = toRow;
    piece.col = toCol;
    board[toRow][toCol] = piece;

    // Promotion
    const promotionRow = piece.player === 1 ? boardSize - 1 : 0;
    if (toRow === promotionRow) {
      piece.isKing = true;
    }

    selectedPiece = null;
    validMoves = [];
    chainPiece = null;
    gameOver = checkGameOver() !== null;

    if (!gameOver) {
      currentPlayer = currentPlayer === 1 ? 2 : 1;
      mustCapture = getMandatoryCaptures(currentPlayer).length > 0;
    }

    return true;
  }

  function checkGameOver() {
    const p1Moves = getPlayerValidMoves(1);
    const p2Moves = getPlayerValidMoves(2);
    let p1Count = 0, p2Count = 0;
    for (let r = 0; r < boardSize; r++) {
      for (let c = 0; c < boardSize; c++) {
        if (board[r][c]) {
          if (board[r][c].player === 1) p1Count++;
          else p2Count++;
        }
      }
    }

    if (p1Count === 0 || p1Moves.length === 0) return 'player2';
    if (p2Count === 0 || p2Moves.length === 0) return 'player1';
    return null;
  }

  function getBoard() { return board; }
  function getCurrentPlayer() { return currentPlayer; }
  function getMode() { return mode; }
  function getBoardSize() { return boardSize; }
  function isGameOver() { return checkGameOver() !== null; }
  function getSelectedPiece() { return selectedPiece; }
  function getValidMovesState() { return validMoves; }

  function deepClone() {
    const clone = {
      board: board.map(row => row.map(cell => cell ? { ...cell } : null)),
      currentPlayer,
      mode,
      boardSize,
      gameOver,
      selectedPiece: selectedPiece ? { ...selectedPiece } : null,
      validMoves: validMoves.map(m => ({ ...m, captures: m.captures ? [...m.captures] : [] })),
      mustCapture,
      chainPiece: chainPiece ? { ...chainPiece } : null
    };
    return clone;
  }

  function restoreClone(clone) {
    board = clone.board.map(row => row.map(cell => cell ? { ...cell } : null));
    currentPlayer = clone.currentPlayer;
    mode = clone.mode;
    boardSize = clone.boardSize;
    gameOver = clone.gameOver;
    selectedPiece = clone.selectedPiece ? { ...clone.selectedPiece } : null;
    validMoves = clone.validMoves.map(m => ({ ...m, captures: m.captures ? [...m.captures] : [] }));
    mustCapture = clone.mustCapture;
    chainPiece = clone.chainPiece ? { ...clone.chainPiece } : null;
  }

  // Simulate move on a cloned state for AI
  function simulateMove(stateClone, fromRow, fromCol, toRow, toCol) {
    const savedBoard = board;
    const savedPlayer = currentPlayer;
    const savedMode = mode;
    const savedBoardSize = boardSize;
    const savedGameOver = gameOver;
    const savedSelected = selectedPiece;
    const savedValid = validMoves;
    const savedMust = mustCapture;
    const savedChain = chainPiece;

    restoreClone(stateClone);
    const result = makeMove(fromRow, fromCol, toRow, toCol);
    const newState = deepClone();

    board = savedBoard;
    currentPlayer = savedPlayer;
    mode = savedMode;
    boardSize = savedBoardSize;
    gameOver = savedGameOver;
    selectedPiece = savedSelected;
    validMoves = savedValid;
    mustCapture = savedMust;
    chainPiece = savedChain;

    return result ? newState : null;
  }

  return {
    initGame,
    getBoard,
    getCurrentPlayer,
    getMode,
    getBoardSize,
    isGameOver,
    getSelectedPiece,
    getValidMovesState,
    getValidMoves,
    getAllValidMoves,
    getMandatoryCaptures,
    getMaxCaptureMoves,
    getPlayerValidMoves,
    selectPiece,
    makeMove,
    checkGameOver,
    deepClone,
    restoreClone,
    simulateMove,
    get currentPlayer() { return currentPlayer; },
    get gameOver() { return checkGameOver() !== null; },
    get board() { return board; },
    get boardSize() { return boardSize; },
    get mode() { return mode; },
    get selectedPiece() { return selectedPiece; },
    get validMoves() { return validMoves; },
    get mustCapture() { return mustCapture; }
  };
})();

window.GameState = GameState;
