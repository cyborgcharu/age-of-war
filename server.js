const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const { CONFIG, income } = require('./config');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const { W, BASE_HP, POP_CAP, SPACING, SPAWN_CD, QUEUE_MAX, TURRET_SLOTS,
        START_GOLD, EVOLVE_XP, UNITS, TURRETS } = CONFIG;
const TICK = 1000 / 30;

// ---------- static file server ----------
const MIME = { '.html': 'text/html', '.js': 'application/javascript',
  '.css': 'text/css', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
  let url = req.url.split('?')[0];
  if (url === '/') url = '/index.html';
  const file = path.join(PUBLIC, path.normalize(url).replace(/^(\.\.[/\\])+/, ''));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'text/plain' });
    res.end(data);
  });
});

// ---------- game ----------
let nextId = 1;

function newPlayer(ws) {
  return {
    ws, side: null, gold: START_GOLD, xp: 0, age: 0, baseHP: BASE_HP,
    queue: [], spawnTimer: 0, turrets: [], units: [], name: '',
  };
}

function send(ws, obj) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
}

function frontmost(units) {            // enemy unit closest to my base = max p alive
  let best = null;
  for (const u of units) if (u.hp > 0 && (!best || u.p > best.p)) best = u;
  return best;
}

// move + fight all of `self` units against `foe`
function stepSide(self, foe, dt) {
  // front-to-back so spacing chains correctly
  const list = self.units.slice().sort((a, b) => b.p - a.p);
  let ahead = null;
  for (const u of list) {
    if (u.hp <= 0) continue;
    const target = frontmost(foe.units);          // current frontmost (handles mid-tick deaths)
    const tp = target ? target.p : 0;             // base sits at enemy p = 0
    const gap = W - u.p - tp;                     // screen distance to target
    // movement limit
    let limit = W;
    if (ahead) limit = Math.min(limit, ahead.p - SPACING);
    limit = Math.min(limit, W - tp - u.range);    // stop at weapon range
    const np = Math.min(u.p + u.speed * dt, limit);
    if (np > u.p) u.p = np;
    ahead = u;
    // attack
    u.cd -= dt;
    if (gap <= u.range + 0.5) {
      u.firing = !u.melee;
      if (u.cd <= 0) {
        u.cd = u.cdMax;
        if (target) {
          target.hp -= u.dmg;
          if (target.hp <= 0) { self.gold += target.reward; self.xp += target.reward; }
        } else {
          foe.baseHP -= u.dmg;
        }
      }
    } else u.firing = false;
  }
  // clear the dead
  foe.units = foe.units.filter((x) => x.hp > 0);
}

function stepTurrets(self, foe, dt) {
  for (const t of self.turrets) {
    const spec = TURRETS[t.kind];
    t.cd -= dt;
    if (t.flash > 0) t.flash -= dt;
    // turret guards my base (screenX 0). enemy screenX = W - p; in range if <= spec.range
    let tgt = null;
    for (const e of foe.units) {
      if (e.hp <= 0) continue;
      const sx = W - e.p;
      if (sx <= spec.range && (!tgt || e.p > tgt.p)) tgt = e;
    }
    if (tgt && t.cd <= 0) {
      t.cd = spec.cd; t.flash = 0.12;
      tgt.hp -= spec.dmg;
      if (tgt.hp <= 0) { self.gold += tgt.reward; self.xp += tgt.reward; }
    }
  }
  foe.units = foe.units.filter((x) => x.hp > 0);
}

function spawnFromQueue(p, dt) {
  p.spawnTimer -= dt;
  if (p.spawnTimer <= 0 && p.queue.length && p.units.length < POP_CAP) {
    const key = p.queue.shift();
    const s = UNITS[key];
    p.units.push({
      id: nextId++, type: key, p: 0, hp: s.hp, maxHp: s.hp,
      dmg: s.dmg, range: s.range, speed: s.speed, cd: 0, cdMax: s.cd,
      reward: s.reward, melee: s.melee, firing: false,
    });
    p.spawnTimer = SPAWN_CD;
  }
}

function snapshot(m) {
  const pk = (p) => ({
    gold: Math.floor(p.gold), xp: Math.floor(p.xp), age: p.age,
    baseHP: Math.max(0, Math.round(p.baseHP)), queue: p.queue.length,
    turrets: p.turrets.map((t) => ({ kind: t.kind, flash: t.flash > 0 ? 1 : 0 })),
  });
  const units = [];
  for (const u of m.A.units) units.push({ id: u.id, s: 'A', ty: u.type, p: Math.round(u.p), h: Math.round(u.hp), m: u.maxHp, f: u.firing ? 1 : 0 });
  for (const u of m.B.units) units.push({ id: u.id, s: 'B', ty: u.type, p: Math.round(u.p), h: Math.round(u.hp), m: u.maxHp, f: u.firing ? 1 : 0 });
  return { t: 'state', A: pk(m.A), B: pk(m.B), units };
}

function step(m, dt) {
  for (const p of [m.A, m.B]) {
    p.gold += income(p.age) * dt;
    spawnFromQueue(p, dt);
  }
  stepSide(m.A, m.B, dt);
  stepSide(m.B, m.A, dt);
  stepTurrets(m.A, m.B, dt);
  stepTurrets(m.B, m.A, dt);

  if (m.A.baseHP <= 0 || m.B.baseHP <= 0) {
    m.running = false;
    const aWin = m.B.baseHP <= 0 && m.A.baseHP > 0 ? true
      : m.A.baseHP <= 0 && m.B.baseHP > 0 ? false : m.A.baseHP >= m.B.baseHP;
    send(m.A.ws, { t: 'over', win: aWin });
    send(m.B.ws, { t: 'over', win: !aWin });
  }
}

// ---------- matchmaking ----------
let waiting = null;       // a player waiting for an opponent
const matches = new Set();

function startMatch(a, b) {
  a.side = 'A'; b.side = 'B';
  const m = { A: a, B: b, running: true, last: Date.now() };
  a.match = m; b.match = m;
  matches.add(m);
  const cfg = CONFIG;
  send(a.ws, { t: 'start', side: 'A', config: cfg });
  send(b.ws, { t: 'start', side: 'B', config: cfg });
  m.interval = setInterval(() => {
    if (!m.running) { clearInterval(m.interval); matches.delete(m); return; }
    const now = Date.now();
    const dt = Math.min(0.1, (now - m.last) / 1000);
    m.last = now;
    step(m, dt);
    const snap = snapshot(m);
    send(a.ws, snap); send(b.ws, snap);
  }, TICK);
}

function endMatch(m, reason) {
  if (!m.running) return;
  m.running = false;
  clearInterval(m.interval);
  matches.delete(m);
  for (const p of [m.A, m.B]) send(p.ws, { t: 'oppLeft', reason });
}

// ---------- websockets ----------
const wss = new WebSocketServer({ server });
wss.on('connection', (ws) => {
  const player = newPlayer(ws);
  ws.player = player;

  if (waiting && waiting.ws.readyState === 1) {
    const opp = waiting; waiting = null;
    startMatch(opp, player);
  } else {
    waiting = player;
    send(ws, { t: 'waiting' });
  }

  ws.on('message', (raw) => {
    let msg; try { msg = JSON.parse(raw); } catch { return; }
    const p = ws.player;
    const m = p.match;
    if (!m || !m.running) return;

    if (msg.t === 'queue') {
      const s = UNITS[msg.unit];
      if (!s || s.age > p.age) return;
      if (p.queue.length >= QUEUE_MAX) return;
      if (p.gold < s.cost) return;
      p.gold -= s.cost;
      p.queue.push(msg.unit);
    } else if (msg.t === 'turret') {
      const spec = TURRETS[msg.kind];
      if (!spec || spec.age > p.age) return;
      if (p.turrets.length >= TURRET_SLOTS) return;
      if (p.gold < spec.cost) return;
      p.gold -= spec.cost;
      p.turrets.push({ kind: msg.kind, cd: 0, flash: 0 });
    } else if (msg.t === 'evolve') {
      if (p.age >= EVOLVE_XP.length) return;
      const need = EVOLVE_XP[p.age];
      if (p.xp < need) return;
      p.xp -= need;
      p.age += 1;
      p.baseHP = Math.min(BASE_HP, p.baseHP + 400); // small heal on evolve
    }
  });

  ws.on('close', () => {
    if (waiting === player) waiting = null;
    if (player.match) endMatch(player.match, 'disconnect');
  });
});

server.listen(PORT, () => {
  console.log(`Age of War 2P running at http://localhost:${PORT}`);
  console.log('Open it in two browser tabs (or two devices on your network) to play.');
});
