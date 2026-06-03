// ===== Socket Connection =====
const socket = io();
let myName = '';
let roomCode = '';
let p1Name = '', p2Name = '';
let iAmP1 = false;
let rpsPicked = false;
let drawDone = false;
let wheelAngle = 0;

// ===== Screen Navigation =====
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  const el = document.getElementById('screen-' + id);
  if (el) el.classList.add('active');
}

// ===== Particles =====
(function() {
  const c = document.getElementById('particles');
  for (let i = 0; i < 20; i++) {
    const d = document.createElement('div');
    const s = Math.random() * 3 + 1;
    d.style.cssText = `position:absolute;left:${Math.random()*100}%;top:${Math.random()*100}%;
      width:${s}px;height:${s}px;
      background:${['#FF6B9D','#C44BFF','#4BC9FF','#FFD700'][i%4]};
      border-radius:50%;opacity:${Math.random()*0.3+0.1};
      animation:float ${Math.random()*10+8}s linear infinite;animation-delay:${Math.random()*5}s`;
    c.appendChild(d);
  }
})();
const ps = document.createElement('style');
ps.textContent = `@keyframes float{0%{transform:translateY(0)}100%{transform:translateY(-100vh)}}`;
document.head.appendChild(ps);

// ===== Confetti =====
function fireConfetti(count = 25) {
  const colors = ['#FF6B9D','#C44BFF','#4BC9FF','#FFD700','#FF6B6B','#69DB7C'];
  for (let i = 0; i < count; i++) {
    const el = document.createElement('div');
    el.className = 'confetti-piece';
    el.style.cssText = `left:${Math.random()*100}%;background:${colors[i%colors.length]};
      width:${Math.random()*8+4}px;height:${Math.random()*10+4}px;
      border-radius:${Math.random()>.5?'50%':'2px'};
      animation-duration:${Math.random()*2+2}s;animation-delay:${Math.random()*0.3}s`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3500);
  }
}

// ===== Dog Click =====
document.addEventListener('DOMContentLoaded', () => {
  const dog = document.getElementById('welcome-dog');
  if (dog) dog.addEventListener('click', () => {
    const svg = dog.querySelector('.dog-svg');
    svg.style.transition = 'transform 0.15s';
    svg.style.transform = 'scale(1.3) rotate(10deg)';
    setTimeout(() => svg.style.transform = 'scale(1) rotate(-10deg)', 150);
    setTimeout(() => svg.style.transform = 'scale(1.2) rotate(5deg)', 300);
    setTimeout(() => svg.style.transform = 'scale(1) rotate(0deg)', 450);
    fireConfetti(12);
  });
});

// ===== Name =====
let namePendingAction = null;

function checkName(action) {
  if (!myName) {
    namePendingAction = action;
    document.getElementById('my-name').value = '';
    showScreen('name');
    return false;
  }
  return true;
}

function confirmName() {
  const name = document.getElementById('my-name').value.trim();
  if (!name) { alert('请输入你的名字'); return; }
  myName = name;
  if (namePendingAction) {
    const fn = namePendingAction;
    namePendingAction = null;
    fn();
  }
}

// ===== Room: Create =====
function createRoom() {
  if (!checkName(() => createRoom())) return;
  socket.emit('create_room', myName);
}

function joinRoom() {
  const code = document.getElementById('room-code-input').value.trim().toUpperCase();
  if (code.length !== 4) {
    document.getElementById('join-error').textContent = '请输入4位房间号';
    return;
  }
  socket.emit('join_room', { code, name: myName });
}

function showJoin() {
  if (!checkName(() => showJoin())) return;
  document.getElementById('room-code-input').value = '';
  document.getElementById('join-error').textContent = '';
  showScreen('join');
}

// ===== Socket Events =====
socket.on('room_created', (code) => {
  roomCode = code;
  document.getElementById('room-code-display').textContent = code;
  showScreen('create');
});

socket.on('room_joined', (code) => {
  roomCode = code;
});

socket.on('error', (msg) => {
  document.getElementById('join-error').textContent = msg;
  setTimeout(() => { document.getElementById('join-error').textContent = ''; }, 3000);
});

socket.on('players_info', (names) => {
  p1Name = names[0];
  p2Name = names[1];
  iAmP1 = myName === p1Name;
});

socket.on('game_ready', () => {
  document.getElementById('game-intro-text').textContent = `${p1Name} VS ${p2Name}`;
  showScreen('games');
});

// ===== Game Selection =====
function emitGameChoice(game) {
  socket.emit('game_choice', { code: roomCode, game });
}

socket.on('start_game', (game) => {
  switch (game) {
    case 'rps': initRPS(); break;
    case 'dice': initDice(); break;
    case 'guess': initGuess(); break;
    case 'wheel': initWheel(); break;
    case 'draw': initDraw(); break;
  }
});

// ===== RPS =====
function initRPS() {
  rpsPicked = false;
  document.getElementById('rps-p1-name').textContent = p1Name;
  document.getElementById('rps-p2-name').textContent = p2Name;
  document.getElementById('rps-p1-score').textContent = '0';
  document.getElementById('rps-p2-score').textContent = '0';
  document.getElementById('rps-my-choice').textContent = '⏳';
  document.getElementById('rps-their-choice').textContent = '⏳';
  document.getElementById('rps-result').textContent = '请选择出手！';
  document.getElementById('rps-choices').style.pointerEvents = 'auto';
  document.getElementById('rps-choices').style.opacity = '1';
  showScreen('rps');
}

function rpsPick(choice) {
  if (rpsPicked) return;
  rpsPicked = true;
  document.getElementById('rps-choices').style.pointerEvents = 'none';
  document.getElementById('rps-choices').style.opacity = '0.5';
  const icons = { rock:'✊', paper:'✋', scissors:'✌️' };
  document.getElementById('rps-my-choice').textContent = icons[choice];
  socket.emit('rps_choice', { code: roomCode, choice });
}

socket.on('rps_result', (data) => {
  const icons = { rock:'✊', paper:'✋', scissors:'✌️' };
  const myIdx = iAmP1 ? 'p1' : 'p2';
  const theirIdx = iAmP1 ? 'p2' : 'p1';
  const myChoice = myIdx === 'p1' ? data.c1 : data.c2;
  const theirChoice = myIdx === 'p1' ? data.c2 : data.c1;
  document.getElementById('rps-my-choice').textContent = icons[myChoice] || '⏳';
  document.getElementById('rps-their-choice').textContent = icons[theirChoice] || '⏳';
  document.getElementById('rps-p1-score').textContent = data.round.p1;
  document.getElementById('rps-p2-score').textContent = data.round.p2;

  if (data.gameOver) {
    document.getElementById('rps-result').textContent = `🏆 ${data.winner} 赢得比赛！`;
    fireConfetti(30);
  } else {
    const isMyWin = (myIdx === 'p1' && data.round.p1 > (data.round.p2 - (data.gameOver ? 0 : 0))) ||
                     (myIdx === 'p2' && data.round.p2 > (data.round.p1 - (data.gameOver ? 0 : 0)));
    if (data.c1 === data.c2) document.getElementById('rps-result').textContent = '😅 平局！再来！';
    else if (myChoice === theirChoice) document.getElementById('rps-result').textContent = '😅 平局！再来！';
    else {
      // Determine current round winner
      const beat = { rock:'scissors', paper:'rock', scissors:'paper' };
      if (beat[myChoice] === theirChoice) document.getElementById('rps-result').textContent = '🎉 你赢了这局！';
      else document.getElementById('rps-result').textContent = '😅 对方赢了这局！';
    }
    setTimeout(() => {
      rpsPicked = false;
      document.getElementById('rps-my-choice').textContent = '⏳';
      document.getElementById('rps-their-choice').textContent = '⏳';
      document.getElementById('rps-choices').style.pointerEvents = 'auto';
      document.getElementById('rps-choices').style.opacity = '1';
    }, 1500);
  }
});

// ===== DICE =====
function initDice() {
  document.getElementById('dice-p1-label').textContent = p1Name;
  document.getElementById('dice-p2-label').textContent = p2Name;
  document.getElementById('dice-1').textContent = '⚀';
  document.getElementById('dice-2').textContent = '⚀';
  document.getElementById('dice-status').textContent = '点击按钮摇骰子！';
  document.getElementById('dice-result').textContent = '';
  document.getElementById('dice-roll-btn').style.display = 'block';
  document.getElementById('dice-roll-btn').disabled = false;
  document.getElementById('dice-roll-btn').querySelector('span').textContent = '🎲 摇骰子！';
  showScreen('dice');
}

function emitRollDice() {
  socket.emit('roll_dice', { code: roomCode });
}

socket.on('dice_rolling', () => {
  const btn = document.getElementById('dice-roll-btn');
  btn.disabled = true;
  btn.querySelector('span').textContent = '🎲 摇动中...';
  document.getElementById('dice-status').textContent = '摇动中...';
  document.getElementById('dice-1').className = 'dice rolling';
  document.getElementById('dice-2').className = 'dice rolling';
});

const DICE_FACES = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

socket.on('dice_result', (data) => {
  document.getElementById('dice-1').className = 'dice';
  document.getElementById('dice-2').className = 'dice';
  document.getElementById('dice-1').textContent = DICE_FACES[data.v1];
  document.getElementById('dice-2').textContent = DICE_FACES[data.v2];

  if (data.winner) {
    document.getElementById('dice-status').textContent = `🎉 ${data.winner} 赢了！`;
    fireConfetti(25);
  } else {
    document.getElementById('dice-status').textContent = '😅 平局！';
    document.getElementById('dice-roll-btn').disabled = false;
    document.getElementById('dice-roll-btn').querySelector('span').textContent = '🎲 再摇一次！';
  }
});

// ===== Number Guess =====
let guessCanSet = false;

function initGuess() {
  guessCanSet = true;
  const isSetter = iAmP1;
  document.getElementById('guess-set-phase').style.display = isSetter ? 'block' : 'none';
  document.getElementById('guess-play-phase').style.display = 'none';
  document.getElementById('guess-set-input').value = '';
  document.getElementById('guess-result').textContent = '';
  document.getElementById('guess-history').innerHTML = '';
  document.getElementById('guess-set-hint').textContent = '请输入1-100的数字让对方猜';
  document.getElementById('guess-input').disabled = false;
  document.getElementById('guess-status').textContent = isSetter ? '你设定数字' : '对方正在设定数字...';
  showScreen('guess');
}

function emitSetNumber() {
  const val = parseInt(document.getElementById('guess-set-input').value);
  if (isNaN(val) || val < 1 || val > 100) { alert('请输入1-100之间的数字'); return; }
  guessCanSet = false;
  socket.emit('guess_set_number', { code: roomCode, number: val });
}

socket.on('guess_number_set', (data) => {
  document.getElementById('guess-set-phase').style.display = 'none';
  document.getElementById('guess-play-phase').style.display = 'block';
  document.getElementById('guess-status').textContent = data.setter === myName ?
    '数字已设定，等待对方猜...' : `${data.setter}已设定数字，猜吧！`;
  document.getElementById('guess-hint-text').textContent = '范围 1 - 100';
  if (data.setter !== myName) document.getElementById('guess-input').focus();
});

socket.on('guess_hint', (data) => {
  const history = document.getElementById('guess-history');
  const item = document.createElement('div');
  item.className = 'guess-history-item';
  if (data.hint === 'low') { item.textContent = `${data.number} — 太小了`; item.classList.add('low'); }
  else { item.textContent = `${data.number} — 太大了`; item.classList.add('high'); }
  history.appendChild(item);
  document.getElementById('guess-hint-text').textContent = `范围 ${data.low} - ${data.high}`;
});

socket.on('guess_correct', (data) => {
  document.getElementById('guess-hint-text').textContent = `🎉 猜中了！就是 ${data.number}`;
  document.getElementById('guess-status').textContent = `🎉 ${data.guesser} 猜中了！`;
  document.getElementById('guess-result').textContent = data.guesser === myName ? '🎉 你猜对了！' : `😅 ${data.guesser} 猜对了`;
  document.getElementById('guess-input').disabled = true;
  fireConfetti(25);
});

function emitMakeGuess() {
  const val = parseInt(document.getElementById('guess-input').value);
  if (isNaN(val) || val < 1 || val > 100) { alert('请输入1-100之间的数字'); return; }
  document.getElementById('guess-input').value = '';
  socket.emit('guess_make', { code: roomCode, number: val });
}

// ===== Wheel =====
function initWheel() {
  wheelAngle = 0;
  document.getElementById('wheel-status').textContent = '点击旋转！转到谁谁赢';
  document.getElementById('wheel-result').textContent = '';
  document.getElementById('wheel-spin-btn').style.display = 'block';
  document.getElementById('wheel-spin-btn').disabled = false;
  document.getElementById('wheel-spin-btn').querySelector('span').textContent = '🎡 旋转！';
  drawWheel2(p1Name, p2Name, 0);
  showScreen('wheel');
}

function drawWheel2(p1, p2, angle) {
  const canvas = document.getElementById('wheel-canvas');
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height, cx = w/2, cy = h/2, r = 140;
  ctx.clearRect(0, 0, w, h);
  const segs = [
    { label: p1, color: '#FF6B9D' },
    { label: p2, color: '#4BC9FF' }
  ];
  const arc = 2 * Math.PI / segs.length;
  segs.forEach((seg, i) => {
    const sa = angle + i * arc;
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, sa, sa + arc); ctx.closePath();
    ctx.fillStyle = seg.color; ctx.fill();
    ctx.strokeStyle = '#0a0a1a'; ctx.lineWidth = 3; ctx.stroke();
    const ma = sa + arc / 2;
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(seg.label, cx + r * 0.6 * Math.cos(ma), cy + r * 0.6 * Math.sin(ma));
  });
  ctx.beginPath(); ctx.arc(cx, cy, 20, 0, 2 * Math.PI);
  ctx.fillStyle = '#0a0a1a'; ctx.fill();
  ctx.strokeStyle = '#C44BFF'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx-10, cy-r-8); ctx.lineTo(cx+10, cy-r-8); ctx.lineTo(cx, cy-r+18); ctx.closePath();
  ctx.fillStyle = '#FFD700'; ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
}

function emitSpinWheel() {
  socket.emit('spin_wheel', { code: roomCode });
}

socket.on('wheel_spinning', (data) => {
  const btn = document.getElementById('wheel-spin-btn');
  btn.disabled = true;
  btn.querySelector('span').textContent = '🎡 转动中...';
  document.getElementById('wheel-status').textContent = '转盘转动中...';
  const targetAngle = wheelAngle + data.totalAngle;
  const dur = 2500;
  const start = performance.now();
  const sa = wheelAngle;
  function animate(now) {
    const p = Math.min((now - start) / dur, 1);
    wheelAngle = sa + data.totalAngle * (1 - Math.pow(1 - p, 3));
    drawWheel2(data.p1, data.p2, wheelAngle);
    if (p < 1) requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
});

socket.on('wheel_result', (data) => {
  document.getElementById('wheel-status').textContent = `🎉 ${data.winner} 赢了！`;
  fireConfetti(25);
});

// ===== Draw =====
function initDraw() {
  drawDone = false;
  document.getElementById('draw-status').textContent = '点击你的签！';
  document.getElementById('draw-result').textContent = '';
  document.getElementById('draw-my-box').classList.remove('disabled');
  document.getElementById('draw-my-stick').className = 'draw-stick';
  document.getElementById('draw-my-stick').style.height = '150px';
  document.getElementById('draw-their-stick').className = 'draw-stick';
  document.getElementById('draw-their-stick').style.height = '150px';
  document.getElementById('draw-their-box').classList.add('disabled');
  document.getElementById('draw-my-label').textContent = '我的签';
  document.getElementById('draw-their-label').textContent = 'TA的签';
  showScreen('draw');
}

function emitDrawStick() {
  if (drawDone) return;
  socket.emit('draw_stick', { code: roomCode });
}

socket.on('draw_result', (data) => {
  if (data.player === myName) {
    const s = document.getElementById('draw-my-stick');
    s.className = 'draw-stick ' + (data.isShort ? 'short revealed' : 'revealed');
    document.getElementById('draw-my-box').classList.add('disabled');
    document.getElementById('draw-my-label').textContent = data.isShort ? '😅 短签！' : '✅ 长签';
    document.getElementById('draw-status').textContent = '等待对方抽签...';
  } else {
    const s = document.getElementById('draw-their-stick');
    s.className = 'draw-stick ' + (data.isShort ? 'short revealed' : 'revealed');
    document.getElementById('draw-their-label').textContent = data.isShort ? '😅 短签！' : '✅ 长签';
  }
});

socket.on('draw_final', (data) => {
  drawDone = true;
  document.getElementById('draw-status').textContent = `🎉 ${data.winner} 赢了！`;
  fireConfetti(25);
});

// ===== Game Over =====
socket.on('game_over', (data) => {
  document.getElementById('winner-name').textContent = data.winner;
  document.getElementById('loser-name').textContent = data.loser;
  document.getElementById('result-q-cat').textContent = data.question.category;
  document.getElementById('result-q-text').textContent = data.question.text;
  document.getElementById('result-question-card').style.display = 'block';
  showScreen('result');
  fireConfetti(30);

  setTimeout(() => {
    document.getElementById('question-category').textContent = data.question.category;
    document.getElementById('question-text').textContent = data.question.text;
    document.getElementById('question-asker').textContent = data.winner;
    document.getElementById('question-answerer').textContent = data.loser;
    showScreen('question');
  }, 3000);
});

// ===== Play Again =====
function emitPlayAgain() {
  socket.emit('play_again', { code: roomCode });
}

socket.on('back_to_games', () => {
  document.getElementById('result-question-card').style.display = 'none';
  document.getElementById('guess-input').disabled = false;
  showScreen('games');
});
