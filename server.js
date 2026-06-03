const express = require('express');
const path = require('path');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ===== Game Rooms =====
const rooms = {};
const QUESTION_BANK = require('./public/questions.js').QUESTION_BANK;

function genCode() {
  return Math.random().toString(36).substring(2, 6).toUpperCase();
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

io.on('connection', (socket) => {
  console.log('Connected:', socket.id);

  // CREATE ROOM
  socket.on('create_room', (name) => {
    const code = genCode();
    rooms[code] = {
      code,
      players: [{ id: socket.id, name, ready: false }],
      gameState: null,
      usedQuestions: new Set(),
      turn: 0
    };
    socket.join(code);
    socket.emit('room_created', code);
    console.log(`Room ${code} created by ${name}`);
  });

  // JOIN ROOM
  socket.on('join_room', ({ code, name }) => {
    const rc = code.toUpperCase();
    const room = rooms[rc];
    if (!room) return socket.emit('error', '房间不存在，请检查房间号');
    if (room.players.length >= 2) return socket.emit('error', '房间已满');
    if (room.players.find(p => p.id === socket.id)) return;

    room.players.push({ id: socket.id, name, ready: false });
    socket.join(rc);
    socket.emit('room_joined', rc);

    // Notify both players
    io.to(rc).emit('players_info', room.players.map(p => p.name));
    io.to(rc).emit('game_ready', rc);
    console.log(`${name} joined room ${rc}`);
  });

  // GET QUESTIONS (for client)
  socket.on('get_questions', () => {
    socket.emit('question_bank', QUESTION_BANK);
  });

  // ROCK PAPER SCISSORS
  socket.on('rps_choice', ({ code, choice }) => {
    const room = rooms[code];
    if (!room) return;
    if (!room.gameState) room.gameState = { game: 'rps', choices: {}, round: { p1: 0, p2: 0 }, total: 0 };

    const gs = room.gameState;
    gs.choices[socket.id] = choice;

    if (Object.keys(gs.choices).length === 2) {
      const [p1, p2] = room.players;
      const c1 = gs.choices[p1.id];
      const c2 = gs.choices[p2.id];

      let result;
      if (c1 === c2) result = 'draw';
      else if (
        (c1 === 'rock' && c2 === 'scissors') ||
        (c1 === 'paper' && c2 === 'rock') ||
        (c1 === 'scissors' && c2 === 'paper')
      ) result = 'p1';
      else result = 'p2';

      gs.total++;
      if (result === 'p1') gs.round.p1++;
      else if (result === 'p2') gs.round.p2++;

      const winner = gs.round.p1 >= 2 ? p1.id : gs.round.p2 >= 2 ? p2.id : null;
      const wName = winner === p1.id ? p1.name : p2.name;

      io.to(code).emit('rps_result', {
        c1, c2,
        p1: p1.name, p2: p2.name,
        round: gs.round,
        winner: wName,
        gameOver: !!winner
      });

      if (winner) {
        const loserId = room.players.find(p => p.id !== winner).id;
        setTimeout(() => {
          const q = getQuestion(room);
          io.to(code).emit('game_over', {
            winner: wName,
            loser: room.players.find(p => p.id === loserId).name,
            question: q
          });
        }, 1000);
      } else {
        gs.choices = {};
      }
    }
  });

  // DICE
  socket.on('roll_dice', ({ code }) => {
    const room = rooms[code];
    if (!room) return;
    if (room.gameState?.rolling) return;
    if (!room.gameState) room.gameState = { game: 'dice', rolling: false };

    room.gameState.rolling = true;
    const v1 = Math.floor(Math.random() * 6) + 1;
    const v2 = Math.floor(Math.random() * 6) + 1;
    const [p1, p2] = room.players;

    io.to(code).emit('dice_rolling');
    setTimeout(() => {
      room.gameState.rolling = false;
      let winner = null;
      if (v1 > v2) winner = p1.name;
      else if (v2 > v1) winner = p2.name;

      io.to(code).emit('dice_result', { v1, v2, p1: p1.name, p2: p2.name, winner });

      if (winner) {
        const loser = winner === p1.name ? p2.name : p1.name;
        setTimeout(() => {
          const q = getQuestion(room);
          io.to(code).emit('game_over', { winner, loser, question: q });
        }, 1000);
      }
    }, 1500);
  });

  // NUMBER GUESS
  socket.on('guess_set_number', ({ code, number }) => {
    const room = rooms[code];
    if (!room) return;
    room.gameState = { game: 'guess', target: number, low: 1, high: 100 };
    const setter = room.players.find(p => p.id === socket.id);
    io.to(code).emit('guess_number_set', { setter: setter?.name });
  });

  socket.on('guess_make', ({ code, number }) => {
    const room = rooms[code];
    if (!room || !room.gameState) return;
    const gs = room.gameState;
    const guesser = room.players.find(p => p.id === socket.id);

    if (number === gs.target) {
      const setter = room.players.find(p => p.id !== socket.id);
      io.to(code).emit('guess_correct', {
        guesser: guesser?.name,
        setter: setter?.name,
        number
      });
      setTimeout(() => {
        const q = getQuestion(room);
        io.to(code).emit('game_over', {
          winner: guesser?.name,
          loser: setter?.name,
          question: q
        });
      }, 1000);
    } else {
      let hint = number < gs.target ? 'low' : 'high';
      if (hint === 'low') gs.low = Math.max(gs.low, number + 1);
      else gs.high = Math.min(gs.high, number - 1);
      io.to(code).emit('guess_hint', {
        number, hint, low: gs.low, high: gs.high
      });
    }
  });

  // WHEEL
  socket.on('spin_wheel', ({ code }) => {
    const room = rooms[code];
    if (!room) return;
    if (room.gameState?.spinning) return;
    if (!room.gameState) room.gameState = { game: 'wheel', spinning: false };

    room.gameState.spinning = true;
    const winnerIdx = Math.random() < 0.5 ? 0 : 1;
    const [p1, p2] = room.players;
    const winner = winnerIdx === 0 ? p1.name : p2.name;
    const loser = winnerIdx === 0 ? p2.name : p1.name;
    const totalAngle = Math.random() * 2 * Math.PI + 4 * Math.PI;

    io.to(code).emit('wheel_spinning', { totalAngle, p1: p1.name, p2: p2.name });
    setTimeout(() => {
      room.gameState.spinning = false;
      io.to(code).emit('wheel_result', { winner });
      setTimeout(() => {
        const q = getQuestion(room);
        io.to(code).emit('game_over', { winner, loser, question: q });
      }, 1000);
    }, 2500);
  });

  // DRAW
  socket.on('draw_stick', ({ code }) => {
    const room = rooms[code];
    if (!room) return;
    if (!room.gameState) {
      const short = Math.random() < 0.5 ? 0 : 1;
      room.gameState = { game: 'draw', short, drawn: {} };
    }
    const gs = room.gameState;
    if (gs.drawn[socket.id]) return;
    const idx = room.players.findIndex(p => p.id === socket.id);
    const isShort = idx === gs.short;
    gs.drawn[socket.id] = true;

    io.to(code).emit('draw_result', {
      player: room.players[idx].name,
      isShort
    });

    if (Object.keys(gs.drawn).length === 2) {
      const [p1, p2] = room.players;
      const winner = gs.short === 0 ? p2.name : p1.name;
      const loser = gs.short === 0 ? p1.name : p2.name;
      setTimeout(() => {
        io.to(code).emit('draw_final', { winner, loser });
        setTimeout(() => {
          const q = getQuestion(room);
          io.to(code).emit('game_over', { winner, loser, question: q });
        }, 1000);
      }, 800);
    }
  });

  // GAME CHOICE - player selected a game
  socket.on('game_choice', ({ code, game }) => {
    io.to(code).emit('start_game', game);
  });

  // PLAY AGAIN
  socket.on('play_again', ({ code }) => {
    const room = rooms[code];
    if (room) {
      room.gameState = null;
      io.to(code).emit('back_to_games');
    }
  });

  // DISCONNECT
  socket.on('disconnect', () => {
    for (const code in rooms) {
      const room = rooms[code];
      const idx = room.players.findIndex(p => p.id === socket.id);
      if (idx !== -1) {
        io.to(code).emit('player_left', room.players[idx].name);
        room.players.splice(idx, 1);
        if (room.players.length === 0) delete rooms[code];
        break;
      }
    }
  });
});

function getQuestion(room) {
  const available = QUESTION_BANK
    .map((q, i) => ({ q, i }))
    .filter(({ i }) => !room.usedQuestions.has(i));
  if (available.length === 0) room.usedQuestions.clear();
  const remaining = QUESTION_BANK
    .map((q, i) => ({ q, i }))
    .filter(({ i }) => !room.usedQuestions.has(i));
  const pick = remaining[Math.floor(Math.random() * remaining.length)];
  room.usedQuestions.add(pick.i);
  return pick.q;
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  ✨ 真心话大冒险 ✨`);
  console.log(`  ────────────────────`);
  console.log(`  本机: http://localhost:${PORT}`);
  const os = require('os');
  Object.values(os.networkInterfaces()).forEach(ifaces => {
    ifaces?.forEach(iface => {
      if (!iface.internal && iface.family === 'IPv4') {
        console.log(`  手机: http://${iface.address}:${PORT}`);
      }
    });
  });
  console.log(`  ────────────────────`);
  console.log(`  两人各自在手机上打开网址，一个人创房间，另一个人加入！\n`);
});
