'use strict';
const $ = (id) => document.getElementById(id);
const canvas = $('game'), ctx = canvas.getContext('2d');
const W = 1000, H = 380, GROUND = 300;

let ws, CFG = null, mySide = null, state = null, gameOver = false;
const view = new Map(); // id -> interpolated screen x

// ---------- networking ----------
function connect() {
  gameOver = false;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}`);
  ws.onopen = () => setOverlay('Age of War — 2 Player', 'Waiting for an opponent…');
  ws.onclose = () => { if (!gameOver) setOverlay('Disconnected', 'Connection lost.', 'Reconnect'); };
  ws.onmessage = (e) => handle(JSON.parse(e.data));
}

function handle(m) {
  if (m.t === 'waiting') setOverlay('Age of War — 2 Player', 'Waiting for an opponent…');
  else if (m.t === 'start') { CFG = m.config; mySide = m.side; buildUI(); hideOverlay(); }
  else if (m.t === 'state') { state = m; refreshUI(); }
  else if (m.t === 'over') { gameOver = true; setOverlay(m.win ? 'Victory! 🏆' : 'Defeat', m.win ? 'You destroyed the enemy base.' : 'Your base was destroyed.', 'Play again'); }
  else if (m.t === 'oppLeft') { gameOver = true; setOverlay('Opponent left', 'Your opponent disconnected.', 'Find new game'); }
}

const sendCmd = (o) => ws && ws.readyState === 1 && ws.send(JSON.stringify(o));

// ---------- UI ----------
function buildUI() {
  const uw = $('unitBtns'); uw.innerHTML = '';
  for (const key in CFG.UNITS) {
    const u = CFG.UNITS[key];
    const b = document.createElement('button');
    b.className = 'btn'; b.dataset.unit = key;
    b.innerHTML = `${u.name}<span class="c">${u.cost}g</span>`;
    b.onclick = () => sendCmd({ t: 'queue', unit: key });
    uw.appendChild(b);
  }
  const tw = $('turretBtns'); tw.innerHTML = '';
  for (const key in CFG.TURRETS) {
    const t = CFG.TURRETS[key];
    const b = document.createElement('button');
    b.className = 'btn'; b.dataset.turret = key;
    b.innerHTML = `${t.name}<span class="c">${t.cost}g</span>`;
    b.onclick = () => sendCmd({ t: 'turret', kind: key });
    tw.appendChild(b);
  }
  $('evolveBtn').onclick = () => sendCmd({ t: 'evolve' });
}

function refreshUI() {
  const me = state[mySide], foe = state[mySide === 'A' ? 'B' : 'A'];
  $('gold').textContent = me.gold;
  $('xp').textContent = me.xp;
  $('age').textContent = CFG.AGES[me.age];
  $('myBaseBar').style.width = (me.baseHP / CFG.BASE_HP * 100) + '%';
  $('foeBaseBar').style.width = (foe.baseHP / CFG.BASE_HP * 100) + '%';
  $('queueInfo').textContent = `(${me.queue}/${CFG.QUEUE_MAX} queued)`;
  $('turretInfo').textContent = `(${me.turrets.length}/${CFG.TURRET_SLOTS} slots)`;

  document.querySelectorAll('[data-unit]').forEach((b) => {
    const u = CFG.UNITS[b.dataset.unit];
    b.style.display = u.age <= me.age ? '' : 'none';
    b.disabled = me.gold < u.cost || me.queue >= CFG.QUEUE_MAX;
  });
  document.querySelectorAll('[data-turret]').forEach((b) => {
    const t = CFG.TURRETS[b.dataset.turret];
    b.style.display = t.age <= me.age ? '' : 'none';
    b.disabled = me.gold < t.cost || me.turrets.length >= CFG.TURRET_SLOTS;
  });
  const ev = $('evolveBtn');
  if (me.age >= CFG.EVOLVE_XP.length) { ev.textContent = 'Max Age'; ev.disabled = true; }
  else { const need = CFG.EVOLVE_XP[me.age]; ev.textContent = `Evolve (${need} xp)`; ev.disabled = me.xp < need; }
}

function setOverlay(title, text, btn) {
  $('ovTitle').textContent = title; $('ovText').textContent = text;
  const b = $('ovBtn');
  if (btn) { b.style.display = ''; b.textContent = btn; b.onclick = () => { hideOverlay(); if (ws.readyState !== 1) connect(); else if (gameOver) connect(); }; }
  else b.style.display = 'none';
  $('overlay').classList.remove('hidden');
}
const hideOverlay = () => $('overlay').classList.add('hidden');

// ---------- rendering ----------
function screenX(u) { return u.s === mySide ? u.p : W - u.p; }

function draw() {
  ctx.clearRect(0, 0, W, H);
  // sky + ground
  ctx.fillStyle = '#121a27'; ctx.fillRect(0, 0, W, GROUND);
  ctx.fillStyle = '#1c2a1c'; ctx.fillRect(0, GROUND, W, H - GROUND);
  ctx.fillStyle = '#27361f'; ctx.fillRect(0, GROUND, W, 4);

  // bases
  drawBase(0, true);
  drawBase(W, false);

  if (state) {
    // turrets
    const me = state[mySide], foe = state[mySide === 'A' ? 'B' : 'A'];
    drawTurrets(me.turrets, true);
    drawTurrets(foe.turrets, false);

    // units (interpolated)
    const seen = new Set();
    for (const u of state.units) {
      seen.add(u.id);
      const tx = screenX(u);
      let cur = view.get(u.id);
      if (cur === undefined) cur = tx;
      cur += (tx - cur) * 0.35;
      view.set(u.id, cur);
      drawUnit(u, cur);
    }
    for (const id of view.keys()) if (!seen.has(id)) view.delete(id);
  }
  requestAnimationFrame(draw);
}

function drawBase(x, mine) {
  const w = 60, left = mine ? x : x - w;
  ctx.fillStyle = mine ? '#1f3a5c' : '#5c2420';
  ctx.fillRect(left, GROUND - 90, w, 90);
  ctx.fillStyle = mine ? '#2a4f7d' : '#7d302a';
  ctx.fillRect(left, GROUND - 90, w, 14);
}

function drawTurrets(turrets, mine) {
  turrets.forEach((t, i) => {
    const baseLeft = mine ? 6 : W - 6;
    const x = mine ? baseLeft + 16 : baseLeft - 16;
    const y = GROUND - 96 - i * 22;
    ctx.fillStyle = t.flash ? '#fff2a8' : (mine ? '#5aa0ff' : '#ff8a82');
    ctx.fillRect(x - 7, y - 7, 14, 14);
    ctx.fillStyle = '#0b0f17'; ctx.fillRect(mine ? x + 5 : x - 11, y - 3, 6, 6);
  });
}

function drawUnit(u, x) {
  const mine = u.s === mySide;
  const spec = CFG.UNITS[u.ty];
  const r = Math.min(26, 8 + Math.sqrt(spec.hp) * 0.30);
  const col = mine ? '#3da5ff' : '#ff5d52';
  const y = GROUND - r;
  // body
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.fillRect(mine ? x + r - 4 : x - r, y - 2, 4, 4); // facing dot
  // firing beam for ranged
  if (u.f) {
    ctx.strokeStyle = mine ? 'rgba(120,200,255,.8)' : 'rgba(255,150,140,.8)';
    ctx.lineWidth = 2; ctx.beginPath();
    const dir = mine ? 1 : -1;
    ctx.moveTo(x + dir * r, y); ctx.lineTo(x + dir * (r + spec.range * 0.5), y - 6); ctx.stroke();
  }
  // hp bar
  const bw = r * 2, hp = Math.max(0, u.h / u.m);
  ctx.fillStyle = '#0b0f17'; ctx.fillRect(x - bw / 2, y - r - 8, bw, 4);
  ctx.fillStyle = hp > .5 ? '#6fdc8c' : hp > .25 ? '#ffcb45' : '#ff5d52';
  ctx.fillRect(x - bw / 2, y - r - 8, bw * hp, 4);
}

// keyboard: 1-8 queue units, q-r turrets, e evolve
window.addEventListener('keydown', (e) => {
  if (!CFG || !state) return;
  const ukeys = Object.keys(CFG.UNITS), tkeys = Object.keys(CFG.TURRETS);
  if (/[1-8]/.test(e.key)) { const k = ukeys[+e.key - 1]; if (k) sendCmd({ t: 'queue', unit: k }); }
  else if (e.key === 'e') sendCmd({ t: 'evolve' });
  else { const map = { q: 0, w: 1, r: 2, t: 3 }; if (e.key in map && tkeys[map[e.key]]) sendCmd({ t: 'turret', kind: tkeys[map[e.key]] }); }
});

connect();
requestAnimationFrame(draw);
