
/* ---- game1.js ---- */
(() => {
  const cv = document.getElementById('game');
  const ctx = cv.getContext('2d');
  cv.width = 480; cv.height = 300;
  ctx.imageSmoothingEnabled = false;
  ctx.scale(0.5, 0.5);
  const W = 960, H = 600;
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

  const WEAPONS = [
    { id: 'knife', name: 'Couteau', desc: 'Arme de départ • attaque au corps à corps', cost: 0, damage: 28, speed: 0, life: .18, fireCd: .42, kind: 'melee' },
    { id: 'pistol', name: 'Pistolet', desc: 'Arme équilibrée • cadence régulière', cost: 120, damage: 14, speed: 650, life: 1.25, fireCd: .30, kind: 'bullet' },
    { id: 'sniper', name: 'Sniper', desc: 'Tir puissant et rapide • cadence lente', cost: 350, damage: 55, speed: 920, life: 1.55, fireCd: .95, kind: 'bullet' }
  ];
  const SKINS = [
    { id: 'cyan', name: 'Classique cyan', cost: 0, body: '#22d3ee', accent: '#155e75' },
    { id: 'crimson', name: 'Crimson', cost: 90, body: '#fb7185', accent: '#881337' },
    { id: 'emerald', name: 'Émeraude', cost: 160, body: '#4ade80', accent: '#14532d' },
    { id: 'violet', name: 'Nébuleuse', cost: 240, body: '#c084fc', accent: '#581c87' }
  ];
  const WEAPON_SKINS = [
    { id: 'steel', name: 'Acier poli', cost: 0, color: '#e2e8f0', accent: '#64748b', bullet: '#fde68a' },
    { id: 'ember', name: 'Bra​​ise', cost: 110, color: '#fb7185', accent: '#9f1239', bullet: '#fb7185' },
    { id: 'frost', name: 'Givre', cost: 180, color: '#67e8f9', accent: '#155e75', bullet: '#a5f3fc' },
    { id: 'gold', name: 'Or royal', cost: 260, color: '#fbbf24', accent: '#92400e', bullet: '#fef08a' }
  ];
  const TRAIL_SKINS = [
    { id: 'classic', name: 'Trace classique', cost: 0, color: '#fde68a' },
    { id: 'plasma', name: 'Plasma', cost: 140, color: '#c084fc' },
    { id: 'toxic', name: 'Toxique', cost: 210, color: '#4ade80' }
  ];
  function getWeaponSkin(id = save.equippedWeaponSkin) { return WEAPON_SKINS.find(x => x.id === id) || WEAPON_SKINS[0]; }
  function getTrailSkin(id = save.equippedTrailSkin) { return TRAIL_SKINS.find(x => x.id === id) || TRAIL_SKINS[0]; }

  const MAPS = [
    { id: 'garden', name: 'Jardin fortifié', grass: ['#315d37','#2b5633','#28502f'], wall: '#52635b', accent: '#47713a' },
    { id: 'dungeon', name: 'Ruines souterraines', grass: ['#55504a','#49443f','#3d3935'], wall: '#77716a', accent: '#88745b' },
    { id: 'desert', name: 'Désert oublié', grass: ['#9a804c','#8b7343','#78623a'], wall: '#8a7554', accent: '#c29a52' },
    { id: 'backrooms', name: 'Backrooms — Niveau 0', grass: ['#c7b96a','#b9aa5c','#aa9a50'], wall: '#d8c879', accent: '#eee09a' },
    { id: 'ice', name: 'Station gelée', grass: ['#6b9ca8','#568693','#477482'], wall: '#b8d5d8', accent: '#d9f4f4' },
    { id: 'neon', name: 'Quartier néon', grass: ['#30264f','#3b2d62','#241d40'], wall: '#7652a8', accent: '#35d8d0' }
  ];
  function getWeapon(id = save.equippedWeapon) { return WEAPONS.find(w => w.id === id) || WEAPONS[0]; }
  function getSkin(id = save.equippedSkin) { return SKINS.find(x => x.id === id) || SKINS[0]; }


  function getBase() {
    const b = JSON.parse(JSON.stringify(save.base));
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
    metaLvl: 1, xp: 0, xpNext: 20, perks: {}, runs: 0, bestWave: 0, totalKills: 0, gold: 0, shop: {}, unlockedWeapons: ['knife'], equippedWeapon: 'knife', unlockedSkins: ['cyan'], equippedSkin: 'cyan', unlockedWeaponSkins: ['steel'], equippedWeaponSkin: 'steel', unlockedTrailSkins: ['classic'], equippedTrailSkin: 'classic', abuseLog: [], adminPass: 'admin123',
    base: { maxHp: 100, dmg: 10, fireCd: 0.35, speed: 220, shots: 1, pierce: 1, regen: 0, magnet: 90 }
  };
  function loadSave() {
    let stored = {};
    try { stored = JSON.parse(localStorage.getItem(window.awSaveKey || 'arenaWarrior') || '{}') || {}; }
    catch (err) { console.warn('Sauvegarde illisible : retour aux valeurs par défaut.', err); }
    return {
      ...JSON.parse(JSON.stringify(DEFAULT_SAVE)), ...stored,
      base: { ...DEFAULT_SAVE.base, ...(stored.base || {}) },
      shop: {},
      unlockedWeapons: Array.isArray(stored.unlockedWeapons) ? [...new Set(['knife', ...stored.unlockedWeapons])] : ['knife'],
      equippedWeapon: stored.equippedWeapon || 'knife',
      unlockedSkins: Array.isArray(stored.unlockedSkins) ? [...new Set(['cyan', ...stored.unlockedSkins])] : ['cyan'],
      equippedSkin: stored.equippedSkin || 'cyan',
      unlockedWeaponSkins: Array.isArray(stored.unlockedWeaponSkins) ? [...new Set(['steel', ...stored.unlockedWeaponSkins])] : ['steel'],
      equippedWeaponSkin: stored.equippedWeaponSkin || 'steel',
      unlockedTrailSkins: Array.isArray(stored.unlockedTrailSkins) ? [...new Set(['classic', ...stored.unlockedTrailSkins])] : ['classic'],
      equippedTrailSkin: stored.equippedTrailSkin || 'classic',
      abuseLog: Array.isArray(stored.abuseLog) ? stored.abuseLog : [],
      perks: { ...(stored.perks || {}) }
    };
  }
  let save = loadSave();
  if (!save.unlockedWeapons.includes(save.equippedWeapon)) save.equippedWeapon = 'knife';
  if (!save.unlockedSkins.includes(save.equippedSkin)) save.equippedSkin = 'cyan';
  if (!save.unlockedWeaponSkins.includes(save.equippedWeaponSkin)) save.equippedWeaponSkin = 'steel';
  if (!save.unlockedTrailSkins.includes(save.equippedTrailSkin)) save.equippedTrailSkin = 'classic';
  const persist = () => { try { localStorage.setItem(window.awSaveKey || 'arenaWarrior', JSON.stringify(save)); } catch (err) { console.warn('Impossible de sauvegarder la progression.', err); } };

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
      const conn = net.peer.connect(PREFIX + code, { reliable: true });
      net.hostConn = conn;
      conn.on('open', () => {
        net.mode = 'guest'; net.code = code;
        netInfo('🌐 Connecté au salon <b>' + code + '</b>');
        send(conn, { t: 'hello', name: 'Joueur', skin: save.equippedSkin, weaponSkin: save.equippedWeaponSkin, trailSkin: save.equippedTrailSkin });
        netStatus('Connecté ! En attente du lancement…');
      });
      conn.on('data', d => onGuestData(d));
      conn.on('close', () => { netInfo(''); if (state === 'play') { netStatus('Déconnecté de l\'hôte.'); backToMenu(); } });
    });
    net.peer.on('error', e => netStatus('Erreur : ' + (e.type === 'peer-unavailable' ? 'salon introuvable' : e.type)));
  }

  // ---- État d'une partie ----
  let S = null, keys = {}, mouse = { x: W/2, y: H/2, down: false };
  let selectedMapId = 'garden';
  let pvpEventClock = 35, pvpEventUntil = 0, pvpEventName = '';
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
      mp: net.mode !== 'solo', mapId: selectedMapId,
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
    let ang;
    const ax = (keys.arrowright ? 1 : 0) - (keys.arrowleft ? 1 : 0);
    const ay = (keys.arrowdown ? 1 : 0) - (keys.arrowup ? 1 : 0);
    if (ax || ay) ang = Math.atan2(ay, ax);
    else if (S.mp) {
      const selfId = S.localPid || 'me';
      const targets = S.players.filter(p => !p.dead && p.id !== selfId && (p.invuln || 0) <= 0);
      if (targets.length) { let target = targets[0], best = Infinity; for (const p of targets) { const d = Math.hypot(p.x-S.px,p.y-S.py); if (d < best) { best=d; target=p; } } ang = Math.atan2(target.y-S.py,target.x-S.px); }
      else ang = Math.atan2(mouse.y - S.py, mouse.x - S.px);
    } else if (S.enemies.length) {
      let target = S.enemies[0], best = Infinity;
      for (const enemy of S.enemies) { const d = Math.hypot(enemy.x - S.px, enemy.y - S.py); if (d < best) { best = d; target = enemy; } }
      ang = Math.atan2(target.y - S.py, target.x - S.px);
    } else ang = Math.atan2(mouse.y - S.py, mouse.x - S.px);
    fireVolley(ang, undefined, undefined, undefined, undefined, S.mp ? (S.localPid || 'me') : 'me');
    if (S.mp && net.mode === 'guest') send(net.hostConn, { t: 's', a: ang, w: save.equippedWeapon });
  }

  function fireVolley(ang, px, py, dmg, shots, ownerId, weaponId) {
    const x = px !== undefined ? px : S.px, y = py !== undefined ? py : S.py;
    const weapon = getWeapon(weaponId || save.equippedWeapon);
    const n = weapon.kind === 'melee' ? 1 : (shots !== undefined ? shots : S.s.shots);
    const d = dmg !== undefined && ownerId !== 'me' ? weapon.damage : weapon.damage;
    const spread = 0.14;
    for (let i = 0; i < n; i++) {
      const a = ang + (i - (n - 1) / 2) * spread;
      const speed = weapon.speed;
      S.bullets.push({ x: x + Math.cos(a) * (weapon.kind === 'melee' ? 10 : 16), y: y + Math.sin(a) * (weapon.kind === 'melee' ? 10 : 16), vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: weapon.life, hit: [], dmg: d, owner: ownerId || (S.mp ? (S.localPid || 'me') : 'me'), kind: weapon.kind, weapon: weapon.id });
    }
    burst(x + Math.cos(ang) * 20, y + Math.sin(ang) * 20, weapon.kind === 'melee' ? '#e5e7eb' : '#fde68a', 3, 80);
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


/* ---- game2.js ---- */
      const d = document.createElement('div');
      d.className = 'card'; d.tabIndex = 0; d.setAttribute('role', 'button');
      d.innerHTML = `<b>${p.name}</b><span>${p.desc}</span>`;
      const choosePerk = () => {
        p.apply(S.s);
        S.perks[p.id] = (S.perks[p.id] || 0) + 1;
        document.getElementById('levelup').classList.add('hidden');
        if (state === 'levelup') state = 'play';
      };
      d.onclick = choosePerk; d.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choosePerk(); } });
      list.appendChild(d);
    });
    document.getElementById('levelup').classList.remove('hidden');
  }

  function killEnemy(e, j) {
    S.enemies.splice(j, 1);
    S.kills++;
    S.combo++; S.comboT = 2;
    const g = (e.boss ? 25 : 1 + Math.floor(S.wave / 3)) + Math.floor(S.combo / 10);
    S.gold += g;
    const bonus = 1 + S.combo * 0.02;
    for (let k = 0; k < 3 + (e.boss ? 12 : 0); k++) {
      const gi = S.gemId++;
      S.gems.push({ gi, x: e.x + (Math.random()-.5)*20, y: e.y + (Math.random()-.5)*20, v: Math.max(1, Math.round((e.boss ? 5 : 1) * bonus)), r: e.boss ? 6 : 3 });
      if (S.mp && net.mode === 'host') broadcast({ t: 'gem', gi, x: S.gems[S.gems.length-1].x, y: S.gems[S.gems.length-1].y, v: S.gems[S.gems.length-1].v });
    }
    if (e.boss || Math.random() < 0.04) {
      const hi = S.heartId++;
      S.hearts.push({ hi, x: e.x, y: e.y, t: 12 });
      if (S.mp && net.mode === 'host') broadcast({ t: 'heart', hi, x: e.x, y: e.y });
    }
    burst(e.x, e.y, e.color, e.boss ? 30 : 10, e.boss ? 300 : 170);
    addText(e.x, e.y - 10, '+' + g + ' 💰', '#fbbf24', e.boss ? 20 : 13);
    if (S.combo >= 5) addText(S.px, S.py - 26, 'COMBO ×' + S.combo, '#f472b6', 16);
    sfx.kill();
    if (e.boss) doShake(10, 0.4);
  }

  function playerDies(p) {
    p.dead = true;
    burst(p.x, p.y, '#ef4444', 25, 250);
    addText(p.x, p.y - 20, p.id === 'me' ? 'Tu es tombé !' : p.name + ' est tombé !', '#ef4444', 18);
    sfx.hurt(); doShake(8);
    if (S.mp && net.mode === 'host') broadcast({ t: 'dead', pid: p.id });
    const alive = S.mp ? S.players.filter(q => !q.dead).length : 0;
    if (S.mp && net.mode === 'host' && S.players.length >= 2 && alive <= 1) {
      const winner = S.players.find(q => !q.dead);
      broadcast({ t: 'over', winner: winner ? winner.name : 'Personne' });
      endRun();
    } else if (!S.mp) endRun();
  }

  function endRun() {
    state = 'over';
    const isNewRecord = S.wave > save.bestWave;
    save.runs++; save.bestWave = Math.max(save.bestWave, S.wave); save.totalKills += S.kills;
    save.gold += S.gold;
    while (save.xp >= save.xpNext) {
      save.xp -= save.xpNext; save.metaLvl++;
      save.base.maxHp += 5; save.base.dmg += 1;
      save.xpNext = Math.floor(save.xpNext * 1.5);
    }
    persist();
    if (S.mp) {
      const winner = S.players.find(p => !p.dead);
      document.getElementById('go-title').textContent = '🏆 Victoire : ' + (winner ? winner.name : 'aucun joueur');
      document.getElementById('go-stats').textContent = 'Match PvP terminé • Survivant : ' + (winner ? winner.name : 'aucun');
      document.getElementById('gameover').classList.remove('hidden');
      return;
    }
    document.getElementById('go-title').textContent = isNewRecord ? '🏆 NOUVEAU RECORD !' : '💀 GAME OVER';
    document.getElementById('go-stats').innerHTML =
      `Vague atteinte : <b>${S.wave}</b> • Ennemis tués : <b>${S.kills}</b> • Or gagné : <b>${S.gold} 💰</b><br>` +
      `Meilleur combo : <b>×${S.bestCombo || 0}</b> • Niveau d'arène : <b>${save.metaLvl}</b> (XP : ${save.xp}/${save.xpNext})<br>` +
      `PV max et dégâts de base augmentent à chaque niveau d'arène !`;
    document.getElementById('gameover').classList.remove('hidden');
  }

  // ---- Boucle ----
  let last = 0, netT = 0;
  function loop(ts) {
    const dt = Math.min(0.033, (ts - last) / 1000 || 0.016); last = ts;
    if (state === 'play' && !paused) {
      if (net.mode === 'guest' && S && S.mp) updateGuest(dt);
      else if (S) update(dt);
    }
    draw(dt);
    requestAnimationFrame(loop);
  }

  function update(dt) {
    S.t += dt;
    if (shake.t > 0) { shake.t -= dt; if (shake.t <= 0) shake.amp = 0; }

    updateLocalPlayer(dt);
    if (state !== 'play') return;
    if (S.mp) { updatePvP(dt); return; }

    if (!S.enemies.length) {
      S.wave++;
      addText(W/2, H/2 - 60, 'VAGUE ' + S.wave, '#22d3ee', 26);
      if (S.mp && net.mode === 'host') broadcast({ t: 'wave', n: S.wave });
      spawnWave();
    }

    // Ennemis
    for (const e of S.enemies) {
      const tg = nearestTarget(e);
      const a = Math.atan2(tg.y - e.y, tg.x - e.x);
      const d = Math.hypot(tg.x - e.x, tg.y - e.y);
      if (e.type === 'shooter') {
        if (d > 260) { e.x += Math.cos(a) * e.speed * dt; e.y += Math.sin(a) * e.speed * dt; }
        else if (d < 180) { e.x -= Math.cos(a) * e.speed * 0.7 * dt; e.y -= Math.sin(a) * e.speed * 0.7 * dt; }
        e.fireT -= dt;
        if (e.fireT <= 0 && d < 420) {
          S.ebullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, life: 3 });
          e.fireT = 1.6 + Math.random();
        }
      } else {
        const wob = e.type === 'runner' ? Math.sin(S.t * 8 + e.r) * 0.35 : 0;
        e.x += Math.cos(a + wob) * e.speed * dt;
        e.y += Math.sin(a + wob) * e.speed * dt;
      }
      e.x = Math.max(ARENA.x, Math.min(ARENA.x + ARENA.w, e.x));
      e.y = Math.max(ARENA.y, Math.min(ARENA.y + ARENA.h, e.y));
      // contact
      if (!S.mp) {
        if (d < e.r + 14 && S.dashing <= 0) {
          if (S.adm.inv) continue;
          S.hp -= (e.boss ? 30 : e.type === 'runner' ? 8 : 12) * dt * 3;
          if (S.hp <= 0) { playerDies({ id: 'me', x: S.px, y: S.py }); return; }
        }
      } else {
        for (const p of S.players) {
          if (p.dead) continue;
          if (Math.hypot(p.x - e.x, p.y - e.y) < e.r + 14) {
            p.hp -= (e.boss ? 30 : e.type === 'runner' ? 8 : 12) * dt * 3;
            if (p.hp <= 0) playerDies(p);
          }
        }
      }
    }

    // Balles ennemies
    for (let i = S.ebullets.length - 1; i >= 0; i--) {
      const b = S.ebullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.life <= 0) { S.ebullets.splice(i, 1); continue; }
      const hitP = (x, y) => Math.hypot(b.x - x, b.y - y) < 15;
      let hit = false;
      if (!S.mp) {
        if (hitP(S.px, S.py)) {
          if (!S.adm.inv) { S.hp -= 10; sfx.hurt(); doShake(5); burst(S.px, S.py, '#ef4444', 8); }
          if (S.hp <= 0) { playerDies({ id: 'me', x: S.px, y: S.py }); return; }
          hit = true;
        }
      } else {
        for (const p of S.players) {
          if (p.dead || !hitP(p.x, p.y)) continue;
          p.hp -= 10;
          if (p.id === 'me') { sfx.hurt(); doShake(5); }
          if (p.hp <= 0) playerDies(p);
          hit = true; break;
        }
      }
      if (hit) S.ebullets.splice(i, 1);
    }

    // Balles joueur (hôte = toutes, solo = siennes)
    for (let i = S.bullets.length - 1; i >= 0; i--) {
      const b = S.bullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.life <= 0 || b.x < ARENA.x || b.x > ARENA.x + ARENA.w || b.y < ARENA.y || b.y > ARENA.y + ARENA.h) { S.bullets.splice(i, 1); continue; }
      for (let j = S.enemies.length - 1; j >= 0; j--) {
        const e = S.enemies[j];
        if (b.hit.includes(e) || Math.hypot(e.x - b.x, e.y - b.y) > e.r + 4) continue;
        const dmg = S.adm.oneshot ? b.dmg * 1000 : b.dmg;
        e.hp -= dmg; b.hit.push(e);
        if (!S.mp || net.mode === 'host') { addText(e.x + (Math.random()-.5)*14, e.y - e.r, Math.round(dmg), '#fde68a', 12); sfx.hit(); }
        burst(b.x, b.y, e.color, 4, 120);
        if (e.hp <= 0) killEnemy(e, j);
        if (b.hit.length >= S.s.pierce) { S.bullets.splice(i, 1); break; }
      }
    }

    // Gemmes
    for (let i = S.gems.length - 1; i >= 0; i--) {
      const g = S.gems[i];
      const d = Math.hypot(S.px - g.x, S.py - g.y);
      if (d < S.s.magnet) { g.x += (S.px - g.x) / d * 300 * dt; g.y += (S.py - g.y) / d * 300 * dt; }
      if (d < 18) {
        S.gems.splice(i, 1); sfx.gem();
        if (S.mp) {
          if (net.mode === 'host') { broadcast({ t: 'rg', gi: g.gi, xp: g.v, pid: 'me' }); }
          else send(net.hostConn, { t: 'pg', gi: g.gi });
        }
        gainXp(g.v);
        if (state !== 'play') return;
      }
    }

    // Coeurs
    for (let i = S.hearts.length - 1; i >= 0; i--) {
      const h = S.hearts[i]; h.t -= dt;
      if (h.t <= 0) { S.hearts.splice(i, 1); continue; }
      if (Math.hypot(S.px - h.x, S.py - h.y) < 22) {
        S.hearts.splice(i, 1);
        S.hp = Math.min(S.s.maxHp, S.hp + 30);
        addText(S.px, S.py - 30, '+30 ❤️', '#f87171', 16);
        if (S.mp && net.mode === 'host') broadcast({ t: 'rh', hi: h.hi });
      }
    }



/* ---- game3.js ---- */
    fxUpdate(dt);
    updateHud();

    // Snapshot réseau (hôte, 15 Hz)
    if (S.mp && net.mode === 'host') {
      // Événement PvP périodique : sprint collectif court, sans bonus de dégâts.
      pvpEventClock -= dt;
      if (pvpEventClock <= 0 && pvpEventUntil <= 0) {
        pvpEventName = 'SURVITESSE'; pvpEventUntil = 10; pvpEventClock = 55;
        addText(W/2, 78, 'ÉVÉNEMENT : SURVITESSE !', '#67e8f9', 18);
      }
      if (pvpEventUntil > 0) pvpEventUntil = Math.max(0, pvpEventUntil - dt);
      netT -= dt;
      if (netT <= 0) {
        netT = 1 / 15;
        broadcast({
          t: 's', w: S.wave, es: S.enemies.map(e => [e.x, e.y, e.r, e.color, e.hp / e.maxHp]),
          b: S.bullets.map(b => [b.x, b.y]), eb: S.ebullets.map(b => [b.x, b.y]),
          gm: S.gems.map(g => [g.gi, g.x, g.y, g.v]), ht: S.hearts.map(h => [h.hi, h.x, h.y]),
          ps: S.players.map(p => [p.id, p.x, p.y, Math.max(0, p.hp), p.s.maxHp, p.dead ? 1 : 0, p.name || 'Joueur'])
        });
      }
    }
  }


  // ---- Mode multijoueur : PvP pur, sans monstres ni vagues PvE ----
  function updatePvP(dt) {
    if (net.mode === 'host') {
      for (const p of S.players) if (!p.dead) p.invuln = Math.max(0, (p.invuln || 0) - dt);
      for (let i = S.bullets.length - 1; i >= 0; i--) {
        const b = S.bullets[i];
        b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
        if (b.life <= 0 || b.x < ARENA.x || b.x > ARENA.x + ARENA.w || b.y < ARENA.y || b.y > ARENA.y + ARENA.h) { S.bullets.splice(i, 1); continue; }
        let consumed = false;
        for (const target of S.players) {
          if (target.dead || target.id === b.owner || (target.invuln || 0) > 0) continue;
          if (Math.hypot(target.x - b.x, target.y - b.y) > (b.kind === 'melee' ? 34 : 14)) continue;
          target.hp -= b.dmg || 10;
          burst(b.x, b.y, '#fb7185', 5, 120);
          addText(target.x, target.y - 20, '-' + Math.round(b.dmg || 10), '#fecdd3', 12);
          consumed = true;
          if (target.hp <= 0) playerDies(target);
          break;
        }
        if (consumed) S.bullets.splice(i, 1);
      }
      const alive = S.players.filter(p => !p.dead);
      if (S.players.length >= 2 && alive.length <= 1 && state === 'play') {
        if (alive[0]) addText(alive[0].x, alive[0].y - 34, 'VICTOIRE !', '#fde68a', 24);
        broadcast({ t: 'over', winner: alive[0] ? alive[0].name : 'Personne' });
        endRun();
      }
      netT -= dt;
      if (netT <= 0) {
        netT = 1 / 15;
        broadcast({ t: 's', w: 1, es: [], b: S.bullets.map(b => [b.x, b.y, b.owner, b.kind]), eb: [], gm: [], ht: [], map: S.mapId, ev: pvpEventUntil > 0 ? pvpEventName : '', evt: Math.ceil(pvpEventUntil),
          ps: S.players.map(p => [p.id, p.x, p.y, Math.max(0, p.hp), p.s.maxHp, p.dead ? 1 : 0, p.name || 'Joueur', p.invuln || 0, p.skin || 'cyan', p.weaponSkin || 'steel', p.trailSkin || 'classic']) });
      }
    }
    fxUpdate(dt);
    updateHud();
  }

  function updateLocalPlayer(dt) {
    let dx = (keys.d || keys.right ? 1 : 0) - (keys.a || keys.q || keys.left ? 1 : 0);
    let dy = (keys.s || keys.down ? 1 : 0) - (keys.w || keys.z || keys.up ? 1 : 0);
    const len = Math.hypot(dx, dy) || 1;
    S.dashT = Math.max(0, S.dashT - dt);
    S.dashing = Math.max(0, S.dashing - dt);
    if ((keys.shift) && S.dashT <= 0 && (dx || dy)) {
      S.dashing = 0.18; S.dashT = S.s.dashCd;
      S.pvx = dx / len * 900; S.pvy = dy / len * 900;
      sfx.dash(); burst(S.px, S.py, '#22d3ee', 12, 200);
    }
    const sp = S.dashing > 0 ? 0 : S.s.speed;
    S.px = Math.max(ARENA.x, Math.min(ARENA.x + ARENA.w, S.px + dx / len * sp * dt + S.pvx * dt));
    S.py = Math.max(ARENA.y, Math.min(ARENA.y + ARENA.h, S.py + dy / len * sp * dt + S.pvy * dt));
    if (S.mp && net.mode === 'host') { const self = S.players.find(p => p.id === 'me'); if (self) { self.x = S.px; self.y = S.py; } }
    S.pvx *= 0.86; S.pvy *= 0.86;
    if (S.s.regen) S.hp = Math.min(S.s.maxHp, S.hp + S.s.regen * dt);
    if (S.comboT > 0) { S.comboT -= dt; if (S.comboT <= 0) S.combo = 0; }
    S.bestCombo = Math.max(S.bestCombo || 0, S.combo);
    S.fireT -= dt;
    if ((mouse.down || keys[' ']) && S.fireT <= 0) { shootLocal(); S.fireT = getWeapon().fireCd; }
  }

  function fxUpdate(dt) {
    for (let i = S.parts.length - 1; i >= 0; i--) {
      const p = S.parts[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .92; p.vy *= .92; p.life -= dt;
      if (p.life <= 0) S.parts.splice(i, 1);
    }
    for (let i = S.texts.length - 1; i >= 0; i--) {
      const t = S.texts[i]; t.y += t.vy * dt; t.life -= dt;
      if (t.life <= 0) S.texts.splice(i, 1);
    }
  }

  // ---- Invité ----
  let guestShotT = 0;
  function updateGuest(dt) {
    S.t += dt;
    updateLocalPlayer(dt);
    fxUpdate(dt);
    updateHud();
    // Envoi de la position 20 Hz
    netT -= dt;
    if (netT <= 0) {
      netT = 1 / 20;
      send(net.hostConn, { t: 'i', x: S.px, y: S.py });
    }
  }

  function onGuestData(d) {
    if (d.t === 'start') {
      S = newRun();
      S.wave = d.wave;
      if (d.map && MAPS.some(m => m.id === d.map)) S.mapId = d.map;
      document.getElementById('menu').classList.add('hidden');
      state = 'play'; paused = false;
      updateHud();
    }
    else if (!S) return;
    else if (d.t === 'welcome') { S.localPid = d.id; if (Number.isFinite(d.x)) S.px = d.x; if (Number.isFinite(d.y)) S.py = d.y; }
    else if (d.t === 's') {
      S.wave = Number.isFinite(d.w) ? d.w : (Number.isFinite(d.wave) ? d.wave : S.wave);
      S.enemies = d.es.map(e => ({ x: e[0], y: e[1], r: e[2], color: e[3], hpr: e[4] }));
      S.bullets = d.b.map(b => ({ x: b[0], y: b[1], owner: b[2], kind: b[3] }));
      if (d.map && MAPS.some(m => m.id === d.map)) S.mapId = d.map;
      S.ebullets = d.eb.map(b => ({ x: b[0], y: b[1] }));
      S.gems = d.gm.map(g => ({ gi: g[0], x: g[1], y: g[2], v: g[3] }));
      S.hearts = d.ht.map(h => ({ hi: h[0], x: h[1], y: h[2], t: 10 }));
      S.players = d.ps.map(p => ({ id: p[0], x: p[1], y: p[2], hp: p[3], maxHp: p[4], dead: !!p[5], name: p[6] || 'Joueur', invuln: p[7] || 0, skin: p[8] || 'cyan', weaponSkin: p[9] || 'steel', trailSkin: p[10] || 'classic' }));
      const me = S.players.find(p => p.id === (S.localPid || 'me'));
      if (me && me.dead) { state = 'over'; document.getElementById('gameover').classList.remove('hidden'); }
    }
    else if (d.t === 'gem') S.gems.push({ gi: d.gi, x: d.x, y: d.y, v: d.v });
    else if (d.t === 'rg') { S.gems = S.gems.filter(g => g.gi !== d.gi); if (d.pid === 'me') { gainXp(d.xp); } else sfx.gem(); }
    else if (d.t === 'heart') S.hearts.push({ hi: d.hi, x: d.x, y: d.y, t: 12 });
    else if (d.t === 'rh') S.hearts = S.hearts.filter(h => h.hi !== d.hi);
    else if (d.t === 'wave') { S.wave = d.n; addText(W/2, H/2 - 60, 'VAGUE ' + d.n, '#22d3ee', 26); }
    else if (d.t === 'dead') { const p = S.players.find(p => p.id === d.pid); if (p) { p.dead = true; burst(p.x, p.y, '#ef4444', 20, 220); sfx.hurt(); } }
    else if (d.t === 'over') { state = 'over'; persistRun(); document.getElementById('go-title').textContent = d.winner ? '🏆 Victoire : ' + d.winner : 'FIN DE PARTIE'; document.getElementById('go-stats').textContent = 'Match PvP terminé.'; document.getElementById('gameover').classList.remove('hidden'); }
  }

  function persistRun() {
    save.runs++; save.bestWave = Math.max(save.bestWave, S ? S.wave : 0); save.totalKills += S ? S.kills : 0;
    if (S) save.gold += S.gold;
    while (save.xp >= save.xpNext) {
      save.xp -= save.xpNext; save.metaLvl++;
      save.base.maxHp += 5; save.base.dmg += 1;
      save.xpNext = Math.floor(save.xpNext * 1.5);
    }
    persist();
  }

  // ---- Hôte : réception ----
  function onHostData(conn, d) {
    if (!S) {
      if (d.t === 'hello') {
        conn._name = d.name; conn._skin = SKINS.some(x => x.id === d.skin) ? d.skin : 'cyan'; conn._weaponSkin = WEAPON_SKINS.some(x => x.id === d.weaponSkin) ? d.weaponSkin : 'steel'; conn._trailSkin = TRAIL_SKINS.some(x => x.id === d.trailSkin) ? d.trailSkin : 'classic';
        const lobbyList = document.getElementById('lobby-players');
        if (lobbyList) lobbyList.textContent = 'Joueurs : Toi (hôte) + ' + net.conns.filter(c => c.open && c._name).length;
      }
      return;
    }
    if (d.t === 'hello') {
      conn._name = d.name; conn._skin = SKINS.some(x => x.id === d.skin) ? d.skin : 'cyan'; conn._weaponSkin = WEAPON_SKINS.some(x => x.id === d.weaponSkin) ? d.weaponSkin : 'steel'; conn._trailSkin = TRAIL_SKINS.some(x => x.id === d.trailSkin) ? d.trailSkin : 'classic';
      const id = 'p' + (S.players.length + 1) + '_' + Math.floor(Math.random() * 99);
      conn._pid = id;
      const st = JSON.parse(JSON.stringify(S.s));
      const spawnA = Math.random() * Math.PI * 2, spawnR = 95 + Math.random() * 45;
      S.players.push({ id, cid: conn, name: d.name, x: W/2 + Math.cos(spawnA)*spawnR, y: H/2 + Math.sin(spawnA)*spawnR, hp: st.maxHp, s: st, dead: false, invuln: 10, skin: conn._skin || 'cyan', weaponSkin: conn._weaponSkin || 'steel', trailSkin: conn._trailSkin || 'classic' });
      send(conn, { t: 'start', wave: S.wave, map: S.mapId });
      const joined = S.players.find(q => q.id === id);
      send(conn, { t: 'welcome', id, x: joined.x, y: joined.y });
    }
    else if (d.t === 'i') {
      const p = S.players.find(p => p.cid === conn);
      if (p) { p.x = Math.max(ARENA.x, Math.min(ARENA.x + ARENA.w, d.x)); p.y = Math.max(ARENA.y, Math.min(ARENA.y + ARENA.h, d.y)); }
    }
    else if (d.t === 's') {
      const p = S.players.find(p => p.cid === conn);
      if (p && !p.dead) fireVolley(d.a, p.x, p.y, undefined, undefined, p.id, WEAPONS.some(w => w.id === d.w) ? d.w : 'knife');
    }
    else if (d.t === 'pg') {
      const g = S.gems.find(g => g.gi === d.gi);
      if (g) {
        S.gems = S.gems.filter(g => g.gi !== d.gi);
        const p = S.players.find(p => p.cid === conn);
        broadcast({ t: 'rg', gi: d.gi, xp: g.v, pid: p ? p.id : 'x' });
      }
    }
  }

  // ---- Rendu ----
  function updateHud() {
    const localId = S.localPid || 'me';
    const hp = S.mp ? (S.players.find(p => p.id === localId) || { hp: S.hp, s: S.s }) : S;
    document.getElementById('hp-txt').textContent = Math.max(0, Math.ceil(S.mp ? (hp.hp ?? S.hp) : S.hp));
    document.getElementById('hp-max').textContent = S.s.maxHp;
    document.getElementById('bar').style.width = Math.max(0, ((S.mp ? (hp.hp ?? S.hp) : S.hp) / S.s.maxHp) * 100) + '%';
    document.getElementById('lvl-txt').textContent = save.metaLvl;
    document.getElementById('xp-txt').textContent = S.xp;
    document.getElementById('xp-next').textContent = S.xpNext;
    document.getElementById('xp').style.width = (S.xp / S.xpNext * 100) + '%';
    document.getElementById('wave-txt').textContent = S.mp ? 'PvP' : S.wave;
    const modeEl = document.getElementById('hud-mode'); if (modeEl) modeEl.textContent = S.mp ? 'DUEL PvP' : 'SURVIE';
    const modeRow = document.getElementById('wave-txt')?.parentElement; if (modeRow && modeRow.children[0]) modeRow.children[0].firstChild.textContent = S.mp ? '⚔ Mode ' : '🌊 Vague ';
    if (modeRow && modeRow.children[1]) modeRow.children[1].firstChild.textContent = S.mp ? 'Joueurs ' : 'Ennemis ';
    document.getElementById('en-txt').textContent = S.mp ? S.players.filter(p => !p.dead).length : S.enemies.length;
    document.getElementById('gold-txt').textContent = S.gold;
    const ready = S.dashT <= 0;
    document.getElementById('dash-txt').textContent = ready ? 'PRÊT' : S.dashT.toFixed(1) + 's';
    document.getElementById('dash').style.width = ready ? '100%' : ((1 - S.dashT / S.s.dashCd) * 100) + '%';
    const perkNames = Object.keys(S.perks).map(id => { const perk = PERKS.find(p => p.id === id); return (perk ? perk.name : id) + '×' + S.perks[id]; }).join(' • ');
    document.getElementById('perk-txt').textContent = perkNames + (S.combo > 1 ? '  •  🔥 COMBO ×' + S.combo : '');
    if (S.mp) {
      const list = (S.players.length ? S.players : [{ id: 'me', dead: 0, hp: S.hp, maxHp: S.s.maxHp }])
        .map(p => (p.id === localId ? '🟦 Toi' : '🟨 ' + (p.name || 'Allié')) + ' : ' + Math.max(0, Math.ceil(p.hp ?? 0)) + ' PV' + (p.dead ? ' ☠️' : ''))
        .join('<br>');
      const playersEl = document.getElementById('players-list');
      if (playersEl) { playersEl.innerHTML = list; playersEl.classList.remove('hidden'); }
    } else {
      const playersEl = document.getElementById('players-list');
      if (playersEl) playersEl.classList.add('hidden');
    }
  }

  function pixelActor(x, y, color, accent, scale = 3, facing = 1) {
    // Petit aventurier pixel art : tête, cheveux, tunique, bras et bottes.
    const rows = [
      '...HHHHHH...',
      '..HHSSSSHH..',
      '..HSSSSSSH..',
      '..HSESSSEH..',
      '...HSSSSH...',
      '....CCC.....',
      '..AACCCAA...',
      '.AACCCCCAA..',
      '.AACCCCCCAA.',
      '..AACCCAA...',
      '...LL.LL....',
      '...LL.LL....',
      '..BBB.BBB...',
      '..BBB.BBB...'
    ];
    const px = Math.max(2, Math.round(scale * 0.8));
    ctx.save(); ctx.translate(Math.round(x / px) * px, Math.round(y / px) * px); ctx.scale(facing, 1);
    for (let ry = 0; ry < rows.length; ry++) for (let rx = 0; rx < rows[ry].length; rx++) {
      const c = rows[ry][rx]; if (c === '.') continue;
      ctx.fillStyle = c === 'H' ? '#30251f' : c === 'S' ? '#f0c49a' : c === 'E' ? '#172033' : c === 'C' ? color : c === 'A' ? accent : c === 'L' ? '#273449' : '#171717';
      ctx.fillRect((rx - 6) * px, (ry - 7) * px, px, px);
    }
    ctx.restore();
  }

  function draw(dt) {
    ctx.save();
    if (shake.t > 0) ctx.translate((Math.random()-.5) * shake.amp, (Math.random()-.5) * shake.amp);

    ctx.fillStyle = '#17251d'; ctx.fillRect(-20, -20, W + 40, H + 40);
    // Carte pixel art sélectionnée par l'hôte.
    const mapStyle = MAPS.find(m => m.id === (S?.mapId || selectedMapId)) || MAPS[0];
    // Sol texturé en tuiles pixel art.
    for (let ty = ARENA.y; ty < ARENA.y + ARENA.h; ty += 16) {
      for (let tx = ARENA.x; tx < ARENA.x + ARENA.w; tx += 16) {
        const n = Math.abs(Math.sin(tx * 12.9898 + ty * 78.233) * 43758.5453) % 1;
        ctx.fillStyle = n > .72 ? mapStyle.grass[0] : n > .38 ? mapStyle.grass[1] : mapStyle.grass[2];
        ctx.fillRect(tx, ty, 16, 16);
        if (n > .82) { ctx.fillStyle = mapStyle.accent; ctx.fillRect(tx+4,ty+5,2,5); ctx.fillRect(tx+8,ty+3,2,6); }
        if (n < .08) { ctx.fillStyle = '#66864a'; ctx.fillRect(tx+6,ty+7,3,2); }
      }
    }
    // Décor pixel art spécifique aux cartes alternatives.
    if (mapStyle.id === 'backrooms') {
      // Motif de moquette jaune et papier peint de bureaux.
      for (let y=ARENA.y; y<ARENA.y+ARENA.h; y+=8) {
        for (let x=ARENA.x; x<ARENA.x+ARENA.w; x+=8) {
          ctx.fillStyle = ((x/8+y/8)%2===0) ? '#cbbb72' : '#c4b46a';
          ctx.fillRect(x,y,7,7);
        }
      }
      const bw=(x,y,w,h)=>{ctx.fillStyle='#74683b';ctx.fillRect(x+3,y+3,w,h);ctx.fillStyle='#e3d58f';ctx.fillRect(x,y,w,h);ctx.fillStyle='#f2e6a9';ctx.fillRect(x,y,w,3);};
      bw(145,105,235,14); bw(145,105,14,112); bw(285,105,14,78);
      bw(500,155,280,14); bw(766,155,14,155); bw(500,155,14,92);
      bw(190,350,14,120); bw(190,456,220,14); bw(396,350,14,120);
      bw(570,370,220,14); bw(570,370,14,90);
      for(const [x,y,w] of [[205,142,58],[548,190,70],[230,386,64],[628,406,72]]) {
        ctx.fillStyle='#6d7048';ctx.fillRect(x-2,y-2,w+4,8);
        ctx.fillStyle='#f7f3c9';ctx.fillRect(x,y,w,3);
      }
      ctx.fillStyle='#665b32';ctx.font='bold 12px monospace';ctx.textAlign='left';
      ctx.fillText('NIVEAU 0 // SECTEUR B',48,52);
    } else if (mapStyle.id === 'ice') {
      ctx.strokeStyle='rgba(225,250,255,.25)';ctx.lineWidth=2;
      for(let x=ARENA.x;x<ARENA.x+ARENA.w;x+=48){ctx.beginPath();ctx.moveTo(x,ARENA.y);ctx.lineTo(x,ARENA.y+ARENA.h);ctx.stroke();}
      for(let y=ARENA.y;y<ARENA.y+ARENA.h;y+=48){ctx.beginPath();ctx.moveTo(ARENA.x,y);ctx.lineTo(ARENA.x+ARENA.w,y);ctx.stroke();}
    } else if (mapStyle.id === 'neon') {
      ctx.globalAlpha=.75;ctx.fillStyle='#e879f9';ctx.fillRect(165,120,5,85);ctx.fillRect(780,350,5,85);
      ctx.fillStyle='#22d3ee';ctx.fillRect(430,470,100,5);ctx.globalAlpha=1;
    }
    // Murs de pierre en blocs, avec joints sombres et créneaux discrets.
    const brick = (x,y,w,h) => { ctx.fillStyle=mapStyle.wall;ctx.fillRect(x,y,w,h);ctx.fillStyle='#718078';ctx.fillRect(x+1,y+1,w-2,2);ctx.fillStyle='#263a34';ctx.fillRect(x,y+h-3,w,3);ctx.fillRect(x+w-2,y,2,h); };
    ctx.fillStyle='#1b2926'; ctx.fillRect(ARENA.x-10,ARENA.y-18,ARENA.w+20,26);
    for(let x=ARENA.x-10;x<ARENA.x+ARENA.w+10;x+=28){brick(x,ARENA.y-16,26,22);}
    for(let y=ARENA.y;y<ARENA.y+ARENA.h;y+=28){brick(ARENA.x-16,y,22,26);brick(ARENA.x+ARENA.w-6,y,22,26);}
    ctx.fillStyle='#1b2926';ctx.fillRect(ARENA.x-10,ARENA.y+ARENA.h-4,ARENA.w+20,22);
    for(let x=ARENA.x-10;x<ARENA.x+ARENA.w+10;x+=28){brick(x,ARENA.y+ARENA.h-3,26,20);}
    // Quelques éléments de décor fixes : torches, buissons, arbre et stèle centrale.
    const shrub=(x,y)=>{ctx.fillStyle=mapStyle.grass[2];ctx.fillRect(x-9,y-4,18,9);ctx.fillStyle=mapStyle.accent;ctx.fillRect(x-7,y-8,8,7);ctx.fillRect(x+1,y-6,7,6);};
    shrub(ARENA.x+120,ARENA.y+105); shrub(ARENA.x+ARENA.w-145,ARENA.y+155); shrub(ARENA.x+220,ARENA.y+ARENA.h-90);
    // Arbre pixelisé dans le coin supérieur droit.
    const tx=ARENA.x+ARENA.w-125, ty=ARENA.y+105; ctx.fillStyle='#513b28';ctx.fillRect(tx-5,ty-4,10,35);ctx.fillStyle='#183a25';ctx.fillRect(tx-20,ty-25,40,26);ctx.fillRect(tx-14,ty-36,28,16);ctx.fillStyle='#315c32';ctx.fillRect(tx-15,ty-22,13,9);ctx.fillRect(tx+3,ty-31,12,10);
    // Stèle de pierre au centre, repère visuel de l'arène.
    const cx=W/2, cy=H/2; ctx.fillStyle=mapStyle.grass[2];ctx.fillRect(cx-26,cy-23,52,48);ctx.fillStyle=mapStyle.wall;ctx.fillRect(cx-18,cy-30,36,39);ctx.fillStyle='#a5a18a';ctx.fillRect(cx-11,cy-35,22,10);ctx.fillStyle='#4b574e';ctx.fillRect(cx-11,cy-20,22,5);ctx.fillRect(cx-6,cy-10,12,17);
    // Torches murales.
    for(const x of [ARENA.x+90, W/2, ARENA.x+ARENA.w-90]){ctx.fillStyle='#e7b65c';ctx.fillRect(x-2,ARENA.y-9,4,8);ctx.fillStyle='#f9d56e';ctx.fillRect(x-3,ARENA.y-15,6,6);}
    if (!S) { ctx.restore(); return; }

    for (const gem of S.gems) {
      ctx.fillStyle = '#3b82f6'; ctx.shadowColor = '#3b82f6'; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(gem.x, gem.y, gem.r || 3, 0, 7); ctx.fill();
    }
    ctx.shadowBlur = 0;
    for (const h of S.hearts) {
      ctx.font = '18px system-ui'; ctx.textAlign = 'center';
      ctx.globalAlpha = (h.t || 10) < 3 ? (Math.sin(S.t * 12) + 1) / 2 * .8 + .2 : 1;
      ctx.fillText('❤️', h.x, h.y + 6);
    }
    ctx.globalAlpha = 1;
    for (const p of S.parts) { ctx.globalAlpha = Math.max(0, p.life / .4); ctx.fillStyle = p.c; ctx.fillRect(p.x - 2, p.y - 2, 4, 4); }
    ctx.globalAlpha = 1;
    ctx.shadowColor = '#f472b6'; ctx.shadowBlur = 10; ctx.fillStyle = '#f472b6';
    for (const b of S.ebullets) { ctx.beginPath(); ctx.arc(b.x, b.y, 6, 0, 7); ctx.fill(); }
    const trail = getTrailSkin();
    ctx.shadowColor = trail.color; ctx.fillStyle = trail.color;
    for (const b of S.bullets) { ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, 7); ctx.fill(); }
    ctx.shadowBlur = 0;

    for (const e of S.enemies) {
      const unit = Math.max(2, Math.round(e.r / 5));
      pixelActor(e.x, e.y, e.color || '#f87171', '#7f1d1d', unit, 1);
      if (e.maxHp !== undefined && e.hp !== undefined && e.hp < e.maxHp) {
        ctx.fillStyle = '#1b2334'; ctx.fillRect(e.x - e.r, e.y - e.r - 8, e.r * 2, 4);
        ctx.fillStyle = '#ef4444'; ctx.fillRect(e.x - e.r, e.y - e.r - 8, e.r * 2 * Math.max(0, e.hp / e.maxHp), 4);
      } else if (e.hpr !== undefined && e.hpr < 1) {
        ctx.fillStyle = '#1b2334'; ctx.fillRect(e.x - e.r, e.y - e.r - 8, e.r * 2, 4);
        ctx.fillStyle = '#ef4444'; ctx.fillRect(e.x - e.r, e.y - e.r - 8, e.r * 2 * Math.max(0, e.hpr), 4);
      }
    }

    // Joueurs (multi)
    if (S.mp) {
      for (const p of S.players) {
        if (p.dead) continue;
        const isMe = p.id === (S.localPid || 'me');
        const skin = isMe ? getSkin() : SKINS[0];
        const otherSkin = getSkin(p.skin || 'cyan');
        pixelActor(p.x, p.y, isMe ? skin.body : otherSkin.body, isMe ? skin.accent : otherSkin.accent, 4, 1);
        const ws = getWeaponSkin(isMe ? save.equippedWeaponSkin : (p.weaponSkin || 'steel'));
        const weapon = getWeapon(isMe ? save.equippedWeapon : 'knife');
        ctx.fillStyle = ws.color; ctx.fillRect(Math.round(p.x + 10), Math.round(p.y + 2), weapon.kind === 'melee' ? 12 : 9, 4);
        ctx.fillStyle = ws.accent; ctx.fillRect(Math.round(p.x + 17), Math.round(p.y + 2), 3, 4);
        if ((p.invuln || 0) > 0) { ctx.strokeStyle = '#67e8f9'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, 22 + Math.sin(S.t * 9) * 2, 0, Math.PI * 2); ctx.stroke(); ctx.font = 'bold 10px system-ui'; ctx.fillStyle = '#a5f3fc'; ctx.fillText('PROTÉGÉ ' + Math.ceil(p.invuln) + 's', p.x, p.y + 34); }
        ctx.font = '11px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#e5e7eb';
        ctx.fillText(isMe ? 'Toi' : (p.name || 'Allié'), p.x, p.y - 22);
        if (p.hp !== undefined) {
          ctx.fillStyle = '#1b2334'; ctx.fillRect(p.x - 14, p.y + 18, 28, 3);
          ctx.fillStyle = '#ef4444'; ctx.fillRect(p.x - 14, p.y + 18, 28 * Math.max(0, p.hp / (p.maxHp || 100)), 3);
        }
      }
    } else {
      const ax = (keys.arrowright ? 1 : 0) - (keys.arrowleft ? 1 : 0);
      const ay = (keys.arrowdown ? 1 : 0) - (keys.arrowup ? 1 : 0);
      let ang;
      if (ax || ay) ang = Math.atan2(ay, ax);
      else if (S.enemies.length) { let target = S.enemies[0], best = Infinity; for (const enemy of S.enemies) { const d = Math.hypot(enemy.x-S.px, enemy.y-S.py); if (d < best) { best=d; target=enemy; } } ang = Math.atan2(target.y-S.py,target.x-S.px); }
      else ang = 0;
      const skin = getSkin();
      pixelActor(S.px, S.py, S.dashing > 0 ? '#a5f3fc' : skin.body, skin.accent, 4, Math.cos(ang) >= 0 ? 1 : -1);
      const ws = getWeaponSkin(); const weapon = getWeapon();
      ctx.save(); ctx.translate(S.px, S.py); ctx.rotate(ang);
      ctx.fillStyle = ws.color; ctx.fillRect(10, -2, weapon.kind === 'melee' ? 15 : 10, 5);
      ctx.fillStyle = ws.accent; ctx.fillRect(18, -2, 4, 5); ctx.restore();
    }

    ctx.textAlign = 'center';
    for (const t of S.texts) {
      ctx.globalAlpha = Math.min(1, t.life / .5);
      ctx.font = 'bold ' + t.size + 'px system-ui';
      ctx.fillStyle = t.color;
      ctx.fillText(t.txt, t.x, t.y);
    }
    ctx.globalAlpha = 1;
    if (S.combo >= 5) {
      ctx.font = 'bold 34px system-ui';
      ctx.fillStyle = 'rgba(244,114,182,' + Math.min(1, S.comboT) + ')';
      ctx.fillText('🔥 ×' + S.combo, W/2, 70);
    }
    ctx.restore();
  }



/* ---- game4.js ---- */
  // ---- Boutique : armes et apparences ----
  function openShop() {
    const list = document.getElementById('shop-list');
    document.getElementById('shop-gold').textContent = save.gold;
    list.innerHTML = '';
    const heading = document.createElement('h3'); heading.textContent = 'ARMES'; heading.style.width = '100%'; heading.style.color = '#fbbf24'; list.appendChild(heading);
    for (const it of WEAPONS) {
      const owned = save.unlockedWeapons.includes(it.id), equipped = save.equippedWeapon === it.id;
      const d = document.createElement('div'); d.className = 'card'; d.tabIndex = 0; d.setAttribute('role','button');
      d.innerHTML = `<b>${it.name}</b><span>${it.desc}<br>Dégâts : ${it.damage}<br><br>${equipped ? 'Équipée' : owned ? 'Possédée — équiper' : '💰 ' + it.cost + ' or'}</span>`;
      const act = () => { if (owned) save.equippedWeapon = it.id; else if (save.gold >= it.cost) { save.gold -= it.cost; save.unlockedWeapons.push(it.id); save.equippedWeapon = it.id; } else return; persist(); sfx.buy(); openShop(); };
      d.onclick = act; d.addEventListener('keydown', e => { if(e.key==='Enter'||e.key===' '){e.preventDefault();act();} }); list.appendChild(d);
    }
    const skinHeading = document.createElement('h3'); skinHeading.textContent = 'SKINS'; skinHeading.style.width = '100%'; skinHeading.style.color = '#fbbf24'; list.appendChild(skinHeading);
    for (const it of SKINS) {
      const owned = save.unlockedSkins.includes(it.id), equipped = save.equippedSkin === it.id;
      const d = document.createElement('div'); d.className = 'card'; d.tabIndex = 0; d.setAttribute('role','button');
      d.innerHTML = `<b>${it.name}</b><span>Apparence uniquement • aucun bonus de statistiques<br><br>${equipped ? 'Équipé' : owned ? 'Possédé — équiper' : '💰 ' + it.cost + ' or'}</span>`;
      const act = () => { if (owned) save.equippedSkin = it.id; else if (save.gold >= it.cost) { save.gold -= it.cost; save.unlockedSkins.push(it.id); save.equippedSkin = it.id; } else return; persist(); sfx.buy(); openShop(); };
      d.onclick = act; d.addEventListener('keydown', e => { if(e.key==='Enter'||e.key===' '){e.preventDefault();act();} }); list.appendChild(d);
    }
    const addCosmeticSection = (title, items, ownedList, equippedKey, unlockKey, typeLabel) => {
      const h = document.createElement('h3'); h.textContent = title; h.style.width = '100%'; h.style.color = '#67e8f9'; list.appendChild(h);
      for (const it of items) {
        const owned = save[ownedList].includes(it.id), equipped = save[equippedKey] === it.id;
        const d = document.createElement('div'); d.className = 'card'; d.tabIndex = 0; d.setAttribute('role','button');
        d.innerHTML = `<b>${it.name}</b><span>${typeLabel} • apparence uniquement<br>${equipped ? 'Équipé' : owned ? 'Possédé — équiper' : '💰 ' + it.cost + ' or'}</span>`;
        const act = () => {
          if (owned) save[equippedKey] = it.id;
          else if (save.gold >= it.cost) { save.gold -= it.cost; save[ownedList].push(it.id); save[equippedKey] = it.id; }
          else return;
          persist(); sfx.buy(); openShop();
        };
        d.onclick = act; d.addEventListener('keydown', e => { if(e.key==='Enter'||e.key===' '){e.preventDefault();act();} }); list.appendChild(d);
      }
    };
    addCosmeticSection('APPARENCES DES ARMES', WEAPON_SKINS, 'unlockedWeaponSkins', 'equippedWeaponSkin', 'unlockedWeaponSkins', 'Couleur et finition de l’arme');
    addCosmeticSection('EFFETS DE TIR', TRAIL_SKINS, 'unlockedTrailSkins', 'equippedTrailSkin', 'unlockedTrailSkins', 'Couleur des projectiles');
    document.getElementById('shop').classList.remove('hidden');
  }

  // ---- Admin ----
  let adminAuthed = false;
  function alog(msg) {
    const stamp = new Date().toLocaleTimeString('fr-FR');
    save.abuseLog.unshift(`[${stamp}] ${msg}`);
    save.abuseLog = save.abuseLog.slice(0, 50);
    persist();
    const el = document.getElementById('admin-log');
    if (el) el.textContent = save.abuseLog.join('\n');
  }
  function openAdmin() {
    document.getElementById('admin').classList.remove('hidden');
    document.getElementById('admin-login').classList.toggle('hidden', adminAuthed);
    document.getElementById('admin-panel').classList.toggle('hidden', !adminAuthed);
    if (adminAuthed) document.getElementById('admin-log').textContent = save.abuseLog.join('\n') || 'Aucune action enregistrée.';
  }
  const ADMIN_ACTIONS = {
    gold:    () => { if (S) S.gold += 1000; else { save.gold += 1000; persist(); } alog('💰 +1000 or'); },
    killall: () => { if (!S) return alert('Lance une partie d\'abord.'); S.kills += S.enemies.length; S.enemies = []; S.ebullets = []; alog('☠️ Tous les ennemis éliminés'); },
    skip:    () => { if (!S) return alert('Lance une partie d\'abord.'); S.enemies = []; alog('⏭️ Vague ' + S.wave + ' sautée'); },
    inv:     () => { if (!S) return alert('Lance une partie d\'abord.'); S.adm.inv = !S.adm.inv; alog('🛡️ Invincibilité : ' + (S.adm.inv ? 'ON' : 'OFF')); },
    oneshot: () => { if (!S) return alert('Lance une partie d\'abord.'); S.adm.oneshot = !S.adm.oneshot; alog('🔥 One-shot : ' + (S.adm.oneshot ? 'ON' : 'OFF')); },
    maxxp:   () => { if (!S) return alert('Lance une partie d\'abord.'); gainXp(S.xpNext - S.xp); alog('⬆️ Niveau immédiat'); },
    heal:    () => { if (!S) return alert('Lance une partie d\'abord.'); S.hp = S.s.maxHp; alog('❤️ Soin complet'); },
    pass:    () => { const p = prompt('Nouveau mot de passe admin :'); if (p) { save.adminPass = p; persist(); alog('🔑 Mot de passe admin modifié'); } },
    log:     () => { document.getElementById('admin-log').textContent = save.abuseLog.join('\n') || 'Aucune action enregistrée.'; },
  };

  // ---- UI ----
  function refreshMenu() {
    if (window.awRefreshAccount) window.awRefreshAccount();
    document.getElementById('profile-stats').innerHTML =
      `Niveau d'arène : <b>${save.metaLvl}</b> • XP : ${save.xp}/${save.xpNext} • Or : <b>${save.gold} 💰</b><br>` +
      `Meilleure vague : <b>${save.bestWave}</b> • Parties : ${save.runs} • Éliminations : ${save.totalKills}` +
      `<br>Arme : ${getWeapon().name} • Skin : ${getSkin().name}`;
  }

  function backToMenu() {
    state = 'menu'; S = null;
    ['gameover', 'levelup', 'pause'].forEach(id => document.getElementById(id).classList.add('hidden'));
    refreshMenu();
    document.getElementById('menu').classList.remove('hidden');
  }

  document.getElementById('btn-play').onclick = () => { if (!window.awRequireLogin || window.awRequireLogin()) startRun(); };
  document.getElementById('btn-host').onclick = () => { if (!window.awRequireLogin || window.awRequireLogin()) hostGame(); };
  const mapSelect = document.getElementById('host-map');
  if (mapSelect) {
    mapSelect.innerHTML = MAPS.map(m => `<option value="${m.id}">${m.name}</option>`).join('');
    for (const opt of mapSelect.options) opt.selected = opt.value === selectedMapId;
    mapSelect.onchange = () => { const picked = Array.from(mapSelect.selectedOptions); if (picked.length) selectedMapId = picked[0].value; };
  }
  document.getElementById('btn-join').onclick = () => { if (!window.awRequireLogin || window.awRequireLogin()) joinGame(document.getElementById('join-code').value); };
  document.getElementById('join-code').addEventListener('keydown', e => { if (e.key === 'Enter') joinGame(e.target.value); });
  document.getElementById('btn-lobby-back').onclick = () => {
    document.getElementById('lobby').classList.add('hidden');
    if (net.peer) { try { net.peer.destroy(); } catch (e) {} }
    net = { mode: 'solo', peer: null, conns: [], myId: 'me', code: null, hostConn: null };
    netInfo(''); refreshMenu();
    document.getElementById('menu').classList.remove('hidden');
  };
  document.getElementById('btn-start-mp').onclick = () => {
    if (net.mode !== 'host') return;
    const mapSelect = document.getElementById('host-map');
    const chosenMaps = mapSelect ? Array.from(mapSelect.selectedOptions).map(o => o.value).filter(id => MAPS.some(m => m.id === id)) : [];
    const mapPool = chosenMaps.length ? chosenMaps : [selectedMapId];
    selectedMapId = mapPool[Math.floor(Math.random() * mapPool.length)];
    pvpEventClock = 35; pvpEventUntil = 0; pvpEventName = '';
    S = newRun(); S.mapId = selectedMapId;
    S.players = [{ id: 'me', name: 'Hôte', x: W/2, y: H/2, hp: S.s.maxHp, s: JSON.parse(JSON.stringify(S.s)), dead: false, invuln: 10, skin: save.equippedSkin, weaponSkin: save.equippedWeaponSkin, trailSkin: save.equippedTrailSkin }];
    S.px = W/2; S.py = H/2;
    for (const conn of net.conns) {
      if (!conn.open) continue;
      const id = 'p' + (S.players.length + 1) + '_' + Math.floor(Math.random() * 99);
      conn._pid = id;
      const st = JSON.parse(JSON.stringify(S.s));
      const spawnA = Math.random() * Math.PI * 2, spawnR = 95 + Math.random() * 45;
      const player = { id, cid: conn, name: conn._name || 'Joueur', x: W/2 + Math.cos(spawnA)*spawnR, y: H/2 + Math.sin(spawnA)*spawnR, hp: st.maxHp, s: st, dead: false, invuln: 10, skin: conn._skin || 'cyan', weaponSkin: conn._weaponSkin || 'steel', trailSkin: conn._trailSkin || 'classic' };
      S.players.push(player);
      send(conn, { t: 'start', wave: 1, map: S.mapId });
      send(conn, { t: 'welcome', id, x: player.x, y: player.y });
    }
    document.getElementById('lobby').classList.add('hidden');
    state = 'play'; paused = false;
    updateHud();
  };
  document.getElementById('btn-retry').onclick = () => { document.getElementById('gameover').classList.add('hidden'); startRun(); };
  document.getElementById('btn-menu').onclick = backToMenu;
  document.getElementById('btn-reset').onclick = () => {
    localStorage.removeItem(window.awSaveKey || 'arenaWarrior');
    save = JSON.parse(JSON.stringify(DEFAULT_SAVE));
    refreshMenu();
  };
  document.getElementById('btn-shop').onclick = openShop;
  document.getElementById('btn-shop-close').onclick = () => { document.getElementById('shop').classList.add('hidden'); refreshMenu(); };
  document.getElementById('btn-resume').onclick = () => { paused = false; document.getElementById('pause').classList.add('hidden'); };
  document.getElementById('btn-pause-menu').onclick = () => {
    // Quitte proprement la session en ligne avant de revenir au menu principal.
    if (net.peer) { try { net.peer.destroy(); } catch (e) {} }
    net = { mode: 'solo', peer: null, conns: [], myId: 'me', code: null, hostConn: null };
    netInfo('');
    paused = false;
    backToMenu();
  };
  document.getElementById('btn-admin-close').onclick = () => document.getElementById('admin').classList.add('hidden');
  document.getElementById('btn-admin-login').onclick = () => {
    if (document.getElementById('admin-pass').value === save.adminPass) {
      adminAuthed = true; alog('🔓 Connexion admin réussie'); openAdmin();
    } else {
      alog('🚫 Tentative de connexion admin échouée');
      alert('Mot de passe incorrect');
    }
  };
  document.getElementById('admin-pass').addEventListener('keydown', e => { if (e.key === 'Enter') document.getElementById('btn-admin-login').click(); });
  document.querySelectorAll('#admin-panel .card').forEach(c => {
    c.tabIndex = 0; c.setAttribute('role', 'button');
    const runAdminAction = () => { (ADMIN_ACTIONS[c.dataset.admin] || (() => {}))(); openAdmin(); };
    c.onclick = runAdminAction;
    c.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); runAdminAction(); } });
  });

  function startRun() {
    document.getElementById('menu').classList.add('hidden');
    S = newRun();
    if (S.mp && net.mode === 'host') { S.players = [{ id: 'me', name: 'Hôte', x: W/2, y: H/2, hp: S.s.maxHp, s: JSON.parse(JSON.stringify(S.s)), dead: false, invuln: 10, skin: save.equippedSkin, weaponSkin: save.equippedWeaponSkin, trailSkin: save.equippedTrailSkin }]; }
    else if (!S.mp) spawnWave(); state = 'play'; paused = false; updateHud();
  }

  addEventListener('keydown', e => {
    const k = e.key.toLowerCase(); keys[k] = true;
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (k === 'escape' && (state === 'play')) {
      if (!document.getElementById('pause').classList.contains('hidden')) {
        paused = false; document.getElementById('pause').classList.add('hidden');
      } else {
        paused = true;
        document.getElementById('pause-stats').innerHTML = `Vague <b>${S.wave}</b> • Éliminations <b>${S.kills}</b> • Or <b>${S.gold} 💰</b> • Combo max <b>×${S.bestCombo || 0}</b>`;
        document.getElementById('pause').classList.remove('hidden');
      }
    }
    if (k === 'm') muted = !muted;
    if (e.ctrlKey && e.shiftKey && k === 'a') { e.preventDefault(); openAdmin(); }
  });
  addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);
  cv.addEventListener('mousemove', e => { const r = cv.getBoundingClientRect(); mouse.x = (e.clientX - r.left) * W / r.width; mouse.y = (e.clientY - r.top) * H / r.height; });
  cv.addEventListener('mousedown', () => mouse.down = true);
  addEventListener('mouseup', () => mouse.down = false);

  refreshMenu();
  requestAnimationFrame(loop);
})();

