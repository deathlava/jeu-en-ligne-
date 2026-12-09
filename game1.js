(() => {
  const cv = document.getElementById('game');
  const ctx = cv.getContext('2d');
  cv.width = 960; cv.height = 600;
  const W = cv.width, H = cv.height;
  const ARENA = { x: 30, y: 30, w: W - 60, h: H - 60 };

  const PERKS = [
    { id: 'dmg',  name: '⚔️ Dégâts +',    desc: 'Tes tirs font +25% de dégâts', apply: s => s.dmg *= 1.25 },
    { id: 'rate', name: '🔥 Cadence +',   desc: 'Tu tires 20% plus vite',       apply: s => s.fireCd *= 0.8 },
    { id: 'spd',  name: '👟 Vitesse +',   desc: '+15% de vitesse de déplacement', apply: s => s.speed *= 1.15 },
    { id: 'hp',   name: '❤️ Vie max +',   desc: '+25 PV max et soigne 25 PV',   apply: s => { s.maxHp += 25; s.hp = Math.min(s.maxHp, s.hp + 25); } },
    { id: 'multi',name: '🔱 Tir triple',  desc: 'Un tir supplémentaire en éventail', apply: s => s.shots += 1, max: 4 },
    { id: 'pierce',name: '🎯 Perforant',  desc: 'Les tirs traversent +1 ennemi', apply: s => s.pierce += 1, max: 4 },
    { id: 'regen',name: '✨ Régénération', desc: '+0.5 PV par seconde',          apply: s => s.regen += 0.5 },
    { id: 'magnet',name: '🧲 Aimant',     desc: 'Attire les gemmes d\'XP de plus loin', apply: s => s.magnet *= 1.6 },
    { id: 'dash', name: '💨 Dash +',      desc: 'Dash recharge 25% plus vite',  apply: s => s.dashCd *= 0.75, max: 4 },
  ];

  const SHOP = [
    { id: 'hp',    name: '❤️ PV max',    desc: '+20 PV max',                  cost: l => 50 * (l + 1),      apply: (b, l) => b.maxHp += 20 * l },
    { id: 'dmg',   name: '⚔️ Dégâts',    desc: '+2 dégâts de base',           cost: l => 80 * (l + 1),      apply: (b, l) => b.dmg += 2 * l },
    { id: 'rate',  name: '🔥 Cadence',   desc: 'Tir 8% plus rapide',          cost: l => 100 * (l + 1),     apply: (b, l) => b.fireCd *= Math.pow(0.92, l) },
    { id: 'spd',   name: '👟 Vitesse',   desc: '+12 de vitesse',              cost: l => 60 * (l + 1),      apply: (b, l) => b.speed += 12 * l },
    { id: 'regen', name: '✨ Régén.',     desc: '+0.5 PV/s',                   cost: l => 150 * (l + 1),     apply: (b, l) => b.regen += 0.5 * l },
    { id: 'mag',   name: '🧲 Aimant',    desc: '+40 de rayon d\'attirance',   cost: l => 40 * (l + 1),      apply: (b, l) => b.magnet += 40 * l },
  ];
  const MAX_SHOP = 10;

  function getBase() {
    const b = JSON.parse(JSON.stringify(save.base));
    for (const it of SHOP) it.apply(b, save.shop[it.id] || 0);
    return b;
  }

  // ---- Sons ----
  let AC = null, muted = false;
  function beep(f, d, type = 'square', v = 0.12, slide = 0) {
    if (muted) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = type; o.frequency.value = f;
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, f + slide), AC.currentTime + d);
      g.gain.setValueAtTime(v, AC.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime + d);
      o.connect(g); g.connect(AC.destination);
      o.start(); o.stop(AC.currentTime + d);
    } catch (e) {}
  }
  const sfx = {
    shoot: () => beep(660, 0.08, 'square', 0.05, -300),
    hit:   () => beep(220, 0.06, 'triangle', 0.08, -80),
    kill:  () => beep(160, 0.18, 'sawtooth', 0.12, -100),
    boss:  () => { beep(80, 0.5, 'sawtooth', 0.2, 40); beep(120, 0.5, 'square', 0.12, 60); },
    hurt:  () => beep(110, 0.25, 'sawtooth', 0.18, -50),
    level: () => { beep(523, 0.12, 'square', 0.12); setTimeout(() => beep(659, 0.12, 'square', 0.12), 110); setTimeout(() => beep(784, 0.2, 'square', 0.12), 220); },
    dash:  () => beep(440, 0.12, 'sine', 0.1, 300),
    buy:   () => { beep(880, 0.08, 'sine', 0.1); setTimeout(() => beep(1175, 0.12, 'sine', 0.1), 90); },
    gem:   () => beep(990, 0.05, 'sine', 0.04, 200),
  };

  // ---- Progression sauvegardée ----
  const DEFAULT_SAVE = {
    metaLvl: 1, xp: 0, xpNext: 20, perks: {}, runs: 0, bestWave: 0, totalKills: 0, gold: 0, shop: {}, abuseLog: [], adminPass: 'admin123',
    base: { maxHp: 100, dmg: 10, fireCd: 0.35, speed: 220, shots: 1, pierce: 1, regen: 0, magnet: 90 }
  };
  function loadSave() {
    let stored = {};
    try { stored = JSON.parse(localStorage.getItem('arenaWarrior') || '{}') || {}; }
    catch (err) { console.warn('Sauvegarde illisible : retour aux valeurs par défaut.', err); }
    return {
      ...JSON.parse(JSON.stringify(DEFAULT_SAVE)), ...stored,
      base: { ...DEFAULT_SAVE.base, ...(stored.base || {}) },
      shop: { ...(stored.shop || {}) },
      abuseLog: Array.isArray(stored.abuseLog) ? stored.abuseLog : [],
      perks: { ...(stored.perks || {}) }
    };
  }
  let save = loadSave();
  const persist = () => { try { localStorage.setItem('arenaWarrior', JSON.stringify(save)); } catch (err) { console.warn('Impossible de sauvegarder la progression.', err); } };

  // ---- Réseau (PeerJS) ----
  const PREFIX = 'arene-warrior-v1-';
  let net = { mode: 'solo', peer: null, conns: [], myId: 'me', code: null, hostConn: null };
  const netStatus = m => document.getElementById('net-status').textContent = m;
  const netInfo = m => document.getElementById('net-info').innerHTML = m;

  function send(conn, obj) { try { conn.send(obj); } catch (e) {} }
  function broadcast(obj) { for (const c of net.conns) if (c.open) send(c, obj); }

  function makeCode() {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return Array.from({ length: 4 }, () => A[Math.floor(Math.random() * A.length)]).join('');
  }

  function hostGame() {
    if (typeof Peer === 'undefined') { netStatus('⚠️ Le mode en ligne nécessite un hébergement web (Netlify/GitHub Pages), pas la prévisualisation.'); return; }
    net.code = makeCode();
    netStatus('Connexion au réseau…');
    net.peer = new Peer(PREFIX + net.code);
    net.peer.on('open', () => {
      net.mode = 'host';
      netStatus('Salon prêt ! Partage le code.');
      document.getElementById('room-code').textContent = net.code;
      document.getElementById('lobby-players').textContent = 'Joueurs : Toi (hôte)';
      document.getElementById('menu').classList.add('hidden');
      document.getElementById('lobby').classList.remove('hidden');
      netInfo('🌍 Hôte — Salon <b>' + net.code + '</b>');
    });
    net.peer.on('connection', conn => {
      conn.on('open', () => {
        net.conns.push(conn);
        conn._name = 'Joueur ' + (net.conns.length + 1);
        conn.on('data', d => onHostData(conn, d));
        conn.on('close', () => { net.conns = net.conns.filter(c => c !== conn); if (S && S.mp) { const p = S.players.find(p => p.cid === conn); if (p) p.dead = true; } });
      });
    });
    net.peer.on('error', e => netStatus('Erreur réseau : ' + e.type));
  }

  function joinGame(code) {
    if (typeof Peer === 'undefined') { netStatus('⚠️ Le mode en ligne nécessite un hébergement web (Netlify/GitHub Pages), pas la prévisualisation.'); return; }
    code = (code || '').trim().toUpperCase();
    if (code.length !== 4) { netStatus('Entre un code à 4 caractères.'); return; }
    netStatus('Connexion au salon ' + code + '…');
    net.peer = new Peer();
    net.peer.on('open', () => {
      const conn = net.peer.connect(PREFIX + code, { reliable: false });
      net.hostConn = conn;
      conn.on('open', () => {
        net.mode = 'guest'; net.code = code;
        netInfo('🌐 Connecté au salon <b>' + code + '</b>');
        send(conn, { t: 'hello', name: 'Joueur' });
        netStatus('Connecté ! En attente du lancement…');
      });
      conn.on('data', d => onGuestData(d));
      conn.on('close', () => { netInfo(''); if (state === 'play') { netStatus('Déconnecté de l\'hôte.'); backToMenu(); } });
    });
    net.peer.on('error', e => netStatus('Erreur : ' + (e.type === 'peer-unavailable' ? 'salon introuvable' : e.type)));
  }

  // ---- État d'une partie ----
  let S = null, keys = {}, mouse = { x: W/2, y: H/2, down: false };
  let state = 'menu';
  let paused = false;
  let shake = { t: 0, amp: 0 };
  let stars = Array.from({ length: 90 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.6 + .4, s: Math.random() * .5 + .15 }));

  function baseStats() {
    const b = getBase();
    return { maxHp: b.maxHp + (save.metaLvl-1)*5, dmg: b.dmg, fireCd: b.fireCd, speed: b.speed, shots: b.shots, pierce: b.pierce, regen: b.regen, magnet: b.magnet, dashCd: 1.4 };
  }

  function newRun() {
    return {
      t: 0, wave: 1, kills: 0, xp: 0, xpNext: 8 + save.metaLvl * 2, gold: 0,
      px: W/2, py: H/2, pvx: 0, pvy: 0, fireT: 0, dashT: 0, dashing: 0,
      enemies: [], bullets: [], ebullets: [], gems: [], parts: [], texts: [], hearts: [],
      combo: 0, comboT: 0, bestCombo: 0, gemId: 0, heartId: 0,
      perks: {},
      adm: { inv: false, oneshot: false },
      s: baseStats(),
      mp: net.mode !== 'solo',
      players: []
    };
  }

  function addText(x, y, txt, color = '#fbbf24', size = 14) {
    if (S) S.texts.push({ x, y, txt, color, size, life: 0.8, vy: -50 });
  }
  function burst(x, y, color, n = 8, sp = 160) {
    if (!S) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      S.parts.push({ x, y, vx: Math.cos(a) * sp * Math.random(), vy: Math.sin(a) * sp * Math.random(), life: .35 + Math.random() * .2, c: color });
    }
  }
  function doShake(amp, t = 0.2) { shake.amp = Math.max(shake.amp, amp); shake.t = Math.max(shake.t, t); }

  function spawnWave() {
    const w = S.wave;
    const n = 4 + w * 2 + Math.floor(w * w * 0.3);
    for (let i = 0; i < Math.min(n, 60); i++) {
      const side = Math.floor(Math.random() * 4);
      let x, y;
      do {
        x = side < 2 ? ARENA.x + Math.random() * ARENA.w : (side === 2 ? ARENA.x : ARENA.x + ARENA.w);
        y = side < 2 ? (side === 0 ? ARENA.y : ARENA.y + ARENA.h) : ARENA.y + Math.random() * ARENA.h;
      } while (Math.hypot(x - S.px, y - S.py) < 180);
      const roll = Math.random();
      if (w >= 3 && roll < 0.2) S.enemies.push({ type: 'runner', x, y, r: 10, hp: 14 * (1 + w * 0.3), maxHp: 14 * (1 + w * 0.3), speed: 130 + w * 8, color: '#fb923c' });
      else if (w >= 5 && roll > 0.82) S.enemies.push({ type: 'shooter', x, y, r: 13, hp: 26 * (1 + w * 0.3), maxHp: 26 * (1 + w * 0.3), speed: 60 + w * 3, color: '#a78bfa', fireT: 1 + Math.random() * 2 });
      else S.enemies.push({ type: 'chaser', x, y, r: 14 + Math.random() * 8, hp: 20 * (1 + w * 0.35), maxHp: 20 * (1 + w * 0.35), speed: 60 + w * 6 + Math.random() * 40, color: '#f87171' });
    }
    if (w % 5 === 0) {
      let bx, by;
      do { bx = ARENA.x + Math.random() * ARENA.w; by = ARENA.y + Math.random() * ARENA.h; } while (Math.hypot(bx - S.px, by - S.py) < 250);
      S.enemies.push({ type: 'boss', x: bx, y: by, r: 34, hp: 60 * (1 + w * 0.4), maxHp: 60 * (1 + w * 0.4), speed: 55 + w * 3, color: '#ef4444', boss: true });
      sfx.boss(); doShake(8, 0.4);
      addText(W/2, H/2 - 40, '⚠️ BOSS !', '#ef4444', 30);
    }
  }

  function nearestTarget(e) {
    if (!S.mp) return { x: S.px, y: S.py };
    let best = null, bd = 1e9;
    for (const p of S.players) {
      if (p.dead) continue;
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (d < bd) { bd = d; best = p; }
    }
    return best || { x: S.px, y: S.py };
  }

  function shootLocal() {
    const ang = Math.atan2(mouse.y - S.py, mouse.x - S.px);
    fireVolley(ang);
    if (S.mp && net.mode === 'guest') send(net.hostConn, { t: 's', a: ang, d: S.s.dmg, n: S.s.shots });
  }

  function fireVolley(ang, px, py, dmg, shots) {
    const x = px !== undefined ? px : S.px, y = py !== undefined ? py : S.py;
    const n = shots !== undefined ? shots : S.s.shots;
    const d = dmg !== undefined ? dmg : S.s.dmg;
    const spread = 0.14;
    for (let i = 0; i < n; i++) {
      const a = ang + (i - (n - 1) / 2) * spread;
      S.bullets.push({ x: x + Math.cos(a) * 16, y: y + Math.sin(a) * 16, vx: Math.cos(a) * 620, vy: Math.sin(a) * 620, life: 1.4, hit: [], dmg: d });
    }
    burst(x + Math.cos(ang) * 20, y + Math.sin(ang) * 20, '#fde68a', 3, 80);
    sfx.shoot();
  }

  function gainXp(v) {
    S.xp += v;
    while (S.xp >= S.xpNext) {
      S.xp -= S.xpNext;
      S.xpNext = Math.floor(S.xpNext * 1.4) + 2;
      state = 'levelup';
      sfx.level();
      showLevelUp();
    }
  }

  function showLevelUp() {
    const pool = PERKS.filter(p => !(p.max && (S.perks[p.id] || 0) >= p.max));
    const picks = [];
    while (picks.length < 3 && pool.length) picks.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    const list = document.getElementById('upg-list');
    list.innerHTML = '';
    picks.forEach(p => {
