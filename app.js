(() => {
  'use strict';

  const STORAGE_KEY = 'hutten_rad_state_v3';
  const IDENTITY_KEY = 'hutten_rad_identity_v2';
  const DEFAULT_ROUND_SEED = 'anicka-josefina-2026';
  const HASH_PREFIX = '#s=';
  const TWO_PI = Math.PI * 2;

  // Eric Andre "Wheel of Prizes" exact timeline constants (seconds)
  const T_SPIN_START = 11.9;
  const T_SPIN_STOP = 63.35; // Dead stop 0.2s right before "I'll just move to North Korea" (63.55s)
  const T_FINALE_JUMP = 55.0;

  const PRIZE_CAPTIONS = [
    { t: 0.0, text: '🔔 "Oh, it’s time for the Wheel of Prizes!"' },
    { t: 3.6, text: '🎸 "ALL RIIIIIGHT!!"' },
    { t: 6.8, text: '🔥 "YEAH! YEAH! YEAH! YEAH!"' },
    { t: 9.8, text: '⚡ "Aaaand HERE WE GO!!"' },
    { t: 12.0, text: '🌀 "YEAH!! YEAH!! YEAH!! YEAH!!"' },
    { t: 28.0, text: '😵‍💫 "OHHH!! YEAH!! YEAH!! YEAH!!"' },
    { t: 44.0, text: '🔥 "YES!! YES!! YES!!"' },
    { t: 52.0, text: '⏳ Kolo zpomaluje... zatajte dech!' },
    { t: 55.3, text: '🤞 "Come on... come on... come—"' },
    { t: 58.0, text: '🎉 "YEAH!! YEAH YEAH YEAH YEAH!!"' },
    { t: 62.0, text: '🤫 Už skoro stojí...' },
    { t: 63.55, text: '😐 "I’ll just move to North Korea. Okay."' }
  ];

  // Piecewise angular-velocity profile omega(t) in rad/s matching the MP3 audio
  // Each segment integrates smoothly with zero velocity discontinuity, stopping at 63.35s.
  const SPEED_SEGMENTS = [
    { t0: 11.9, t1: 12.6, v0: 0.0, v1: 24.0, kind: 'linear' },  // Explosive pull
    { t0: 12.6, t1: 30.0, v0: 24.0, v1: 20.0, kind: 'linear' }, // Manic full speed
    { t0: 30.0, t1: 46.5, v0: 20.0, v1: 14.5, kind: 'linear' }, // Sustained chaos
    { t0: 46.5, t1: 52.3, v0: 14.5, v1: 7.0, kind: 'linear' },  // "YES! YES!" slowing
    { t0: 52.3, t1: 56.5, v0: 7.0, v1: 3.0, kind: 'linear' },   // Audible clacks & "Come on..."
    { t0: 56.5, t1: 60.5, v0: 3.0, v1: 1.1, kind: 'linear' },   // "YEAH!! YEAH!!" final turns
    { t0: 60.5, t1: 63.35, v0: 1.1, v1: 0.0, kind: 'quadTail' } // Creep to dead stop right before North Korea
  ];

  function segmentIntegral(seg, t) {
    if (t <= seg.t0) return 0;
    const dt = seg.t1 - seg.t0;
    const x = Math.min(dt, t - seg.t0);
    if (seg.kind === 'quadTail') {
      const rem = 1 - x / dt;
      return ((seg.v0 * dt) / 3) * (1 - rem * rem * rem);
    }
    return seg.v0 * x + 0.5 * ((seg.v1 - seg.v0) / dt) * x * x;
  }

  function cumulativeSpinAngle(t) {
    if (t <= T_SPIN_START) return 0;
    let total = 0;
    for (const seg of SPEED_SEGMENTS) {
      total += segmentIntegral(seg, t);
    }
    return total;
  }

  function instantSpinSpeed(t) {
    if (t <= T_SPIN_START || t >= T_SPIN_STOP) return 0;
    for (const seg of SPEED_SEGMENTS) {
      if (t >= seg.t0 && t <= seg.t1) {
        const u = (t - seg.t0) / (seg.t1 - seg.t0);
        if (seg.kind === 'quadTail') {
          const rem = 1 - u;
          return seg.v0 * rem * rem;
        }
        return seg.v0 + (seg.v1 - seg.v0) * u;
      }
    }
    return 0;
  }

  const BASE_SPIN_ANGLE = cumulativeSpinAngle(T_SPIN_STOP);

  const PAIR_META = [
    { id: 'p1', color: '#E63B2E', emblem: '🎂', badge: 'GONDOLA' },
    { id: 'p2', color: '#1D56C8', emblem: '🏔️', badge: 'EDELWEISS' },
    { id: 'p3', color: '#147A53', emblem: '🦌', badge: 'KAMZÍK' },
    { id: 'p4', color: '#FF7A1A', emblem: '🥨', badge: 'PRECLÍK' }
  ];

  const WHEEL_PALETTE = [
    { bg: '#FF2A2A', text: '#FFFFFF', accent: '#FFEE00' },
    { bg: '#FFEE00', text: '#111111', accent: '#FF0066' },
    { bg: '#00AAFF', text: '#FFFFFF', accent: '#FFEE00' },
    { bg: '#44EE44', text: '#111111', accent: '#FFFFFF' },
    { bg: '#FF66CC', text: '#111111', accent: '#FFEE00' },
    { bg: '#FF8800', text: '#111111', accent: '#FFFFFF' },
    { bg: '#9933FF', text: '#FFFFFF', accent: '#FFEE00' },
    { bg: '#00E5CC', text: '#111111', accent: '#FFFFFF' }
  ];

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

  function createDefaultState() {
    const dishes = DEFAULT_DISH_NAMES.map((name, idx) => ({
      id: `d${idx + 1}`,
      name
    }));

    return {
      pairs: [
        { id: 'p1', name: 'Josefína + Šimon', hasSpun: false },
        { id: 'p2', name: 'Radka + Kuba', hasSpun: false },
        { id: 'p3', name: 'Klárka + Tomáš', hasSpun: false },
        { id: 'p4', name: 'Anička + Vojtěch', hasSpun: false }
      ],
      dishes,
      nights: [
        { id: 'n1', label: 'VEČER 01', pairId: 'p1', dishId: null },
        { id: 'n2', label: 'VEČER 02', pairId: 'p2', dishId: null },
        { id: 'n3', label: 'VEČER 03', pairId: 'p3', dishId: null },
        { id: 'n4', label: 'VEČER 04', pairId: 'p4', dishId: null }
      ],
      roundSeed: DEFAULT_ROUND_SEED,
      soundOn: true
    };
  }

  // Deterministic seeded shuffle (FNV-1a + Mulberry32) so all 4 laptops can spin
  // at the exact same millisecond with ZERO backend and ZERO chance of same food!
  function fnv1a32(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function getSeededDealMap() {
    const deal = new Map();
    const usedIds = new Set();

    // 1. Respect any dishes already locked on the board
    for (const night of state.nights) {
      if (night.dishId && !deal.has(night.pairId)) {
        deal.set(night.pairId, night.dishId);
        usedIds.add(night.dishId);
      }
    }

    // 2. Deterministically shuffle all dishes by (roundSeed + sorted dish IDs)
    const sorted = [...state.dishes].sort((a, b) => a.id.localeCompare(b.id));
    const rand = mulberry32(fnv1a32(`${state.roundSeed || DEFAULT_ROUND_SEED}|${sorted.map((d) => d.id).join(',')}`));
    for (let i = sorted.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
    }

    // 3. Assign each pair a guaranteed unique dish
    const remaining = sorted.filter((d) => !usedIds.has(d.id));
    let cursor = 0;
    for (const pair of state.pairs) {
      if (!deal.has(pair.id) && cursor < remaining.length) {
        deal.set(pair.id, remaining[cursor].id);
        usedIds.add(remaining[cursor].id);
        cursor++;
      }
    }
    return deal;
  }

  function czechDishCount(n) {
    if (n === 1) return '1 jídlo na kole';
    if (n >= 2 && n <= 4) return `${n} jídla na kole`;
    return `${n} jídel na kole`;
  }

  // ===========================
  // STATE ENCODING & PERSISTENCE
  // ===========================
  function utf8ToBase64Url(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function base64UrlToUtf8(b64url) {
    let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }

  function sanitizeState(raw) {
    const fallback = createDefaultState();
    if (!raw || typeof raw !== 'object') return fallback;

    const pairs = PAIR_META.map((meta, idx) => {
      const found = Array.isArray(raw.pairs)
        ? raw.pairs.find((p) => p && p.id === meta.id) || raw.pairs[idx]
        : null;
      const name =
        found && typeof found.name === 'string' && found.name.trim()
          ? found.name.trim().slice(0, 36)
          : fallback.pairs[idx].name;
      const hasSpun = Boolean(found && found.hasSpun);
      return { id: meta.id, name, hasSpun };
    });

    const seenDishIds = new Set();
    const dishes = Array.isArray(raw.dishes)
      ? raw.dishes
          .filter((d) => d && typeof d.name === 'string' && d.name.trim())
          .map((d, i) => {
            let id = typeof d.id === 'string' && d.id.trim() ? d.id.trim() : `d${i + 1}`;
            while (seenDishIds.has(id)) id += '_';
            seenDishIds.add(id);
            return { id, name: d.name.trim().slice(0, 48) };
          })
      : fallback.dishes;

    const validDishIds = new Set(dishes.map((d) => d.id));
    const validPairIds = new Set(pairs.map((p) => p.id));

    const usedDishIds = new Set();
    let nights = Array.isArray(raw.nights)
      ? raw.nights
          .filter((n) => n && typeof n === 'object')
          .map((n, idx) => {
            const pairId = validPairIds.has(n.pairId) ? n.pairId : pairs[idx % pairs.length].id;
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
            return { id, label, pairId, dishId };
          })
      : fallback.nights;

    if (nights.length === 0) {
      nights = fallback.nights;
    }

    for (const n of nights) {
      if (n.dishId) {
        const pair = pairs.find((p) => p.id === n.pairId);
        if (pair) pair.hasSpun = true;
      }
    }

    return {
      pairs,
      dishes,
      nights,
      roundSeed:
        typeof raw.roundSeed === 'string' && raw.roundSeed.trim()
          ? raw.roundSeed.trim().slice(0, 40)
          : DEFAULT_ROUND_SEED,
      soundOn: typeof raw.soundOn === 'boolean' ? raw.soundOn : true
    };
  }

  function packCompactState(st) {
    return {
      r: st.roundSeed || DEFAULT_ROUND_SEED,
      p: st.pairs.map((x) => [x.name, x.hasSpun ? 1 : 0]),
      d: st.dishes.map((x) => [x.id, x.name]),
      n: st.nights.map((x) => [x.id, x.label, x.pairId, x.dishId || ''])
    };
  }

  function unpackCompactState(compact) {
    if (!compact || typeof compact !== 'object') return null;
    if (Array.isArray(compact.p) && Array.isArray(compact.d) && Array.isArray(compact.n)) {
      return sanitizeState({
        roundSeed: typeof compact.r === 'string' ? compact.r : DEFAULT_ROUND_SEED,
        pairs: compact.p.map((item, idx) => {
          const id = PAIR_META[idx]?.id || `p${idx + 1}`;
          if (Array.isArray(item)) {
            return { id, name: item[0], hasSpun: Boolean(item[1]) };
          }
          return { id, name: String(item), hasSpun: false };
        }),
        dishes: compact.d.map((item) => ({ id: item[0], name: item[1] })),
        nights: compact.n.map((item) => ({
          id: item[0],
          label: item[1],
          pairId: item[2],
          dishId: item[3] || null
        }))
      });
    }
    return sanitizeState(compact);
  }

  function encodeStateToHash(st) {
    try {
      return HASH_PREFIX + utf8ToBase64Url(JSON.stringify(packCompactState(st)));
    } catch {
      return '';
    }
  }

  function decodeStateFromHash(hash) {
    if (!hash || !hash.startsWith(HASH_PREFIX)) return null;
    try {
      const json = base64UrlToUtf8(hash.slice(HASH_PREFIX.length));
      return unpackCompactState(JSON.parse(json));
    } catch {
      return null;
    }
  }

  // ===========================
  // AUSTRIA × CZECHIA FOLK AUDIO ENGINE (Web Audio API)
  // ===========================
  let audioCtx = null;

  function ensureAudioCtx() {
    if (!state.soundOn) return null;
    if (!audioCtx) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function scheduleBrassNote(ctx, freq, startTime, duration, vol = 0.14) {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(3400, freq * 3.8), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(480, freq * 1.6), startTime + duration);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(vol, startTime + 0.025);
    gain.gain.setValueAtTime(vol * 0.85, startTime + Math.max(0.03, duration - 0.05));
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  function scheduleAccordionNote(ctx, freq, startTime, duration, vol = 0.09) {
    [-5, 5].forEach((cents) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, startTime);
      osc.detune.setValueAtTime(cents, startTime);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq * 1.9, startTime);
      filter.Q.setValueAtTime(1.4, startTime);

      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(vol, startTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.02);
    });
  }

  function scheduleTubaBeat(ctx, freq, startTime, duration = 0.2) {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(320, startTime);

    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(0.24, startTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  // 🎺 Živijó / Hoch soll sie leben!
  function playZivijoFanfare() {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime + 0.02;
    const beat = 0.19;

    const melody = [
      [261.63, 0, 0.9],
      [349.23, 1, 1.0],
      [392.00, 2, 0.9],
      [440.00, 3, 1.5],
      [392.00, 4.6, 0.7],
      [440.00, 5.4, 0.7],
      [466.16, 6.2, 0.9],
      [523.25, 7.2, 1.2],
      [698.46, 8.6, 2.4]
    ];
    melody.forEach(([f, b, d]) => {
      scheduleBrassNote(ctx, f, now + b * beat, d * beat, 0.13);
      scheduleBrassNote(ctx, f * 1.25, now + b * beat, d * beat, 0.055);
    });

    [
      [87.31, 1],
      [130.81, 3],
      [87.31, 5],
      [130.81, 7],
      [87.31, 8.6]
    ].forEach(([f, b]) => scheduleTubaBeat(ctx, f, now + b * beat, 0.28));
  }

  // 🪗 Alpen-Polka / Heligonka
  function playAlpenPolka() {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime + 0.02;
    const step = 0.145;

    const notes = [
      [392.00, 0, 1],
      [493.88, 1, 1],
      [587.33, 2, 1],
      [659.25, 3, 1],
      [587.33, 4, 1],
      [493.88, 5, 1],
      [523.25, 6, 1],
      [587.33, 7, 1],
      [783.99, 8, 2.5]
    ];
    notes.forEach(([f, s, d]) => scheduleAccordionNote(ctx, f, now + s * step, d * step * 0.95, 0.095));

    [
      [98.0, 0],
      [146.83, 2],
      [98.0, 4],
      [146.83, 6],
      [98.0, 8]
    ].forEach(([f, s]) => scheduleTubaBeat(ctx, f, now + s * step, 0.18));
  }

  // 🐄 Alpský zvon (Alm-Glocke)
  function playAlpineCowbell(single = false) {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const hits = single ? [0] : [0, 0.22];
    const now = ctx.currentTime + 0.01;

    hits.forEach((offset, idx) => {
      const t = now + offset;
      const pitchShift = idx === 1 ? 1.07 : 1.0;
      const freqs = [545 * pitchShift, 815 * pitchShift, 1140 * pitchShift];

      freqs.forEach((f, i) => {
        const osc = ctx.createOscillator();
        const bp = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = i === 0 ? 'square' : 'triangle';
        osc.frequency.setValueAtTime(f, t);

        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(f, t);
        bp.Q.setValueAtTime(5.5, t);

        const amp = i === 0 ? 0.16 : 0.09;
        gain.gain.setValueAtTime(amp, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);

        osc.connect(bp);
        bp.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.38);
      });
    });
  }

  // 🍺 Ťuknutí půllitrů (Na zdraví & Prost!)
  function playBeerCheers(quick = false) {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime + 0.01;
    const clinks = quick ? [0] : [0, 0.13];

    clinks.forEach((offset, idx) => {
      const t = now + offset;
      const mult = idx === 1 ? 1.12 : 1.0;
      [2350 * mult, 3580 * mult, 4920 * mult].forEach((f, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);

        gain.gain.setValueAtTime(i === 0 ? 0.14 : 0.06, t);
        gain.gain.exponentialRampToValueAtTime(0.0008, t + (i === 0 ? 0.34 : 0.18));

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.36);
      });
    });

    if (!quick) {
      [392.0, 493.88, 587.33].forEach((f) => scheduleAccordionNote(ctx, f, now + 0.24, 0.42, 0.06));
    }
  }

  // 🏔️ Alpské přivítání po přihlášení
  function playCheckinJodel() {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime + 0.01;
    [
      [523.25, 0.0, 0.14],
      [783.99, 0.11, 0.16],
      [659.25, 0.24, 0.14],
      [1046.5, 0.34, 0.32]
    ].forEach(([f, off, dur]) => scheduleAccordionNote(ctx, f, now + off, dur, 0.085));
  }

  function playFallbackPegClick(speedRatio = 0.5) {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320 + Math.min(1, speedRatio) * 340, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.032);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  // ===========================
  // KONFETY
  // ===========================
  const confettiCanvas = document.getElementById('confettiCanvas');
  const confettiCtx = confettiCanvas.getContext('2d');
  let confettiParticles = [];
  let confettiRaf = null;

  function resizeConfetti() {
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;
  }

  function launchConfetti() {
    resizeConfetti();
    const colors = ['#FF2A2A', '#FFEE00', '#00AAFF', '#44EE44', '#FF66CC', '#FF8800', '#FFFFFF'];
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight * 0.42;

    for (let i = 0; i < 130; i++) {
      const angle = Math.random() * TWO_PI;
      const speed = 4 + Math.random() * 14;
      confettiParticles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 5.5,
        size: 6 + Math.random() * 8,
        color: colors[i % colors.length],
        rot: Math.random() * TWO_PI,
        vrot: (Math.random() - 0.5) * 0.3,
        shape: i % 3,
        life: 1
      });
    }

    if (!confettiRaf) {
      tickConfetti();
    }
  }

  function tickConfetti() {
    confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    confettiParticles = confettiParticles.filter((p) => p.life > 0 && p.y < confettiCanvas.height + 40);

    for (const p of confettiParticles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.27;
      p.vx *= 0.99;
      p.rot += p.vrot;
      p.life -= 0.011;

      confettiCtx.save();
      confettiCtx.translate(p.x, p.y);
      confettiCtx.rotate(p.rot);
      confettiCtx.globalAlpha = Math.max(0, Math.min(1, p.life));
      confettiCtx.fillStyle = p.color;
      confettiCtx.strokeStyle = '#111111';
      confettiCtx.lineWidth = 1.5;

      if (p.shape === 0) {
        confettiCtx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
        confettiCtx.strokeRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
      } else if (p.shape === 1) {
        confettiCtx.beginPath();
        confettiCtx.arc(0, 0, p.size * 0.45, 0, TWO_PI);
        confettiCtx.fill();
        confettiCtx.stroke();
      } else {
        confettiCtx.beginPath();
        confettiCtx.moveTo(0, -p.size * 0.6);
        confettiCtx.lineTo(p.size * 0.5, p.size * 0.5);
        confettiCtx.lineTo(-p.size * 0.5, p.size * 0.5);
        confettiCtx.closePath();
        confettiCtx.fill();
        confettiCtx.stroke();
      }
      confettiCtx.restore();
    }

    if (confettiParticles.length > 0) {
      confettiRaf = requestAnimationFrame(tickConfetti);
    } else {
      confettiRaf = null;
      confettiCtx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    }
  }

  // ===========================
  // STAV APLIKACE A DOM
  // ===========================
  let state = createDefaultState();
  let currentPairId = null;
  let wheelRotation = 0;
  let isSpinning = false;
  let bulbTick = 0;
  let pointerTimeout = null;
  let toastTimeout = null;
  let activeSpinRaf = null;

  const els = {
    wheelAudio: document.getElementById('wheelAudio'),
    wheelCanvas: document.getElementById('wheelCanvas'),
    wheelCanvasWrap: document.getElementById('wheelCanvasWrap'),
    wheelPointer: document.getElementById('wheelPointer'),
    spinBtn: document.getElementById('spinBtn'),
    spinBtnTop: document.getElementById('spinBtnTop'),
    spinBtnSub: document.getElementById('spinBtnSub'),
    spinBtnSecondary: document.getElementById('spinBtnSecondary'),
    tickerDish: document.getElementById('tickerDish'),
    remainingBadge: document.getElementById('remainingBadge'),
    identityPillBtn: document.getElementById('identityPillBtn'),
    identityPillName: document.getElementById('identityPillName'),
    activeTargetPill: document.getElementById('activeTargetPill'),
    activeNightLabel: document.getElementById('activeNightLabel'),
    activePairLabel: document.getElementById('activePairLabel'),
    spinQuotaBadge: document.getElementById('spinQuotaBadge'),
    prizeHud: document.getElementById('prizeHud'),
    prizeHudTime: document.getElementById('prizeHudTime'),
    prizeHudCaption: document.getElementById('prizeHudCaption'),
    prizeHudFill: document.getElementById('prizeHudFill'),
    skipToSlowdownBtn: document.getElementById('skipToSlowdownBtn'),
    nightsList: document.getElementById('nightsList'),
    revealAllBtn: document.getElementById('revealAllBtn'),
    addNightBtn: document.getElementById('addNightBtn'),
    shufflePairsBtn: document.getElementById('shufflePairsBtn'),
    resetSpinsBtn: document.getElementById('resetSpinsBtn'),
    boardProgressText: document.getElementById('boardProgressText'),
    boardProgressFill: document.getElementById('boardProgressFill'),
    pairsGrid: document.getElementById('pairsGrid'),
    dishList: document.getElementById('dishList'),
    addDishForm: document.getElementById('addDishForm'),
    newDishInput: document.getElementById('newDishInput'),
    dishPoolCount: document.getElementById('dishPoolCount'),
    dishUsedCount: document.getElementById('dishUsedCount'),
    restoreDefaultDishesBtn: document.getElementById('restoreDefaultDishesBtn'),
    copyLinkBtn: document.getElementById('copyLinkBtn'),
    soundToggleBtn: document.getElementById('soundToggleBtn'),
    sfxZivijoBtn: document.getElementById('sfxZivijoBtn'),
    sfxAccordionBtn: document.getElementById('sfxAccordionBtn'),
    sfxCowbellBtn: document.getElementById('sfxCowbellBtn'),
    sfxCheersBtn: document.getElementById('sfxCheersBtn'),
    identityModal: document.getElementById('identityModal'),
    checkinList: document.getElementById('checkinList'),
    winnerModal: document.getElementById('winnerModal'),
    winnerForText: document.getElementById('winnerForText'),
    winnerDishTitle: document.getElementById('winnerDishTitle'),
    winnerQuote: document.getElementById('winnerQuote'),
    winnerCopyLinkBtn: document.getElementById('winnerCopyLinkBtn'),
    confirmWinnerBtn: document.getElementById('confirmWinnerBtn'),
    syncModalBtn: document.getElementById('syncModalBtn'),
    syncModal: document.getElementById('syncModal'),
    closeSyncModalBtn: document.getElementById('closeSyncModalBtn'),
    shareUrlField: document.getElementById('shareUrlField'),
    copyShareUrlModalBtn: document.getElementById('copyShareUrlModalBtn'),
    jsonStateArea: document.getElementById('jsonStateArea'),
    importJsonBtn: document.getElementById('importJsonBtn'),
    downloadJsonBtn: document.getElementById('downloadJsonBtn'),
    factoryResetBtn: document.getElementById('factoryResetBtn'),
    toast: document.getElementById('toast')
  };

  const wCtx = els.wheelCanvas.getContext('2d');

  // ===========================
  // POMOCNÉ FUNKCE
  // ===========================
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.hidden = false;
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      els.toast.hidden = true;
    }, 3000);
  }

  function formatMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function getCaptionForTime(t) {
    let caption = PRIZE_CAPTIONS[0].text;
    for (const item of PRIZE_CAPTIONS) {
      if (t >= item.t) caption = item.text;
    }
    return caption;
  }

  function getPairMeta(pairId) {
    return PAIR_META.find((m) => m.id === pairId) || PAIR_META[0];
  }

  function getPair(pairId) {
    return state.pairs.find((p) => p.id === pairId) || null;
  }

  function getDish(dishId) {
    return state.dishes.find((d) => d.id === dishId) || null;
  }

  function getUsedDishMap() {
    const map = new Map();
    for (const night of state.nights) {
      if (night.dishId) {
        map.set(night.dishId, night);
      }
    }
    return map;
  }

  function getAvailableDishes() {
    const used = getUsedDishMap();
    return state.dishes.filter((d) => !used.has(d.id));
  }

  function getPairLockedNight(pairId) {
    return state.nights.find((n) => n.pairId === pairId && n.dishId) || null;
  }

  function hasPairSpun(pairId) {
    const pair = getPair(pairId);
    if (!pair) return false;
    return Boolean(pair.hasSpun || getPairLockedNight(pairId));
  }

  function getPairTargetNight(pairId) {
    if (!pairId) return null;
    const locked = getPairLockedNight(pairId);
    if (locked) return locked;
    const open = state.nights.find((n) => n.pairId === pairId && !n.dishId);
    if (open) return open;
    return state.nights.find((n) => !n.dishId) || state.nights[0] || null;
  }

  function saveIdentity(pairId) {
    currentPairId = pairId;
    try {
      if (pairId) {
        localStorage.setItem(IDENTITY_KEY, pairId);
      } else {
        localStorage.removeItem(IDENTITY_KEY);
      }
    } catch {
      // Ignore
    }
  }

  function loadIdentity() {
    try {
      const saved = localStorage.getItem(IDENTITY_KEY);
      if (saved && PAIR_META.some((m) => m.id === saved)) {
        return saved;
      }
    } catch {
      // Ignore
    }
    return null;
  }

  function persistState({ updateHash = true } = {}) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore
    }
    if (updateHash) {
      const hash = encodeStateToHash(state);
      if (hash && window.location.hash !== hash) {
        try {
          window.history.replaceState(null, '', hash);
        } catch {
          // Ignore
        }
      }
    }
  }

  function getShareableUrl() {
    const base = window.location.href.split('#')[0];
    return base + encodeStateToHash(state);
  }

  async function copyToClipboard(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast(successMsg);
    }
  }

  // ===========================
  // VYKRESLENÍ KOLA ŠTĚSTÍ
  // ===========================
  function getPointerSliceIndex(rotation, sliceCount) {
    if (sliceCount <= 0) return -1;
    const arc = TWO_PI / sliceCount;
    const rel = (((-Math.PI / 2 - rotation) % TWO_PI) + TWO_PI) % TWO_PI;
    return Math.floor(rel / arc) % sliceCount;
  }

  function wrapCanvasText(ctx, text, maxWidth, maxLines) {
    const words = text.split(/\s+/);
    const lines = [];
    let current = '';

    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);

    if (lines.length > maxLines) {
      const kept = lines.slice(0, maxLines);
      let last = kept[maxLines - 1];
      while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
        last = last.slice(0, -1);
      }
      kept[maxLines - 1] = `${last}…`;
      return kept;
    }
    return lines;
  }

  function drawWheel() {
    const canvas = els.wheelCanvas;
    const size = canvas.width;
    const cx = size / 2;
    const cy = size / 2;
    const outerR = size * 0.485;
    const rimWidth = 28;
    const wheelR = outerR - rimWidth;

    wCtx.clearRect(0, 0, size, size);

    wCtx.save();
    wCtx.beginPath();
    wCtx.arc(cx, cy, outerR, 0, TWO_PI);
    wCtx.fillStyle = '#0033CC';
    wCtx.fill();

    wCtx.beginPath();
    wCtx.arc(cx, cy, wheelR + 6, 0, TWO_PI);
    wCtx.fillStyle = '#FFFFAA';
    wCtx.fill();

    // 24 žárovek kolem kola
    const bulbCount = 24;
    const bulbOrbit = outerR - rimWidth / 2 + 2;
    for (let i = 0; i < bulbCount; i++) {
      const a = (i / bulbCount) * TWO_PI - Math.PI / 2;
      const bx = cx + Math.cos(a) * bulbOrbit;
      const by = cy + Math.sin(a) * bulbOrbit;
      const lit = (i + bulbTick) % 2 === 0;

      wCtx.beginPath();
      wCtx.arc(bx, by, 6.2, 0, TWO_PI);
      wCtx.fillStyle = lit ? '#FFEE00' : '#FF2266';
      wCtx.fill();
      wCtx.lineWidth = 2;
      wCtx.strokeStyle = '#000044';
      wCtx.stroke();

      if (lit) {
        wCtx.beginPath();
        wCtx.arc(bx - 1.5, by - 1.5, 2, 0, TWO_PI);
        wCtx.fillStyle = '#FFFFFF';
        wCtx.fill();
      }
    }

    const available = getAvailableDishes();

    if (available.length === 0) {
      wCtx.beginPath();
      wCtx.arc(cx, cy, wheelR, 0, TWO_PI);
      wCtx.fillStyle = '#FFFFCC';
      wCtx.fill();
      wCtx.lineWidth = 4;
      wCtx.strokeStyle = '#111111';
      wCtx.stroke();

      wCtx.fillStyle = '#111111';
      wCtx.font = 'bold 26px "Comic Sans MS", "Chalkboard SE", Arial, sans-serif';
      wCtx.textAlign = 'center';
      wCtx.textBaseline = 'middle';
      wCtx.fillText('VŠECHNA JÍDLA ZABRANÁ!', cx, cy - 88);
      wCtx.font = 'bold 16px "Comic Sans MS", Arial, sans-serif';
      wCtx.fillStyle = '#444444';
      wCtx.fillText('Přidej další jídlo nebo resetuj kolo!', cx, cy + 92);
      wCtx.restore();
      return;
    }

    const count = available.length;
    const arc = TWO_PI / count;

    for (let i = 0; i < count; i++) {
      const dish = available[i];
      const startAngle = wheelRotation + i * arc;
      const endAngle = startAngle + arc;
      const palette = WHEEL_PALETTE[i % WHEEL_PALETTE.length];

      wCtx.beginPath();
      wCtx.moveTo(cx, cy);
      wCtx.arc(cx, cy, wheelR, startAngle, endAngle);
      wCtx.closePath();
      wCtx.fillStyle = palette.bg;
      wCtx.fill();

      const midAngle = startAngle + arc / 2;
      wCtx.save();
      wCtx.translate(cx + Math.cos(midAngle) * (wheelR - 18), cy + Math.sin(midAngle) * (wheelR - 18));
      wCtx.beginPath();
      wCtx.arc(0, 0, 4.2, 0, TWO_PI);
      wCtx.fillStyle = palette.accent;
      wCtx.fill();
      wCtx.restore();

      wCtx.lineWidth = 3;
      wCtx.strokeStyle = '#111111';
      wCtx.stroke();

      wCtx.save();
      wCtx.translate(cx, cy);
      wCtx.rotate(midAngle);

      const fontSize = count <= 6 ? 21 : count <= 10 ? 18 : count <= 14 ? 15.5 : 13.5;
      wCtx.font = `bold ${fontSize}px "Comic Sans MS", "Chalkboard SE", Arial, sans-serif`;
      wCtx.fillStyle = palette.text;
      wCtx.textAlign = 'right';
      wCtx.textBaseline = 'middle';

      const maxTextWidth = wheelR - 102;
      const maxLines = count <= 10 ? 2 : 1;
      const lines = wrapCanvasText(wCtx, dish.name, maxTextWidth, maxLines);
      const lineHeight = fontSize * 1.12;
      const startY = -((lines.length - 1) * lineHeight) / 2;

      lines.forEach((line, lineIdx) => {
        wCtx.fillText(line, wheelR - 30, startY + lineIdx * lineHeight);
      });
      wCtx.restore();
    }

    // Kolíčky na okraji
    for (let i = 0; i < count; i++) {
      const pinAngle = wheelRotation + i * arc;
      const px = cx + Math.cos(pinAngle) * (wheelR - 5);
      const py = cy + Math.sin(pinAngle) * (wheelR - 5);

      wCtx.beginPath();
      wCtx.arc(px, py, 5.2, 0, TWO_PI);
      wCtx.fillStyle = '#FFFFFF';
      wCtx.fill();
      wCtx.lineWidth = 2.5;
      wCtx.strokeStyle = '#111111';
      wCtx.stroke();
    }

    // Středový kruh
    wCtx.beginPath();
    wCtx.arc(cx, cy, 62, 0, TWO_PI);
    wCtx.fillStyle = '#FFFFAA';
    wCtx.fill();
    wCtx.lineWidth = 4;
    wCtx.strokeStyle = '#111111';
    wCtx.stroke();

    wCtx.restore();
  }

  setInterval(() => {
    if (!isSpinning) {
      bulbTick = (bulbTick + 1) % 2;
      drawWheel();
    }
  }, 650);

  // ===========================
  // ERIC ANDRE AUDIO-SYNCED TOČENÍ
  // ===========================
  function kickPointer(intensity = 1) {
    const deg = -(14 + Math.min(1, intensity) * 14);
    els.wheelPointer.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    clearTimeout(pointerTimeout);
    pointerTimeout = setTimeout(() => {
      els.wheelPointer.style.transform = 'rotate(0deg)';
    }, 65);
  }

  function finalizeSpinLock(pairId, targetNightId, winnerDish) {
    const pair = getPair(pairId);
    if (pair) {
      pair.hasSpun = true;
    }

    let night = state.nights.find((n) => n.id === targetNightId);
    if (!night) {
      night = {
        id: `n${Date.now().toString(36)}`,
        label: `VEČER ${String(state.nights.length + 1).padStart(2, '0')}`,
        pairId,
        dishId: winnerDish.id
      };
      state.nights.push(night);
    } else {
      night.pairId = pairId;
      night.dishId = winnerDish.id;
    }

    persistState();
    renderAll();

    els.tickerDish.textContent = `★ ZAMČENO: ${winnerDish.name}`;
    openWinnerModal(night.id, winnerDish.id);
    launchConfetti();
  }

  function startSpin() {
    if (isSpinning) return;

    if (!currentPairId) {
      openIdentityModal();
      showToast('Nejdřív nám řekni, která jste dvojice!');
      return;
    }

    if (hasPairSpun(currentPairId)) {
      const myPair = getPair(currentPairId);
      showToast(`${myPair ? myPair.name : 'Vaše dvojice'} už svůj 1 pokus vyčerpala! Pošli odkaz dalším.`);
      return;
    }

    const available = getAvailableDishes();
    if (available.length === 0) {
      showToast('Na kole nezbylo žádné jídlo — nejdřív nějaké přidej!');
      return;
    }

    const targetNight = getPairTargetNight(currentPairId);
    if (!targetNight) return;

    // Pick this pair's pre-dealt unique dish so simultaneous spins across 4 laptops NEVER overlap!
    const dealMap = getSeededDealMap();
    const dealtDishId = dealMap.get(currentPairId);
    let winnerIdx = available.findIndex((d) => d.id === dealtDishId);
    if (winnerIdx === -1) {
      winnerIdx = 0;
    }
    const winnerDish = available[winnerIdx];
    const arc = TWO_PI / available.length;
    const interiorOffset = 0.24 + Math.random() * 0.52;
    const targetMod = (((-Math.PI / 2 - (winnerIdx + interiorOffset) * arc) % TWO_PI) + TWO_PI) % TWO_PI;

    const startRotation = wheelRotation;
    const rawEndMod = (((startRotation + BASE_SPIN_ANGLE) % TWO_PI) + TWO_PI) % TWO_PI;
    let deltaMod = targetMod - rawEndMod;
    if (deltaMod > Math.PI) deltaMod -= TWO_PI;
    if (deltaMod < -Math.PI) deltaMod += TWO_PI;

    const totalSpinAngle = BASE_SPIN_ANGLE + deltaMod;
    const angleScale = totalSpinAngle / BASE_SPIN_ANGLE;

    isSpinning = true;
    renderHeaderAndTarget();

    els.prizeHud.hidden = false;
    els.skipToSlowdownBtn.disabled = false;
    els.prizeHudCaption.textContent = PRIZE_CAPTIONS[0].text;
    els.prizeHudTime.textContent = `00:00 / ${formatMMSS(T_SPIN_STOP)}`;
    els.prizeHudFill.style.width = '0%';
    els.tickerDish.textContent = '🔔 OH, IT’S TIME FOR THE WHEEL OF PRIZES!';

    const audio = els.wheelAudio;
    let usingAudioClock = true;
    let fallbackStartMs = performance.now();

    try {
      audio.pause();
      audio.currentTime = 0;
      audio.muted = !state.soundOn;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          usingAudioClock = false;
          fallbackStartMs = performance.now();
        });
      }
    } catch {
      usingAudioClock = false;
      fallbackStartMs = performance.now();
    }

    let lastSliceIdx = getPointerSliceIndex(wheelRotation, available.length);
    let lastBulbMs = performance.now();

    function frame(now) {
      let t;
      if (usingAudioClock && !audio.error) {
        t = audio.currentTime;
        if (audio.ended && t < T_SPIN_STOP) {
          t = T_SPIN_STOP;
        }
      } else {
        const elapsedSec = (now - fallbackStartMs) / 1000;
        t = Math.min(T_SPIN_STOP, T_SPIN_STOP - 7.0 + elapsedSec);
      }

      const pct = Math.min(100, Math.max(0, (t / T_SPIN_STOP) * 100));
      els.prizeHudFill.style.width = `${pct.toFixed(1)}%`;
      els.prizeHudTime.textContent = `${formatMMSS(Math.min(t, T_SPIN_STOP))} / ${formatMMSS(T_SPIN_STOP)}`;
      els.prizeHudCaption.textContent = getCaptionForTime(t);

      const hyped = (t >= 3.5 && t < 12.2) || (t >= 12.6 && t < 48.0);
      els.wheelCanvasWrap.classList.toggle('is-hyped', hyped);

      if (t < T_SPIN_START) {
        const rock = t > 9.5 ? Math.sin(t * 28) * 0.035 : Math.sin(t * 10) * 0.01;
        wheelRotation = startRotation + rock;
        if (now - lastBulbMs > 120) {
          bulbTick = (bulbTick + 1) % 2;
          lastBulbMs = now;
        }
      } else {
        const clampedT = Math.min(T_SPIN_STOP, t);
        wheelRotation = startRotation + angleScale * cumulativeSpinAngle(clampedT);
        const speed = instantSpinSpeed(clampedT);
        const speedRatio = Math.min(1, speed / 22);

        const currentIdx = getPointerSliceIndex(wheelRotation, available.length);
        if (currentIdx !== lastSliceIdx) {
          lastSliceIdx = currentIdx;
          kickPointer(speedRatio);
          if (!usingAudioClock) {
            playFallbackPegClick(speedRatio);
          }
          if (available[currentIdx]) {
            els.tickerDish.textContent = available[currentIdx].name;
          }
        }

        const bulbInterval = Math.max(55, 290 - speedRatio * 235);
        if (now - lastBulbMs > bulbInterval) {
          bulbTick = (bulbTick + 1) % 2;
          lastBulbMs = now;
        }
      }

      drawWheel();

      if (t < T_SPIN_STOP) {
        activeSpinRaf = requestAnimationFrame(frame);
      } else {
        activeSpinRaf = null;
        wheelRotation = (((startRotation + totalSpinAngle) % TWO_PI) + TWO_PI) % TWO_PI;
        drawWheel();

        isSpinning = false;
        els.wheelCanvasWrap.classList.remove('is-hyped');
        els.skipToSlowdownBtn.disabled = true;
        els.prizeHudCaption.textContent = '😐 "I’ll just move to North Korea. Okay."';

        finalizeSpinLock(currentPairId, targetNight.id, winnerDish);
      }
    }

    activeSpinRaf = requestAnimationFrame(frame);
  }

  els.wheelAudio.addEventListener('timeupdate', () => {
    const t = els.wheelAudio.currentTime;
    if (!isSpinning && !els.wheelAudio.paused && t >= T_SPIN_STOP) {
      els.prizeHudCaption.textContent = getCaptionForTime(t);
      if (t >= 63.5) {
        els.winnerQuote.textContent = '“I’ll just move to North Korea. Okay.”';
      }
    }
  });

  els.wheelAudio.addEventListener('ended', () => {
    if (!isSpinning) {
      els.prizeHud.hidden = true;
    }
  });

  // ===========================
  // MODÁLNÍ OKNA
  // ===========================
  function openIdentityModal() {
    renderCheckinList();
    els.identityModal.hidden = false;
  }

  function closeIdentityModal() {
    if (!currentPairId) return;
    els.identityModal.hidden = true;
  }

  function renderCheckinList() {
    els.checkinList.innerHTML = '';

    state.pairs.forEach((pair, idx) => {
      const meta = getPairMeta(pair.id);
      const spun = hasPairSpun(pair.id);
      const lockedNight = getPairLockedNight(pair.id);
      const lockedDish = lockedNight && lockedNight.dishId ? getDish(lockedNight.dishId) : null;

      const row = document.createElement('div');
      row.className = `checkin-row${pair.id === currentPairId ? ' is-current' : ''}`;

      const emblem = document.createElement('div');
      emblem.className = 'checkin-emblem';
      emblem.style.backgroundColor = meta.color;
      emblem.textContent = meta.emblem;

      const fields = document.createElement('div');
      fields.className = 'checkin-fields';

      const nameInput = document.createElement('input');
      nameInput.type = 'text';
      nameInput.className = 'checkin-name-input';
      nameInput.value = pair.name;
      nameInput.maxLength = 36;
      nameInput.placeholder = `Jména dvojice ${idx + 1}...`;
      nameInput.setAttribute('aria-label', `Upravit jméno dvojice ${idx + 1}`);
      nameInput.addEventListener('input', () => {
        pair.name = nameInput.value.trim() || `Dvojice ${idx + 1}`;
        persistState();
        renderHeaderAndTarget();
        renderNightsBoard();
        renderPairs();
      });

      const statusLine = document.createElement('div');
      statusLine.className = `checkin-status-line${spun ? ' is-done' : ''}`;
      statusLine.textContent = spun
        ? `✓ ODTOČENO · ${lockedDish ? lockedDish.name : 'Jídlo zamčeno'}`
        : `★ PŘIPRAVENO · 1 TOČENÍ VOLNÉ`;

      fields.appendChild(nameInput);
      fields.appendChild(statusLine);

      const pickBtn = document.createElement('button');
      pickBtn.type = 'button';
      pickBtn.className = `btn btn--mini ${spun ? 'btn--gray' : 'btn--cyan'}`;
      pickBtn.textContent = spun ? 'Zobrazit jako my' : 'To jsme my! →';
      pickBtn.addEventListener('click', () => {
        if (nameInput.value.trim()) {
          pair.name = nameInput.value.trim();
        }
        saveIdentity(pair.id);
        persistState();
        els.identityModal.hidden = true;
        renderAll();
        playCheckinJodel();
        showToast(
          spun
            ? `Ahoj ${pair.name}! Vaše narozeninové točení už je zamčené.`
            : `Ahoj ${pair.name}! Jste na řadě — máte 1 točení na kole!`
        );
      });

      row.appendChild(emblem);
      row.appendChild(fields);
      row.appendChild(pickBtn);
      els.checkinList.appendChild(row);
    });
  }

  function openWinnerModal(nightId, dishId) {
    const night = state.nights.find((n) => n.id === nightId);
    const dish = getDish(dishId);
    if (!night || !dish) return;
    const pair = getPair(night.pairId);
    const meta = getPairMeta(night.pairId);

    els.winnerForText.textContent = `${night.label} · ${meta.emblem} ${pair ? pair.name.toUpperCase() : ''}`;
    els.winnerDishTitle.textContent = dish.name;
    els.winnerQuote.textContent = '“I’ll just move to North Korea. Okay.”';
    els.winnerModal.hidden = false;
    els.winnerCopyLinkBtn.focus();
  }

  function closeWinnerModal() {
    els.winnerModal.hidden = true;
  }

  function openSyncModal() {
    els.shareUrlField.value = getShareableUrl();
    els.jsonStateArea.value = JSON.stringify(state, null, 2);
    els.syncModal.hidden = false;
  }

  function closeSyncModal() {
    els.syncModal.hidden = true;
  }

  // ===========================
  // VYKRESLENÍ UI
  // ===========================
  function renderHeaderAndTarget() {
    const available = getAvailableDishes();
    els.remainingBadge.textContent = czechDishCount(available.length);

    const myPair = currentPairId ? getPair(currentPairId) : null;
    const myMeta = currentPairId ? getPairMeta(currentPairId) : null;
    const mySpun = currentPairId ? hasPairSpun(currentPairId) : false;
    const myNight = currentPairId ? getPairTargetNight(currentPairId) : null;

    if (myPair && myMeta) {
      els.identityPillName.textContent = `${myMeta.emblem} ${myPair.name}`;
      els.activeTargetPill.style.backgroundColor = myMeta.color;
      els.activeNightLabel.textContent = myNight ? myNight.label : 'CHATA';
      els.activePairLabel.textContent = `${myMeta.emblem} ${myPair.name}`;

      if (mySpun) {
        els.spinQuotaBadge.textContent = '✓ 0 / 1 TOČENÍ ZBÝVÁ';
        els.spinQuotaBadge.className = 'spin-quota-badge is-used';
      } else {
        els.spinQuotaBadge.textContent = '★ 1 / 1 TOČENÍ VOLNÉ';
        els.spinQuotaBadge.className = 'spin-quota-badge';
      }
    } else {
      els.identityPillName.textContent = 'vyber dvojici';
      els.activeTargetPill.style.backgroundColor = '#111111';
      els.activeNightLabel.textContent = 'KROK 1';
      els.activePairLabel.textContent = 'Nejdřív se přihlas';
      els.spinQuotaBadge.textContent = 'KDO JSTE?';
      els.spinQuotaBadge.className = 'spin-quota-badge is-unclaimed';
    }

    els.soundToggleBtn.textContent = state.soundOn ? '🔊' : '🔇';
    els.soundToggleBtn.setAttribute('aria-pressed', String(state.soundOn));

    if (isSpinning) {
      els.spinBtn.disabled = true;
      els.spinBtn.classList.remove('is-locked');
      els.spinBtnTop.textContent = 'POČKEJ';
      els.spinBtnSub.textContent = 'TOČÍ SE';
      els.spinBtnSecondary.disabled = true;
      els.spinBtnSecondary.textContent = '🎡 KOLO SE TOČÍ...';
    } else if (!myPair) {
      els.spinBtn.disabled = false;
      els.spinBtn.classList.remove('is-locked');
      els.spinBtnTop.textContent = 'KDO?';
      els.spinBtnSub.textContent = 'PŘIHLAS SE';
      els.spinBtnSecondary.disabled = false;
      els.spinBtnSecondary.textContent = '⛷️ PŘIHLÁSIT SE A TOČIT';
    } else if (mySpun) {
      els.spinBtn.disabled = true;
      els.spinBtn.classList.add('is-locked');
      els.spinBtnTop.textContent = 'HOTOVO';
      els.spinBtnSub.textContent = 'ZAMČENO ✓';
      els.spinBtnSecondary.disabled = true;
      els.spinBtnSecondary.textContent = '✓ VAŠE TOČENÍ JE ZAMČENÉ';
      const lockedNight = getPairLockedNight(currentPairId);
      const lockedDish = lockedNight && lockedNight.dishId ? getDish(lockedNight.dishId) : null;
      if (lockedDish) {
        els.tickerDish.textContent = `✓ Vaše jídlo: ${lockedDish.name}`;
      }
    } else if (available.length === 0) {
      els.spinBtn.disabled = true;
      els.spinBtn.classList.remove('is-locked');
      els.spinBtnTop.textContent = 'NIC';
      els.spinBtnSub.textContent = 'PŘIDEJ JÍDLO';
      els.spinBtnSecondary.disabled = true;
      els.spinBtnSecondary.textContent = 'Přidej nejdřív nějaké jídlo';
    } else {
      els.spinBtn.disabled = false;
      els.spinBtn.classList.remove('is-locked');
      els.spinBtnTop.textContent = 'TOČ!';
      els.spinBtnSub.textContent = '1 POKUS!';
      els.spinBtnSecondary.disabled = false;
      els.spinBtnSecondary.textContent = '🎡 ROZTOČIT KOLO!!';
      if (els.tickerDish.textContent.startsWith('Nejdřív') || els.tickerDish.textContent.startsWith('✓ Vaše jídlo')) {
        els.tickerDish.textContent = `Jde se na to, ${myPair.name} — klikni na TOČ! (zvuk nahlas 🔊)`;
      }
    }
  }

  function renderNightsBoard() {
    els.nightsList.innerHTML = '';

    state.nights.forEach((night) => {
      const pair = getPair(night.pairId) || state.pairs[0];
      const meta = getPairMeta(pair.id);
      const dish = night.dishId ? getDish(night.dishId) : null;
      const isYours = pair.id === currentPairId;

      const card = document.createElement('div');
      card.className = `night-card${isYours ? ' is-active is-yours' : ' is-other'}${dish ? ' is-done' : ''}`;
      card.addEventListener('click', (e) => {
        if (e.target.closest('input, select, button')) return;
        if (!currentPairId) {
          openIdentityModal();
          return;
        }
        if (!isYours) {
          showToast(`Tohle je večer pro ${pair.name} — klikni nahoře na [přepnout], pokud jste to vy!`);
        } else if (hasPairSpun(currentPairId)) {
          showToast('Váš 1 pokus už je zamčený!');
        } else {
          showToast('Jste na řadě! Klikni na TOČ! a roztoč kolo.');
        }
      });

      const top = document.createElement('div');
      top.className = 'night-card__top';

      const labelInput = document.createElement('input');
      labelInput.type = 'text';
      labelInput.className = 'night-title-input';
      labelInput.value = night.label;
      labelInput.maxLength = 22;
      labelInput.setAttribute('aria-label', 'Název večera');
      labelInput.addEventListener('change', () => {
        night.label = labelInput.value.trim() || 'VEČER';
        labelInput.value = night.label;
        persistState();
        renderHeaderAndTarget();
        renderDishes();
      });

      const controls = document.createElement('div');
      controls.className = 'night-card__controls';

      const select = document.createElement('select');
      select.className = 'pair-select';
      select.style.backgroundColor = meta.color;
      select.disabled = Boolean(dish);
      select.setAttribute('aria-label', `Dvojice pro ${night.label}`);
      state.pairs.forEach((p) => {
        const pm = getPairMeta(p.id);
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = `${pm.emblem} ${p.name}`;
        if (p.id === night.pairId) opt.selected = true;
        select.appendChild(opt);
      });
      select.addEventListener('change', () => {
        night.pairId = select.value;
        persistState();
        renderAll();
      });
      controls.appendChild(select);

      if (state.nights.length > 4 && !dish) {
        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'night-remove-btn';
        removeBtn.title = 'Odebrat tento večer';
        removeBtn.textContent = '×';
        removeBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          state.nights = state.nights.filter((n) => n.id !== night.id);
          persistState();
          renderAll();
        });
        controls.appendChild(removeBtn);
      }

      top.appendChild(labelInput);
      top.appendChild(controls);
      card.appendChild(top);

      const slot = document.createElement('div');
      slot.className = `night-dish-slot${dish ? ' is-filled' : ''}`;

      if (dish) {
        const dishNameEl = document.createElement('span');
        dishNameEl.className = 'night-dish-name';
        dishNameEl.textContent = dish.name;

        const stamp = document.createElement('span');
        stamp.className = 'night-locked-stamp';
        stamp.textContent = '✓ ZAMČENO';

        slot.appendChild(dishNameEl);
        slot.appendChild(stamp);
      } else {
        const emptyEl = document.createElement('span');
        emptyEl.className = 'night-dish-empty';
        emptyEl.textContent = isYours
          ? 'VAŠE ŘADA — KLIKNI NA TOČIT!'
          : `Čeká se, až si zatočí ${pair.name}...`;
        slot.appendChild(emptyEl);
      }

      card.appendChild(slot);
      els.nightsList.appendChild(card);
    });

    const spunCount = state.pairs.filter((p) => hasPairSpun(p.id)).length;
    const pct = Math.round((spunCount / state.pairs.length) * 100);
    els.boardProgressText.textContent = `${spunCount} / ${state.pairs.length} DVOJIC ODTOČENO`;
    els.boardProgressFill.style.width = `${pct}%`;
  }

  function renderPairs() {
    els.pairsGrid.innerHTML = '';
    state.pairs.forEach((pair, idx) => {
      const meta = getPairMeta(pair.id);
      const spun = hasPairSpun(pair.id);
      const isMe = pair.id === currentPairId;

      const card = document.createElement('div');
      card.className = `pair-card${isMe ? ' is-me' : ''}`;

      const stripe = document.createElement('div');
      stripe.className = 'pair-card__stripe';
      stripe.style.backgroundColor = meta.color;
      stripe.innerHTML = `<span>DVOJICE 0${idx + 1} · ${meta.badge}${isMe ? ' (VY)' : ''}</span><span>${meta.emblem}</span>`;

      const body = document.createElement('div');
      body.className = 'pair-card__body';

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'pair-name-input';
      input.value = pair.name;
      input.maxLength = 36;
      input.placeholder = `Jména dvojice ${idx + 1}...`;
      input.setAttribute('aria-label', `Jméno dvojice ${idx + 1}`);

      input.addEventListener('input', () => {
        pair.name = input.value.trim() || `Dvojice ${idx + 1}`;
        persistState();
        renderHeaderAndTarget();
        renderNightsBoard();
      });

      input.addEventListener('blur', () => {
        if (!input.value.trim()) {
          input.value = pair.name;
        }
      });

      const metaRow = document.createElement('div');
      metaRow.className = 'pair-card__meta';
      const statusBadge = document.createElement('span');
      statusBadge.className = `pair-status-pill${spun ? ' is-done' : ''}`;
      statusBadge.textContent = spun ? '✓ ODTOČENO' : '1 TOČENÍ';

      const claimLink = document.createElement('button');
      claimLink.type = 'button';
      claimLink.className = 'btn btn--mini btn--gray';
      claimLink.textContent = isMe ? '✓ To jsme my' : 'Přepnout na nás';
      claimLink.disabled = isMe || isSpinning;
      claimLink.addEventListener('click', () => {
        saveIdentity(pair.id);
        renderAll();
        showToast(`Přepnuto na dvojici ${pair.name}!`);
      });

      metaRow.appendChild(statusBadge);
      metaRow.appendChild(claimLink);

      body.appendChild(input);
      body.appendChild(metaRow);
      card.appendChild(stripe);
      card.appendChild(body);
      els.pairsGrid.appendChild(card);
    });
  }

  function renderDishes() {
    els.dishList.innerHTML = '';
    const usedMap = getUsedDishMap();
    const availableCount = state.dishes.length - usedMap.size;

    els.dishPoolCount.textContent = `${availableCount} volných`;
    els.dishUsedCount.textContent = `${usedMap.size} zabraných`;

    state.dishes.forEach((dish, idx) => {
      const usedByNight = usedMap.get(dish.id);
      const palette = WHEEL_PALETTE[idx % WHEEL_PALETTE.length];

      const li = document.createElement('li');
      li.className = `dish-item${usedByNight ? ' is-used' : ''}`;

      const swatch = document.createElement('span');
      swatch.className = 'dish-swatch';
      swatch.style.backgroundColor = palette.bg;

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'dish-edit-input';
      input.value = dish.name;
      input.maxLength = 48;
      input.disabled = Boolean(usedByNight);
      input.setAttribute('aria-label', `Upravit jídlo ${dish.name}`);
      input.addEventListener('change', () => {
        const cleaned = input.value.trim();
        if (!cleaned) {
          input.value = dish.name;
          return;
        }
        dish.name = cleaned;
        persistState();
        drawWheel();
        renderNightsBoard();
      });

      li.appendChild(swatch);
      li.appendChild(input);

      if (usedByNight) {
        const tag = document.createElement('span');
        tag.className = 'dish-status-tag';
        tag.textContent = usedByNight.label;
        li.appendChild(tag);
      } else {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'dish-delete-btn';
        delBtn.title = 'Smazat jídlo';
        delBtn.textContent = '×';
        delBtn.addEventListener('click', () => {
          if (isSpinning) return;
          state.dishes = state.dishes.filter((d) => d.id !== dish.id);
          persistState();
          renderAll();
        });
        li.appendChild(delBtn);
      }

      els.dishList.appendChild(li);
    });
  }

  function renderAll() {
    renderHeaderAndTarget();
    renderNightsBoard();
    renderPairs();
    renderDishes();
    drawWheel();
  }

  // ===========================
  // UDÁLOSTI
  // ===========================
  els.spinBtn.addEventListener('click', startSpin);
  els.spinBtnSecondary.addEventListener('click', startSpin);

  els.skipToSlowdownBtn.addEventListener('click', () => {
    if (!isSpinning) return;
    try {
      if (els.wheelAudio.currentTime < T_FINALE_JUMP) {
        els.wheelAudio.currentTime = T_FINALE_JUMP;
        showToast('⏩ Přeskočeno rovnou na finále!');
      }
    } catch {
      // Ignore
    }
  });

  els.identityPillBtn.addEventListener('click', () => {
    if (isSpinning) return;
    openIdentityModal();
  });

  els.identityModal.addEventListener('click', (e) => {
    if (e.target === els.identityModal && currentPairId) {
      closeIdentityModal();
    }
  });

  els.confirmWinnerBtn.addEventListener('click', () => {
    closeWinnerModal();
    if (!els.wheelAudio.paused) {
      els.wheelAudio.pause();
      els.prizeHud.hidden = true;
    }
    playZivijoFanfare();
    launchConfetti();
    showToast('🎺 Živijó! Na zdraví & dobrou chuť!');
  });

  els.winnerCopyLinkBtn.addEventListener('click', () => {
    playAlpineCowbell(true);
    copyToClipboard(getShareableUrl(), 'Odkaz zkopírován! Pošli ho do skupiny dalším.');
  });

  // Rakousko × Česko zvuky
  els.sfxZivijoBtn.addEventListener('click', () => {
    playZivijoFanfare();
    launchConfetti();
    showToast('🎺 Živijó! Všechno nejlepší Aničko & Josefíno! 🎂');
  });

  els.sfxAccordionBtn.addEventListener('click', () => {
    playAlpenPolka();
    showToast('🪗 Alpen-Polka! Tyrolsko × Česko jede!');
  });

  els.sfxCowbellBtn.addEventListener('click', () => {
    playAlpineCowbell(false);
    showToast('🐄 Zvon z alpské pastviny!');
  });

  els.sfxCheersBtn.addEventListener('click', () => {
    playBeerCheers(false);
    showToast('🍺 Na zdraví & Prost na Aničku a Josefínu!');
  });

  els.revealAllBtn.addEventListener('click', () => {
    if (isSpinning) return;
    const allLocked = state.pairs.every((p) => hasPairSpun(p.id));
    if (allLocked) {
      showToast('Všechny 4 dvojice už jsou odhalené!');
      return;
    }
    if (!window.confirm('Odhalit výsledky všech 4 dvojic na jídelníčku? (Zobrazí přesně ta jídla, která si ostatní vytočili / vytočí!)')) {
      return;
    }
    const dealMap = getSeededDealMap();
    state.pairs.forEach((pair) => {
      const dishId = dealMap.get(pair.id);
      if (!dishId) return;
      pair.hasSpun = true;
      let night = state.nights.find((n) => n.pairId === pair.id);
      if (!night) {
        night = state.nights.find((n) => !n.dishId);
      }
      if (night) {
        night.pairId = pair.id;
        night.dishId = dishId;
      }
    });
    persistState();
    renderAll();
    playZivijoFanfare();
    launchConfetti();
    showToast('👀 Všechny 4 dvojice odhaleny — nula duplicit!');
  });

  els.addNightBtn.addEventListener('click', () => {
    const nextNum = state.nights.length + 1;
    const nextPair = state.pairs[(nextNum - 1) % state.pairs.length];
    const newNight = {
      id: `n${Date.now().toString(36)}`,
      label: `VEČER ${String(nextNum).padStart(2, '0')}`,
      pairId: nextPair.id,
      dishId: null
    };
    state.nights.push(newNight);
    persistState();
    renderAll();
    showToast(`Přidán ${newNight.label}!`);
  });

  els.shufflePairsBtn.addEventListener('click', () => {
    if (isSpinning) return;
    const slots = state.nights.map((n) => ({ pairId: n.pairId, dishId: n.dishId }));
    for (let i = slots.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [slots[i], slots[j]] = [slots[j], slots[i]];
    }
    state.nights.forEach((night, idx) => {
      night.pairId = slots[idx].pairId;
      night.dishId = slots[idx].dishId;
    });
    persistState();
    renderAll();
    showToast('Pořadí večerů zamícháno (zamčená jídla zůstala svým dvojicím)!');
  });

  els.resetSpinsBtn.addEventListener('click', () => {
    if (isSpinning) return;
    const anySpun = state.pairs.some((p) => hasPairSpun(p.id));
    if (!anySpun) {
      showToast('Všechny 4 dvojice mají svůj pokus stále volný.');
      return;
    }
    if (!window.confirm('Opravdu resetovat celé kolo? Smažou se zamčená jídla a všechny 4 dvojice dostanou zpět 1 točení.')) {
      return;
    }
    state.pairs.forEach((p) => {
      p.hasSpun = false;
    });
    state.nights.forEach((n) => {
      n.dishId = null;
    });
    state.roundSeed = `kolo-${Math.random().toString(36).slice(2, 8)}`;
    els.wheelAudio.pause();
    els.prizeHud.hidden = true;
    persistState();
    renderAll();
    els.tickerDish.textContent = 'Nové losování připraveno! Pošli 🔗 odkaz ostatním, ať máte stejné kolo.';
    showToast('Nové kolo připraveno — pošli odkaz ostatním!');
  });

  els.addDishForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (isSpinning) return;
    const raw = els.newDishInput.value.trim();
    if (!raw) return;

    const exists = state.dishes.some((d) => d.name.toLowerCase() === raw.toLowerCase());
    if (exists) {
      showToast('Tohle jídlo už na seznamu je!');
      return;
    }

    state.dishes.push({
      id: `d${Date.now().toString(36)}`,
      name: raw.slice(0, 48)
    });
    els.newDishInput.value = '';
    persistState();
    renderAll();
    playBeerCheers(true);
    showToast(`Přidáno „${raw}“ na kolo!`);
  });

  els.restoreDefaultDishesBtn.addEventListener('click', () => {
    if (isSpinning) return;
    const existingLower = new Set(state.dishes.map((d) => d.name.toLowerCase()));
    let added = 0;
    DEFAULT_DISH_NAMES.forEach((name, idx) => {
      if (!existingLower.has(name.toLowerCase())) {
        state.dishes.push({ id: `ds${Date.now().toString(36)}${idx}`, name });
        added++;
      }
    });
    if (added > 0) {
      persistState();
      renderAll();
      playAlpenPolka();
      showToast(`Přidáno ${added} rakouských a českých jídel!`);
    } else {
      showToast('Všechna AT/CZ jídla už na seznamu máš.');
    }
  });

  els.copyLinkBtn.addEventListener('click', () => {
    playAlpineCowbell(true);
    copyToClipboard(getShareableUrl(), 'Skupinový odkaz zkopírován — pošli ho do chatu!');
  });

  els.soundToggleBtn.addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    els.wheelAudio.muted = !state.soundOn;
    persistState({ updateHash: false });
    renderHeaderAndTarget();
    showToast(state.soundOn ? 'Zvuky zapnuty 🔊' : 'Zvuky ztlumeny 🔇');
  });

  // Záloha / Sdílení okno
  els.syncModalBtn.addEventListener('click', openSyncModal);
  els.closeSyncModalBtn.addEventListener('click', closeSyncModal);
  els.syncModal.addEventListener('click', (e) => {
    if (e.target === els.syncModal) closeSyncModal();
  });

  els.copyShareUrlModalBtn.addEventListener('click', () => {
    copyToClipboard(els.shareUrlField.value, 'Skupinový odkaz zkopírován!');
  });

  els.importJsonBtn.addEventListener('click', () => {
    try {
      const parsed = JSON.parse(els.jsonStateArea.value);
      state = sanitizeState(parsed);
      persistState();
      renderAll();
      closeSyncModal();
      showToast('JSON stav načten!');
    } catch {
      showToast('Neplatný JSON — zkontroluj prosím formát.');
    }
  });

  els.downloadJsonBtn.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'menu.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Staženo menu.json!');
  });

  els.factoryResetBtn.addEventListener('click', () => {
    if (!window.confirm('Resetovat dvojice, jídelníček, točení i přihlášení na výchozí stav?')) return;
    state = createDefaultState();
    saveIdentity(null);
    els.wheelAudio.pause();
    els.prizeHud.hidden = true;
    persistState();
    renderAll();
    closeSyncModal();
    openIdentityModal();
    showToast('Vše resetováno na čerstvé narozeninové kolo.');
  });

  // Klávesové zkratky
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!els.syncModal.hidden) closeSyncModal();
      if (!els.winnerModal.hidden) closeWinnerModal();
      if (!els.identityModal.hidden && currentPairId) closeIdentityModal();
      return;
    }
    if (
      e.code === 'Space' &&
      els.winnerModal.hidden &&
      els.syncModal.hidden &&
      els.identityModal.hidden &&
      !e.target.closest('input, textarea, select, button')
    ) {
      e.preventDefault();
      startSpin();
    }
  });

  window.addEventListener('resize', resizeConfetti);

  window.addEventListener('hashchange', () => {
    const fromHash = decodeStateFromHash(window.location.hash);
    if (fromHash) {
      state = fromHash;
      persistState({ updateHash: false });
      renderAll();
      showToast('Synchronizováno ze sdíleného odkazu!');
    }
  });

  // ===========================
  // START APLIKACE
  // ===========================
  async function init() {
    currentPairId = loadIdentity();

    const fromHash = decodeStateFromHash(window.location.hash);
    if (fromHash) {
      state = fromHash;
      persistState({ updateHash: false });
      renderAll();
      if (!currentPairId) {
        openIdentityModal();
      }
      showToast('Načten sdílený narozeninový jídelníček!');
      return;
    }

    let loadedLocal = false;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        state = sanitizeState(JSON.parse(saved));
        loadedLocal = true;
      }
    } catch {
      // Ignore
    }

    if (loadedLocal) {
      persistState({ updateHash: true });
      renderAll();
      if (!currentPairId) {
        openIdentityModal();
      }
      return;
    }

    try {
      const res = await fetch('./menu.json', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        state = sanitizeState(json);
      }
    } catch {
      // No menu.json; use defaults
    }

    persistState({ updateHash: true });
    renderAll();

    if (!currentPairId) {
      openIdentityModal();
    }
  }

  init();
})();
