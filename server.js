'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT || 3000);
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const GIST_ID = (process.env.GITHUB_GIST_ID || '').trim();
const GITHUB_TOKEN = (process.env.GITHUB_TOKEN || '').trim();
const GIST_FILENAME = process.env.GIST_FILENAME || 'hutten-rad-state.json';
const SPIN_AUTO_REVEAL_MS = 67000; // Safety auto-reveal if a browser closes mid-spin

const DEFAULT_DISH_NAMES = [
  'Käsespätzle se smaženou cibulkou',
  'Kaiserschmarrn (Trhanec)',
  'Vídeňský řízek & bramborový salát',
  'Hovězí guláš & knedlíky',
  'Svíčková na smetaně',
  'Alpský Raclette večer',
  'Tiroler Gröstl z pánve',
  'Smažený sýr & tatarka',
  'Špenátové knedlíky s máslem',
  'Flammkuchen párty',
  'Zapečené těstoviny',
  'Après-Ski Tacos'
];

const PAIR_IDS = ['p1', 'p2', 'p3', 'p4'];

function createDefaultState() {
  return {
    version: 1,
    pairs: [
      { id: 'p1', name: 'Josefína + Šimon', hasSpun: false, approved: false },
      { id: 'p2', name: 'Radka + Kuba', hasSpun: false, approved: false },
      { id: 'p3', name: 'Klárka + Tomáš', hasSpun: false, approved: false },
      { id: 'p4', name: 'Anička + Vojtěch', hasSpun: false, approved: false }
    ],
    dishes: DEFAULT_DISH_NAMES.map((name, idx) => ({
      id: `d${idx + 1}`,
      name
    })),
    nights: [
      { id: 'n1', label: 'VEČER 01', pairId: 'p1', dishId: null, revealed: false },
      { id: 'n2', label: 'VEČER 02', pairId: 'p2', dishId: null, revealed: false },
      { id: 'n3', label: 'VEČER 03', pairId: 'p3', dishId: null, revealed: false },
      { id: 'n4', label: 'VEČER 04', pairId: 'p4', dishId: null, revealed: false }
    ],
    // Active in-flight spins (reserved atomically so 4 simultaneous clicks NEVER collide)
    // { [pairId]: { dishId, nightId, startedAt, revealAt } }
    pendingSpins: {}
  };
}

let state = createDefaultState();
const sseClients = new Set();
let persistQueue = Promise.resolve();

function sanitizeState(raw) {
  const fb = createDefaultState();
  if (!raw || typeof raw !== 'object') return fb;

  const pairs = PAIR_IDS.map((pid, idx) => {
    const found = Array.isArray(raw.pairs) ? raw.pairs.find((p) => p && p.id === pid) : null;
    const name =
      found && typeof found.name === 'string' && found.name.trim()
        ? found.name.trim().slice(0, 36)
        : fb.pairs[idx].name;
    return {
      id: pid,
      name,
      hasSpun: Boolean(found && found.hasSpun),
      approved: Boolean(found && found.approved)
    };
  });

  const seenDishes = new Set();
  const dishes = Array.isArray(raw.dishes)
    ? raw.dishes
        .filter((d) => d && typeof d.name === 'string' && d.name.trim())
        .map((d, i) => {
          let id = typeof d.id === 'string' && d.id.trim() ? d.id.trim() : `d${i + 1}`;
          while (seenDishes.has(id)) id += '_';
          seenDishes.add(id);
          return { id, name: d.name.trim().slice(0, 48) };
        })
    : fb.dishes;

  const validDishIds = new Set(dishes.map((d) => d.id));
  const usedDishIds = new Set();

  let nights = Array.isArray(raw.nights)
    ? raw.nights
        .filter((n) => n && typeof n === 'object')
        .map((n, idx) => {
          const pairId = PAIR_IDS.includes(n.pairId) ? n.pairId : PAIR_IDS[idx % PAIR_IDS.length];
          let dishId = typeof n.dishId === 'string' && validDishIds.has(n.dishId) ? n.dishId : null;
          if (dishId && usedDishIds.has(dishId)) {
            dishId = null;
          } else if (dishId) {
            usedDishIds.add(dishId);
          }
          const label =
            typeof n.label === 'string' && n.label.trim()
              ? n.label.trim().slice(0, 22)
              : `VEČER ${String(idx + 1).padStart(2, '0')}`;
          const id = typeof n.id === 'string' && n.id.trim() ? n.id.trim() : `n${idx + 1}`;
          return {
            id,
            label,
            pairId,
            dishId,
            revealed: dishId ? Boolean(n.revealed !== false) : false
          };
        })
    : fb.nights;

  if (nights.length === 0) nights = fb.nights;

  const pendingSpins = {};
  if (raw.pendingSpins && typeof raw.pendingSpins === 'object') {
    for (const pid of PAIR_IDS) {
      const sp = raw.pendingSpins[pid];
      if (sp && validDishIds.has(sp.dishId)) {
        pendingSpins[pid] = {
          dishId: sp.dishId,
          nightId: sp.nightId,
          startedAt: Number(sp.startedAt || Date.now()),
          revealAt: Number(sp.revealAt || Date.now() + SPIN_AUTO_REVEAL_MS)
        };
      }
    }
  }

  for (const n of nights) {
    if (n.dishId) {
      const p = pairs.find((x) => x.id === n.pairId);
      if (p) p.hasSpun = true;
    }
  }

  return {
    version: Number(raw.version || 1),
    pairs,
    dishes,
    nights,
    pendingSpins
  };
}

function allPairsApproved() {
  return state.pairs.every((p) => p.approved);
}

function anySpinStarted() {
  return (
    state.pairs.some((p) => p.hasSpun) ||
    Object.keys(state.pendingSpins).length > 0 ||
    state.nights.some((n) => Boolean(n.dishId))
  );
}

function resetApprovals() {
  for (const p of state.pairs) {
    p.approved = false;
  }
}

function finalizeExpiredSpins() {
  const now = Date.now();
  let changed = false;
  for (const pid of Object.keys(state.pendingSpins)) {
    const sp = state.pendingSpins[pid];
    if (now >= sp.revealAt) {
      const night = state.nights.find((n) => n.id === sp.nightId);
      if (night) {
        night.dishId = sp.dishId;
        night.revealed = true;
      }
      delete state.pendingSpins[pid];
      changed = true;
    }
  }
  if (changed) {
    state.version += 1;
    persistState();
    broadcastState();
  }
}

// Public view hides in-flight dishIds from other laptops until revealed so nobody gets spoiled mid-spin!
function getPublicState() {
  finalizeExpiredSpins();
  const spinningPairs = Object.keys(state.pendingSpins);
  return {
    version: state.version,
    allApproved: allPairsApproved(),
    menuLocked: allPairsApproved() || anySpinStarted(),
    pairs: state.pairs.map((p) => ({
      id: p.id,
      name: p.name,
      hasSpun: p.hasSpun,
      approved: p.approved,
      isSpinning: spinningPairs.includes(p.id)
    })),
    dishes: state.dishes,
    nights: state.nights.map((n) => ({
      id: n.id,
      label: n.label,
      pairId: n.pairId,
      dishId: n.revealed ? n.dishId : null
    }))
  };
}

// ===========================
// PERSISTENCE (Local file + GitHub Gist for Render free tier)
// ===========================
async function loadState() {
  // 1. Try GitHub Gist first (survives Render free-tier sleep & redeploys!)
  if (GIST_ID && GITHUB_TOKEN) {
    try {
      const res = await fetch(`https://api.github.com/gists/${GIST_ID}`, {
        headers: {
          Authorization: `Bearer ${GITHUB_TOKEN}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'hutten-rad-server'
        }
      });
      if (res.ok) {
        const gist = await res.json();
        const file = gist.files && gist.files[GIST_FILENAME];
        if (file && file.content) {
          state = sanitizeState(JSON.parse(file.content));
          console.log(`[persist] Loaded state v${state.version} from GitHub Gist ${GIST_ID}`);
          return;
        }
      } else {
        console.warn(`[persist] Gist load HTTP ${res.status}`);
      }
    } catch (err) {
      console.warn('[persist] Gist load error:', err.message);
    }
  }

  // 2. Fallback to local data.json
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      state = sanitizeState(JSON.parse(raw));
      console.log(`[persist] Loaded state v${state.version} from ${DATA_FILE}`);
      return;
    }
  } catch (err) {
    console.warn('[persist] Local file load error:', err.message);
  }

  state = createDefaultState();
  console.log('[persist] Initialized fresh default state');
}

function persistState() {
  const snapshot = JSON.stringify(state, null, 2);

  // Write local disk synchronously/safely
  try {
    fs.writeFileSync(DATA_FILE, snapshot, 'utf8');
  } catch (err) {
    console.warn('[persist] Local write error:', err.message);
  }

  // Serialize async writes to GitHub Gist so newer state never gets overwritten by an older request
  if (GIST_ID && GITHUB_TOKEN) {
    persistQueue = persistQueue
      .then(async () => {
        const res = await fetch(`https://api.github.com/gists/${GIST_ID}`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${GITHUB_TOKEN}`,
            Accept: 'application/vnd.github+json',
            'Content-Type': 'application/json',
            'User-Agent': 'hutten-rad-server'
          },
          body: JSON.stringify({
            files: {
              [GIST_FILENAME]: { content: snapshot }
            }
          })
        });
        if (!res.ok) {
          console.warn(`[persist] Gist save HTTP ${res.status}`);
        }
      })
      .catch((err) => {
        console.warn('[persist] Gist save error:', err.message);
      });
  }
}

function broadcastState() {
  const payload = `data: ${JSON.stringify(getPublicState())}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch {
      sseClients.delete(res);
    }
  }
}

// Keep SSE connections alive through Render's proxy & auto-reveal expired spins
setInterval(() => {
  finalizeExpiredSpins();
  for (const res of sseClients) {
    try {
      res.write(': ping\n\n');
    } catch {
      sseClients.delete(res);
    }
  }
}, 5000);

// ===========================
// HTTP HELPERS
// ===========================
function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJson(res, status, obj) {
  setCors(res);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 100_000) {
        reject(new Error('Body too large'));
      }
    });
    req.on('end', () => {
      if (!body.trim()) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function commitAndBroadcast(res, extra = {}) {
  state.version += 1;
  persistState();
  broadcastState();
  sendJson(res, 200, { ok: true, state: getPublicState(), ...extra });
}

// ===========================
// ROUTE HANDLER
// ===========================
const server = http.createServer(async (req, res) => {
  setCors(res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  try {
    // Health check for Render
    if (req.method === 'GET' && (pathname === '/' || pathname === '/health')) {
      return sendJson(res, 200, {
        ok: true,
        service: 'hutten-rad-api',
        gistPersistence: Boolean(GIST_ID && GITHUB_TOKEN),
        version: state.version
      });
    }

    // Current public state
    if (req.method === 'GET' && pathname === '/api/state') {
      return sendJson(res, 200, getPublicState());
    }

    // Live SSE stream
    if (req.method === 'GET' && pathname === '/api/events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no'
      });
      res.write(`data: ${JSON.stringify(getPublicState())}\n\n`);
      sseClients.add(res);
      req.on('close', () => sseClients.delete(res));
      return;
    }

    if (req.method !== 'POST') {
      return sendJson(res, 404, { error: 'Not found' });
    }

    const body = await readBody(req);

    // Rename a pair
    if (pathname === '/api/pair/rename') {
      const pair = state.pairs.find((p) => p.id === body.pairId);
      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 36) : '';
      if (!pair || !name) return sendJson(res, 400, { error: 'Neplatné jméno dvojice.' });
      pair.name = name;
      return commitAndBroadcast(res);
    }

    // Approve / unapprove the food list for a pair
    if (pathname === '/api/approve') {
      const pair = state.pairs.find((p) => p.id === body.pairId);
      if (!pair) return sendJson(res, 400, { error: 'Neplatná dvojice.' });
      if (anySpinStarted()) {
        return sendJson(res, 409, { error: 'Už se začalo točit — schválení nejde měnit.' });
      }
      if (state.dishes.length < state.pairs.length) {
        return sendJson(res, 400, { error: `V seznamu musí být alespoň ${state.pairs.length} jídla!` });
      }
      pair.approved = Boolean(body.approved);
      return commitAndBroadcast(res);
    }

    // Add a dish (resets approvals so everyone re-approves!)
    if (pathname === '/api/dishes/add') {
      if (anySpinStarted()) {
        return sendJson(res, 409, { error: 'Už se točí — jídelníček je zamčený!' });
      }
      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 48) : '';
      if (!name) return sendJson(res, 400, { error: 'Zadej název jídla.' });
      if (state.dishes.some((d) => d.name.toLowerCase() === name.toLowerCase())) {
        return sendJson(res, 409, { error: 'Tohle jídlo už na seznamu je!' });
      }
      state.dishes.push({ id: `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, name });
      resetApprovals();
      return commitAndBroadcast(res);
    }

    // Edit a dish (resets approvals)
    if (pathname === '/api/dishes/edit') {
      if (anySpinStarted()) {
        return sendJson(res, 409, { error: 'Už se točí — jídelníček je zamčený!' });
      }
      const dish = state.dishes.find((d) => d.id === body.dishId);
      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 48) : '';
      if (!dish || !name) return sendJson(res, 400, { error: 'Neplatné jídlo.' });
      dish.name = name;
      resetApprovals();
      return commitAndBroadcast(res);
    }

    // Delete a dish (resets approvals)
    if (pathname === '/api/dishes/delete') {
      if (anySpinStarted()) {
        return sendJson(res, 409, { error: 'Už se točí — jídelníček je zamčený!' });
      }
      const before = state.dishes.length;
      state.dishes = state.dishes.filter((d) => d.id !== body.dishId);
      if (state.dishes.length !== before) {
        resetApprovals();
      }
      return commitAndBroadcast(res);
    }

    // Restore AT/CZ starter dishes (resets approvals if any added)
    if (pathname === '/api/dishes/restore') {
      if (anySpinStarted()) {
        return sendJson(res, 409, { error: 'Už se točí — jídelníček je zamčený!' });
      }
      const existingLower = new Set(state.dishes.map((d) => d.name.toLowerCase()));
      let added = 0;
      DEFAULT_DISH_NAMES.forEach((name, idx) => {
        if (!existingLower.has(name.toLowerCase())) {
          state.dishes.push({ id: `ds${Date.now().toString(36)}${idx}`, name });
          added++;
        }
      });
      if (added > 0) resetApprovals();
      return commitAndBroadcast(res, { added });
    }

    // Nights editing (label, pair reassignment, add/remove night, shuffle order)
    if (pathname === '/api/nights/label') {
      const night = state.nights.find((n) => n.id === body.nightId);
      if (!night) return sendJson(res, 404, { error: 'Večer nenalezen.' });
      night.label = (typeof body.label === 'string' && body.label.trim() ? body.label.trim() : 'VEČER').slice(0, 22);
      return commitAndBroadcast(res);
    }

    if (pathname === '/api/nights/pair') {
      const night = state.nights.find((n) => n.id === body.nightId);
      if (!night || !PAIR_IDS.includes(body.pairId)) return sendJson(res, 400, { error: 'Neplatný požadavek.' });
      if (night.dishId) return sendJson(res, 409, { error: 'Tento večer už má zamčené jídlo.' });
      night.pairId = body.pairId;
      return commitAndBroadcast(res);
    }

    if (pathname === '/api/nights/add') {
      const nextNum = state.nights.length + 1;
      const nextPair = state.pairs[(nextNum - 1) % state.pairs.length];
      state.nights.push({
        id: `n${Date.now().toString(36)}`,
        label: `VEČER ${String(nextNum).padStart(2, '0')}`,
        pairId: nextPair.id,
        dishId: null,
        revealed: false
      });
      return commitAndBroadcast(res);
    }

    if (pathname === '/api/nights/remove') {
      if (state.nights.length <= 4) return sendJson(res, 400, { error: 'Minimálně 4 večery musí zůstat.' });
      const target = state.nights.find((n) => n.id === body.nightId);
      if (target && target.dishId) return sendJson(res, 409, { error: 'Nelze smazat večer se zamčeným jídlem.' });
      state.nights = state.nights.filter((n) => n.id !== body.nightId);
      return commitAndBroadcast(res);
    }

    if (pathname === '/api/nights/shuffle') {
      const slots = state.nights.map((n) => ({ pairId: n.pairId, dishId: n.dishId, revealed: n.revealed }));
      for (let i = slots.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [slots[i], slots[j]] = [slots[j], slots[i]];
      }
      state.nights.forEach((night, idx) => {
        night.pairId = slots[idx].pairId;
        night.dishId = slots[idx].dishId;
        night.revealed = slots[idx].revealed;
      });
      return commitAndBroadcast(res);
    }

    // ATOMIC SPIN: reserves an unclaimed dish synchronously in single-threaded Node.js!
    if (pathname === '/api/spin') {
      finalizeExpiredSpins();
      const pair = state.pairs.find((p) => p.id === body.pairId);
      if (!pair) return sendJson(res, 400, { error: 'Neplatná dvojice.' });

      if (!allPairsApproved()) {
        const count = state.pairs.filter((p) => p.approved).length;
        return sendJson(res, 409, {
          error: `Nejdřív musí seznam jídel schválit všechny 4 dvojice! (${count}/4)`
        });
      }

      if (pair.hasSpun || state.pendingSpins[pair.id]) {
        return sendJson(res, 409, { error: `${pair.name} už svůj 1 pokus vyčerpali!` });
      }

      // Compute ALL claimed or currently-spinning dishes atomically
      const reservedDishIds = new Set();
      for (const n of state.nights) {
        if (n.dishId) reservedDishIds.add(n.dishId);
      }
      for (const sp of Object.values(state.pendingSpins)) {
        if (sp && sp.dishId) reservedDishIds.add(sp.dishId);
      }

      const pool = state.dishes.filter((d) => !reservedDishIds.has(d.id));
      if (pool.length === 0) {
        return sendJson(res, 409, { error: 'Na kole nezbylo žádné volné jídlo!' });
      }

      // Uniform random pick from strictly unclaimed pool
      const winnerDish = pool[Math.floor(Math.random() * pool.length)];

      // Find this pair's target night
      let night = state.nights.find((n) => n.pairId === pair.id && !n.dishId);
      if (!night) {
        night = state.nights.find((n) => !n.dishId);
      }
      if (!night) {
        night = {
          id: `n${Date.now().toString(36)}`,
          label: `VEČER ${String(state.nights.length + 1).padStart(2, '0')}`,
          pairId: pair.id,
          dishId: null,
          revealed: false
        };
        state.nights.push(night);
      }

      // Reserve immediately (atomic!) — mark revealed=false until wheel stops
      pair.hasSpun = true;
      night.pairId = pair.id;
      night.dishId = winnerDish.id;
      night.revealed = false;
      state.pendingSpins[pair.id] = {
        dishId: winnerDish.id,
        nightId: night.id,
        startedAt: Date.now(),
        revealAt: Date.now() + SPIN_AUTO_REVEAL_MS
      };

      state.version += 1;
      persistState();
      broadcastState();

      // Return winnerDish ONLY to the spinning client so their wheel lands on it!
      return sendJson(res, 200, {
        ok: true,
        dishId: winnerDish.id,
        dishName: winnerDish.name,
        nightId: night.id,
        state: getPublicState()
      });
    }

    // Reveal the dish to ALL laptops once the spinning laptop's wheel stops at 01:03.35!
    if (pathname === '/api/reveal') {
      const pid = body.pairId;
      const sp = state.pendingSpins[pid];
      if (sp) {
        const night = state.nights.find((n) => n.id === sp.nightId);
        if (night) {
          night.dishId = sp.dishId;
          night.revealed = true;
        }
        delete state.pendingSpins[pid];
        return commitAndBroadcast(res);
      }
      return sendJson(res, 200, { ok: true, state: getPublicState() });
    }

    // Reset spins & approvals (keeps custom pairs & dishes!)
    if (pathname === '/api/reset') {
      state.pairs.forEach((p) => {
        p.hasSpun = false;
        p.approved = false;
      });
      state.nights.forEach((n) => {
        n.dishId = null;
        n.revealed = false;
      });
      state.pendingSpins = {};
      return commitAndBroadcast(res);
    }

    return sendJson(res, 404, { error: 'Unknown endpoint' });
  } catch (err) {
    return sendJson(res, 400, { error: err.message || 'Bad request' });
  }
});

loadState().then(() => {
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`HÜTTEN-RAD API listening on http://0.0.0.0:${PORT}`);
  });
});
