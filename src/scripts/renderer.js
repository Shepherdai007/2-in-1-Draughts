'use strict';

const Renderer = (() => {
  let scene, camera, renderer, raycaster, mouse;
  let boardMeshes = [];
  let pieceMeshes = {};
  let highlightMeshes = [];
  let clickCallback = null;
  let animationId = null;
  let currentBoardSize = 8;
  let boardGroup = null;
  let piecesGroup = null;
  let highlightGroup = null;
  let isAnimating = false;

  const SQUARE_SIZE = 1;
  const SQUARE_HEIGHT = 0.1;
  const PIECE_RADIUS = 0.38;
  const PIECE_HEIGHT = 0.22;

  const COLORS = {
    lightSquare: 0xf0d9b5,
    darkSquare: 0x6b4423,
    player1: 0xc0392b,
    player1Emissive: 0x7b0000,
    player2: 0x2c3e50,
    player2Emissive: 0x0a1520,
    selectedEmissive: 0xf39c12,
    validMove: 0x27ae60,
    kingRing: 0xf1c40f,
    boardFrame: 0x4a2c0a,
    ambient: 0xffffff,
    directional: 0xffffff
  };

  function createWoodTexture(light) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    if (light) {
      ctx.fillStyle = '#f0d9b5';
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = 'rgba(180,140,80,0.3)';
    } else {
      ctx.fillStyle = '#6b4423';
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = 'rgba(40,20,5,0.3)';
    }

    ctx.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) {
      const y = i * 18 + Math.random() * 6;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x < 128; x += 8) {
        ctx.lineTo(x, y + (Math.random() - 0.5) * 3);
      }
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    return tex;
  }

  function createPieceTexture(player) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const color = player === 1 ? '#c0392b' : '#2c3e50';
    const highlight = player === 1 ? '#e74c3c' : '#34495e';

    const grad = ctx.createRadialGradient(20, 20, 2, 32, 32, 30);
    grad.addColorStop(0, highlight);
    grad.addColorStop(1, color);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(32, 32, 30, 0, Math.PI * 2);
    ctx.fill();

    return new THREE.CanvasTexture(canvas);
  }

  function squarePosition(row, col, bs) {
    const offset = bs / 2 - 0.5;
    return {
      x: col - offset,
      y: 0,
      z: row - offset
    };
  }

  function init(canvas) {
    // Scene
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1a2e);
    scene.fog = new THREE.Fog(0x1a1a2e, 20, 40);

    // Camera
    camera = new THREE.PerspectiveCamera(45, canvas.clientWidth / canvas.clientHeight, 0.1, 100);
    camera.position.set(0, 10, 8);
    camera.lookAt(0, 0, 0);

    // Renderer
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setSize(canvas.clientWidth, canvas.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    // Lights
    const ambient = new THREE.AmbientLight(COLORS.ambient, 0.5);
    scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(COLORS.directional, 0.9);
    dirLight.position.set(5, 12, 8);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 50;
    scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight(0x8888ff, 0.2);
    fillLight.position.set(-5, 5, -5);
    scene.add(fillLight);

    // Groups
    boardGroup = new THREE.Group();
    piecesGroup = new THREE.Group();
    highlightGroup = new THREE.Group();
    scene.add(boardGroup);
    scene.add(piecesGroup);
    scene.add(highlightGroup);

    // Raycaster
    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();

    // Events
    canvas.addEventListener('click', onCanvasClick);
    canvas.addEventListener('touchstart', onCanvasTouch, { passive: true });

    render();
  }

  function getCanvasCoords(canvas, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 2 - 1,
      y: -((clientY - rect.top) / rect.height) * 2 + 1
    };
  }

  function onCanvasClick(e) {
    if (!clickCallback || isAnimating) return;
    const coords = getCanvasCoords(renderer.domElement, e.clientX, e.clientY);
    handleRaycast(coords.x, coords.y);
  }

  function onCanvasTouch(e) {
    if (!clickCallback || isAnimating) return;
    const touch = e.touches[0];
    const coords = getCanvasCoords(renderer.domElement, touch.clientX, touch.clientY);
    handleRaycast(coords.x, coords.y);
  }

  function handleRaycast(nx, ny) {
    mouse.set(nx, ny);
    raycaster.setFromCamera(mouse, camera);
    const allObjects = [];
    boardGroup.traverse(obj => { if (obj.isMesh) allObjects.push(obj); });
    piecesGroup.traverse(obj => { if (obj.isMesh) allObjects.push(obj); });
    highlightGroup.traverse(obj => { if (obj.isMesh) allObjects.push(obj); });

    const intersects = raycaster.intersectObjects(allObjects, true);
    for (const hit of intersects) {
      // Walk up the object hierarchy to find userData with row/col
      let target = hit.object;
      while (target) {
        if (target.userData && typeof target.userData.row === 'number') {
          clickCallback(target.userData.row, target.userData.col);
          return;
        }
        target = target.parent;
      }
    }
  }

  function createBoard(boardSizeParam) {
    currentBoardSize = boardSizeParam;

    // Clear board
    while (boardGroup.children.length > 0) {
      const child = boardGroup.children[0];
      boardGroup.remove(child);
    }
    boardMeshes = [];

    const bs = boardSizeParam;
    const totalSize = bs * SQUARE_SIZE;

    // Board frame
    const frameGeo = new THREE.BoxGeometry(totalSize + 0.6, SQUARE_HEIGHT * 2, totalSize + 0.6);
    const frameMat = new THREE.MeshLambertMaterial({ color: COLORS.boardFrame });
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.position.set(0, -SQUARE_HEIGHT * 1.5, 0);
    frame.receiveShadow = true;
    boardGroup.add(frame);

    const lightTex = createWoodTexture(true);
    const darkTex = createWoodTexture(false);

    for (let r = 0; r < bs; r++) {
      for (let c = 0; c < bs; c++) {
        const isDark = (r + c) % 2 === 1;
        const geo = new THREE.BoxGeometry(SQUARE_SIZE, SQUARE_HEIGHT, SQUARE_SIZE);
        const mat = new THREE.MeshLambertMaterial({
          map: isDark ? darkTex : lightTex,
          color: isDark ? COLORS.darkSquare : COLORS.lightSquare
        });
        const mesh = new THREE.Mesh(geo, mat);
        const pos = squarePosition(r, c, bs);
        mesh.position.set(pos.x, 0, pos.z);
        mesh.receiveShadow = true;
        mesh.userData = { type: 'square', row: r, col: c };
        boardGroup.add(mesh);
        boardMeshes.push(mesh);
      }
    }

    // Reposition camera based on board size
    const dist = bs === 10 ? 12 : 9;
    camera.position.set(0, dist, dist * 0.75);
    camera.lookAt(0, 0, 0);
  }

  function createPieceMesh(row, col, player, isKing) {
    const group = new THREE.Group();

    const geo = new THREE.CylinderGeometry(PIECE_RADIUS, PIECE_RADIUS + 0.02, PIECE_HEIGHT, 32);
    const tex = createPieceTexture(player);
    const mat = new THREE.MeshPhongMaterial({
      map: tex,
      color: player === 1 ? COLORS.player1 : COLORS.player2,
      emissive: player === 1 ? COLORS.player1Emissive : COLORS.player2Emissive,
      emissiveIntensity: 0.2,
      shininess: 60,
      specular: 0x555555
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { type: 'piece', row, col, player };
    group.add(mesh);

    // Edge ring
    const edgeGeo = new THREE.TorusGeometry(PIECE_RADIUS + 0.01, 0.03, 8, 32);
    const edgeMat = new THREE.MeshPhongMaterial({
      color: player === 1 ? 0xa93226 : 0x1a252f,
      shininess: 80
    });
    const edgeRing = new THREE.Mesh(edgeGeo, edgeMat);
    edgeRing.rotation.x = Math.PI / 2;
    edgeRing.position.y = -PIECE_HEIGHT / 2 + 0.01;
    group.add(edgeRing);

    if (isKing) {
      const crownGeo = new THREE.TorusGeometry(PIECE_RADIUS * 0.65, 0.05, 8, 24);
      const crownMat = new THREE.MeshPhongMaterial({
        color: COLORS.kingRing,
        emissive: 0x8b6914,
        emissiveIntensity: 0.3,
        shininess: 120,
        specular: 0xffffff
      });
      const crown = new THREE.Mesh(crownGeo, crownMat);
      crown.rotation.x = Math.PI / 2;
      crown.position.y = PIECE_HEIGHT / 2 + 0.04;
      crown.userData = { type: 'piece', row, col, player };
      group.add(crown);

      // Small cylinders for crown points
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const pointGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.1, 8);
        const pointMesh = new THREE.Mesh(pointGeo, crownMat);
        pointMesh.position.set(
          Math.cos(angle) * PIECE_RADIUS * 0.65,
          PIECE_HEIGHT / 2 + 0.1,
          Math.sin(angle) * PIECE_RADIUS * 0.65
        );
        pointMesh.userData = { type: 'piece', row, col, player };
        group.add(pointMesh);
      }
    }

    group.userData = { type: 'piece', row, col, player };

    const pos = squarePosition(row, col, currentBoardSize);
    group.position.set(pos.x, SQUARE_HEIGHT / 2 + PIECE_HEIGHT / 2, pos.z);

    return group;
  }

  function updatePieces(board, boardSizeParam) {
    currentBoardSize = boardSizeParam;

    while (piecesGroup.children.length > 0) {
      piecesGroup.remove(piecesGroup.children[0]);
    }
    pieceMeshes = {};

    for (let r = 0; r < boardSizeParam; r++) {
      for (let c = 0; c < boardSizeParam; c++) {
        const piece = board[r][c];
        if (piece) {
          const mesh = createPieceMesh(r, c, piece.player, piece.isKing);
          piecesGroup.add(mesh);
          pieceMeshes[r + ',' + c] = mesh;
        }
      }
    }
  }

  /**
   * Animate a piece sliding from one square to another with an arc trajectory.
   * @param {number} fromRow - Source row index
   * @param {number} fromCol - Source column index
   * @param {number} toRow - Destination row index
   * @param {number} toCol - Destination column index
   * @param {Function} onComplete - Callback invoked when the animation finishes
   */
  function animatePieceMove(fromRow, fromCol, toRow, toCol, onComplete) {
    const key = fromRow + ',' + fromCol;
    const mesh = pieceMeshes[key];
    if (!mesh) {
      if (onComplete) onComplete();
      return;
    }

    isAnimating = true;
    const startPos = mesh.position.clone();
    const endPosData = squarePosition(toRow, toCol, currentBoardSize);
    const endPos = new THREE.Vector3(endPosData.x, startPos.y, endPosData.z);
    const arcHeight = 0.8;
    const duration = 400; // ms
    // Use performance.now() timestamps so each animation owns its own
    // independent timer — multiple simultaneous capture animations each get
    // their own startTime and never interfere with each other's progress.
    const startTime = performance.now();

    // Update key tracking
    delete pieceMeshes[key];
    pieceMeshes[toRow + ',' + toCol] = mesh;
    mesh.userData.row = toRow;
    mesh.userData.col = toCol;
    mesh.traverse(child => {
      if (child.userData && child.userData.type === 'piece') {
        child.userData.row = toRow;
        child.userData.col = toCol;
      }
    });

    function step(now) {
      const t = Math.min((now - startTime) / duration, 1);
      if (t >= 1) {
        mesh.position.copy(endPos);
        isAnimating = false;
        if (onComplete) onComplete();
        return;
      }

      const eased = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
      mesh.position.lerpVectors(startPos, endPos, eased);
      mesh.position.y = startPos.y + Math.sin(t * Math.PI) * arcHeight;

      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function animateCapture(row, col, onComplete) {
    const key = row + ',' + col;
    const mesh = pieceMeshes[key];
    if (!mesh) {
      if (onComplete) onComplete();
      return;
    }

    const duration = 300; // ms
    const startTime = performance.now();
    const startY = mesh.position.y;

    function step(now) {
      const t = Math.min((now - startTime) / duration, 1);
      if (t >= 1) {
        piecesGroup.remove(mesh);
        delete pieceMeshes[key];
        if (onComplete) onComplete();
        return;
      }
      const s = 1 - t;
      mesh.scale.set(s, s + t * 2, s);
      mesh.position.y = startY + t * 0.9;
      mesh.traverse(child => {
        if (child.material) {
          child.material.transparent = true;
          child.material.opacity = s;
        }
      });
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function highlightSquare(row, col, type) {
    const key = 'h' + row + ',' + col;
    // Remove existing highlight for this square
    const existing = highlightGroup.children.find(m => m.userData.key === key);
    if (existing) highlightGroup.remove(existing);

    if (type === 'none') return;

    const geo = new THREE.BoxGeometry(SQUARE_SIZE - 0.05, SQUARE_HEIGHT + 0.02, SQUARE_SIZE - 0.05);
    let color, opacity;
    if (type === 'selected') {
      color = 0xf39c12;
      opacity = 0.7;
    } else if (type === 'validMove') {
      color = 0x27ae60;
      opacity = 0.6;
    } else if (type === 'capture') {
      color = 0xe74c3c;
      opacity = 0.5;
    } else {
      return;
    }

    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity });
    const mesh = new THREE.Mesh(geo, mat);
    const pos = squarePosition(row, col, currentBoardSize);
    mesh.position.set(pos.x, SQUARE_HEIGHT / 2 + 0.01, pos.z);
    mesh.userData = { type: 'highlight', row, col, key };
    highlightGroup.add(mesh);

    // Also highlight piece if selected
    if (type === 'selected') {
      const pieceKey = row + ',' + col;
      const pieceMesh = pieceMeshes[pieceKey];
      if (pieceMesh) {
        pieceMesh.traverse(child => {
          if (child.material && child.material.emissive) {
            child.material.emissiveIntensity = 0.8;
            child.material.emissive.setHex(0xf39c12);
          }
        });
      }
    }
  }

  function clearHighlights() {
    while (highlightGroup.children.length > 0) {
      highlightGroup.remove(highlightGroup.children[0]);
    }
    // Reset piece emissives
    piecesGroup.traverse(child => {
      if (child.material && child.material.emissive) {
        const player = child.userData && child.userData.player;
        if (player === 1) {
          child.material.emissive.setHex(COLORS.player1Emissive);
          child.material.emissiveIntensity = 0.2;
        } else if (player === 2) {
          child.material.emissive.setHex(COLORS.player2Emissive);
          child.material.emissiveIntensity = 0.2;
        }
      }
    });
  }

  function onSquareClick(callback) {
    clickCallback = callback;
  }

  function render() {
    animationId = requestAnimationFrame(render);
    // Gentle board rotation wobble
    if (boardGroup) {
      boardGroup.rotation.y = Math.sin(Date.now() * 0.0003) * 0.01;
    }
    renderer.render(scene, camera);
  }

  function resizeRenderer() {
    if (!renderer || !camera) return;
    const canvas = renderer.domElement;
    const parent = canvas.parentElement;
    if (!parent) return;

    const w = parent.clientWidth;
    const h = parent.clientHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function updatePieceKingStatus(row, col, isKing) {
    const key = row + ',' + col;
    const old = pieceMeshes[key];
    if (!old) return;
    const player = old.userData.player;
    piecesGroup.remove(old);
    const newMesh = createPieceMesh(row, col, player, isKing);
    piecesGroup.add(newMesh);
    pieceMeshes[key] = newMesh;
  }

  return {
    init,
    createBoard,
    createPieceMesh,
    updatePieces,
    animatePieceMove,
    animateCapture,
    highlightSquare,
    clearHighlights,
    onSquareClick,
    render,
    resizeRenderer,
    updatePieceKingStatus,
    getPieceMeshes: () => pieceMeshes,
    getScene: () => scene
  };
})();

window.Renderer = Renderer;
