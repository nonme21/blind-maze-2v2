const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

const PORT = process.env.PORT || 3000;

// Game Map Configuration (16x16 grid, 50px cell size -> 800x800px)
const GRID_COLS = 16;
const GRID_ROWS = 16;
const CELL_SIZE = 50;

const DEFAULT_MAP = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1, 1],
  [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  [1, 0, 1, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1],
  [1, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1],
  [1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1],
  [1, 0, 1, 1, 0, 1, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1],
  [1, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 0, 0, 1],
  [1, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
];

// Initial Node Placements
function createInitialMapNodes() {
  return {
    terminals: [
      { id: 'T1', gx: 2, gy: 2, x: 2 * CELL_SIZE + 25, y: 2 * CELL_SIZE + 25, radius: 25, progress: 0, isHacked: false },
      { id: 'T2', gx: 13, gy: 2, x: 13 * CELL_SIZE + 25, y: 2 * CELL_SIZE + 25, radius: 25, progress: 0, isHacked: false },
      { id: 'T3', gx: 2, gy: 13, x: 2 * CELL_SIZE + 25, y: 13 * CELL_SIZE + 25, radius: 25, progress: 0, isHacked: false }
    ],
    doors: [
      { id: 'D1', label: 'G1', gx: 3, gy: 4, x: 3 * CELL_SIZE, y: 4 * CELL_SIZE, width: 50, height: 50, isClosed: false },
      { id: 'D2', label: 'G2', gx: 11, gy: 4, x: 11 * CELL_SIZE, y: 4 * CELL_SIZE, width: 50, height: 50, isClosed: false },
      { id: 'D3', label: 'G3', gx: 3, gy: 8, x: 3 * CELL_SIZE, y: 8 * CELL_SIZE, width: 50, height: 50, isClosed: false },
      { id: 'D4', label: 'G4', gx: 12, gy: 8, x: 12 * CELL_SIZE, y: 8 * CELL_SIZE, width: 50, height: 50, isClosed: false }
    ],
    traps: [
      { id: 'TR1', label: 'L1', gx: 7, gy: 3, x: 7 * CELL_SIZE, y: 3 * CELL_SIZE, width: 50, height: 50, isActive: false, activeUntil: 0 },
      { id: 'TR2', label: 'L2', gx: 7, gy: 11, x: 7 * CELL_SIZE, y: 11 * CELL_SIZE, width: 50, height: 50, isActive: false, activeUntil: 0 },
      { id: 'TR3', label: 'L3', gx: 2, gy: 6, x: 2 * CELL_SIZE, y: 6 * CELL_SIZE, width: 50, height: 50, isActive: false, activeUntil: 0 },
      { id: 'TR4', label: 'L4', gx: 13, gy: 6, x: 13 * CELL_SIZE, y: 6 * CELL_SIZE, width: 50, height: 50, isActive: false, activeUntil: 0 }
    ],
    exit: { gx: 13, gy: 13, x: 13 * CELL_SIZE, y: 13 * CELL_SIZE, width: 50, height: 50, isOpen: false }
  };
}

const rooms = new Map();

function generateRoomCode() {
  let code;
  do {
    code = Math.floor(1000 + Math.random() * 9000).toString();
  } while (rooms.has(code));
  return code;
}

// Helper: Check AABB vs Circle Collision
function checkCircleAABBCollision(cx, cy, radius, rx, ry, rw, rh) {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const distX = cx - closestX;
  const distY = cy - closestY;
  const distanceSquared = (distX * distX) + (distY * distY);
  return distanceSquared < (radius * radius);
}

// Helper: Resolve Circle vs AABB movement
function moveCircleWithCollisions(circle, vx, vy, roomState) {
  let newX = circle.x + vx;
  let newY = circle.y + vy;
  const r = circle.radius;

  // Function to test if position collides with any solid obstacle
  function isSolidAt(x, y) {
    // Grid bounds
    if (x - r < 0 || x + r > GRID_COLS * CELL_SIZE || y - r < 0 || y + r > GRID_ROWS * CELL_SIZE) {
      return true;
    }
    // Check grid walls
    const minCol = Math.floor((x - r) / CELL_SIZE);
    const maxCol = Math.floor((x + r) / CELL_SIZE);
    const minRow = Math.floor((y - r) / CELL_SIZE);
    const maxRow = Math.floor((y + r) / CELL_SIZE);

    for (let row = minRow; row <= maxRow; row++) {
      for (let col = minCol; col <= maxCol; col++) {
        if (row >= 0 && row < GRID_ROWS && col >= 0 && col < GRID_COLS) {
          if (DEFAULT_MAP[row][col] === 1) {
            if (checkCircleAABBCollision(x, y, r, col * CELL_SIZE, row * CELL_SIZE, CELL_SIZE, CELL_SIZE)) {
              return true;
            }
          }
        }
      }
    }

    // Check closed doors
    for (const door of roomState.doors) {
      if (door.isClosed) {
        if (checkCircleAABBCollision(x, y, r, door.x, door.y, door.width, door.height)) {
          return true;
        }
      }
    }

    return false;
  }

  // Try moving X first
  if (!isSolidAt(newX, circle.y)) {
    circle.x = newX;
  }
  // Try moving Y
  if (!isSolidAt(circle.x, newY)) {
    circle.y = newY;
  }
}

// Socket Connection Handler
io.on('connection', (socket) => {
  let currentRoomCode = null;

  socket.on('create_room', ({ playerName }, callback) => {
    const code = generateRoomCode();
    const room = {
      code,
      hostId: socket.id,
      status: 'lobby',
      players: new Map(),
      gameLoop: null,
      gameState: null
    };

    const player = {
      id: socket.id,
      name: playerName || 'Subject Alpha',
      team: 'runners', // Default team
      ready: false
    };

    room.players.set(socket.id, player);
    rooms.set(code, room);
    currentRoomCode = code;
    socket.join(code);

    if (callback) callback({ success: true, code, player });
    broadcastLobbyUpdate(code);
  });

  socket.on('join_room', ({ roomCode, playerName }, callback) => {
    const room = rooms.get(roomCode);
    if (!room) {
      if (callback) callback({ success: false, error: 'Протокол не найден (Неверный код)' });
      return;
    }

    if (room.status !== 'lobby') {
      if (callback) callback({ success: false, error: 'Симуляция уже запущен или завершена' });
      return;
    }

    if (room.players.size >= 4) {
      if (callback) callback({ success: false, error: 'Лобби заполнено (Макс. 4)' });
      return;
    }

    // Assign team based on current counts
    let runnersCount = 0;
    let overseersCount = 0;
    for (const p of room.players.values()) {
      if (p.team === 'runners') runnersCount++;
      else overseersCount++;
    }

    const team = runnersCount <= overseersCount ? 'runners' : 'overseers';

    const player = {
      id: socket.id,
      name: playerName || `Subject #${Math.floor(Math.random() * 900 + 100)}`,
      team,
      ready: false
    };

    room.players.set(socket.id, player);
    currentRoomCode = code = roomCode;
    socket.join(roomCode);

    if (callback) callback({ success: true, code: roomCode, player });
    broadcastLobbyUpdate(roomCode);
  });

  socket.on('switch_team', ({ team }) => {
    if (!currentRoomCode) return;
    const room = rooms.get(currentRoomCode);
    if (!room || room.status !== 'lobby') return;

    const player = room.players.get(socket.id);
    if (!player) return;

    // Check count limits per team (max 2)
    let teamCount = 0;
    for (const p of room.players.values()) {
      if (p.id !== socket.id && p.team === team) teamCount++;
    }

    if (teamCount < 2) {
      player.team = team;
      broadcastLobbyUpdate(currentRoomCode);
    }
  });

  socket.on('toggle_ready', () => {
    if (!currentRoomCode) return;
    const room = rooms.get(currentRoomCode);
    if (!room || room.status !== 'lobby') return;

    const player = room.players.get(socket.id);
    if (player) {
      player.ready = !player.ready;
      broadcastLobbyUpdate(currentRoomCode);
    }
  });

  socket.on('start_simulation', () => {
    if (!currentRoomCode) return;
    const room = rooms.get(currentRoomCode);
    if (!room || room.hostId !== socket.id || room.status !== 'lobby') return;

    startGameSimulation(room);
  });

  // Game Input Handlers
  socket.on('player_input', (inputData) => {
    if (!currentRoomCode) return;
    const room = rooms.get(currentRoomCode);
    if (!room || room.status !== 'playing' || !room.gameState) return;

    const runner = room.gameState.runners.find(r => r.socketId === socket.id);
    if (runner && runner.state === 'alive') {
      runner.input = inputData;
    }
  });

  socket.on('hacker_action', (action) => {
    if (!currentRoomCode) return;
    const room = rooms.get(currentRoomCode);
    if (!room || room.status !== 'playing' || !room.gameState) return;

    const player = room.players.get(socket.id);
    if (!player || player.team !== 'overseers') return;

    const gs = room.gameState;
    const now = Date.now();

    if (action.type === 'toggle_door') {
      if (now < gs.sharedCooldowns.door) return; // Cooldown active
      const door = gs.doors.find(d => d.id === action.id);
      if (door) {
        door.isClosed = !door.isClosed;
        gs.sharedCooldowns.door = now + 3000; // 3 sec cooldown
      }
    } else if (action.type === 'trigger_trap') {
      if (now < gs.sharedCooldowns.trap) return; // Cooldown active
      const trap = gs.traps.find(t => t.id === action.id);
      if (trap && !trap.isActive) {
        trap.isActive = true;
        trap.activeUntil = now + 3500; // Active for 3.5 seconds
        gs.sharedCooldowns.trap = now + 6000; // 6 sec cooldown
      }
    } else if (action.type === 'radar_scan') {
      if (now < gs.sharedCooldowns.scan) return;
      gs.radarPulseUntil = now + 4000;
      gs.sharedCooldowns.scan = now + 15000;
    }
  });

  socket.on('disconnect', () => {
    if (currentRoomCode) {
      const room = rooms.get(currentRoomCode);
      if (room) {
        room.players.delete(socket.id);
        if (room.hostId === socket.id && room.players.size > 0) {
          room.hostId = room.players.keys().next().value; // Reassign host
        }

        if (room.players.size === 0) {
          if (room.gameLoop) clearInterval(room.gameLoop);
          rooms.delete(currentRoomCode);
        } else {
          broadcastLobbyUpdate(currentRoomCode);
        }
      }
    }
  });
});

function broadcastLobbyUpdate(roomCode) {
  const room = rooms.get(roomCode);
  if (!room) return;

  const playerList = Array.from(room.players.values());
  io.to(roomCode).emit('lobby_update', {
    code: roomCode,
    hostId: room.hostId,
    players: playerList
  });
}

function startGameSimulation(room) {
  room.status = 'playing';

  const nodes = createInitialMapNodes();
  const runnerPlayers = Array.from(room.players.values()).filter(p => p.team === 'runners');
  
  // Spawns
  const spawns = [
    { x: 7.5 * CELL_SIZE, y: 7.2 * CELL_SIZE },
    { x: 8.5 * CELL_SIZE, y: 7.8 * CELL_SIZE }
  ];

  const runners = runnerPlayers.map((p, idx) => ({
    socketId: p.id,
    id: p.id,
    name: p.name,
    x: spawns[idx % spawns.length].x,
    y: spawns[idx % spawns.length].y,
    vx: 0,
    vy: 0,
    radius: 12,
    hp: 100,
    state: 'alive', // 'alive' | 'downed' | 'escaped'
    reviveProgress: 0,
    input: { up: false, down: false, left: false, right: false }
  }));

  room.gameState = {
    timer: 300, // 5 minutes match
    startTime: Date.now(),
    terminalsHackedCount: 0,
    exitUnlocked: false,
    winner: null,
    radarPulseUntil: 0,
    sharedCooldowns: {
      door: 0,
      trap: 0,
      scan: 0
    },
    runners,
    doors: nodes.doors,
    traps: nodes.traps,
    terminals: nodes.terminals,
    exit: nodes.exit
  };

  io.to(room.code).emit('game_started');

  // Start 60 TPS Authoritative Loop
  const TICK_RATE = 60;
  const INTERVAL = 1000 / TICK_RATE;

  room.gameLoop = setInterval(() => {
    updateGamePhysics(room);
    broadcastGameState(room);
  }, INTERVAL);
}

function updateGamePhysics(room) {
  const gs = room.gameState;
  if (!gs || gs.winner) return;

  const now = Date.now();
  const elapsedSec = Math.floor((now - gs.startTime) / 1000);
  gs.timer = Math.max(0, 300 - elapsedSec);

  if (gs.timer <= 0) {
    gs.winner = 'overseers';
    endGameSimulation(room, 'НАДЗИРАТЕЛИ ПОБЕДИЛИ! СИМУЛЯЦИЯ ИСТЕКЛА.');
    return;
  }

  // Update Traps status
  for (const trap of gs.traps) {
    if (trap.isActive && now > trap.activeUntil) {
      trap.isActive = false;
    }
  }

  const speed = 3.5; // Runner speed px per tick

  // 1. Move Alive Runners & Check Traps / Terminal progress
  for (const runner of gs.runners) {
    if (runner.state === 'alive') {
      let vx = 0;
      let vy = 0;
      if (runner.input.up) vy -= speed;
      if (runner.input.down) vy += speed;
      if (runner.input.left) vx -= speed;
      if (runner.input.right) vx += speed;

      // Normalize diagonal movement
      if (vx !== 0 && vy !== 0) {
        vx *= 0.7071;
        vy *= 0.7071;
      }

      moveCircleWithCollisions(runner, vx, vy, gs);

      // Check Active Laser Traps
      for (const trap of gs.traps) {
        if (trap.isActive) {
          if (checkCircleAABBCollision(runner.x, runner.y, runner.radius, trap.x, trap.y, trap.width, trap.height)) {
            runner.hp -= 2.0; // Damage per tick
            if (runner.hp <= 0) {
              runner.hp = 0;
              runner.state = 'downed';
            }
          }
        }
      }

      // Check Terminal Hack Proximity
      for (const term of gs.terminals) {
        if (!term.isHacked) {
          const dx = runner.x - term.x;
          const dy = runner.y - term.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist <= term.radius + runner.radius + 15) {
            term.progress += 0.35; // ~3.5 seconds to hack 100%
            if (term.progress >= 100) {
              term.progress = 100;
              term.isHacked = true;
              gs.terminalsHackedCount++;
              if (gs.terminalsHackedCount >= gs.terminals.length) {
                gs.exitUnlocked = true;
                gs.exit.isOpen = true;
              }
            }
          }
        }
      }

      // Check Exit Reach
      if (gs.exit.isOpen) {
        if (checkCircleAABBCollision(runner.x, runner.y, runner.radius, gs.exit.x, gs.exit.y, gs.exit.width, gs.exit.height)) {
          runner.state = 'escaped';
        }
      }
    }
  }

  // 2. Revive Mechanism (Alive runner standing near Downed runner)
  const downedRunners = gs.runners.filter(r => r.state === 'downed');
  const aliveRunners = gs.runners.filter(r => r.state === 'alive');

  for (const downed of downedRunners) {
    let beingRevived = false;
    for (const helper of aliveRunners) {
      const dx = helper.x - downed.x;
      const dy = helper.y - downed.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist <= 50) {
        beingRevived = true;
        downed.reviveProgress += 0.55; // ~3 seconds to revive
        if (downed.reviveProgress >= 100) {
          downed.state = 'alive';
          downed.hp = 50;
          downed.reviveProgress = 0;
        }
        break;
      }
    }
    if (!beingRevived) {
      downed.reviveProgress = Math.max(0, downed.reviveProgress - 0.5);
    }
  }

  // 3. Win / Loss Condition Checks
  const activeRunners = gs.runners.filter(r => r.state === 'alive' || r.state === 'downed');
  const escapedRunners = gs.runners.filter(r => r.state === 'escaped');

  if (gs.runners.length > 0 && escapedRunners.length === gs.runners.length) {
    gs.winner = 'runners';
    endGameSimulation(room, 'ПОДОПЫТНЫЕ УСПЕШНО СБЕЖАЛИ!');
    return;
  }

  if (activeRunners.length > 0 && activeRunners.every(r => r.state === 'downed')) {
    gs.winner = 'overseers';
    endGameSimulation(room, 'ВСЕ ПОДОПЫТНЫЕ ОБЕЗВРЕЖЕНЫ!');
    return;
  }
}

function broadcastGameState(room) {
  const gs = room.gameState;
  if (!gs) return;

  const now = Date.now();
  const VISION_RADIUS = 160;

  for (const [socketId, player] of room.players.entries()) {
    const socket = io.sockets.sockets.get(socketId);
    if (!socket) continue;

    if (player.team === 'overseers') {
      // Overseers (Hackers) get FULL map layout & entities (Blueprint mode)
      socket.emit('game_state_update', {
        role: 'overseer',
        timer: gs.timer,
        terminalsHackedCount: gs.terminalsHackedCount,
        exitUnlocked: gs.exitUnlocked,
        radarActive: now < gs.radarPulseUntil,
        cooldowns: {
          door: Math.max(0, Math.ceil((gs.sharedCooldowns.door - now) / 1000)),
          trap: Math.max(0, Math.ceil((gs.sharedCooldowns.trap - now) / 1000)),
          scan: Math.max(0, Math.ceil((gs.sharedCooldowns.scan - now) / 1000))
        },
        runners: gs.runners.map(r => ({ id: r.id, name: r.name, x: r.x, y: r.y, hp: r.hp, state: r.state, reviveProgress: r.reviveProgress })),
        doors: gs.doors,
        traps: gs.traps,
        terminals: gs.terminals,
        exit: gs.exit,
        mapGrid: DEFAULT_MAP
      });
    } else {
      // Runners (Blind Maze mode) - SERVER-SIDE FOG OF WAR FILTERING!
      const myRunner = gs.runners.find(r => r.socketId === socketId);
      const rx = myRunner ? myRunner.x : 0;
      const ry = myRunner ? myRunner.y : 0;

      // Filter visible grid walls
      const visibleWalls = [];
      const minCol = Math.max(0, Math.floor((rx - VISION_RADIUS - 50) / CELL_SIZE));
      const maxCol = Math.min(GRID_COLS - 1, Math.ceil((rx + VISION_RADIUS + 50) / CELL_SIZE));
      const minRow = Math.max(0, Math.floor((ry - VISION_RADIUS - 50) / CELL_SIZE));
      const maxRow = Math.min(GRID_ROWS - 1, Math.ceil((ry + VISION_RADIUS + 50) / CELL_SIZE));

      for (let r = minRow; r <= maxRow; r++) {
        for (let c = minCol; c <= maxCol; c++) {
          if (DEFAULT_MAP[r][c] === 1) {
            const wx = c * CELL_SIZE + 25;
            const wy = r * CELL_SIZE + 25;
            if (Math.hypot(wx - rx, wy - ry) <= VISION_RADIUS + 40) {
              visibleWalls.push({ col: c, row: r });
            }
          }
        }
      }

      // Filter visible doors, traps, terminals
      const visibleDoors = gs.doors.filter(d => Math.hypot(d.x + 25 - rx, d.y + 25 - ry) <= VISION_RADIUS + 50);
      const visibleTraps = gs.traps.filter(t => Math.hypot(t.x + 25 - rx, t.y + 25 - ry) <= VISION_RADIUS + 50);
      const visibleTerminals = gs.terminals.filter(t => Math.hypot(t.x - rx, t.y - ry) <= VISION_RADIUS + 50);
      const visibleRunners = gs.runners
        .filter(r => r.socketId === socketId || Math.hypot(r.x - rx, r.y - ry) <= VISION_RADIUS + 30)
        .map(r => ({ id: r.id, name: r.name, x: r.x, y: r.y, hp: r.hp, state: r.state, reviveProgress: r.reviveProgress }));

      const visibleExit = (gs.exit.isOpen && Math.hypot(gs.exit.x + 25 - rx, gs.exit.y + 25 - ry) <= VISION_RADIUS + 60) ? gs.exit : null;

      socket.emit('game_state_update', {
        role: 'runner',
        timer: gs.timer,
        terminalsHackedCount: gs.terminalsHackedCount,
        exitUnlocked: gs.exitUnlocked,
        self: myRunner ? { x: myRunner.x, y: myRunner.y, hp: myRunner.hp, state: myRunner.state } : null,
        runners: visibleRunners,
        visibleWalls,
        doors: visibleDoors,
        traps: visibleTraps,
        terminals: visibleTerminals,
        exit: visibleExit,
        visionRadius: VISION_RADIUS
      });
    }
  }
}

function endGameSimulation(room, reason) {
  if (room.gameLoop) {
    clearInterval(room.gameLoop);
    room.gameLoop = null;
  }
  room.status = 'ended';
  io.to(room.code).emit('game_over', {
    winner: room.gameState.winner,
    reason
  });
}

server.listen(PORT, () => {
  console.log(`[BLIND MAZE SERVER RUNNING ON PORT ${PORT}]`);
});
