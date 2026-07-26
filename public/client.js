// BLIND MAZE - CLIENT LOGIC & CANVAS RENDER ENGINE

const socket = io();

// State
let playerName = '';
let currentRoomCode = '';
let mySocketId = '';
let currentRole = 'runner'; // 'runner' | 'overseer'
let isHost = false;

let latestGameState = null;
let keysPressed = { up: false, down: false, left: false, right: false };

// DOM Elements
const screens = {
  login: document.getElementById('login-screen'),
  menu: document.getElementById('menu-screen'),
  lobby: document.getElementById('lobby-screen'),
  game: document.getElementById('game-screen')
};

const inputPlayerName = document.getElementById('player-name-input');
const userDisplayName = document.getElementById('user-display-name');
const inputRoomCode = document.getElementById('room-code-input');
const joinModal = document.getElementById('join-modal');
const joinErrorMsg = document.getElementById('join-error-msg');

const lobbyCodeDisplay = document.getElementById('lobby-code-display');
const runnersList = document.getElementById('runners-list');
const overseersList = document.getElementById('overseers-list');
const runnersCount = document.getElementById('runners-count');
const overseersCount = document.getElementById('overseers-count');

const btnToggleReady = document.getElementById('btn-toggle-ready');
const btnStartSim = document.getElementById('btn-start-sim');

// Game HUD & Canvas
const hudRoleText = document.getElementById('hud-role-text');
const hudTerminalsText = document.getElementById('hud-terminals-text');
const hudExitStatus = document.getElementById('hud-exit-status');
const hudTimerText = document.getElementById('hud-timer-text');
const overseerHud = document.getElementById('overseer-hud');

const cdDoorText = document.getElementById('cd-door');
const cdTrapText = document.getElementById('cd-trap');
const cdScanText = document.getElementById('cd-scan');
const btnTriggerScan = document.getElementById('btn-trigger-scan');
const controlsText = document.getElementById('controls-text');

const gameOverOverlay = document.getElementById('game-over-overlay');
const gameOverTitle = document.getElementById('game-over-title');
const gameOverReason = document.getElementById('game-over-reason');
const btnBackToLobby = document.getElementById('btn-back-to-lobby');

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

// Screen Switcher
function showScreen(screenName) {
  Object.keys(screens).forEach(key => {
    if (key === screenName) {
      screens[key].classList.add('active');
    } else {
      screens[key].classList.remove('active');
    }
  });
}

// ----------------------------------------------------
// UI EVENT LISTENERS
// ----------------------------------------------------

socket.on('connect', () => {
  mySocketId = socket.id;
});

// Login
document.getElementById('btn-login').addEventListener('click', () => {
  const val = inputPlayerName.value.trim();
  if (!val) return;
  playerName = val;
  userDisplayName.textContent = playerName;
  showScreen('menu');
});

inputPlayerName.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') document.getElementById('btn-login').click();
});

// Create Room
document.getElementById('btn-create-room').addEventListener('click', () => {
  socket.emit('create_room', { playerName }, (res) => {
    if (res.success) {
      currentRoomCode = res.code;
      isHost = true;
      showScreen('lobby');
    }
  });
});

// Join Modal Open/Close
document.getElementById('btn-open-join').addEventListener('click', () => {
  joinErrorMsg.textContent = '';
  inputRoomCode.value = '';
  joinModal.classList.remove('hidden');
});

document.getElementById('btn-close-modal').addEventListener('click', () => {
  joinModal.classList.add('hidden');
});

// Join Room Action
document.getElementById('btn-join-room').addEventListener('click', () => {
  const code = inputRoomCode.value.trim();
  if (code.length !== 4) {
    joinErrorMsg.textContent = 'Код должен состоять из 4 цифр';
    return;
  }

  socket.emit('join_room', { roomCode: code, playerName }, (res) => {
    if (res.success) {
      currentRoomCode = res.code;
      isHost = false;
      joinModal.classList.add('hidden');
      showScreen('lobby');
    } else {
      joinErrorMsg.textContent = res.error || 'Ошибка входа';
    }
  });
});

// Copy Code
document.getElementById('btn-copy-code').addEventListener('click', () => {
  navigator.clipboard.writeText(currentRoomCode);
  const btn = document.getElementById('btn-copy-code');
  const origText = btn.textContent;
  btn.textContent = '✅ СКОПИРОВАНО!';
  setTimeout(() => btn.textContent = origText, 2000);
});

// Switch Team Buttons
document.getElementById('btn-join-runners').addEventListener('click', () => {
  socket.emit('switch_team', { team: 'runners' });
});

document.getElementById('btn-join-overseers').addEventListener('click', () => {
  socket.emit('switch_team', { team: 'overseers' });
});

// Toggle Ready
btnToggleReady.addEventListener('click', () => {
  socket.emit('toggle_ready');
});

// Start Simulation
btnStartSim.addEventListener('click', () => {
  socket.emit('start_simulation');
});

// Back to Lobby
btnBackToLobby.addEventListener('click', () => {
  gameOverOverlay.classList.add('hidden');
  showScreen('lobby');
});

// Overseer Radar Scan Button
btnTriggerScan.addEventListener('click', () => {
  socket.emit('hacker_action', { type: 'radar_scan' });
});

// ----------------------------------------------------
// SOCKET EVENTS
// ----------------------------------------------------

socket.on('lobby_update', (data) => {
  currentRoomCode = data.code;
  lobbyCodeDisplay.textContent = data.code;
  isHost = (data.hostId === socket.id);

  if (isHost) {
    btnStartSim.classList.remove('hidden');
  } else {
    btnStartSim.classList.add('hidden');
  }

  // Render Runners & Overseers Lists
  const runners = data.players.filter(p => p.team === 'runners');
  const overseers = data.players.filter(p => p.team === 'overseers');

  runnersCount.textContent = runners.length;
  overseersCount.textContent = overseers.length;

  renderPlayerSlots(runnersList, runners, 2);
  renderPlayerSlots(overseersList, overseers, 2);

  const me = data.players.find(p => p.id === socket.id);
  if (me) {
    btnToggleReady.textContent = me.ready ? 'ГОТОВ: ДА (ОТМЕНИТЬ)' : 'ГОТОВИЙ: НЕТ (НАЖАТЬ)';
    btnToggleReady.style.borderColor = me.ready ? '#00ff88' : '#00f3ff';
    currentRole = me.team === 'runners' ? 'runner' : 'overseer';
  }
});

function renderPlayerSlots(container, players, maxSlots) {
  container.innerHTML = '';
  for (let i = 0; i < maxSlots; i++) {
    const slot = document.createElement('div');
    if (players[i]) {
      const p = players[i];
      slot.className = 'player-slot';
      slot.innerHTML = `
        <span class="player-name">${p.name} ${p.id === socket.id ? '(ВЫ)' : ''}</span>
        <span class="ready-indicator ${p.ready ? 'ready' : 'not-ready'}">${p.ready ? 'ГОТОВ' : 'НЕ ГОТОВ'}</span>
      `;
    } else {
      slot.className = 'player-slot empty';
      slot.innerHTML = `<span>СЛОТ СВОБОДЕН</span>`;
    }
    container.appendChild(slot);
  }
}

socket.on('game_started', () => {
  showScreen('game');
  gameOverOverlay.classList.add('hidden');

  if (currentRole === 'overseer') {
    hudRoleText.textContent = 'НАДЗИРАТЕЛЬ (ХАКЕР)';
    hudRoleText.className = 'hud-value red';
    overseerHud.classList.remove('hidden');
    controlsText.textContent = 'Управление: Клик по узлам (G1-G4 - Двери, L1-L4 - Лазеры) для активизации';
  } else {
    hudRoleText.textContent = 'ПОДОПЫТНЫЙ (БЕГУН)';
    hudRoleText.className = 'hud-value cyan';
    overseerHud.classList.add('hidden');
    controlsText.textContent = 'Управление: WASD / Стрелки - Движение | Найти 3 Терминала и Взлом';
  }
});

socket.on('game_state_update', (state) => {
  latestGameState = state;
  updateHudInfo(state);
});

socket.on('game_over', (data) => {
  gameOverOverlay.classList.remove('hidden');
  gameOverTitle.textContent = data.winner === 'runners' ? 'ПОБЕДА ПОДОПЫТНЫХ!' : 'ПОБЕДА НАДЗИРАТЕЛЕЙ!';
  gameOverReason.textContent = data.reason;
});

function updateHudInfo(state) {
  // Timer formatting
  const mins = Math.floor(state.timer / 60).toString().padStart(2, '0');
  const secs = (state.timer % 60).toString().padStart(2, '0');
  hudTimerText.textContent = `${mins}:${secs}`;

  hudTerminalsText.textContent = `${state.terminalsHackedCount} / 3`;

  if (state.exitUnlocked) {
    hudExitStatus.textContent = 'ВЫХОД ОТКРЫТ!';
    hudExitStatus.className = 'hud-status green';
  } else {
    hudExitStatus.textContent = 'ВЫХОД ЗАКРЫТ';
    hudExitStatus.className = 'hud-status red';
  }

  // Overseer Cooldowns
  if (state.role === 'overseer' && state.cooldowns) {
    cdDoorText.textContent = state.cooldowns.door > 0 ? `${state.cooldowns.door}s` : 'ГОТОВО';
    cdDoorText.style.color = state.cooldowns.door > 0 ? '#ff3355' : '#00ff88';

    cdTrapText.textContent = state.cooldowns.trap > 0 ? `${state.cooldowns.trap}s` : 'ГОТОВО';
    cdTrapText.style.color = state.cooldowns.trap > 0 ? '#ff3355' : '#00ff88';

    cdScanText.textContent = state.cooldowns.scan > 0 ? `${state.cooldowns.scan}s` : 'ГОТОВО';
    cdScanText.style.color = state.cooldowns.scan > 0 ? '#ff3355' : '#00ff88';
    btnTriggerScan.disabled = state.cooldowns.scan > 0;
  }
}

// ----------------------------------------------------
// INPUT HANDLING
// ----------------------------------------------------

window.addEventListener('keydown', (e) => {
  if (screens.game.classList.contains('active') && currentRole === 'runner') {
    let changed = false;
    if (['w', 'W', 'ArrowUp'].includes(e.key) && !keysPressed.up) { keysPressed.up = true; changed = true; }
    if (['s', 'S', 'ArrowDown'].includes(e.key) && !keysPressed.down) { keysPressed.down = true; changed = true; }
    if (['a', 'A', 'ArrowLeft'].includes(e.key) && !keysPressed.left) { keysPressed.left = true; changed = true; }
    if (['d', 'D', 'ArrowRight'].includes(e.key) && !keysPressed.right) { keysPressed.right = true; changed = true; }

    if (changed) sendInput();
  }
});

window.addEventListener('keyup', (e) => {
  if (screens.game.classList.contains('active') && currentRole === 'runner') {
    let changed = false;
    if (['w', 'W', 'ArrowUp'].includes(e.key) && keysPressed.up) { keysPressed.up = false; changed = true; }
    if (['s', 'S', 'ArrowDown'].includes(e.key) && keysPressed.down) { keysPressed.down = false; changed = true; }
    if (['a', 'A', 'ArrowLeft'].includes(e.key) && keysPressed.left) { keysPressed.left = false; changed = true; }
    if (['d', 'D', 'ArrowRight'].includes(e.key) && keysPressed.right) { keysPressed.right = false; changed = true; }

    if (changed) sendInput();
  }
});

function sendInput() {
  socket.emit('player_input', keysPressed);
}

// Overseer Canvas Click Event
canvas.addEventListener('click', (e) => {
  if (currentRole !== 'overseer' || !latestGameState || latestGameState.role !== 'overseer') return;

  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;

  const clickX = (e.clientX - rect.left) * scaleX;
  const clickY = (e.clientY - rect.top) * scaleY;

  // Check Door Nodes
  for (const door of latestGameState.doors) {
    if (clickX >= door.x && clickX <= door.x + door.width &&
        clickY >= door.y && clickY <= door.y + door.height) {
      socket.emit('hacker_action', { type: 'toggle_door', id: door.id });
      return;
    }
  }

  // Check Trap Nodes
  for (const trap of latestGameState.traps) {
    if (clickX >= trap.x && clickX <= trap.x + trap.width &&
        clickY >= trap.y && clickY <= trap.y + trap.height) {
      socket.emit('hacker_action', { type: 'trigger_trap', id: trap.id });
      return;
    }
  }
});

// Hover Cursor on Overseer Nodes
canvas.addEventListener('mousemove', (e) => {
  if (currentRole !== 'overseer' || !latestGameState || latestGameState.role !== 'overseer') {
    canvas.style.cursor = 'default';
    return;
  }

  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const mouseX = (e.clientX - rect.left) * scaleX;
  const mouseY = (e.clientY - rect.top) * scaleY;

  let hoveringNode = false;
  for (const door of latestGameState.doors) {
    if (mouseX >= door.x && mouseX <= door.x + door.width && mouseY >= door.y && mouseY <= door.y + door.height) {
      hoveringNode = true;
      break;
    }
  }
  if (!hoveringNode) {
    for (const trap of latestGameState.traps) {
      if (mouseX >= trap.x && mouseX <= trap.x + trap.width && mouseY >= trap.y && mouseY <= trap.y + trap.height) {
        hoveringNode = true;
        break;
      }
    }
  }

  canvas.style.cursor = hoveringNode ? 'pointer' : 'default';
});

// ----------------------------------------------------
// CANVAS RENDERING ENGINE
// ----------------------------------------------------

function renderLoop() {
  requestAnimationFrame(renderLoop);

  if (!screens.game.classList.contains('active') || !latestGameState) return;

  if (latestGameState.role === 'overseer') {
    renderOverseerBlueprint(latestGameState);
  } else {
    renderRunnerViewport(latestGameState);
  }
}

// 1. RUNNER VIEWPORT RENDER (LIGHT CIRCLE & FOG OF WAR)
function renderRunnerViewport(gs) {
  ctx.save();

  // Pure dark background
  ctx.fillStyle = '#040608';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const self = gs.self;
  if (!self) {
    ctx.restore();
    return;
  }

  const rx = self.x;
  const ry = self.y;
  const rVis = gs.visionRadius || 160;

  // Create Radial Gradient Light Clip
  ctx.save();
  ctx.beginPath();
  ctx.arc(rx, ry, rVis, 0, Math.PI * 2);
  ctx.clip();

  // Draw Concrete Floor Texture inside light
  ctx.fillStyle = '#0f1720';
  ctx.fillRect(rx - rVis, ry - rVis, rVis * 2, rVis * 2);

  // Subtle floor grid lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.lineWidth = 1;
  const startCol = Math.floor((rx - rVis) / 50);
  const endCol = Math.ceil((rx + rVis) / 50);
  const startRow = Math.floor((ry - rVis) / 50);
  const endRow = Math.ceil((ry + rVis) / 50);

  for (let c = startCol; c <= endCol; c++) {
    ctx.beginPath();
    ctx.moveTo(c * 50, ry - rVis);
    ctx.lineTo(c * 50, ry + rVis);
    ctx.stroke();
  }
  for (let r = startRow; r <= endRow; r++) {
    ctx.beginPath();
    ctx.moveTo(rx - rVis, r * 50);
    ctx.lineTo(rx + rVis, r * 50);
    ctx.stroke();
  }

  // Draw Visible Walls
  ctx.fillStyle = '#1c2836';
  ctx.strokeStyle = '#2a3c50';
  ctx.lineWidth = 2;
  for (const w of gs.visibleWalls) {
    ctx.fillRect(w.col * 50, w.row * 50, 50, 50);
    ctx.strokeRect(w.col * 50, w.row * 50, 50, 50);
  }

  // Draw Visible Doors
  for (const d of gs.doors) {
    if (d.isClosed) {
      ctx.fillStyle = '#ff3355';
      ctx.fillRect(d.x, d.y, d.width, d.height);
      ctx.strokeStyle = '#ff99aa';
      ctx.strokeRect(d.x + 2, d.y + 2, d.width - 4, d.height - 4);
    } else {
      ctx.strokeStyle = 'rgba(0, 243, 255, 0.4)';
      ctx.lineWidth = 2;
      ctx.strokeRect(d.x, d.y, d.width, d.height);
    }
  }

  // Draw Visible Laser Traps
  for (const t of gs.traps) {
    if (t.isActive) {
      ctx.fillStyle = 'rgba(255, 51, 85, 0.3)';
      ctx.fillRect(t.x, t.y, t.width, t.height);

      ctx.strokeStyle = '#ff3355';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(t.x, t.y + 25);
      ctx.lineTo(t.x + 50, t.y + 25);
      ctx.stroke();
    }
  }

  // Draw Visible Terminals
  for (const term of gs.terminals) {
    ctx.beginPath();
    ctx.arc(term.x, term.y, term.radius, 0, Math.PI * 2);
    ctx.fillStyle = term.isHacked ? '#00ff88' : 'rgba(0, 243, 255, 0.2)';
    ctx.fill();
    ctx.strokeStyle = term.isHacked ? '#00ff88' : '#00f3ff';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Icon / Label inside terminal
    ctx.fillStyle = term.isHacked ? '#000' : '#00f3ff';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(term.isHacked ? 'HACKED' : 'TERM', term.x, term.y);

    // Progress bar if hacking
    if (!term.isHacked && term.progress > 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(term.x - 25, term.y - 35, 50, 6);
      ctx.fillStyle = '#00f3ff';
      ctx.fillRect(term.x - 25, term.y - 35, (term.progress / 100) * 50, 6);
    }
  }

  // Draw Exit Portal
  if (gs.exit) {
    ctx.beginPath();
    ctx.arc(gs.exit.x + 25, gs.exit.y + 25, 20, 0, Math.PI * 2);
    ctx.fillStyle = '#00ff88';
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#000';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EXIT', gs.exit.x + 25, gs.exit.y + 25);
  }

  // Draw Visible Runners
  for (const r of gs.runners) {
    if (r.state === 'escaped') continue;

    const isMe = (r.id === mySocketId);
    
    // Runner Body
    ctx.beginPath();
    ctx.arc(r.x, r.y, 12, 0, Math.PI * 2);
    ctx.fillStyle = r.state === 'downed' ? '#ff3355' : (isMe ? '#00f3ff' : '#00ff88');
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Name Label
    ctx.fillStyle = '#fff';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(r.name, r.x, r.y - 18);

    // Health / Status
    if (r.state === 'downed') {
      ctx.fillStyle = '#ff3355';
      ctx.fillText('[ DOWNED ]', r.x, r.y + 24);
      if (r.reviveProgress > 0) {
        ctx.fillStyle = 'rgba(0,0,0,0.8)';
        ctx.fillRect(r.x - 20, r.y + 28, 40, 5);
        ctx.fillStyle = '#00ff88';
        ctx.fillRect(r.x - 20, r.y + 28, (r.reviveProgress / 100) * 40, 5);
      }
    }
  }

  ctx.restore(); // End Light Circle Clip

  // Overlay Soft Radial Vignette Light Glow around circle
  const grad = ctx.createRadialGradient(rx, ry, rVis * 0.7, rx, ry, rVis);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(1, '#040608');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(rx, ry, rVis + 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// 2. OVERSEER BLUEPRINT SCHEMATIC RENDER
function renderOverseerBlueprint(gs) {
  ctx.save();

  // Dark Blueprint Grid Background
  ctx.fillStyle = '#081018';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Blueprint Grid Lines
  ctx.strokeStyle = 'rgba(0, 243, 255, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x < canvas.width; x += 25) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y < canvas.height; y += 25) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  // Blueprint Title Text
  ctx.fillStyle = 'rgba(0, 243, 255, 0.3)';
  ctx.font = '11px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('DEVELOPMENT BLUEPRINT: "BLIND MAZE" 2v2 OVERSEER SCHEMATIC', 15, 20);

  // Draw Walls Grid
  if (gs.mapGrid) {
    ctx.strokeStyle = 'rgba(0, 243, 255, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.fillStyle = 'rgba(0, 243, 255, 0.05)';

    for (let r = 0; r < gs.mapGrid.length; r++) {
      for (let c = 0; c < gs.mapGrid[r].length; c++) {
        if (gs.mapGrid[r][c] === 1) {
          ctx.fillRect(c * 50, r * 50, 50, 50);
          ctx.strokeRect(c * 50, r * 50, 50, 50);
        }
      }
    }
  }

  // Draw Terminals
  for (const term of gs.terminals) {
    ctx.beginPath();
    ctx.arc(term.x, term.y, 16, 0, Math.PI * 2);
    ctx.fillStyle = term.isHacked ? '#00ff88' : 'rgba(0, 243, 255, 0.2)';
    ctx.fill();
    ctx.strokeStyle = term.isHacked ? '#00ff88' : '#00f3ff';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = term.isHacked ? '#000' : '#00f3ff';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(term.id, term.x, term.y);
  }

  // Draw Exit
  if (gs.exit) {
    ctx.strokeStyle = gs.exit.isOpen ? '#00ff88' : 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 2;
    ctx.strokeRect(gs.exit.x, gs.exit.y, gs.exit.width, gs.exit.height);
    ctx.fillStyle = gs.exit.isOpen ? '#00ff88' : 'rgba(255, 255, 255, 0.2)';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EXIT', gs.exit.x + 25, gs.exit.y + 25);
  }

  // Draw Door Nodes (Interactive Click Targets)
  for (const door of gs.doors) {
    ctx.fillStyle = door.isClosed ? 'rgba(255, 51, 85, 0.8)' : 'rgba(0, 255, 136, 0.8)';
    ctx.fillRect(door.x, door.y, door.width, door.height);

    ctx.strokeStyle = door.isClosed ? '#ff3355' : '#00ff88';
    ctx.lineWidth = 2;
    ctx.strokeRect(door.x, door.y, door.width, door.height);

    ctx.fillStyle = '#000';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(door.label, door.x + 25, door.y + 25);
  }

  // Draw Laser Trap Nodes (Interactive Click Targets)
  for (const trap of gs.traps) {
    ctx.fillStyle = trap.isActive ? '#ff3355' : 'rgba(0, 243, 255, 0.2)';
    ctx.fillRect(trap.x, trap.y, trap.width, trap.height);

    ctx.strokeStyle = trap.isActive ? '#ff3355' : '#00f3ff';
    ctx.lineWidth = 2;
    ctx.strokeRect(trap.x, trap.y, trap.width, trap.height);

    ctx.fillStyle = trap.isActive ? '#fff' : '#00f3ff';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(trap.label, trap.x + 25, trap.y + 25);
  }

  // Draw Runners (Red Pulsing Targets for Overseers)
  for (const r of gs.runners) {
    if (r.state === 'escaped') continue;

    ctx.save();
    // Pulse Ring
    ctx.beginPath();
    ctx.arc(r.x, r.y, 18, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 51, 85, 0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Red Location Dot
    ctx.beginPath();
    ctx.arc(r.x, r.y, 8, 0, Math.PI * 2);
    ctx.fillStyle = r.state === 'downed' ? '#555' : '#ff3355';
    ctx.fill();

    // Label
    ctx.fillStyle = '#ff3355';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`[!! RUNNER: ${r.name} !!]`, r.x, r.y - 22);

    ctx.restore();
  }

  // Radar Pulse Effect if active
  if (gs.radarActive) {
    ctx.strokeStyle = 'rgba(0, 243, 255, 0.8)';
    ctx.lineWidth = 3;
    const pulseRadius = (Date.now() % 1500) / 1500 * (canvas.width * 0.7);
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2, pulseRadius, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

// Start Render Loop
requestAnimationFrame(renderLoop);
