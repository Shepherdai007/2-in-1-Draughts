'use strict';

(function () {
  const SCORES_KEY = 'kingsmarkers_scores';
  let currentDifficulty = 'medium';
  let currentMode = 'draughts';
  let aiThinking = false;

  // --- Scores ---
  function loadScores() {
    try {
      return JSON.parse(localStorage.getItem(SCORES_KEY)) || { draughts: { wins: 0, losses: 0, draws: 0 }, checkers: { wins: 0, losses: 0, draws: 0 } };
    } catch (e) {
      return { draughts: { wins: 0, losses: 0, draws: 0 }, checkers: { wins: 0, losses: 0, draws: 0 } };
    }
  }

  function saveScores(scores) {
    localStorage.setItem(SCORES_KEY, JSON.stringify(scores));
  }

  function updateScore(mode, result) {
    const scores = loadScores();
    if (result === 'player1') scores[mode].wins++;
    else if (result === 'player2') scores[mode].losses++;
    else scores[mode].draws++;
    saveScores(scores);
  }

  function renderScoreboard() {
    const scores = loadScores();
    document.getElementById('score-draughts-wins').textContent = scores.draughts.wins;
    document.getElementById('score-draughts-losses').textContent = scores.draughts.losses;
    document.getElementById('score-draughts-draws').textContent = scores.draughts.draws;
    document.getElementById('score-checkers-wins').textContent = scores.checkers.wins;
    document.getElementById('score-checkers-losses').textContent = scores.checkers.losses;
    document.getElementById('score-checkers-draws').textContent = scores.checkers.draws;
  }

  // --- Screen management ---
  function showScreen(id) {
    ['intro-screen', 'menu-screen', 'game-screen'].forEach(s => {
      document.getElementById(s).classList.add('hidden');
    });
    document.getElementById(id).classList.remove('hidden');
  }

  function showOverlay(visible) {
    const overlay = document.getElementById('gameover-overlay');
    if (visible) {
      overlay.classList.remove('hidden');
      overlay.classList.add('visible');
    } else {
      overlay.classList.add('hidden');
      overlay.classList.remove('visible');
    }
  }

  // --- HUD ---
  function updateHUD() {
    const gs = GameState;
    const board = gs.board;
    const bs = gs.boardSize;
    let p1Count = 0, p2Count = 0, p1Kings = 0, p2Kings = 0;

    for (let r = 0; r < bs; r++) {
      for (let c = 0; c < bs; c++) {
        const cell = board[r][c];
        if (!cell) continue;
        if (cell.player === 1) { p1Count++; if (cell.isKing) p1Kings++; }
        else { p2Count++; if (cell.isKing) p2Kings++; }
      }
    }

    document.getElementById('p1-count').textContent = p1Count;
    document.getElementById('p2-count').textContent = p2Count;
    document.getElementById('p1-kings').textContent = p1Kings;
    document.getElementById('p2-kings').textContent = p2Kings;

    const turnEl = document.getElementById('turn-indicator');
    if (aiThinking) {
      turnEl.textContent = 'AI Thinking…';
      turnEl.className = 'turn-indicator ai-turn';
    } else if (gs.currentPlayer === 1) {
      turnEl.textContent = 'Your Turn';
      turnEl.className = 'turn-indicator player-turn';
    } else {
      turnEl.textContent = 'AI Turn';
      turnEl.className = 'turn-indicator ai-turn';
    }

    const modeEl = document.getElementById('mode-display');
    if (modeEl) modeEl.textContent = gs.mode === 'draughts' ? 'International Draughts (10×10)' : 'American Checkers (8×8)';

    const diffEl = document.getElementById('diff-display');
    if (diffEl) diffEl.textContent = currentDifficulty.charAt(0).toUpperCase() + currentDifficulty.slice(1);
  }

  // --- Game flow ---
  function startGame(mode) {
    currentMode = mode;
    GameState.initGame(mode);
    showScreen('game-screen');
    showOverlay(false);
    aiThinking = false;

    const canvas = document.getElementById('game-canvas');
    Renderer.init(canvas);
    Renderer.createBoard(GameState.boardSize);
    Renderer.updatePieces(GameState.board, GameState.boardSize);

    Renderer.onSquareClick(handleSquareClick);
    window.addEventListener('resize', () => Renderer.resizeRenderer());
    Renderer.resizeRenderer();

    updateHUD();
    AudioManager.playIntro();
  }

  function selectPiece(row, col) {
    const gs = GameState;
    Renderer.clearHighlights();

    // Check mandatory capture constraints
    const playerMoves = gs.getPlayerValidMoves(gs.currentPlayer);
    const pieceMoves = playerMoves.filter(m => m.fromRow === row && m.fromCol === col);

    if (pieceMoves.length === 0) return false;

    gs.selectPiece(row, col);
    Renderer.highlightSquare(row, col, 'selected');

    for (const move of gs.validMoves) {
      const hasCapture = move.captures && move.captures.length > 0;
      Renderer.highlightSquare(move.toRow, move.toCol, hasCapture ? 'capture' : 'validMove');
    }

    AudioManager.playSelect();
    return true;
  }

  function executeMove(move) {
    const gs = GameState;
    const fromRow = move.fromRow;
    const fromCol = move.fromCol;

    Renderer.clearHighlights();

    const hasCaptures = move.captures && move.captures.length > 0;
    const capturedPositions = move.captures ? [...move.captures] : [];

    // Capture wasKing before move executes
    const movingPiece = gs.board[fromRow] && gs.board[fromRow][fromCol];
    const wasKing = movingPiece ? movingPiece.isKing : false;

    Renderer.animatePieceMove(fromRow, fromCol, move.toRow, move.toCol, () => {
      capturedPositions.forEach(cap => {
        Renderer.animateCapture(cap.row, cap.col, null);
      });

      GameState.makeMove(fromRow, fromCol, move.toRow, move.toCol);

      const newPiece = gs.board[move.toRow] && gs.board[move.toRow][move.toCol];
      if (newPiece && newPiece.isKing && !wasKing) {
        Renderer.updatePieceKingStatus(move.toRow, move.toCol, true);
        AudioManager.playKing();
      }

      if (hasCaptures) AudioManager.playCapture();
      else AudioManager.playMove();

      updateHUD();

      const result = gs.checkGameOver();
      if (result) {
        handleGameOver(result);
        return;
      }

      if (gs.currentPlayer === 2) {
        aiThinking = true;
        updateHUD();
        setTimeout(doAIMove, 600);
      }
    });
  }

  function handleSquareClick(row, col) {
    const gs = GameState;
    if (aiThinking || gs.currentPlayer !== 1 || gs.checkGameOver()) return;

    const clickedCell = gs.board[row] && gs.board[row][col];

    if (gs.selectedPiece) {
      // Check if clicked on a valid move destination
      const validMove = gs.validMoves.find(m => m.toRow === row && m.toCol === col);
      if (validMove) {
        executeMove(validMove);
        return;
      }

      // Clicked another own piece - switch selection
      if (clickedCell && clickedCell.player === 1) {
        selectPiece(row, col);
        return;
      }

      // Deselect
      Renderer.clearHighlights();
      GameState.selectPiece(-1, -1); // will clear selectedPiece and validMoves
      return;
    }

    if (clickedCell && clickedCell.player === 1) {
      selectPiece(row, col);
    }
  }

  function doAIMove() {
    const gs = GameState;
    if (gs.checkGameOver()) {
      aiThinking = false;
      return;
    }

    const move = AI.getBestMove(currentDifficulty);
    aiThinking = false;

    if (!move) {
      handleGameOver(gs.checkGameOver() || 'player1');
      return;
    }

    // Simulate selectPiece for AI
    gs.selectPiece(move.fromRow, move.fromCol);

    const fromRow = move.fromRow;
    const fromCol = move.fromCol;
    const hasCaptures = move.captures && move.captures.length > 0;
    const capturedPositions = move.captures ? [...move.captures] : [];

    const movingPiece = gs.board[fromRow] && gs.board[fromRow][fromCol];
    const wasKing = movingPiece ? movingPiece.isKing : false;

    Renderer.animatePieceMove(fromRow, fromCol, move.toRow, move.toCol, () => {
      capturedPositions.forEach(cap => {
        Renderer.animateCapture(cap.row, cap.col, null);
      });

      GameState.makeMove(fromRow, fromCol, move.toRow, move.toCol);

      const newPiece = gs.board[move.toRow] && gs.board[move.toRow][move.toCol];
      if (newPiece && newPiece.isKing && !wasKing) {
        Renderer.updatePieceKingStatus(move.toRow, move.toCol, true);
        AudioManager.playKing();
      }

      if (hasCaptures) AudioManager.playCapture();
      else AudioManager.playMove();

      updateHUD();

      const result = gs.checkGameOver();
      if (result) {
        handleGameOver(result);
      }
    });
  }

  function handleGameOver(result) {
    const overlay = document.getElementById('gameover-overlay');
    const titleEl = document.getElementById('gameover-title');
    const msgEl = document.getElementById('gameover-message');

    if (result === 'player1') {
      titleEl.textContent = '🎉 You Win!';
      msgEl.textContent = 'Congratulations! You defeated the AI.';
      AudioManager.playWin();
    } else if (result === 'player2') {
      titleEl.textContent = '💀 You Lose';
      msgEl.textContent = 'The AI wins this round. Try again!';
      AudioManager.playLose();
    } else {
      titleEl.textContent = '🤝 Draw';
      msgEl.textContent = 'A well-played game ends in a draw.';
    }

    updateScore(currentMode, result);
    showOverlay(true);
  }

  // --- Difficulty buttons ---
  function setDifficulty(d) {
    currentDifficulty = d;
    document.querySelectorAll('.btn-diff').forEach(b => {
      b.classList.toggle('active', b.dataset.diff === d);
    });
  }

  // --- Init ---
  function initApp() {
    AudioManager.init();

    // Intro → Menu after 3s
    setTimeout(() => {
      document.getElementById('intro-screen').classList.add('fade-out');
      setTimeout(() => {
        showScreen('menu-screen');
        renderScoreboard();
        AudioManager.playIntro();
      }, 600);
    }, 2800);

    // Difficulty buttons
    document.querySelectorAll('.btn-diff').forEach(btn => {
      btn.addEventListener('click', () => setDifficulty(btn.dataset.diff));
    });
    setDifficulty('medium');

    // Menu buttons
    document.getElementById('btn-play-draughts').addEventListener('click', () => startGame('draughts'));
    document.getElementById('btn-play-checkers').addEventListener('click', () => startGame('checkers'));

    // In-game buttons
    document.getElementById('btn-new-game').addEventListener('click', () => {
      GameState.initGame(currentMode);
      Renderer.createBoard(GameState.boardSize);
      Renderer.updatePieces(GameState.board, GameState.boardSize);
      showOverlay(false);
      aiThinking = false;
      updateHUD();
    });

    document.getElementById('btn-change-mode').addEventListener('click', () => {
      showScreen('menu-screen');
      renderScoreboard();
      showOverlay(false);
    });

    document.getElementById('btn-sound').addEventListener('click', function () {
      const on = AudioManager.toggle();
      this.textContent = on ? '🔊 Sound' : '🔇 Muted';
      this.classList.toggle('muted', !on);
    });

    // Game over overlay buttons
    document.getElementById('btn-play-again').addEventListener('click', () => {
      GameState.initGame(currentMode);
      Renderer.createBoard(GameState.boardSize);
      Renderer.updatePieces(GameState.board, GameState.boardSize);
      showOverlay(false);
      aiThinking = false;
      updateHUD();
    });

    document.getElementById('btn-go-menu').addEventListener('click', () => {
      showScreen('menu-screen');
      renderScoreboard();
      showOverlay(false);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initApp);
  } else {
    initApp();
  }
})();
