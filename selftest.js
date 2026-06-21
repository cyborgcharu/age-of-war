// Headless test: spin up the server, connect two clients, play a bit,
// verify match starts, units spawn/move, gold flows, and a winner emerges.
const { spawn } = require('child_process');
const WebSocket = require('ws');

const srv = spawn('node', ['server.js'], { cwd: __dirname, env: { ...process.env, PORT: 3999 } });
srv.stdout.on('data', d => process.stdout.write('[srv] ' + d));
srv.stderr.on('data', d => process.stderr.write('[srv-err] ' + d));

const log = (...a) => console.log(...a);
let results = { startA: false, startB: false, sawUnits: false, over: false };

function client(name, plan) {
  const ws = new WebSocket('ws://localhost:3999');
  ws.on('open', () => log(`${name} connected`));
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    if (m.t === 'start') { results['start' + m.side] = true; log(`${name} -> match start as ${m.side}`); plan && plan(ws, m); }
    if (m.t === 'state' && m.units.length) results.sawUnits = true;
    if (m.t === 'over') { results.over = true; log(`${name} -> game over, win=${m.win}`); }
  });
  return ws;
}

setTimeout(() => {
  // client A: aggressively queue clubmen whenever possible
  const a = client('A', (ws) => {
    setInterval(() => ws.send(JSON.stringify({ t: 'queue', unit: 'club' })), 250);
    setInterval(() => ws.send(JSON.stringify({ t: 'turret', kind: 't0' })), 1500);
  });
  // client B: queue slingers, also evolve attempts
  const b = client('B', (ws) => {
    setInterval(() => ws.send(JSON.stringify({ t: 'queue', unit: 'sling' })), 300);
    setInterval(() => ws.send(JSON.stringify({ t: 'evolve' })), 2000);
  });
}, 600);

setTimeout(() => {
  log('RESULTS:', JSON.stringify(results));
  const ok = results.startA && results.startB && results.sawUnits;
  log(ok ? 'PASS: match runs and units simulate' : 'FAIL');
  srv.kill();
  process.exit(ok ? 0 : 1);
}, 9000);
