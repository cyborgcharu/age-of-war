# Age of War — 2 Player

A two-player, server-authoritative take on the classic *Age of War*. Each player
defends a base, earns gold, queues units that march and auto-fight across the
field, builds defensive turrets, and evolves through four ages. Destroy the
enemy base to win.

The **server** runs the whole simulation (movement, combat, economy) and is the
single source of truth, so the two clients can't desync or cheat. Clients only
send commands (queue unit / build turret / evolve) and render the state the
server broadcasts ~30×/sec over WebSockets.

## Run it

Requires Node.js 18+.

```bash
npm install
npm start
```

Then open **http://localhost:3000** in **two** browser tabs (or two devices on
the same network — use the host machine's LAN IP, e.g. `http://192.168.1.x:3000`).
The first two connections are paired into a match automatically; extra
connections wait for the next opponent.

Set a different port with `PORT=8080 npm start`.

## How to play

- **Gold** accrues passively (faster in later ages) and is spent on units and turrets.
- **XP** is earned only by killing enemy units; spend it to **Evolve**.
- Queue units (buttons or keys **1–8**). They spawn one at a time and walk right,
  stopping to fight the first enemy in weapon range. Ranged units support from behind.
- Build up to 4 **turrets** (keys **q / w / r / t**) — they guard your base and
  can't be destroyed.
- **Evolve** (key **e**) unlocks stronger units/turrets and heals your base a little.

## Files

- `server.js` — HTTP static server + WebSocket matchmaking + authoritative game loop
- `config.js` — shared balance data (units, turrets, ages); sent to clients at match start
- `public/` — the browser client (`index.html`, `style.css`, `game.js`)
- `selftest.js` — headless test that boots the server and runs a two-client match

## Tweaking balance

All unit/turret stats, costs, ages, base HP, income, and evolve thresholds live
in `config.js`. Edit and restart — clients pick up the new values on match start.

## Notes / limits

- Matchmaking is a simple first-come pairing; multiple concurrent matches are supported.
- No reconnect mid-match: if a player drops, the match ends and the other is told.
- For internet (non-LAN) play, host behind a reverse proxy with WebSocket upgrade
  enabled; the client auto-uses `wss://` on HTTPS pages.
