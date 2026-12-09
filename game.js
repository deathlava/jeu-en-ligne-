
/* ---- game1.js ---- */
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


/* ---- game2.js ---- */
      const d = document.createElement('div');
      d.className = 'card';
      d.innerHTML = `<b>${p.name}</b><span>${p.desc}</span>`;
      d.onclick = () => {
        p.apply(S.s);
        S.perks[p.id] = (S.perks[p.id] || 0) + 1;
        document.getElementById('levelup').classList.add('hidden');
        if (state === 'levelup') state = 'play';
      };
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
    const alive = S.mp ? S.players.some(q => !q.dead) : !p.dead;
    if (!alive) { if (S.mp && net.mode === 'host') broadcast({ t: 'over' }); endRun(); }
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

  function updateLocalPlayer(dt) {
    let dx = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.q || keys.arrowleft ? 1 : 0);
    let dy = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.z || keys.arrowup ? 1 : 0);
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
    S.pvx *= 0.86; S.pvy *= 0.86;
    if (S.s.regen) S.hp = Math.min(S.s.maxHp, S.hp + S.s.regen * dt);
    if (S.comboT > 0) { S.comboT -= dt; if (S.comboT <= 0) S.combo = 0; }
    S.bestCombo = Math.max(S.bestCombo || 0, S.combo);
    S.fireT -= dt;
    if ((mouse.down || keys[' ']) && S.fireT <= 0) { shootLocal(); S.fireT = S.s.fireCd; }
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
      document.getElementById('menu').classList.add('hidden');
      state = 'play'; paused = false;
      updateHud();
    }
    else if (!S) return;
    else if (d.t === 'welcome') { S.localPid = d.id; }
    else if (d.t === 's') {
      S.wave = Number.isFinite(d.w) ? d.w : (Number.isFinite(d.wave) ? d.wave : S.wave);
      S.enemies = d.es.map(e => ({ x: e[0], y: e[1], r: e[2], color: e[3], hpr: e[4] }));
      S.bullets = d.b.map(b => ({ x: b[0], y: b[1] }));
      S.ebullets = d.eb.map(b => ({ x: b[0], y: b[1] }));
      S.gems = d.gm.map(g => ({ gi: g[0], x: g[1], y: g[2], v: g[3] }));
      S.hearts = d.ht.map(h => ({ hi: h[0], x: h[1], y: h[2], t: 10 }));
      S.players = d.ps.map(p => ({ id: p[0], x: p[1], y: p[2], hp: p[3], maxHp: p[4], dead: !!p[5], name: p[6] || 'Allié' }));
      const me = S.players.find(p => p.id === (S.localPid || 'me'));
      if (me && me.dead) { state = 'over'; document.getElementById('gameover').classList.remove('hidden'); }
    }
    else if (d.t === 'gem') S.gems.push({ gi: d.gi, x: d.x, y: d.y, v: d.v });
    else if (d.t === 'rg') { S.gems = S.gems.filter(g => g.gi !== d.gi); if (d.pid === 'me') { gainXp(d.xp); } else sfx.gem(); }
    else if (d.t === 'heart') S.hearts.push({ hi: d.hi, x: d.x, y: d.y, t: 12 });
    else if (d.t === 'rh') S.hearts = S.hearts.filter(h => h.hi !== d.hi);
    else if (d.t === 'wave') { S.wave = d.n; addText(W/2, H/2 - 60, 'VAGUE ' + d.n, '#22d3ee', 26); }
    else if (d.t === 'dead') { const p = S.players.find(p => p.id === d.pid); if (p) { p.dead = true; burst(p.x, p.y, '#ef4444', 20, 220); sfx.hurt(); } }
    else if (d.t === 'over') { state = 'over'; persistRun(); document.getElementById('gameover').classList.remove('hidden'); }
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
      if (d.t === 'hello') conn._name = d.name;
      return;
    }
    if (d.t === 'hello') {
      conn._name = d.name;
      const id = 'p' + (S.players.length + 1) + '_' + Math.floor(Math.random() * 99);
      conn._pid = id;
      const st = JSON.parse(JSON.stringify(S.s));
      S.players.push({ id, cid: conn, name: d.name, x: W/2, y: H/2, hp: st.maxHp, s: st, dead: false });
      broadcast({ t: 'start', wave: S.wave });
      send(conn, { t: 'welcome', id });
    }
    else if (d.t === 'i') {
      const p = S.players.find(p => p.cid === conn);
      if (p) { p.x = Math.max(ARENA.x, Math.min(ARENA.x + ARENA.w, d.x)); p.y = Math.max(ARENA.y, Math.min(ARENA.y + ARENA.h, d.y)); }
    }
    else if (d.t === 's') {
      const p = S.players.find(p => p.cid === conn);
      if (p && !p.dead) fireVolley(d.a, p.x, p.y, d.d, d.n);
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
    document.getElementById('wave-txt').textContent = S.wave;
    document.getElementById('en-txt').textContent = S.enemies.length;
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

  function draw(dt) {
    ctx.save();
    if (shake.t > 0) ctx.translate((Math.random()-.5) * shake.amp, (Math.random()-.5) * shake.amp);

    const g = ctx.createRadialGradient(W/2, H/2, 80, W/2, H/2, 620);
    g.addColorStop(0, '#131c31'); g.addColorStop(1, '#070b16');
    ctx.fillStyle = g; ctx.fillRect(-20, -20, W + 40, H + 40);
    for (const st of stars) {
      st.y += st.s * 30 * dt; if (st.y > H) { st.y = 0; st.x = Math.random() * W; }
      ctx.fillStyle = 'rgba(148,163,184,' + (0.25 + st.s * .5) + ')';
      ctx.fillRect(st.x, st.y, st.r, st.r);
    }
    ctx.strokeStyle = 'rgba(56,74,110,.25)'; ctx.lineWidth = 1;
    for (let x = ARENA.x; x <= ARENA.x + ARENA.w; x += 48) { ctx.beginPath(); ctx.moveTo(x, ARENA.y); ctx.lineTo(x, ARENA.y + ARENA.h); ctx.stroke(); }
    for (let y = ARENA.y; y <= ARENA.y + ARENA.h; y += 48) { ctx.beginPath(); ctx.moveTo(ARENA.x, y); ctx.lineTo(ARENA.x + ARENA.w, y); ctx.stroke(); }
    ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 2; ctx.shadowColor = '#3b82f6'; ctx.shadowBlur = 12;
    ctx.strokeRect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
    ctx.shadowBlur = 0;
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
    ctx.shadowColor = '#fbbf24'; ctx.fillStyle = '#fde68a';
    for (const b of S.bullets) { ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, 7); ctx.fill(); }
    ctx.shadowBlur = 0;

    for (const e of S.enemies) {
      ctx.fillStyle = e.color || '#f87171'; ctx.shadowColor = e.color || '#f87171'; ctx.shadowBlur = e.r > 25 ? 22 : 10;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, 7); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#0b0f1a';
      ctx.beginPath(); ctx.arc(e.x - e.r/3, e.y - e.r/4, e.r/6, 0, 7); ctx.arc(e.x + e.r/3, e.y - e.r/4, e.r/6, 0, 7); ctx.fill();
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
        ctx.shadowColor = isMe ? '#22d3ee' : '#fbbf24'; ctx.shadowBlur = 18;
        ctx.fillStyle = isMe ? '#22d3ee' : '#fbbf24';
        ctx.beginPath(); ctx.arc(p.x, p.y, 14, 0, 7); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.font = '11px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#e5e7eb';
        ctx.fillText(isMe ? 'Toi' : (p.name || 'Allié'), p.x, p.y - 22);
        if (p.hp !== undefined) {
          ctx.fillStyle = '#1b2334'; ctx.fillRect(p.x - 14, p.y + 18, 28, 3);
          ctx.fillStyle = '#ef4444'; ctx.fillRect(p.x - 14, p.y + 18, 28 * Math.max(0, p.hp / (p.maxHp || 100)), 3);
        }
      }
    } else {
      ctx.shadowColor = '#22d3ee'; ctx.shadowBlur = 18;
      ctx.fillStyle = S.dashing > 0 ? '#a5f3fc' : '#22d3ee';
      ctx.beginPath(); ctx.arc(S.px, S.py, 14, 0, 7); ctx.fill();
      ctx.shadowBlur = 0;
      const ang = Math.atan2(mouse.y - S.py, mouse.x - S.px);
      ctx.strokeStyle = '#67e8f9'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(S.px, S.py); ctx.lineTo(S.px + Math.cos(ang) * 22, S.py + Math.sin(ang) * 22); ctx.stroke();
      ctx.fillStyle = '#0b0f1a';
      ctx.beginPath(); ctx.arc(S.px - 4, S.py - 4, 3, 0, 7); ctx.arc(S.px + 4, S.py - 4, 3, 0, 7); ctx.fill();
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
  // ---- Boutique ----
  function openShop() {
    const list = document.getElementById('shop-list');
    document.getElementById('shop-gold').textContent = save.gold;
    list.innerHTML = '';
    for (const it of SHOP) {
      const l = save.shop[it.id] || 0;
      const cost = it.cost(l);
      const maxed = l >= MAX_SHOP;
      const d = document.createElement('div');
      d.className = 'card';
      d.style.opacity = (maxed || save.gold < cost) ? .55 : 1;
      d.innerHTML = `<b>${it.name} — niv. ${l}/${MAX_SHOP}</b><span>${it.desc}<br><br>${maxed ? 'Niveau maximum atteint' : '💰 ' + cost + ' or'}</span>`;
      d.onclick = () => {
        if (maxed || save.gold < cost) return;
        save.gold -= cost;
        save.shop[it.id] = l + 1;
        persist(); sfx.buy(); openShop();
      };
      list.appendChild(d);
    }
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
    document.getElementById('profile-stats').innerHTML =
      `Niveau d'arène : <b>${save.metaLvl}</b> • XP : ${save.xp}/${save.xpNext} • Or : <b>${save.gold} 💰</b><br>` +
      `Meilleure vague : <b>${save.bestWave}</b> • Parties : ${save.runs} • Éliminations : ${save.totalKills}` +
      (Object.keys(save.shop).length ? `<br>Boutique : ${SHOP.filter(it => save.shop[it.id]).map(it => it.name + ' niv.' + save.shop[it.id]).join(' • ')}` : '');
  }

  function backToMenu() {
    state = 'menu'; S = null;
    ['gameover', 'levelup', 'pause'].forEach(id => document.getElementById(id).classList.add('hidden'));
    refreshMenu();
    document.getElementById('menu').classList.remove('hidden');
  }

  document.getElementById('btn-play').onclick = () => { startRun(); };
  document.getElementById('btn-host').onclick = hostGame;
  document.getElementById('btn-join').onclick = () => joinGame(document.getElementById('join-code').value);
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
    S = newRun();
    S.players = [{ id: 'me', name: 'Hôte', x: W/2, y: H/2, hp: S.s.maxHp, s: JSON.parse(JSON.stringify(S.s)), dead: false }];
    S.px = W/2; S.py = H/2;
    broadcast({ t: 'start', wave: 1 });
    spawnWave();
    document.getElementById('lobby').classList.add('hidden');
    state = 'play'; paused = false;
    updateHud();
  };
  document.getElementById('btn-retry').onclick = () => { document.getElementById('gameover').classList.add('hidden'); startRun(); };
  document.getElementById('btn-menu').onclick = backToMenu;
  document.getElementById('btn-reset').onclick = () => {
    localStorage.removeItem('arenaWarrior');
    save = JSON.parse(JSON.stringify(DEFAULT_SAVE));
    refreshMenu();
  };
  document.getElementById('btn-shop').onclick = openShop;
  document.getElementById('btn-shop-close').onclick = () => { document.getElementById('shop').classList.add('hidden'); refreshMenu(); };
  document.getElementById('btn-resume').onclick = () => { paused = false; document.getElementById('pause').classList.add('hidden'); };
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
    c.onclick = () => { (ADMIN_ACTIONS[c.dataset.admin] || (() => {}))(); openAdmin(); };
  });

  function startRun() {
    document.getElementById('menu').classList.add('hidden');
    S = newRun();
    if (S.mp && net.mode === 'host') S.players = [{ id: 'me', name: 'Hôte', x: W/2, y: H/2, hp: S.s.maxHp, s: JSON.parse(JSON.stringify(S.s)), dead: false }];
    spawnWave(); state = 'play'; paused = false; updateHud();
  }

  addEventListener('keydown', e => {
    const k = e.key.toLowerCase(); keys[k] = true;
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
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  });
  addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);
  cv.addEventListener('mousemove', e => { const r = cv.getBoundingClientRect(); mouse.x = (e.clientX - r.left) * W / r.width; mouse.y = (e.clientY - r.top) * H / r.height; });
  cv.addEventListener('mousedown', () => mouse.down = true);
  addEventListener('mouseup', () => mouse.down = false);

  refreshMenu();
  requestAnimationFrame(loop);
})();

