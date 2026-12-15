(() => {
  'use strict';

  // Backend API URL (Render Web Service). Can also be overridden via ?api=https://...
  const DEFAULT_API_BASE = 'https://hutten-rad.onrender.com';
  const urlParams = new URLSearchParams(window.location.search);
  const API_BASE = (urlParams.get('api') || window.HUTTEN_API_BASE || DEFAULT_API_BASE).replace(/\/+$/, '');

  const IDENTITY_PREF = 'hutten_rad_identity_v2';
  const SOUND_PREF = 'hutten_rad_sound_v1';
  const TWO_PI = Math.PI * 2;

  // Audio-synced spin timeline constants (seconds)
  const T_SPIN_START = 11.9;
  const T_SPIN_STOP = 63.35;
  const T_FINALE_JUMP = 55.0;

  const SPEED_SEGMENTS = [
    { t0: 11.9, t1: 12.6, v0: 0.0, v1: 24.0, kind: 'linear' },
    { t0: 12.6, t1: 30.0, v0: 24.0, v1: 20.0, kind: 'linear' },
    { t0: 30.0, t1: 46.5, v0: 20.0, v1: 14.5, kind: 'linear' },
    { t0: 46.5, t1: 52.3, v0: 14.5, v1: 7.0, kind: 'linear' },
    { t0: 52.3, t1: 56.5, v0: 7.0, v1: 3.0, kind: 'linear' },
    { t0: 56.5, t1: 60.5, v0: 3.0, v1: 1.1, kind: 'linear' },
    { t0: 60.5, t1: 63.35, v0: 1.1, v1: 0.0, kind: 'quadTail' }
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

  function createEmptyState() {
    return {
      version: 0,
      allApproved: false,
      menuLocked: false,
      pairs: [
        { id: 'p1', name: 'Josefína + Šimon', hasSpun: false, approved: false, isSpinning: false },
        { id: 'p2', name: 'Radka + Kuba', hasSpun: false, approved: false, isSpinning: false },
        { id: 'p3', name: 'Klárka + Tomáš', hasSpun: false, approved: false, isSpinning: false },
        { id: 'p4', name: 'Anička + Vojtěch', hasSpun: false, approved: false, isSpinning: false }
      ],
      dishes: DEFAULT_DISH_NAMES.map((name, idx) => ({ id: `d${idx + 1}`, name, mealType: 'dinner' })),
      nights: [
        { id: 'n1', label: 'VEČER 01', mealType: 'dinner', pairId: 'p1', dishId: null },
        { id: 'n2', label: 'VEČER 02', mealType: 'dinner', pairId: 'p2', dishId: null },
        { id: 'n3', label: 'VEČER 03', mealType: 'dinner', pairId: 'p3', dishId: null },
        { id: 'n4', label: 'SNÍDANĚ 🥐', mealType: 'breakfast', pairId: 'p4', dishId: null }
      ]
    };
  }

  function czechDishCount(n) {
    if (n === 1) return '1 jídlo na kole';
    if (n >= 2 && n <= 4) return `${n} jídla na kole`;
    return `${n} jídel na kole`;
  }

  // ===========================
  // AUSTRIA × CZECHIA FOLK AUDIO ENGINE
  // ===========================
  let audioCtx = null;
  let soundOn = true;
  try {
    const savedSound = localStorage.getItem(SOUND_PREF);
    if (savedSound === 'false') soundOn = false;
  } catch {
    // Ignore
  }

  function ensureAudioCtx() {
    if (!soundOn) return null;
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

  function playZivijoFanfare() {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime + 0.02;
    const beat = 0.19;
    [
      [261.63, 0, 0.9], [349.23, 1, 1.0], [392.00, 2, 0.9], [440.00, 3, 1.5],
      [392.00, 4.6, 0.7], [440.00, 5.4, 0.7], [466.16, 6.2, 0.9], [523.25, 7.2, 1.2], [698.46, 8.6, 2.4]
    ].forEach(([f, b, d]) => {
      scheduleBrassNote(ctx, f, now + b * beat, d * beat, 0.13);
      scheduleBrassNote(ctx, f * 1.25, now + b * beat, d * beat, 0.055);
    });
    [[87.31, 1], [130.81, 3], [87.31, 5], [130.81, 7], [87.31, 8.6]].forEach(([f, b]) =>
      scheduleTubaBeat(ctx, f, now + b * beat, 0.28)
    );
  }

  function playAlpenPolka() {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime + 0.02;
    const step = 0.145;
    [
      [392.00, 0, 1], [493.88, 1, 1], [587.33, 2, 1], [659.25, 3, 1],
      [587.33, 4, 1], [493.88, 5, 1], [523.25, 6, 1], [587.33, 7, 1], [783.99, 8, 2.5]
    ].forEach(([f, s, d]) => scheduleAccordionNote(ctx, f, now + s * step, d * step * 0.95, 0.095));
    [[98.0, 0], [146.83, 2], [98.0, 4], [146.83, 6], [98.0, 8]].forEach(([f, s]) =>
      scheduleTubaBeat(ctx, f, now + s * step, 0.18)
    );
  }

  function playAlpineCowbell(single = false) {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const hits = single ? [0] : [0, 0.22];
    const now = ctx.currentTime + 0.01;
    hits.forEach((offset, idx) => {
      const t = now + offset;
      const pitchShift = idx === 1 ? 1.07 : 1.0;
      [545 * pitchShift, 815 * pitchShift, 1140 * pitchShift].forEach((f, i) => {
        const osc = ctx.createOscillator();
        const bp = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = i === 0 ? 'square' : 'triangle';
        osc.frequency.setValueAtTime(f, t);
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(f, t);
        bp.Q.setValueAtTime(5.5, t);
        gain.gain.setValueAtTime(i === 0 ? 0.16 : 0.09, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
        osc.connect(bp);
        bp.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.38);
      });
    });
  }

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

  function playCheckinJodel() {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime + 0.01;
    [
      [523.25, 0.0, 0.14], [783.99, 0.11, 0.16], [659.25, 0.24, 0.14], [1046.5, 0.34, 0.32]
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
    if (!confettiRaf) tickConfetti();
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
  // STAV APLIKACE & DOM
  // ===========================
  let state = createEmptyState();
  let currentPairId = null;
  let activeMealTab = 'dinner';
  let serverConnected = false;
  let prevAllApproved = false;
  let wheelRotation = 0;
  let isSpinning = false;
  let frozenSpinSlices = null; // Snapshot of wheel slices during active spin so SSE never jolts animation
  let bulbTick = 0;
  let pointerTimeout = null;
  let toastTimeout = null;
  let eventSource = null;

  const els = {
    wakeBanner: document.getElementById('wakeBanner'),
    syncBadge: document.getElementById('syncBadge'),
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
    approvalBox: document.getElementById('approvalBox'),
    approvalHeading: document.getElementById('approvalHeading'),
    approvalSub: document.getElementById('approvalSub'),
    approveBtn: document.getElementById('approveBtn'),
    approvalPills: document.getElementById('approvalPills'),
    prizeHud: document.getElementById('prizeHud'),
    prizeHudTime: document.getElementById('prizeHudTime'),
    prizeHudFill: document.getElementById('prizeHudFill'),
    skipToSlowdownBtn: document.getElementById('skipToSlowdownBtn'),
    nightsList: document.getElementById('nightsList'),
    addNightBtn: document.getElementById('addNightBtn'),
    shufflePairsBtn: document.getElementById('shufflePairsBtn'),
    resetSpinsBtn: document.getElementById('resetSpinsBtn'),
    boardProgressText: document.getElementById('boardProgressText'),
    boardProgressFill: document.getElementById('boardProgressFill'),
    pairsGrid: document.getElementById('pairsGrid'),
    tabDinnerBtn: document.getElementById('tabDinnerBtn'),
    tabBreakfastBtn: document.getElementById('tabBreakfastBtn'),
    dishList: document.getElementById('dishList'),
    addDishForm: document.getElementById('addDishForm'),
    newDishInput: document.getElementById('newDishInput'),
    addDishSubmitBtn: document.getElementById('addDishSubmitBtn'),
    dishPoolCount: document.getElementById('dishPoolCount'),
    dishUsedCount: document.getElementById('dishUsedCount'),
    dishLockNote: document.getElementById('dishLockNote'),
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
    confirmWinnerBtn: document.getElementById('confirmWinnerBtn'),
    toast: document.getElementById('toast')
  };

  const wCtx = els.wheelCanvas.getContext('2d');

  // ===========================
  // LIVE SERVER API CLIENT
  // ===========================
  function setSyncStatus(mode, text) {
    els.syncBadge.textContent = text;
    els.syncBadge.className = `sync-badge${mode ? ` is-${mode}` : ''}`;
  }

  async function apiPost(path, payload = {}) {
    if (!API_BASE) {
      showToast('Backend API URL není nastavena!');
      return null;
    }
    try {
      const res = await fetch(`${API_BASE}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || `Chyba serveru (${res.status})`);
        return null;
      }
      if (data.state) {
        applyServerState(data.state);
      }
      return data;
    } catch {
      showToast('Nepodařilo se spojit se serverem — zkus to za chvilku!');
      return null;
    }
  }

  function applyServerState(nextState) {
    if (!nextState || typeof nextState !== 'object') return;
    if (nextState.version && state.version && nextState.version < state.version) return;

    const wasApproved = prevAllApproved;
    const nowApproved = Boolean(nextState.allApproved);
    prevAllApproved = nowApproved;

    state = nextState;
    serverConnected = true;
    els.wakeBanner.hidden = true;
    setSyncStatus('live', '🟢 ŽIVĚ PŘIPOJENO');

    if (!wasApproved && nowApproved && !isSpinning) {
      playAlpenPolka();
      launchConfetti();
      showToast('🎉 Všechny 4 dvojice schválily jídla — KOLO JE ODEMČENÉ!!');
    }

    renderAll();
    if (!els.identityModal.hidden) {
      renderCheckinList();
    }
  }

  async function fetchInitialState() {
    if (!API_BASE) {
      setSyncStatus('offline', '⚠️ Chybí API URL');
      renderAll();
      if (!currentPairId) openIdentityModal();
      return;
    }

    els.wakeBanner.hidden = false;
    setSyncStatus('', '⏳ Budím server...');

    const tryFetch = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/state`, { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        prevAllApproved = Boolean(data.allApproved);
        applyServerState(data);
        connectSSE();
        if (!currentPairId) openIdentityModal();
        return true;
      } catch {
        return false;
      }
    };

    const ok = await tryFetch();
    if (!ok) {
      // Retry loop while Render free tier wakes up
      const retryTimer = setInterval(async () => {
        if (await tryFetch()) {
          clearInterval(retryTimer);
        }
      }, 2500);
    }
  }

  function connectSSE() {
    if (!API_BASE || typeof EventSource === 'undefined') return;
    if (eventSource) {
      try {
        eventSource.close();
      } catch {
        // Ignore
      }
    }
    eventSource = new EventSource(`${API_BASE}/api/events`);
    eventSource.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data);
        applyServerState(parsed);
      } catch {
        // Ignore
      }
    };
    eventSource.onerror = () => {
      setSyncStatus('', '🔄 Obnovuji spojení...');
    };
  }

  // Gentle 5s backup sync poll in case a laptop proxy drops SSE silently
  setInterval(async () => {
    if (!API_BASE || !serverConnected) return;
    try {
      const res = await fetch(`${API_BASE}/api/state`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data.version !== state.version) {
          applyServerState(data);
        }
      }
    } catch {
      // Silent retry
    }
  }, 5000);

  // ===========================
  // POMOCNÉ FUNKCE
  // ===========================
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.hidden = false;
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      els.toast.hidden = true;
    }, 3200);
  }

  function formatMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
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
      if (night.dishId) map.set(night.dishId, night);
    }
    return map;
  }

  function getActiveWheelMealType() {
    if (currentPairId) {
      const target = getPairTargetNight(currentPairId);
      if (target && target.mealType === 'breakfast') return 'breakfast';
      if (target) return 'dinner';
    }
    return activeMealTab;
  }

  function getAvailableDishes(mealType = getActiveWheelMealType()) {
    const used = getUsedDishMap();
    return state.dishes.filter((d) => (d.mealType || 'dinner') === mealType && !used.has(d.id));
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

  function anySpinStarted() {
    return state.pairs.some((p) => p.hasSpun || p.isSpinning) || state.nights.some((n) => Boolean(n.dishId));
  }

  function saveIdentity(pairId) {
    currentPairId = pairId;
    try {
      if (pairId) localStorage.setItem(IDENTITY_PREF, pairId);
      else localStorage.removeItem(IDENTITY_PREF);
    } catch {
      // Ignore
    }
  }

  function loadIdentity() {
    try {
      const saved = localStorage.getItem(IDENTITY_PREF);
      if (saved && PAIR_META.some((m) => m.id === saved)) return saved;
    } catch {
      // Ignore
    }
    return null;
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
  // VYKRESLENÍ KOLA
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

    const slices = frozenSpinSlices || getAvailableDishes();

    if (slices.length === 0) {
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

    const count = slices.length;
    const arc = TWO_PI / count;

    for (let i = 0; i < count; i++) {
      const dish = slices[i];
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
  // ATOMIC SERVER-BACKED SPIN + ERIC ANDRE AUDIO SYNC
  // ===========================
  function kickPointer(intensity = 1) {
    const deg = -(14 + Math.min(1, intensity) * 14);
    els.wheelPointer.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    clearTimeout(pointerTimeout);
    pointerTimeout = setTimeout(() => {
      els.wheelPointer.style.transform = 'rotate(0deg)';
    }, 65);
  }

  async function startSpin() {
    if (isSpinning) return;

    if (!serverConnected) {
      showToast('Počkej chvilku, až se probudí server na Renderu!');
      return;
    }

    if (!currentPairId) {
      openIdentityModal();
      showToast('Nejdřív nám řekni, která jste dvojice!');
      return;
    }

    if (!state.allApproved) {
      const count = state.pairs.filter((p) => p.approved).length;
      showToast(`Nejdřív musí seznam jídel schválit všechny 4 dvojice! (${count}/4)`);
      els.approvalBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    if (hasPairSpun(currentPairId)) {
      const myPair = getPair(currentPairId);
      showToast(`${myPair ? myPair.name : 'Vaše dvojice'} už svůj 1 pokus vyčerpala!`);
      return;
    }

    // Reserve atomically on the server BEFORE spinning!
    isSpinning = true;
    renderHeaderAndTarget();

    const spinRes = await apiPost('/api/spin', { pairId: currentPairId });
    if (!spinRes || !spinRes.dishId) {
      isSpinning = false;
      renderAll();
      return;
    }

    // Freeze visible slices for the duration of the animation (ensuring winnerDish is present)
    const spinMealType = spinRes.mealType || getActiveWheelMealType();
    const slices = getAvailableDishes(spinMealType);
    let winnerIdx = slices.findIndex((d) => d.id === spinRes.dishId);
    if (winnerIdx === -1) {
      const d = getDish(spinRes.dishId) || { id: spinRes.dishId, name: spinRes.dishName };
      slices.push(d);
      winnerIdx = slices.length - 1;
    }
    frozenSpinSlices = slices;
    const winnerDish = slices[winnerIdx];
    const targetNightId = spinRes.nightId;

    const arc = TWO_PI / slices.length;
    const interiorOffset = 0.24 + Math.random() * 0.52;
    const targetMod = (((-Math.PI / 2 - (winnerIdx + interiorOffset) * arc) % TWO_PI) + TWO_PI) % TWO_PI;

    const startRotation = wheelRotation;
    const rawEndMod = (((startRotation + BASE_SPIN_ANGLE) % TWO_PI) + TWO_PI) % TWO_PI;
    let deltaMod = targetMod - rawEndMod;
    if (deltaMod > Math.PI) deltaMod -= TWO_PI;
    if (deltaMod < -Math.PI) deltaMod += TWO_PI;

    const totalSpinAngle = BASE_SPIN_ANGLE + deltaMod;
    const angleScale = totalSpinAngle / BASE_SPIN_ANGLE;

    els.prizeHud.hidden = false;
    els.skipToSlowdownBtn.disabled = false;
    els.prizeHudTime.textContent = `00:00 / ${formatMMSS(T_SPIN_STOP)}`;
    els.prizeHudFill.style.width = '0%';
    els.tickerDish.textContent = '🎡 Kolo se rozjíždí...';

    const audio = els.wheelAudio;
    let usingAudioClock = true;
    let fallbackStartMs = performance.now();

    try {
      audio.pause();
      audio.currentTime = 0;
      audio.muted = !soundOn;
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

    let lastSliceIdx = getPointerSliceIndex(wheelRotation, slices.length);
    let lastBulbMs = performance.now();

    function frame(now) {
      let t;
      if (usingAudioClock && !audio.error) {
        t = audio.currentTime;
        if (audio.ended && t < T_SPIN_STOP) t = T_SPIN_STOP;
      } else {
        const elapsedSec = (now - fallbackStartMs) / 1000;
        t = Math.min(T_SPIN_STOP, T_SPIN_STOP - 7.0 + elapsedSec);
      }

      const pct = Math.min(100, Math.max(0, (t / T_SPIN_STOP) * 100));
      els.prizeHudFill.style.width = `${pct.toFixed(1)}%`;
      els.prizeHudTime.textContent = `${formatMMSS(Math.min(t, T_SPIN_STOP))} / ${formatMMSS(T_SPIN_STOP)}`;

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

        const currentIdx = getPointerSliceIndex(wheelRotation, slices.length);
        if (currentIdx !== lastSliceIdx) {
          lastSliceIdx = currentIdx;
          kickPointer(speedRatio);
          if (!usingAudioClock) playFallbackPegClick(speedRatio);
          if (slices[currentIdx]) {
            els.tickerDish.textContent = slices[currentIdx].name;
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
        requestAnimationFrame(frame);
      } else {
        wheelRotation = (((startRotation + totalSpinAngle) % TWO_PI) + TWO_PI) % TWO_PI;
        drawWheel();

        isSpinning = false;
        frozenSpinSlices = null;
        els.wheelCanvasWrap.classList.remove('is-hyped');
        els.skipToSlowdownBtn.disabled = true;
        els.tickerDish.textContent = `★ ZAMČENO: ${winnerDish.name}`;

        // Reveal on server so all 4 laptops immediately show the dish!
        apiPost('/api/reveal', { pairId: currentPairId });
        openWinnerModal(targetNightId, winnerDish);
        launchConfetti();
      }
    }

    requestAnimationFrame(frame);
  }

  els.wheelAudio.addEventListener('ended', () => {
    if (!isSpinning) els.prizeHud.hidden = true;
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

      const nameEl = document.createElement('strong');
      nameEl.textContent = pair.name;

      const statusLine = document.createElement('div');
      statusLine.className = `checkin-status-line${spun ? ' is-done' : ''}`;
      if (pair.isSpinning) {
        statusLine.textContent = '🎡 Právě točí...';
      } else if (spun) {
        statusLine.textContent = `✓ ODTOČENO · ${lockedDish ? lockedDish.name : 'Jídlo zamčeno'}`;
      } else if (pair.approved) {
        statusLine.textContent = '✅ Seznam jídel schválen · 1 točení volné';
      } else {
        statusLine.textContent = '⏳ Čeká na schválení seznamu jídel';
      }

      fields.appendChild(nameEl);
      fields.appendChild(statusLine);

      const pickBtn = document.createElement('button');
      pickBtn.type = 'button';
      pickBtn.className = `btn btn--mini ${spun ? 'btn--gray' : 'btn--cyan'}`;
      pickBtn.textContent = spun ? 'Zobrazit jako my' : 'To jsme my! →';
      pickBtn.addEventListener('click', () => {
        saveIdentity(pair.id);
        els.identityModal.hidden = true;
        renderAll();
        playCheckinJodel();
        showToast(
          spun
            ? `Ahoj ${pair.name}! Vaše točení už je zamčené.`
            : `Ahoj ${pair.name}! Zkontrolujte seznam jídel a klikněte na Schválit.`
        );
      });

      row.appendChild(emblem);
      row.appendChild(fields);
      row.appendChild(pickBtn);
      els.checkinList.appendChild(row);
    });
  }

  function openWinnerModal(nightId, dish) {
    const night = state.nights.find((n) => n.id === nightId);
    const pair = getPair(currentPairId);
    const meta = getPairMeta(currentPairId);

    els.winnerForText.textContent = `${night ? night.label : 'VEČER'} · ${meta.emblem} ${pair ? pair.name.toUpperCase() : ''}`;
    els.winnerDishTitle.textContent = dish.name;
    els.winnerModal.hidden = false;
    els.confirmWinnerBtn.focus();
  }

  function closeWinnerModal() {
    els.winnerModal.hidden = true;
  }

  // ===========================
  // VYKRESLENÍ UI
  // ===========================
  function renderApprovalBox() {
    const approvedCount = state.pairs.filter((p) => p.approved).length;
    const total = state.pairs.length;
    const allOk = Boolean(state.allApproved);
    const started = anySpinStarted();
    const myPair = currentPairId ? getPair(currentPairId) : null;

    els.approvalBox.classList.toggle('is-ready', allOk);

    if (allOk) {
      els.approvalHeading.textContent = `✅ Seznam jídel schválen všemi (${approvedCount} / ${total}) — KOLO JE ODEMČENÉ!`;
      els.approvalSub.innerHTML = started
        ? 'Kolo už jede! Jídelníček je zamčený a všechny 4 dvojice můžou točit klidně najednou bez duplicit.'
        : 'Všechny 4 dvojice souhlasí! Teď můžete všichni roztočit kolo (klidně ve stejnou vteřinu).';
    } else {
      els.approvalHeading.textContent = `📋 Krok 1: Všechny 4 dvojice musí schválit seznam jídel (${approvedCount} / ${total})`;
      els.approvalSub.innerHTML =
        'Nejdřív klidně dole přidejte/upravte jídla (všem se to mění živě!). Jakmile schválí všechny 4 dvojice, <b>kolo se odemkne pro všechny najednou</b>. Každá úprava jídel schválení vynuluje.';
    }

    // Approval pills for all 4 pairs
    els.approvalPills.innerHTML = '';
    state.pairs.forEach((p) => {
      const pill = document.createElement('span');
      pill.className = `approval-pill${p.approved ? ' is-approved' : ''}`;
      pill.textContent = `${p.approved ? '✅' : '⏳'} ${p.name}`;
      els.approvalPills.appendChild(pill);
    });

    // Action button for current pair
    if (!serverConnected) {
      els.approveBtn.disabled = true;
      els.approveBtn.textContent = '⏳ Čekám na server...';
    } else if (!myPair) {
      els.approveBtn.disabled = false;
      els.approveBtn.className = 'btn btn--big btn--yellow';
      els.approveBtn.textContent = '👋 Nejdřív se přihlas';
    } else if (started) {
      els.approveBtn.disabled = true;
      els.approveBtn.className = 'btn btn--big btn--gray';
      els.approveBtn.textContent = '🔒 Schváleno (točí se)';
    } else if (myPair.approved) {
      els.approveBtn.disabled = false;
      els.approveBtn.className = 'btn btn--big btn--gray';
      els.approveBtn.textContent = `❌ Zrušit schválení (${myPair.name})`;
    } else {
      els.approveBtn.disabled = false;
      els.approveBtn.className = 'btn btn--big btn--lime';
      els.approveBtn.textContent = `✅ Schvalujeme jídla! (${myPair.name})`;
    }
  }

  function renderHeaderAndTarget() {
    const wheelMeal = getActiveWheelMealType();
    const available = getAvailableDishes(wheelMeal);
    const mealTag = wheelMeal === 'breakfast' ? '🥐 Snídaně: ' : '🍲 Večeře: ';
    els.remainingBadge.textContent = `${mealTag}${czechDishCount(available.length)}`;

    const myPair = currentPairId ? getPair(currentPairId) : null;
    const myMeta = currentPairId ? getPairMeta(currentPairId) : null;
    const mySpun = currentPairId ? hasPairSpun(currentPairId) : false;
    const myNight = currentPairId ? getPairTargetNight(currentPairId) : null;
    const approvedCount = state.pairs.filter((p) => p.approved).length;

    if (myPair && myMeta) {
      els.identityPillName.textContent = `${myMeta.emblem} ${myPair.name}`;
      els.activeTargetPill.style.backgroundColor = myMeta.color;
      els.activeNightLabel.textContent = myNight ? myNight.label : 'CHATA';
      els.activePairLabel.textContent = `${myMeta.emblem} ${myPair.name}`;

      if (mySpun) {
        els.spinQuotaBadge.textContent = '✓ 0 / 1 TOČENÍ ZBÝVÁ';
        els.spinQuotaBadge.className = 'spin-quota-badge is-used';
      } else if (!state.allApproved) {
        els.spinQuotaBadge.textContent = `🔒 SCHVÁLENO ${approvedCount}/4`;
        els.spinQuotaBadge.className = 'spin-quota-badge is-unclaimed';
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

    els.soundToggleBtn.textContent = soundOn ? '🔊' : '🔇';
    els.soundToggleBtn.setAttribute('aria-pressed', String(soundOn));

    if (isSpinning) {
      els.spinBtn.disabled = true;
      els.spinBtn.classList.remove('is-locked');
      els.spinBtnTop.textContent = 'POČKEJ';
      els.spinBtnSub.textContent = 'TOČÍ SE';
      els.spinBtnSecondary.disabled = true;
      els.spinBtnSecondary.textContent = '🎡 KOLO SE TOČÍ...';
    } else if (!serverConnected) {
      els.spinBtn.disabled = true;
      els.spinBtn.classList.remove('is-locked');
      els.spinBtnTop.textContent = '⏳';
      els.spinBtnSub.textContent = 'SERVER';
      els.spinBtnSecondary.disabled = true;
      els.spinBtnSecondary.textContent = '⏳ Budím server...';
    } else if (!myPair) {
      els.spinBtn.disabled = false;
      els.spinBtn.classList.remove('is-locked');
      els.spinBtnTop.textContent = 'KDO?';
      els.spinBtnSub.textContent = 'PŘIHLAS SE';
      els.spinBtnSecondary.disabled = false;
      els.spinBtnSecondary.textContent = '⛷️ PŘIHLÁSIT SE';
    } else if (mySpun) {
      els.spinBtn.disabled = true;
      els.spinBtn.classList.add('is-locked');
      els.spinBtnTop.textContent = 'HOTOVO';
      els.spinBtnSub.textContent = 'ZAMČENO ✓';
      els.spinBtnSecondary.disabled = true;
      els.spinBtnSecondary.textContent = '✓ VAŠE TOČENÍ JE ZAMČENÉ';
      const lockedNight = getPairLockedNight(currentPairId);
      const lockedDish = lockedNight && lockedNight.dishId ? getDish(lockedNight.dishId) : null;
      if (lockedDish) els.tickerDish.textContent = `✓ Vaše jídlo: ${lockedDish.name}`;
    } else if (!state.allApproved) {
      els.spinBtn.disabled = true;
      els.spinBtn.classList.remove('is-locked');
      els.spinBtnTop.textContent = '🔒';
      els.spinBtnSub.textContent = `SCHV. ${approvedCount}/4`;
      els.spinBtnSecondary.disabled = true;
      els.spinBtnSecondary.textContent = `🔒 Čeká se na schválení jídel (${approvedCount}/4)`;
      els.tickerDish.textContent = `Schvalte seznam jídel (${approvedCount}/4), pak se kolo odemkne!`;
    } else if (available.length === 0) {
      els.spinBtn.disabled = true;
      els.spinBtn.classList.remove('is-locked');
      els.spinBtnTop.textContent = 'NIC';
      els.spinBtnSub.textContent = 'PŘIDEJ JÍDLO';
      els.spinBtnSecondary.disabled = true;
      els.spinBtnSecondary.textContent = 'Žádné volné jídlo';
    } else {
      els.spinBtn.disabled = false;
      els.spinBtn.classList.remove('is-locked');
      els.spinBtnTop.textContent = 'TOČ!';
      els.spinBtnSub.textContent = '1 POKUS!';
      els.spinBtnSecondary.disabled = false;
      els.spinBtnSecondary.textContent = '🎡 ROZTOČIT KOLO!!';
      if (
        els.tickerDish.textContent.startsWith('Nejdřív') ||
        els.tickerDish.textContent.startsWith('Schvalte') ||
        els.tickerDish.textContent.startsWith('✓ Vaše jídlo')
      ) {
        els.tickerDish.textContent = `Odemčeno! ${myPair.name}, klikněte na TOČ! (zvuk nahlas 🔊)`;
      }
    }
  }

  function renderNightsBoard() {
    // Don't rebuild if user is currently editing a night label inside nightsList
    if (document.activeElement && els.nightsList.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') {
      return;
    }

    els.nightsList.innerHTML = '';

    state.nights.forEach((night) => {
      const pair = getPair(night.pairId) || state.pairs[0];
      const meta = getPairMeta(pair.id);
      const dish = night.dishId ? getDish(night.dishId) : null;
      const isYours = pair.id === currentPairId;

      const card = document.createElement('div');
      const isBreakfast = night.mealType === 'breakfast';
      card.className = `night-card${isYours ? ' is-active is-yours' : ' is-other'}${dish ? ' is-done' : ''}${isBreakfast ? ' is-breakfast' : ''}`;

      const top = document.createElement('div');
      top.className = 'night-card__top';

      const labelInput = document.createElement('input');
      labelInput.type = 'text';
      labelInput.className = 'night-title-input';
      labelInput.value = night.label;
      labelInput.maxLength = 22;
      labelInput.setAttribute('aria-label', 'Název slotu');
      labelInput.addEventListener('change', () => {
        apiPost('/api/nights/label', { nightId: night.id, label: labelInput.value.trim() || 'VEČER' });
      });

      const controls = document.createElement('div');
      controls.className = 'night-card__controls';

      const mealTypeBtn = document.createElement('button');
      mealTypeBtn.type = 'button';
      mealTypeBtn.className = 'meal-type-btn';
      mealTypeBtn.disabled = Boolean(dish || anySpinStarted());
      mealTypeBtn.title = 'Přepnout mezi Večeří a Snídaní';
      mealTypeBtn.textContent = isBreakfast ? '🥐 Snídaně' : '🍲 Večeře';
      mealTypeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        apiPost('/api/nights/mealtype', {
          nightId: night.id,
          mealType: isBreakfast ? 'dinner' : 'breakfast'
        });
      });
      controls.appendChild(mealTypeBtn);

      const select = document.createElement('select');
      select.className = 'pair-select';
      select.style.backgroundColor = meta.color;
      select.disabled = Boolean(dish || pair.isSpinning);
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
        apiPost('/api/nights/pair', { nightId: night.id, pairId: select.value });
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
          apiPost('/api/nights/remove', { nightId: night.id });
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
      } else if (pair.isSpinning) {
        const spinBadge = document.createElement('span');
        spinBadge.className = 'night-spinning-badge';
        spinBadge.textContent = `🎡 ${pair.name} právě točí...`;
        slot.appendChild(spinBadge);
      } else {
        const emptyEl = document.createElement('span');
        emptyEl.className = 'night-dish-empty';
        if (!state.allApproved) {
          emptyEl.textContent = pair.approved ? '✅ Schválili jídla — čeká se na ostatní' : '⏳ Čeká na schválení seznamu jídel';
        } else {
          emptyEl.textContent = isYours ? 'VAŠE ŘADA — KLIKNI NA TOČIT!' : `Čeká se, až si zatočí ${pair.name}...`;
        }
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
    // Avoid clobbering focused pair name input during SSE update
    if (document.activeElement && els.pairsGrid.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') {
      return;
    }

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
      input.addEventListener('change', () => {
        const cleaned = input.value.trim();
        if (!cleaned) {
          input.value = pair.name;
          return;
        }
        apiPost('/api/pair/rename', { pairId: pair.id, name: cleaned });
      });

      const metaRow = document.createElement('div');
      metaRow.className = 'pair-card__meta';
      const statusBadge = document.createElement('span');
      statusBadge.className = `pair-status-pill${spun || pair.approved ? ' is-done' : ''}`;
      statusBadge.textContent = pair.isSpinning
        ? '🎡 TOČÍ...'
        : spun
        ? '✓ ODTOČENO'
        : pair.approved
        ? '✅ SCHVÁLENO'
        : '⏳ NESCHVÁLENO';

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
    if (document.activeElement && els.dishList.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') {
      return;
    }

    const lockedForEditing = anySpinStarted();
    els.newDishInput.disabled = lockedForEditing || !serverConnected;
    els.addDishSubmitBtn.disabled = lockedForEditing || !serverConnected;
    els.restoreDefaultDishesBtn.disabled = lockedForEditing || !serverConnected;
    els.newDishInput.placeholder =
      activeMealTab === 'breakfast'
        ? 'Přidat snídani (uvidí ji hned všichni)...'
        : 'Přidat večeři (uvidí ji hned všichni)...';
    els.dishLockNote.textContent = lockedForEditing
      ? '🔒 Už se točí — jídelníček je zamčený!'
      : '(klikni na jídlo pro úpravu — jakákoli změna resetuje schválení)';

    const dinnerDishes = state.dishes.filter((d) => (d.mealType || 'dinner') === 'dinner');
    const breakfastDishes = state.dishes.filter((d) => d.mealType === 'breakfast');
    els.tabDinnerBtn.textContent = `🍲 Večeře (${dinnerDishes.length})`;
    els.tabBreakfastBtn.textContent = `🥐 Snídaně (${breakfastDishes.length})`;
    els.tabDinnerBtn.classList.toggle('is-active', activeMealTab === 'dinner');
    els.tabBreakfastBtn.classList.toggle('is-active', activeMealTab === 'breakfast');
    els.tabDinnerBtn.setAttribute('aria-selected', String(activeMealTab === 'dinner'));
    els.tabBreakfastBtn.setAttribute('aria-selected', String(activeMealTab === 'breakfast'));

    els.dishList.innerHTML = '';
    const usedMap = getUsedDishMap();
    const visibleDishes = activeMealTab === 'breakfast' ? breakfastDishes : dinnerDishes;
    const usedInTab = visibleDishes.filter((d) => usedMap.has(d.id)).length;
    const availableCount = visibleDishes.length - usedInTab;

    els.dishPoolCount.textContent = `${availableCount} volných`;
    els.dishUsedCount.textContent = `${usedInTab} zabraných`;

    visibleDishes.forEach((dish, idx) => {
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
      input.disabled = Boolean(usedByNight || lockedForEditing);
      input.setAttribute('aria-label', `Upravit jídlo ${dish.name}`);
      input.addEventListener('change', async () => {
        const cleaned = input.value.trim();
        if (!cleaned || cleaned === dish.name) {
          input.value = dish.name;
          return;
        }
        const ok = await apiPost('/api/dishes/edit', { dishId: dish.id, name: cleaned });
        if (ok) showToast(`Upraveno na „${cleaned}“ (schválení resetováno).`);
      });

      li.appendChild(swatch);
      li.appendChild(input);

      if (usedByNight) {
        const tag = document.createElement('span');
        tag.className = 'dish-status-tag';
        tag.textContent = usedByNight.label;
        li.appendChild(tag);
      } else if (!lockedForEditing) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'dish-delete-btn';
        delBtn.title = 'Smazat jídlo';
        delBtn.textContent = '×';
        delBtn.addEventListener('click', async () => {
          if (isSpinning) return;
          const ok = await apiPost('/api/dishes/delete', { dishId: dish.id });
          if (ok) showToast(`Smazáno „${dish.name}“ (schválení resetováno).`);
        });
        li.appendChild(delBtn);
      }

      els.dishList.appendChild(li);
    });
  }

  function renderAll() {
    renderApprovalBox();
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

  els.approveBtn.addEventListener('click', async () => {
    if (!currentPairId) {
      openIdentityModal();
      return;
    }
    const myPair = getPair(currentPairId);
    if (!myPair) return;
    const nextVal = !myPair.approved;
    const ok = await apiPost('/api/approve', { pairId: currentPairId, approved: nextVal });
    if (ok) {
      if (nextVal) {
        playBeerCheers(true);
        showToast(`✅ ${myPair.name} schválili seznam jídel!`);
      } else {
        showToast(`❌ ${myPair.name} zrušili schválení.`);
      }
    }
  });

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
    if (e.target === els.identityModal && currentPairId) closeIdentityModal();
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

  // AT/CZ Zvuky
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

  els.addNightBtn.addEventListener('click', () => apiPost('/api/nights/add'));
  els.shufflePairsBtn.addEventListener('click', () => {
    if (isSpinning) return;
    apiPost('/api/nights/shuffle').then((ok) => {
      if (ok) showToast('Pořadí večerů zamícháno!');
    });
  });

  els.resetSpinsBtn.addEventListener('click', async () => {
    if (isSpinning) return;
    if (!window.confirm('Opravdu resetovat celé kolo pro všechny? Smažou se zamčená jídla i schválení (seznam jídel a dvojice zůstanou).')) {
      return;
    }
    const ok = await apiPost('/api/reset');
    if (ok) {
      els.wheelAudio.pause();
      els.prizeHud.hidden = true;
      els.tickerDish.textContent = 'Resetováno! Upravte jídla a znovu schvalte (0/4).';
      showToast('Celé kolo resetováno pro všechny!');
    }
  });

  els.tabDinnerBtn.addEventListener('click', () => {
    activeMealTab = 'dinner';
    renderAll();
  });

  els.tabBreakfastBtn.addEventListener('click', () => {
    activeMealTab = 'breakfast';
    renderAll();
  });

  els.addDishForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSpinning) return;
    const raw = els.newDishInput.value.trim();
    if (!raw) return;
    const ok = await apiPost('/api/dishes/add', { name: raw, mealType: activeMealTab });
    if (ok) {
      els.newDishInput.value = '';
      playBeerCheers(true);
      showToast(`Přidáno „${raw}“ pro všechny (schválení resetováno)!`);
    }
  });

  els.restoreDefaultDishesBtn.addEventListener('click', async () => {
    if (isSpinning) return;
    const res = await apiPost('/api/dishes/restore', { mealType: activeMealTab });
    if (res && res.added > 0) {
      playAlpenPolka();
      showToast(`Přidáno ${res.added} základních jídel pro všechny!`);
    } else if (res) {
      showToast('Všechna základní jídla už na seznamu jsou.');
    }
  });

  els.copyLinkBtn.addEventListener('click', () => {
    playAlpineCowbell(true);
    const cleanUrl = window.location.href.split('#')[0];
    copyToClipboard(cleanUrl, 'Odkaz na stránku zkopírován — všem se vše synchronizuje živě!');
  });

  els.soundToggleBtn.addEventListener('click', () => {
    soundOn = !soundOn;
    els.wheelAudio.muted = !soundOn;
    try {
      localStorage.setItem(SOUND_PREF, String(soundOn));
    } catch {
      // Ignore
    }
    renderHeaderAndTarget();
    showToast(soundOn ? 'Zvuky zapnuty 🔊' : 'Zvuky ztlumeny 🔇');
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!els.winnerModal.hidden) closeWinnerModal();
      if (!els.identityModal.hidden && currentPairId) closeIdentityModal();
      return;
    }
    if (
      e.code === 'Space' &&
      els.winnerModal.hidden &&
      els.identityModal.hidden &&
      !e.target.closest('input, textarea, select, button')
    ) {
      e.preventDefault();
      startSpin();
    }
  });

  window.addEventListener('resize', resizeConfetti);

  // ===========================
  // START
  // ===========================
  currentPairId = loadIdentity();
  renderAll();
  fetchInitialState();
})();
