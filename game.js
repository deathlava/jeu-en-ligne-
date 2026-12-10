
/* ---- game1.js ---- */
(() => {
  const cv = document.getElementById('game');
  const ctx = cv.getContext('2d');
  const W = 960, H = 600;
  // Netteté : le canvas est rendu à la résolution physique réelle de l'écran (plus de flou).
  const DPR = Math.min(3, Math.max(1, Math.round(((cv.clientWidth || window.innerWidth || W) / W) * 2) / 2));
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.imageSmoothingEnabled = false;
  const ARENA = { x: 0, y: 0, w: 2400, h: 1600 };
  // ---- Grandes cartes : murs, collisions, caméra ----
  function seededRng(seedStr) {
    let h = 2166136261;
    for (const ch of seedStr) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
    return function () { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
  }
  const WALL_CACHE = {};
  function wallsFor(mapId) {
    if (WALL_CACHE[mapId]) return WALL_CACHE[mapId];
    const rng = seededRng('aw-' + mapId);
    const walls = [];
    const T = 26;
    walls.push({ x: -T, y: -T, w: ARENA.w + 2 * T, h: T }, { x: -T, y: ARENA.h, w: ARENA.w + 2 * T, h: T },
               { x: -T, y: 0, w: T, h: ARENA.h }, { x: ARENA.w, y: 0, w: T, h: ARENA.h });
    const cx = ARENA.w / 2, cy = ARENA.h / 2;
    const clear = (x, y, w, h) => !(x < cx + 220 && x + w > cx - 220 && y < cy + 220 && y + h > cy - 220);
    for (let i = 0; i < 26; i++) {
      const w = 140 + Math.floor(rng() * 340), h = 40 + Math.floor(rng() * 200);
      const x = 90 + rng() * (ARENA.w - 260 - w), y = 90 + rng() * (ARENA.h - 260 - h);
      if (!clear(x, y, w, h)) continue;
      if (rng() < 0.5) {
        const gap = 92, gy = y + Math.floor(rng() * Math.max(1, h - gap));
        if (rng() < 0.5) { walls.push({ x, y, w, h: gy - y }, { x, y: gy + gap, w, h: y + h - gy - gap }); }
        else { const gx = x + Math.floor(rng() * Math.max(1, w - gap)); walls.push({ x, y, w: gx - x, h }, { x: gx + gap, y, w: x + w - gx - gap, h }); }
      } else walls.push({ x, y, w, h });
    }
    for (let i = 0; i < 22; i++) {
      const s = 44 + Math.floor(rng() * 40);
      const x = 120 + rng() * (ARENA.w - 300), y = 120 + rng() * (ARENA.h - 300);
      if (clear(x, y, s, s)) walls.push({ x, y, w: s, h: s, col: true });
    }
    WALL_CACHE[mapId] = walls;
    return walls;
  }
  // ---- Étages : chaque carte a plusieurs niveaux reliés par des escaliers ----
  const FLOORS_PER_MAP = { garden: 2, dungeon: 3, desert: 2, backrooms: 3, ice: 2, neon: 2 };
  function floorCount(mapId) { return FLOORS_PER_MAP[(mapId || '').split('#')[0]] || 2; }
  function floorSuffix() { return S && S.floor ? '#f' + S.floor : ''; }
  const STAIR_CACHE = {};
  function stairsFor(mapKey) {
    if (STAIR_CACHE[mapKey]) return STAIR_CACHE[mapKey];
    const [mapId, fPart] = mapKey.split('#');
    const floor = fPart ? parseInt(fPart.slice(1), 10) || 0 : 0;
    const rng = seededRng('stair-' + mapKey);
    const list = [];
    const spots = [];
    for (let i = 0; i < 60 && spots.length < 4; i++) {
      const x = 160 + rng() * (ARENA.w - 320), y = 140 + rng() * (ARENA.h - 280);
      if (Math.hypot(x - ARENA.w / 2, y - ARENA.h / 2) < 260) continue;
      let blocked = false;
      for (const w of wallsFor(mapKey)) { if (x + 30 > w.x && x - 30 < w.x + w.w && y + 30 > w.y && y - 30 < w.y + w.h) { blocked = true; break; } }
      if (blocked) continue;
      if (spots.some(p => Math.hypot(p.x - x, p.y - y) < 400)) continue;
      spots.push({ x, y });
    }
    while (spots.length < 4) spots.push({ x: 200 + spots.length * 260, y: 200 + spots.length * 240 });
    const maxF = floorCount(mapId) - 1;
    if (floor > 0) list.push({ x: Math.round(spots[0].x), y: Math.round(spots[0].y), dir: -1 });
    if (floor < maxF) list.push({ x: Math.round(spots[1].x), y: Math.round(spots[1].y), dir: 1 });
    STAIR_CACHE[mapKey] = list;
    return list;
  }
  function wallAt(x, y, r = 14) {
    for (const w of wallsFor((S ? S.mapId : selectedMapId) + floorSuffix())) {
      if (x + r > w.x && x - r < w.x + w.w && y + r > w.y && y - r < w.y + w.h) return w;
    }
    return null;
  }
  function bulletHitsWall(x, y) { return wallAt(x, y, 4); }
  function moveWithWalls(x, y, dx, dy, r) {
    let nx = Math.max(ARENA.x + r, Math.min(ARENA.x + ARENA.w - r, x + dx));
    if (wallAt(nx, y, r)) nx = x;
    let ny = Math.max(ARENA.y + r, Math.min(ARENA.y + ARENA.h - r, y + dy));
    if (wallAt(nx, ny, r)) ny = y;
    return [nx, ny];
  }
  function spawnPoint(minDist = 0) {
    for (let i = 0; i < 200; i++) {
      const x = 140 + Math.random() * (ARENA.w - 280), y = 140 + Math.random() * (ARENA.h - 280);
      if (wallAt(x, y, 26)) continue;
      if (minDist && S && S.players && S.players.some(p => !p.dead && Math.hypot(p.x - x, p.y - y) < minDist)) continue;
      return { x, y };
    }
    return { x: ARENA.w / 2, y: ARENA.h / 2 };
  }
  const cam = { x: 0, y: 0 };
  function updateCam() {
    if (!S) { cam.x = (ARENA.w - W) / 2; cam.y = (ARENA.h - H) / 2; return; }
    cam.x = Math.max(0, Math.min(ARENA.w - W, S.px - W / 2));
    cam.y = Math.max(0, Math.min(ARENA.h - H, S.py - H / 2));
  }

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
    { id: 'knife',   name: 'Couteau',           desc: 'Arme de départ • furtif et rapide',           cost: 0,   damage: 28, speed: 0,   life: .18, fireCd: .42, kind: 'melee' },
    { id: 'katana',  name: 'Katana',            desc: 'Portée et dégâts accrus • cadence moyenne',   cost: 260, damage: 46, speed: 0,   life: .26, fireCd: .55, kind: 'melee' },
    { id: 'axe',     name: 'Hache',             desc: 'Très lourd • coup lent mais dévastateur',     cost: 320, damage: 78, speed: 0,   life: .22, fireCd: .95, kind: 'melee' },
    { id: 'hammer',  name: 'Marteau',           desc: 'Le plus lent du jeu • dégâts énormes',        cost: 20,  cur: 'gem', damage: 105, speed: 0, life: .24, fireCd: 1.3, kind: 'melee' },
    { id: 'scythe',  name: 'Faux',              desc: 'Fauche large • idéale en mélée',              cost: 35,  cur: 'gem', damage: 60, speed: 0, life: .28, fireCd: .8, kind: 'melee' },
    { id: 'pistol',  name: 'Pistolet',          desc: 'Arme équilibrée • cadence régulière',         cost: 120, damage: 14, speed: 650, life: 1.25, fireCd: .30, kind: 'bullet', mag: 12, reload: 1.2 },
    { id: 'revolver',name: 'Revolver',          desc: 'Précision parfaite • rechargement lent',                cost: 200, damage: 34, speed: 760, life: 1.3,  fireCd: .70, kind: 'bullet', spread: 0, mag: 6, reload: 2.2 },
    { id: 'dual',    name: 'Double pistolet',   desc: 'Deux balles en éventail • cadence vive',      cost: 15,  cur: 'gem', damage: 11, speed: 640, life: 1.1,  fireCd: .26, kind: 'bullet', pellets: 2, spread: .09, mag: 20, reload: 1.6 },
    { id: 'smg',     name: 'Pistolet-mitrailleur', desc: 'Rafales rapides • dégâts faibles par balle', cost: 300, damage: 7, speed: 700, life: .9,  fireCd: .09, kind: 'bullet', spread: .22, mag: 30, reload: 1.8 },
    { id: 'rifle',   name: "Fusil d'assaut",   desc: 'Rafale de 2 balles • cadence élevée',        cost: 450, damage: 17, speed: 820, life: 1.2, fireCd: .16, kind: 'bullet', spread: .05, pellets: 2, mag: 24, reload: 2.0 },
    { id: 'shotgun', name: 'Fusil à pompe',     desc: '5 plombs dévastateurs • courte portée',       cost: 380, damage: 12, speed: 560, life: .42, fireCd: .85, kind: 'bullet', pellets: 5, spread: .30, mag: 6, reload: 2.4 },
    { id: 'sniper',  name: 'Sniper',            desc: 'Tir très puissant • cadence lente',           cost: 350, damage: 55, speed: 920, life: 1.55, fireCd: .95, kind: 'bullet', mag: 5, reload: 2.6 },
    { id: 'xbow',    name: 'Arbalète',          desc: 'Carreau perforant • traverse 3 cibles',                cost: 25,  cur: 'gem', damage: 48, speed: 700, life: 1.6, fireCd: .9, kind: 'bullet', spread: .02, pierce: 3, mag: 4, reload: 1.5 },
    { id: 'ice',     name: 'Lanceur de glace',  desc: 'Ralentit la cible • dégâts moyens',           cost: 30,  cur: 'gem', damage: 24, speed: 520, life: 1.2, fireCd: .5, kind: 'bullet', mag: 10, reload: 1.7 },
    { id: 'tesla',   name: 'Arme électrique',   desc: 'Arc instable • cadence élevée',               cost: 40,  cur: 'gem', damage: 15, speed: 780, life: .8,  fireCd: .2, kind: 'bullet', spread: .35, mag: 16, reload: 1.4 },
    { id: 'plasma',  name: 'Arme à plasma',     desc: "LÉGENDAIRE • boules d'énergie lentes",       cost: 60,  cur: 'gem', damage: 70, speed: 430, life: 1.7, fireCd: .75, kind: 'bullet', mag: 8, reload: 2.2, legendary: true },
  ];
  const SKINS = [
    { id: 'cyan', name: 'Classique cyan', cost: 0, body: '#22d3ee', accent: '#155e75' },
    { id: 'crimson', name: 'Crimson', cost: 90, body: '#fb7185', accent: '#881337' },
    { id: 'emerald', name: 'Émeraude', cost: 160, body: '#4ade80', accent: '#14532d' },
    { id: 'violet', name: 'Nébuleuse', cost: 240, body: '#c084fc', accent: '#581c87' },
    { id: 'rose', name: 'Chevalier rose', cost: 200, body: '#f9a8d4', accent: '#9d174d' },
    { id: 'sunset', name: 'Crépuscule', cost: 220, body: '#fb923c', accent: '#7c2d12' },
    { id: 'ocean', name: 'Abysse', cost: 250, body: '#38bdf8', accent: '#0c4a6e' },
    { id: 'forest', name: 'Rôdeur des bois', cost: 210, body: '#84cc16', accent: '#365314' },
    { id: 'sand', name: 'Nomade du désert', cost: 230, body: '#eab308', accent: '#713f12' },
    { id: 'shadow', name: 'Ombre', cost: 320, body: '#64748b', accent: '#0f172a' },
    { id: 'blood', name: 'Berseker', cost: 300, body: '#ef4444', accent: '#450a0a' },
    { id: 'mint', name: 'Menthe glacée', cost: 260, body: '#5eead4', accent: '#134e4a' },
    { id: 'royal', name: 'Roi déchu', cost: 350, body: '#a5b4fc', accent: '#312e81' },
    { id: 'lava', name: 'Forgé dans la lave', cost: 380, body: '#f97316', accent: '#7f1d1d' },
    { id: 'phoenix', name: 'Phénix', cost: 420, body: '#fca5a5', accent: '#b91c1c' },
    { id: 'void', name: 'Néant', cost: 450, body: '#818cf8', accent: '#1e1b4b' },
  ];
  const WEAPON_SKINS = [
    { id: 'steel', name: 'Acier poli', cost: 0, color: '#e2e8f0', accent: '#64748b', bullet: '#fde68a' },
    { id: 'ember', name: 'Braise', cost: 110, color: '#fb7185', accent: '#9f1239', bullet: '#fb7185' },
    { id: 'frost', name: 'Givre', cost: 180, color: '#67e8f9', accent: '#155e75', bullet: '#a5f3fc' },
    { id: 'gold', name: 'Or royal', cost: 260, color: '#fbbf24', accent: '#92400e', bullet: '#fef08a' },
    { id: 'obsidian', name: 'Obsidienne', cost: 300, color: '#334155', accent: '#0f172a', bullet: '#a78bfa' },
    { id: 'toxic', name: 'Venin', cost: 280, color: '#a3e635', accent: '#3f6212', bullet: '#bef264' },
    { id: 'blood', name: 'Sang ancien', cost: 340, color: '#dc2626', accent: '#450a0a', bullet: '#fca5a5' },
    { id: 'pearl', name: 'Nacre', cost: 400, color: '#f5d0fe', accent: '#a21caf', bullet: '#fae8ff' },
  ];
  const TRAIL_SKINS = [
    { id: 'classic', name: 'Trace classique', cost: 0, color: '#fde68a' },
    { id: 'plasma', name: 'Plasma', cost: 140, color: '#c084fc' },
    { id: 'toxic', name: 'Toxique', cost: 210, color: '#4ade80' },
    { id: 'soul', name: 'Feu follet', cost: 260, color: '#7dd3fc' },
    { id: 'ember', name: 'Comète', cost: 300, color: '#fb923c' },
    { id: 'rose', name: 'Pétales', cost: 340, color: '#f9a8d4' },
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
  const MAP_DESC = {
    garden: 'Grande arène ouverte, colonnes et brise-vues naturels.',
    dungeon: 'Ruines denses : beaucoup de couvertures et salles fermées.',
    desert: 'Espaces dégagés et blocs isolés — snipers bienvenus.',
    backrooms: 'Longs couloirs, bureaux et passages secrets.',
    ice: 'Zones ouvertes glacées et installations dispersées.',
    neon: 'Rues futuristes, bâtiments et zones lumineuses.',
  };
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
    gems: 0, purchaseLog: [], daily: null, weekly: null, history: [], unlockedLegendary: [], equippedGunfx: 'classic',
    dailyReward: { last: null, streak: 0 },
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
      gems: Number.isFinite(stored.gems) ? stored.gems : 0,
      dailyReward: (stored.dailyReward && typeof stored.dailyReward === 'object') ? { last: stored.dailyReward.last || null, streak: stored.dailyReward.streak || 0 } : { last: null, streak: 0 },
      purchaseLog: Array.isArray(stored.purchaseLog) ? stored.purchaseLog.slice(0, 30) : [],
      daily: stored.daily || null, weekly: stored.weekly || null,
      history: Array.isArray(stored.history) ? stored.history.slice(0, 10) : [],
      unlockedLegendary: Array.isArray(stored.unlockedLegendary) ? stored.unlockedLegendary : [],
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
      refreshLobby();
      document.getElementById('menu').classList.add('hidden');
      document.getElementById('lobby').classList.remove('hidden');
      netInfo('🌍 Hôte — Salon <b>' + net.code + '</b>');
    });
    net.peer.on('connection', conn => {
      conn.on('open', () => {
        net.conns.push(conn);
        conn._name = 'Joueur ' + (net.conns.length + 1);
        conn.on('data', d => onHostData(conn, d));
        conn.on('close', () => { net.conns = net.conns.filter(c => c !== conn); if (S && S.mp) { const p = S.players.find(p => p.cid === conn); if (p) p.dead = true; } refreshLobby(); });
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
  // ---- Événements aléatoires PvP (synchronisés via les snapshots) ----
  const PVP_EVENTS = [
    { id: 'speed', name: 'SURVITESSE', col: '#67e8f9' },
    { id: 'fog', name: 'BROUILLARD', col: '#94a3b8' },
    { id: 'dark', name: 'PANNE GÉNÉRALE', col: '#475569' },
    { id: 'moon', name: 'GRAVITÉ LUNAIRE', col: '#c4b5fd' },
    { id: 'dmg', name: 'DOUBLE DÉGÂTS', col: '#f87171' },
    { id: 'zone', name: 'ZONE DANGEREUSE', col: '#fb923c' },
    { id: 'crate', name: 'CAISSES SURPRISE', col: '#fbbf24' },
  ];
  let pvpEventClock = 35, pvpEventUntil = 0, pvpEventName = '';
  let pvpEventId = '', pvpEventLast = '';
  function evActive(id) { return pvpEventUntil > 0 && pvpEventId === id; }
  function evSpeedMult() { return evActive('speed') ? 1.3 : evActive('moon') ? 1.18 : 1; }
  function startRandomEvent() {
    const pool = PVP_EVENTS.filter(e => e.id !== pvpEventLast);
    const ev = pool[Math.floor(Math.random() * pool.length)];
    pvpEventId = ev.id; pvpEventLast = ev.id; pvpEventName = ev.name;
    pvpEventUntil = 14; pvpEventClock = 40 + Math.random() * 25;
    addText(cam.x + W / 2, cam.y + 70, 'ÉVÉNEMENT : ' + ev.name + ' !', ev.col, 20);
    sfx.level();
    if (ev.id === 'crate' && S) {
      S.crates = [];
      for (let i = 0; i < 5; i++) {
        const p = spawnPoint(120);
        S.crates.push({ id: 'cr' + i, x: p.x, y: p.y });
      }
    }
    if (ev.id === 'zone' && S) {
      S.zone = { x: ARENA.x + ARENA.w * (0.25 + Math.random() * 0.5), y: ARENA.y + ARENA.h * (0.25 + Math.random() * 0.5), r: 170 };
    }
  }
  function endActiveEvent() {
    pvpEventId = ''; pvpEventName = ''; pvpEventUntil = 0;
    if (S) { S.crates = []; S.zone = null; }
  }
  let state = 'menu';
  let paused = false;
  let shake = { t: 0, amp: 0 };
  let stars = Array.from({ length: 90 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.6 + .4, s: Math.random() * .5 + .15 }));

  function baseStats() {
    const b = getBase();
    return { maxHp: b.maxHp + (save.metaLvl-1)*5, dmg: b.dmg, fireCd: b.fireCd, speed: b.speed, shots: b.shots, pierce: b.pierce, regen: b.regen, magnet: b.magnet, dashCd: 1.4 };
  }

  function newRun() {
    const st = baseStats();
    return {
      t: 0, wave: 1, kills: 0, xp: 0, xpNext: 8 + save.metaLvl * 2, gold: 0,
      px: W/2, py: H/2, pvx: 0, pvy: 0, fireT: 0, dashT: 0, dashing: 0,
      enemies: [], bullets: [], ebullets: [], gems: [], parts: [], texts: [], hearts: [],
      combo: 0, comboT: 0, bestCombo: 0, gemId: 0, heartId: 0,
      perks: {},
      hp: st.maxHp,
      floor: 0, tpCd: 0, bloom: 0, scoped: false,
      ammo: 0, reloadT: 0,
      crates: [], zone: null, evName: '', evUntil: 0,
      adm: { inv: false, oneshot: false },
      s: st,
      mp: net.mode !== 'solo', mapId: selectedMapId,
      players: []
    };
  }

  function addText(x, y, txt, color = '#fbbf24', size = 14) {
    if (!S) return;
    // Les annonces centrées (x = W/2) suivent la caméra.
    const wx = x === W / 2 ? cam.x + W / 2 : x;
    const wy = (y === H / 2 || y === H / 2 - 40 || y === H / 2 - 60 || y === 78) ? cam.y + y : y;
    S.texts.push({ x: wx, y: wy, txt, color, size, life: 0.8, vy: -50 });
  }
  function burst(x, y, color, n = 8, sp = 160) {
    if (!S) return;
    if (S.parts.length > 350) S.parts.splice(0, S.parts.length - 350); // plafond de particules
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      S.parts.push({ x, y, vx: Math.cos(a) * sp * Math.random(), vy: Math.sin(a) * sp * Math.random(), life: .35 + Math.random() * .2, c: color });
    }
  }
  function doShake(amp, t = 0.2) { shake.amp = Math.max(shake.amp, amp); shake.t = Math.max(shake.t, t); }

  function spawnWave() {
    const w = S.wave;
    const fm = 1 + 0.45 * (S.floor || 0);
    const n = 4 + w * 2 + Math.floor(w * w * 0.3);
    for (let i = 0; i < Math.min(n, 60); i++) {
      const { x, y } = edgeSpawn(26, 180);
      const roll = Math.random();
      if (w >= 3 && roll < 0.2) S.enemies.push({ type: 'runner', x, y, r: 10, hp: 14 * (1 + w * 0.3) * fm, maxHp: 14 * (1 + w * 0.3) * fm, speed: 130 + w * 8, color: '#fb923c' });
      else if (w >= 5 && roll > 0.82) S.enemies.push({ type: 'shooter', x, y, r: 13, hp: 26 * (1 + w * 0.3) * fm, maxHp: 26 * (1 + w * 0.3) * fm, speed: 60 + w * 3, color: '#a78bfa', fireT: 1 + Math.random() * 2 });
      else S.enemies.push({ type: 'chaser', x, y, r: 14 + Math.random() * 8, hp: 20 * (1 + w * 0.35) * fm, maxHp: 20 * (1 + w * 0.35) * fm, speed: 60 + w * 6 + Math.random() * 40, color: '#f87171' });
    }
    if (w % 5 === 0) {
      const { x: bx, y: by } = edgeSpawn(46, 250);
      S.enemies.push({ type: 'boss', x: bx, y: by, r: 34, hp: 60 * (1 + w * 0.4) * fm, maxHp: 60 * (1 + w * 0.4) * fm, speed: 55 + w * 3, color: '#ef4444', boss: true });
      sfx.boss(); doShake(8, 0.4);
      addText(W/2, H/2 - 40, '⚠️ BOSS !', '#ef4444', 30);
    }
  }

  // Point d'apparition sur le pourtour de la carte, À L'INTÉRIEUR des murs d'enceinte.
  function edgeSpawn(r, minDist) {
    const m = 70;
    for (let i = 0; i < 300; i++) {
      const side = Math.floor(Math.random() * 4);
      let x, y;
      if (side === 0) { x = m + Math.random() * (ARENA.w - 2 * m); y = m; }
      else if (side === 1) { x = m + Math.random() * (ARENA.w - 2 * m); y = ARENA.h - m; }
      else if (side === 2) { x = m; y = m + Math.random() * (ARENA.h - 2 * m); }
      else { x = ARENA.w - m; y = m + Math.random() * (ARENA.h - 2 * m); }
      if (wallAt(x, y, r + 8)) continue;
      if (minDist && Math.hypot(x - S.px, y - S.py) < minDist) continue;
      return { x, y };
    }
    return spawnPoint(minDist);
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
      else ang = Math.atan2(mouse.y + cam.y - S.py, mouse.x + cam.x - S.px);
    } else if (S.enemies.length) {
      let target = S.enemies[0], best = Infinity;
      for (const enemy of S.enemies) { const d = Math.hypot(enemy.x - S.px, enemy.y - S.py); if (d < best) { best = d; target = enemy; } }
      ang = Math.atan2(target.y - S.py, target.x - S.px);
    } else ang = Math.atan2(mouse.y + cam.y - S.py, mouse.x + cam.x - S.px);
    fireVolley(ang, undefined, undefined, undefined, undefined, S.mp ? (S.localPid || 'me') : 'me');
    if (S.mp && net.mode === 'guest') send(net.hostConn, { t: 's', a: ang, w: save.equippedWeapon });
  }

  function fireVolley(ang, px, py, dmg, shots, ownerId, weaponId) {
    const x = px !== undefined ? px : S.px, y = py !== undefined ? py : S.py;
    const weapon = getWeapon(weaponId || save.equippedWeapon);
    const n = weapon.kind === 'melee' ? 1 : (shots !== undefined ? shots : Math.max(weapon.pellets || 1, S.s.shots));
    let d = (dmg !== undefined && ownerId !== 'me' ? weapon.damage : weapon.damage) * (evActive('dmg') ? 2 : 1);
    // Mécanique unique par arme
    let spread = weapon.spread !== undefined ? weapon.spread : 0.14;
    if (weapon.id === 'smg') spread += Math.min(.14, S.bloom || 0); // bloom : dispersion qui augmente en tirant
    if (weapon.id === 'sniper' && (S.scoped || ownerId !== 'me' && ownerId !== undefined)) { spread = 0; d *= 1.5; } // viseur : tir parfait ×1.5
    const pierce = weapon.pierce !== undefined ? weapon.pierce : (weapon.kind === 'melee' && (weapon.id === 'hammer' || weapon.id === 'axe' || weapon.id === 'scythe') ? 99 : undefined);
    S.lastShotAng = ang;
    for (let i = 0; i < n; i++) {
      const a = ang + (i - (n - 1) / 2) * spread + (spread > 0.15 ? (Math.random() - 0.5) * spread : 0);
      const speed = weapon.speed;
      S.bullets.push({ x: x + Math.cos(a) * (weapon.kind === 'melee' ? 10 : 16), y: y + Math.sin(a) * (weapon.kind === 'melee' ? 10 : 16), vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: weapon.life, hit: [], dmg: d, owner: ownerId || (S.mp ? (S.localPid || 'me') : 'me'), kind: weapon.kind, weapon: weapon.id, pierce, floor: S.floor || 0 });
    }
    if (weapon.id === 'shotgun') { S.pvx = (S.pvx || 0) - Math.cos(ang) * 260; S.pvy = (S.pvy || 0) - Math.sin(ang) * 260; } // recul de la pompe
    if (weapon.id === 'smg') S.bloom = Math.min(.14, (S.bloom || 0) + .022);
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
    if (e.boss) { save.gems = (save.gems || 0) + 1; addText(e.x, e.y - 30, '+1 💎', '#67e8f9', 16); persist(); }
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
    // Défis, gemmes de victoire et historique.
    if (S.mp) {
      const winner = S.players.find(p => !p.dead);
      const iWon = winner && (winner.id === (S.localPid || 'me') || winner.name === 'Hôte');
      if (iWon) { save.gems = (save.gems || 0) + 3; weeklyProgress('wins', 1); }
      weeklyProgress('wave', S.wave);
      save.history.unshift({ d: new Date().toLocaleDateString('fr-FR'), mp: true, wave: S.wave, win: !!iWon, kills: S.kills, gold: S.gold });
      save.history = save.history.slice(0, 10);
      persist();
      document.getElementById('go-title').textContent = '🏆 Victoire : ' + (winner ? winner.name : 'aucun joueur');
      document.getElementById('go-stats').textContent = 'Match PvP terminé • Survivant : ' + (winner ? winner.name : 'aucun');
      document.getElementById('gameover').classList.remove('hidden');
      refreshMenu();
      return;
    }
    dailyProgress('kills', S.kills); dailyProgress('runs', 1); dailyProgress('gold', S.gold); weeklyProgress('wave', S.wave);
    save.history.unshift({ d: new Date().toLocaleDateString('fr-FR'), mp: false, wave: S.wave, win: false, kills: S.kills, gold: S.gold });
    save.history = save.history.slice(0, 10);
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
      const er = Math.max(6, e.r * 0.6);
      // Hors écran : déplacement simple sans sondes de murs (économie CPU majeure).
      if (e.x < cam.x - 900 || e.x > cam.x + W + 900 || e.y < cam.y - 700 || e.y > cam.y + H + 700) {
        e.x += Math.cos(a) * e.speed * 0.6 * dt; e.y += Math.sin(a) * e.speed * 0.6 * dt;
        if (e.fireT !== undefined) e.fireT = Math.max(e.fireT, 0.6);
        continue;
      }
      // Si un ennemi se retrouve coincé dans un mur, on le replace.
      if (wallAt(e.x, e.y, er)) { const sp = edgeSpawn(e.r, 0); e.x = sp.x; e.y = sp.y; }
      // Déplacement axe par axe + contournement des murs (ils ne restent plus bloqués).
      const stepEnemy = (mx, my) => {
        let moved = false;
        if (!wallAt(e.x + mx, e.y, er)) { e.x += mx; moved = true; }
        if (!wallAt(e.x, e.y + my, er)) { e.y += my; moved = true; }
        if (!moved && (mx || my)) {
          const s2 = e.slide || (e.slide = Math.random() < 0.5 ? 1 : -1);
          const px = -my * s2, py = mx * s2;
          if (!wallAt(e.x + px, e.y + py, er)) { e.x += px; e.y += py; }
          else if (!wallAt(e.x - px, e.y - py, er)) { e.x -= px; e.y -= py; e.slide = -s2; }
        }
      };
      const spd = (e.slowT > 0 ? 0.5 : 1); // givré : moitié moins rapide
      if (e.slowT > 0) e.slowT -= dt;
      if (e.type === 'shooter') {
        // Strafe latéral : le tireur reste imprévisible à bonne distance.
        const strafe = Math.sin(S.t * 2.2 + e.r * 3) * e.speed * spd * 0.55;
        if (d > 260) stepEnemy(Math.cos(a) * e.speed * spd * dt, Math.sin(a) * e.speed * spd * dt);
        else if (d < 180) stepEnemy(-Math.cos(a) * e.speed * spd * 0.7 * dt, -Math.sin(a) * e.speed * spd * 0.7 * dt);
        stepEnemy(-Math.sin(a) * strafe * dt, Math.cos(a) * strafe * dt);
        e.fireT -= dt;
        if (e.fireT <= 0 && d < 420) {
          S.ebullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, life: 3 });
          e.fireT = 1.6 + Math.random();
        }
      } else {
        const wob = e.type === 'runner' ? Math.sin(S.t * 8 + e.r) * 0.35 : 0;
        stepEnemy(Math.cos(a + wob) * e.speed * spd * dt, Math.sin(a + wob) * e.speed * spd * dt);
      }
      // Séparation : les monstres ne s'empilent pas (on ne teste que 5 voisins, pour la performance).
      const ei = S.enemies.indexOf(e);
      for (let k = 1; k <= 5; k++) {
        const o = S.enemies[(ei + k) % S.enemies.length];
        if (!o || o === e) continue;
        const dd = Math.hypot(o.x - e.x, o.y - e.y);
        if (dd > 0 && dd < e.r + o.r) { e.x -= (o.x - e.x) / dd * 40 * dt; e.y -= (o.y - e.y) / dd * 40 * dt; }
      }
      e.x = Math.max(ARENA.x + er, Math.min(ARENA.x + ARENA.w - er, e.x));
      e.y = Math.max(ARENA.y + er, Math.min(ARENA.y + ARENA.h - er, e.y));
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
      if (b.life <= 0 || bulletHitsWall(b.x, b.y)) { S.ebullets.splice(i, 1); continue; }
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
      if (b.life <= 0 || b.x < ARENA.x || b.x > ARENA.x + ARENA.w || b.y < ARENA.y || b.y > ARENA.y + ARENA.h || bulletHitsWall(b.x, b.y)) { S.bullets.splice(i, 1); continue; }
      for (let j = S.enemies.length - 1; j >= 0; j--) {
        const e = S.enemies[j];
        if (b.hit.includes(e) || Math.hypot(e.x - b.x, e.y - b.y) > e.r + 4) continue;
        const dmg = S.adm.oneshot ? b.dmg * 1000 : b.dmg;
        e.hp -= dmg; b.hit.push(e);
        // Mécaniques d'impact propres à chaque arme
        if (b.weapon === 'ice') e.slowT = 1.4;                                   // givre : ralentit
        if (b.weapon === 'tesla') {                                              // électrique : arc vers l'ennemi le plus proche
          let best = null, bd = 210;
          for (const o of S.enemies) { if (o === e || b.hit.includes(o)) continue; const dd = Math.hypot(o.x - e.x, o.y - e.y); if (dd < bd) { bd = dd; best = o; } }
          if (best) { best.hp -= dmg * 0.5; burst(best.x, best.y, '#67e8f9', 6, 160); addText(best.x, best.y - 12, '⚡', '#67e8f9', 14); if (best.hp <= 0) killEnemy(best, S.enemies.indexOf(best)); }
        }
        if (b.weapon === 'plasma') {                                             // plasma : explosion de zone
          burst(e.x, e.y, '#c084fc', 16, 240); doShake(4, 0.15);
          for (const o of S.enemies) { if (o === e) continue; if (Math.hypot(o.x - e.x, o.y - e.y) < 80) { o.hp -= dmg * 0.35; if (o.hp <= 0) killEnemy(o, S.enemies.indexOf(o)); } }
        }
        if (!S.mp || net.mode === 'host') { addText(e.x + (Math.random()-.5)*14, e.y - e.r, Math.round(dmg), '#fde68a', 12); sfx.hit(); }
        burst(b.x, b.y, e.color, 4, 120);
        if (e.hp <= 0) killEnemy(e, j);
        const maxPierce = b.pierce !== undefined ? b.pierce : S.s.pierce;
        if (b.hit.length >= maxPierce) { S.bullets.splice(i, 1); break; }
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
      // Événements PvP aléatoires, synchronisés via les snapshots.
      pvpEventClock -= dt;
      if (pvpEventClock <= 0 && pvpEventUntil <= 0) startRandomEvent();
      if (pvpEventUntil > 0) { pvpEventUntil = Math.max(0, pvpEventUntil - dt); if (pvpEventUntil <= 0) endActiveEvent(); }
      netT -= dt;
      if (netT <= 0) {
        netT = 1 / 12;
        broadcast({
          t: 's', w: S.wave, es: S.enemies.map(e => [Math.round(e.x), Math.round(e.y), e.r, e.color, Math.round(e.hp / e.maxHp * 100) / 100]),
          b: S.bullets.map(b => [Math.round(b.x), Math.round(b.y)]), eb: S.ebullets.map(b => [Math.round(b.x), Math.round(b.y)]),
          gm: S.gems.map(g => [g.gi, Math.round(g.x), Math.round(g.y), g.v]), ht: S.hearts.map(h => [h.hi, Math.round(h.x), Math.round(h.y)]),
          ps: S.players.map(p => [p.id, Math.round(p.x), Math.round(p.y), Math.max(0, Number.isFinite(p.hp) ? Math.round(p.hp) : 0), p.s.maxHp, p.dead ? 1 : 0, p.name || 'Joueur'])
        });
      }
    }
  }


  // ---- Mode multijoueur : PvP pur, sans monstres ni vagues PvE ----
  function updatePvP(dt) {
    if (net.mode === 'host') {
      for (const p of S.players) if (!p.dead) p.invuln = Math.max(0, (p.invuln || 0) - dt);
      // Zone dangereuse : dégâts progressifs aux joueurs dedans.
      if (evActive('zone') && S.zone) {
        for (const p of S.players) {
          if (p.dead || (p.invuln || 0) > 0) continue;
          if (Math.hypot(p.x - S.zone.x, p.y - S.zone.y) < S.zone.r) {
            p.hp -= 14 * dt;
            if (p.hp <= 0) playerDies(p);
          }
        }
      }
      for (let i = S.bullets.length - 1; i >= 0; i--) {
        const b = S.bullets[i];
        b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
        if (b.life <= 0 || b.x < ARENA.x || b.x > ARENA.x + ARENA.w || b.y < ARENA.y || b.y > ARENA.y + ARENA.h || bulletHitsWall(b.x, b.y)) { S.bullets.splice(i, 1); continue; }
        let consumed = false;
        for (const target of S.players) {
          if (target.dead || target.id === b.owner || (target.invuln || 0) > 0 || ((target.floor || 0) !== (b.floor || 0))) continue;
          if (Math.hypot(target.x - b.x, target.y - b.y) > (b.kind === 'melee' ? 34 : 14)) continue;
          target.hp -= b.dmg || 10;
          burst(b.x, b.y, '#fb7185', 5, 120);
          addText(target.x, target.y - 20, '-' + Math.round(b.dmg || 10), '#fecdd3', 12);
          consumed = true;
          if (target.hp <= 0) playerDies(target);
          break;
        }
        // Caisses surprise : détruisibles, rapportent or + gemmes.
        if (!consumed) for (let ci = (S.crates || []).length - 1; ci >= 0; ci--) {
          const c = S.crates[ci];
          if (Math.hypot(c.x - b.x, c.y - b.y) < 22) {
            S.crates.splice(ci, 1);
            const shooter = S.players.find(p => p.id === b.owner);
            const g = 40 + Math.floor(Math.random() * 30);
            if (shooter && shooter.id === 'me') { S.gold += g; save.gems = (save.gems || 0) + 1; persist(); addText(c.x, c.y - 20, '+' + g + ' 💰 +1 💎', '#fbbf24', 15); }
            else if (shooter) { shooter.bonusGold = (shooter.bonusGold || 0) + g; broadcast({ t: 'gold', g }); }
            else addText(c.x, c.y - 20, 'Caisse détruite !', '#fbbf24', 13);
            burst(c.x, c.y, '#fbbf24', 18, 240);
            sfx.buy();
            consumed = true;
            break;
          }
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
        netT = 1 / 12;
        broadcast({ t: 's', w: 1, es: [], b: S.bullets.map(b => [Math.round(b.x), Math.round(b.y), b.owner, b.kind]), eb: [], gm: [], ht: [], map: S.mapId, ev: pvpEventUntil > 0 ? pvpEventName : '', evt: Math.ceil(pvpEventUntil),
          cr: (S.crates || []).map(c => [Math.round(c.x), Math.round(c.y)]), zn: S.zone ? [Math.round(S.zone.x), Math.round(S.zone.y), S.zone.r] : null,
          ps: S.players.map(p => [p.id, Math.round(p.x), Math.round(p.y), Math.max(0, Number.isFinite(p.hp) ? Math.round(p.hp) : 0), p.s.maxHp, p.dead ? 1 : 0, p.name || 'Joueur', p.invuln ? Math.round(p.invuln * 10) / 10 : 0, p.skin || 'cyan', p.weaponSkin || 'steel', p.trailSkin || "classic", p.floor || 0]) });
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
    const sp = (S.dashing > 0 ? 0 : S.s.speed) * evSpeedMult();
    const moved = moveWithWalls(S.px, S.py, dx / len * sp * dt + S.pvx * dt, dy / len * sp * dt + S.pvy * dt, 13);
    S.px = moved[0]; S.py = moved[1];
    // ---- Escaliers entre les étages ----
    S.tpCd = Math.max(0, (S.tpCd || 0) - dt);
    if ((S.tpCd || 0) <= 0) {
      for (const st of stairsFor(S.mapId + (S.floor ? '#f' + S.floor : ''))) {
        if (Math.hypot(S.px - st.x, S.py - st.y) < 26) {
          const newFloor = S.floor + st.dir;
          if (newFloor < 0 || newFloor >= floorCount(S.mapId)) continue;
          const target = (stairsFor(S.mapId + (newFloor ? '#f' + newFloor : '')) || []).find(q => q.dir === -st.dir) || { x: S.px, y: S.py };
          S.floor = newFloor; S.px = target.x; S.py = target.y; S.tpCd = 1.2;
          S.enemies = []; S.ebullets = []; S.bullets = [];
          doShake(6, 0.3); sfx.dash();
          addText(cam.x + W / 2, cam.y + 70, '🪜 ' + (newFloor === 0 ? 'REDESCENDS AU RDC' : 'ÉTAGE ' + (newFloor + 1)), '#a5f3fc', 18);
          if (S.mp && net.mode === 'guest') send(net.hostConn, { t: 'i', x: S.px, y: S.py, f: S.floor });
          if (!S.mp && state === 'play') spawnWave(); // nouveau niveau : nouvelle vague plus coriace
          break;
        }
      }
    }
    // Viseur du sniper (touche X ou clic droit)
    S.scoped = (mouse.right || keys.x) && getWeapon().id === 'sniper';
    S.bloom = Math.max(0, (S.bloom || 0) - dt * 0.08);
    // Munitions / rechargement (armes à distance)
    const w = getWeapon();
    if (w.mag) {
      if (S.ammo === undefined || S.ammo === null) S.ammo = w.mag;
      if (S.reloadT > 0) {
        S.reloadT -= dt;
        if (S.reloadT <= 0) { S.ammo = w.mag; addText(S.px, S.py - 30, 'RECHARGÉ !', '#a7f3d0', 13); }
      } else if (S.ammo <= 0) { S.reloadT = w.reload; addText(S.px, S.py - 30, 'Rechargement...', '#fbbf24', 13); }
    }
    if (S.mp && net.mode === 'host') { const self = S.players.find(p => p.id === 'me'); if (self) { self.x = S.px; self.y = S.py; } }
    S.pvx *= 0.86; S.pvy *= 0.86;
    if (S.s.regen) S.hp = Math.min(S.s.maxHp, S.hp + S.s.regen * dt);
    if (S.comboT > 0) { S.comboT -= dt; if (S.comboT <= 0) S.combo = 0; }
    S.bestCombo = Math.max(S.bestCombo || 0, S.combo);
    S.fireT -= dt;
    const canFire = !getWeapon().mag || (S.reloadT <= 0 && S.ammo > 0);
    if ((mouse.down || keys[' ']) && S.fireT <= 0 && canFire) {
      shootLocal(); S.fireT = getWeapon().fireCd;
      if (getWeapon().mag && !S.mp) S.ammo--;
      else if (getWeapon().mag && S.mp) S.ammo--;
    }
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
      send(net.hostConn, { t: "i", x: S.px, y: S.py, f: S.floor || 0 });
    }
  }

  function onGuestData(d) {
    if (d.t === 'start') {
      S = newRun();
      S.wave = d.wave;
      if (d.map && MAPS.some(m => m.id === d.map)) S.mapId = d.map;
      document.getElementById('menu').classList.add('hidden');
      const vo = document.getElementById('vote'); if (vo) vo.classList.add('hidden');
      myVote = '';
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
      S.players = d.ps.map(p => ({ id: p[0], x: p[1], y: p[2], hp: p[3], maxHp: p[4], dead: !!p[5], name: p[6] || 'Joueur', invuln: p[7] || 0, skin: p[8] || 'cyan', weaponSkin: p[9] || 'steel', trailSkin: p[10] || "classic", floor: p[11] || 0 }));
      // Synchronisation des événements et décor interactif.
      pvpEventName = d.ev || ''; pvpEventUntil = d.evt || 0;
      pvpEventId = (PVP_EVENTS.find(e => e.name === pvpEventName) || {}).id || '';
      S.evName = pvpEventName; S.evUntil = pvpEventUntil;
      S.crates = (d.cr || []).map((c, i) => ({ id: 'cr' + i, x: c[0], y: c[1] }));
      S.zone = d.zn ? { x: d.zn[0], y: d.zn[1], r: d.zn[2] } : null;
      const me = S.players.find(p => p.id === (S.localPid || 'me'));
      if (me && me.dead) { state = 'over'; document.getElementById('gameover').classList.remove('hidden'); }
    }
    else if (d.t === 'gem') S.gems.push({ gi: d.gi, x: d.x, y: d.y, v: d.v });
    else if (d.t === 'rg') { S.gems = S.gems.filter(g => g.gi !== d.gi); if (d.pid === 'me') { gainXp(d.xp); } else sfx.gem(); }
    else if (d.t === 'heart') S.hearts.push({ hi: d.hi, x: d.x, y: d.y, t: 12 });
    else if (d.t === 'rh') S.hearts = S.hearts.filter(h => h.hi !== d.hi);
    else if (d.t === 'gold') { save.gold += d.g || 0; persist(); addText(S.px, S.py - 30, '+' + (d.g || 0) + ' 💰', '#fbbf24', 15); }
    else if (d.t === 'wave') { S.wave = d.n; addText(W/2, H/2 - 60, 'VAGUE ' + d.n, '#22d3ee', 26); }
    else if (d.t === 'dead') { const p = S.players.find(p => p.id === d.pid); if (p) { p.dead = true; burst(p.x, p.y, '#ef4444', 20, 220); sfx.hurt(); } }
    else if (d.t === 'vote') { showVoteOverlay(d.counts, d.names); }
    else if (d.t === 'lobby') {
      const txt = document.getElementById('lobby-players');
      if (txt) txt.textContent = (d.names || []).length + ' joueurs dans le salon';
      const list = document.getElementById('lobby-players-list');
      if (list) { list.innerHTML = ''; for (const n of d.names || []) { const el = document.createElement('div'); el.className = 'card'; el.innerHTML = `<b>🟢 ${n}</b><span>Dans le salon</span>`; list.appendChild(el); } }
    }
    else if (d.t === 'gift') {
      if (d.kind === 'gold') { save.gold += d.v; addText(S.px, S.py - 34, '+' + d.v + ' 💰 (admin)', '#fbbf24', 16); }
      else if (d.kind === 'gems') { save.gems = (save.gems || 0) + d.v; addText(S.px, S.py - 34, '+' + d.v + ' 💎 (admin)', '#67e8f9', 16); }
      else if (d.kind === 'weapon') { if (!save.unlockedWeapons.includes(d.w)) save.unlockedWeapons.push(d.w); save.equippedWeapon = d.w; S.ammo = getWeapon().mag || S.ammo; S.reloadT = 0; addText(S.px, S.py - 34, '🎁 ' + getWeapon().name + ' (admin)', '#f472b6', 16); }
      else if (d.kind === 'ammo') { S.ammo = getWeapon().mag || S.ammo; S.reloadT = 0; addText(S.px, S.py - 34, '🔁 Rechargé (admin)', '#a7f3d0', 14); }
      persist();
    }
    else if (d.t === 'over') { state = 'over'; persistRun(); document.getElementById('go-title').textContent = d.winner ? '🏆 Victoire : ' + d.winner : 'FIN DE PARTIE'; document.getElementById('go-stats').textContent = 'Match PvP terminé.'; document.getElementById('gameover').classList.remove('hidden'); }
  }

  function persistRun() {
    save.runs++; save.bestWave = Math.max(save.bestWave, S ? S.wave : 0); save.totalKills += S ? S.kills : 0;
    if (S) { save.gold += S.gold; if (S.mp) weeklyProgress('wave', S.wave); }
    while (save.xp >= save.xpNext) {
      save.xp -= save.xpNext; save.metaLvl++;
      save.base.maxHp += 5; save.base.dmg += 1;
      save.xpNext = Math.floor(save.xpNext * 1.5);
    }
    persist();
  }

  // ---- Salon : liste des joueurs en direct ----
  function lobbyNames() {
    return ['Toi (hôte)'].concat(net.conns.filter(c => c.open && c._name).map(c => c._name));
  }
  function refreshLobby() {
    const names = lobbyNames();
    const txt = document.getElementById('lobby-players');
    if (txt) txt.textContent = names.length > 1 ? names.length + ' joueurs connectés' : 'En attente de joueurs...';
    const list = document.getElementById('lobby-players-list');
    if (list) {
      list.innerHTML = '';
      for (const n of names) {
        const d = document.createElement('div');
        d.className = 'card';
        d.innerHTML = `<b>🟢 ${n}</b><span>${n.startsWith('Toi') ? 'Prêt' : 'Connecté au salon'}</span>`;
        list.appendChild(d);
      }
      if (names.length < 2) {
        const d = document.createElement('div');
        d.className = 'card';
        d.innerHTML = `<b>⏳ En attente...</b><span>Envoie le code du salon à tes potes</span>`;
        list.appendChild(d);
      }
    }
    for (const c of net.conns) if (c.open) send(c, { t: 'lobby', names });
    refreshVote();
  }

  // ---- Hôte : réception ----
  function onHostData(conn, d) {
    if (!S) {
      if (d.t === 'hello') {
        conn._name = d.name; conn._skin = SKINS.some(x => x.id === d.skin) ? d.skin : 'cyan'; conn._weaponSkin = WEAPON_SKINS.some(x => x.id === d.weaponSkin) ? d.weaponSkin : 'steel'; conn._trailSkin = TRAIL_SKINS.some(x => x.id === d.trailSkin) ? d.trailSkin : 'classic';
        const lobbyList = document.getElementById('lobby-players');
        if (lobbyList) refreshLobby();
      }
      return;
    }
    if (d.t === 'hello') {
      conn._name = d.name; conn._skin = SKINS.some(x => x.id === d.skin) ? d.skin : 'cyan'; conn._weaponSkin = WEAPON_SKINS.some(x => x.id === d.weaponSkin) ? d.weaponSkin : 'steel'; conn._trailSkin = TRAIL_SKINS.some(x => x.id === d.trailSkin) ? d.trailSkin : 'classic';
      const id = 'p' + (S.players.length + 1) + '_' + Math.floor(Math.random() * 99);
      conn._pid = id;
      const st = JSON.parse(JSON.stringify(S.s));
      const sp = spawnPoint(220); // spawn aléatoire, jamais dans un mur
      S.players.push({ id, cid: conn, name: d.name, x: sp.x, y: sp.y, hp: st.maxHp, s: st, dead: false, invuln: 10, floor: S.floor || 0, skin: conn._skin || 'cyan', weaponSkin: conn._weaponSkin || 'steel', trailSkin: conn._trailSkin || 'classic' });
      send(conn, { t: 'start', wave: S.wave, map: S.mapId });
      const joined = S.players.find(q => q.id === id);
      send(conn, { t: 'welcome', id, x: joined.x, y: joined.y });
    }
    else if (d.t === 'i') {
      const p = S.players.find(p => p.cid === conn);
      if (p) { p.x = Math.max(ARENA.x, Math.min(ARENA.x + ARENA.w, d.x)); p.y = Math.max(ARENA.y, Math.min(ARENA.y + ARENA.h, d.y)); p.floor = Number.isFinite(d.f) ? d.f : (p.floor || 0); }
    }
    else if (d.t === 's') {
      const p = S.players.find(p => p.cid === conn);
      if (p && !p.dead) fireVolley(d.a, p.x, p.y, undefined, undefined, p.id, WEAPONS.some(w => w.id === d.w) ? d.w : 'knife');
    }
    else if (d.t === 'voteCast') {
      conn._vote = MAPS.some(m => m.id === d.id) ? d.id : '';
      refreshVote();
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
    const shownHp = Number.isFinite(S.mp ? (hp.hp ?? S.hp) : S.hp) ? (S.mp ? (hp.hp ?? S.hp) : S.hp) : 0;
    document.getElementById('hp-txt').textContent = Math.max(0, Math.ceil(shownHp));
    document.getElementById('hp-max').textContent = S.s.maxHp;
    document.getElementById('bar').style.width = Math.max(0, Math.min(100, (shownHp / S.s.maxHp) * 100)) + '%';
    document.getElementById('lvl-txt').textContent = save.metaLvl;
    document.getElementById('xp-txt').textContent = S.xp;
    document.getElementById('xp-next').textContent = S.xpNext;
    document.getElementById('xp').style.width = (S.xp / S.xpNext * 100) + '%';
    document.getElementById('wave-txt').textContent = S.mp ? 'PvP' : S.wave;
    const modeEl = document.getElementById('hud-mode'); if (modeEl) modeEl.textContent = S.mp ? 'DUEL PvP' : 'SURVIE';
    const modeRow = document.getElementById('wave-txt')?.closest('.hud-row'); if (modeRow && modeRow.children[0] && modeRow.children[0].firstChild) modeRow.children[0].firstChild.textContent = S.mp ? '⚔ Mode ' : '🌊 Vague ';
    if (modeRow && modeRow.children[1] && modeRow.children[1].firstChild) modeRow.children[1].firstChild.textContent = S.mp ? 'Joueurs ' : 'Ennemis ';
    document.getElementById('en-txt').textContent = S.mp ? S.players.filter(p => !p.dead).length : S.enemies.length;
    document.getElementById('gold-txt').textContent = S.gold;
    const gemEl = document.getElementById('gem-txt'); if (gemEl) gemEl.textContent = save.gems || 0;
    const ready = S.dashT <= 0;
    document.getElementById('dash-txt').textContent = ready ? 'PRÊT' : S.dashT.toFixed(1) + 's';
    document.getElementById('dash').style.width = ready ? '100%' : ((1 - S.dashT / S.s.dashCd) * 100) + '%';
    const perkNames = Object.keys(S.perks).map(id => { const perk = PERKS.find(p => p.id === id); return (perk ? perk.name : id) + '×' + S.perks[id]; }).join(' • ');
    document.getElementById('perk-txt').textContent = perkNames + (S.combo > 1 ? '  •  🔥 COMBO ×' + S.combo : '');
    if (S.mp) {
      const list = (S.players.length ? S.players : [{ id: 'me', dead: 0, hp: S.hp, maxHp: S.s.maxHp }])
        .map(p => (p.id === localId ? '🟦 Toi' : '🟨 ' + (p.name || 'Allié')) + ' : ' + Math.max(0, Math.ceil(Number.isFinite(p.hp) ? p.hp : 0)) + ' PV' + (p.dead ? ' ☠️' : ''))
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

  // ---- Décor pré-rendu une seule fois par carte (performance) ----
  const BG_CACHE = {};
  function getBackground(mapId) {
    if (BG_CACHE[mapId]) return BG_CACHE[mapId];
    const bg = document.createElement("canvas");
    bg.width = ARENA.w + 40; bg.height = ARENA.h + 40;
    const g = bg.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.translate(20, 20);
    // Carte pixel art sélectionnée par l'hôte.
    const mapStyle = MAPS.find(m => m.id === mapId) || MAPS[0];
    // Sol texturé en tuiles pixel art.
    for (let ty = ARENA.y; ty < ARENA.y + ARENA.h; ty += 16) {
      for (let tx = ARENA.x; tx < ARENA.x + ARENA.w; tx += 16) {
        const n = Math.abs(Math.sin(tx * 12.9898 + ty * 78.233) * 43758.5453) % 1;
        g.fillStyle = n > .72 ? mapStyle.grass[0] : n > .38 ? mapStyle.grass[1] : mapStyle.grass[2];
        g.fillRect(tx, ty, 16, 16);
        if (n > .82) { g.fillStyle = mapStyle.accent; g.fillRect(tx+4,ty+5,2,5); g.fillRect(tx+8,ty+3,2,6); }
        if (n < .08) { g.fillStyle = '#66864a'; g.fillRect(tx+6,ty+7,3,2); }
      }
    }
    // Décor pixel art spécifique aux cartes alternatives.
    if (mapStyle.id === 'backrooms') {
      // Motif de moquette jaune et papier peint de bureaux.
      for (let y=ARENA.y; y<ARENA.y+ARENA.h; y+=8) {
        for (let x=ARENA.x; x<ARENA.x+ARENA.w; x+=8) {
          g.fillStyle = ((x/8+y/8)%2===0) ? '#cbbb72' : '#c4b46a';
          g.fillRect(x,y,7,7);
        }
      }
      const bw=(x,y,w,h)=>{g.fillStyle='#74683b';g.fillRect(x+3,y+3,w,h);g.fillStyle='#e3d58f';g.fillRect(x,y,w,h);g.fillStyle='#f2e6a9';g.fillRect(x,y,w,3);};
      bw(145,105,235,14); bw(145,105,14,112); bw(285,105,14,78);
      bw(500,155,280,14); bw(766,155,14,155); bw(500,155,14,92);
      bw(190,350,14,120); bw(190,456,220,14); bw(396,350,14,120);
      bw(570,370,220,14); bw(570,370,14,90);
      for(const [x,y,w] of [[205,142,58],[548,190,70],[230,386,64],[628,406,72]]) {
        g.fillStyle='#6d7048';g.fillRect(x-2,y-2,w+4,8);
        g.fillStyle='#f7f3c9';g.fillRect(x,y,w,3);
      }
      g.fillStyle='#665b32';g.font='bold 12px monospace';g.textAlign='left';
      g.fillText('NIVEAU 0 // SECTEUR B',48,52);
    } else if (mapStyle.id === 'ice') {
      g.strokeStyle='rgba(225,250,255,.25)';g.lineWidth=2;
      for(let x=ARENA.x;x<ARENA.x+ARENA.w;x+=48){g.beginPath();g.moveTo(x,ARENA.y);g.lineTo(x,ARENA.y+ARENA.h);g.stroke();}
      for(let y=ARENA.y;y<ARENA.y+ARENA.h;y+=48){g.beginPath();g.moveTo(ARENA.x,y);g.lineTo(ARENA.x+ARENA.w,y);g.stroke();}
    } else if (mapStyle.id === 'neon') {
      g.globalAlpha=.75;g.fillStyle='#e879f9';g.fillRect(165,120,5,85);g.fillRect(780,350,5,85);
      g.fillStyle='#22d3ee';g.fillRect(430,470,100,5);g.globalAlpha=1;
    }
    // Murs intérieurs de la carte (avant : collisions seulement, jamais dessinés).
    {
      const shade = (hex, k) => {
        const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
        const f = k < 0 ? 0 : 255, q = Math.abs(k);
        return 'rgb(' + Math.round((f - r) * q + r) + ',' + Math.round((f - g) * q + g) + ',' + Math.round((f - b) * q + b) + ')';
      };
      const base = mapStyle.wall, light = shade(base, .3), mid = shade(base, -.18), dark = shade(base, -.42), edge = shade(base, -.68);
      const kind = mapStyle.id === 'backrooms' ? 'paper' : mapStyle.id === 'ice' ? 'ice' : mapStyle.id === 'neon' ? 'neon' : 'brick';
      for (const w of wallsFor(mapId)) {
        if (w.x < 0 || w.y < 0 || w.x >= ARENA.w || w.y >= ARENA.h) continue; // l'enceinte est dessinée plus bas
        if (w.w < 1 || w.h < 1) continue;
        const fh = Math.min(10, Math.floor(w.h * 0.35)), th = w.h - fh;
        // ombre portée
        g.fillStyle = 'rgba(0,0,0,.30)'; g.fillRect(w.x + 7, w.y + 9, w.w, w.h);
        // face avant (épaisseur)
        g.fillStyle = dark; g.fillRect(w.x, w.y + th, w.w, fh);
        g.fillStyle = edge; g.fillRect(w.x, w.y + w.h - 2, w.w, 2);
        // dessus
        g.save(); g.beginPath(); g.rect(w.x, w.y, w.w, th); g.clip();
        g.fillStyle = base; g.fillRect(w.x, w.y, w.w, th);
        if (kind === 'brick') {
          g.fillStyle = mid;
          for (let yy = w.y, row = 0; yy < w.y + th; yy += 14, row++) {
            g.fillRect(w.x, yy, w.w, 2);
            for (let xx = w.x + (row % 2 ? 14 : 0); xx < w.x + w.w; xx += 28) g.fillRect(xx, yy, 2, 14);
          }
          g.fillStyle = 'rgba(255,255,255,.07)';
          for (let yy = w.y + 2, row = 0; yy < w.y + th; yy += 14, row++) for (let xx = w.x + (row % 2 ? 14 : 0) + 2; xx < w.x + w.w; xx += 28) { if (((xx * 7 + yy * 13) & 7) < 3) g.fillRect(xx, yy, 24, 10); }
        } else if (kind === 'paper') {
          g.fillStyle = mid; for (let xx = w.x + 6; xx < w.x + w.w; xx += 12) g.fillRect(xx, w.y, 3, th);
          g.fillStyle = shade(base, -.3); g.fillRect(w.x, w.y + th - 5, w.w, 5);
        } else if (kind === 'ice') {
          g.fillStyle = 'rgba(255,255,255,.35)';
          for (let xx = w.x - th; xx < w.x + w.w; xx += 34) { g.beginPath(); g.moveTo(xx, w.y + th); g.lineTo(xx + 10, w.y + th); g.lineTo(xx + 10 + th, w.y); g.lineTo(xx + th, w.y); g.fill(); }
        } else {
          g.fillStyle = shade(base, -.25); g.fillRect(w.x, w.y, w.w, th);
          g.fillStyle = mid; for (let yy = w.y + 8; yy < w.y + th; yy += 16) g.fillRect(w.x, yy, w.w, 2);
        }
        g.restore();
        // reflet et contour
        g.fillStyle = light; g.fillRect(w.x, w.y, w.w, 3); g.fillRect(w.x, w.y, 3, th);
        g.strokeStyle = edge; g.lineWidth = 2; g.strokeRect(w.x + 1, w.y + 1, w.w - 2, w.h - 2);
        if (kind === 'neon') {
          g.save(); g.shadowColor = mapStyle.accent; g.shadowBlur = 14; g.strokeStyle = mapStyle.accent; g.lineWidth = 2;
          g.strokeRect(w.x + 2, w.y + 2, w.w - 4, th - 4); g.restore();
        }
        if (w.col) { g.fillStyle = light; g.fillRect(w.x + 6, w.y + 6, w.w - 12, 4); g.strokeStyle = edge; g.lineWidth = 2; g.strokeRect(w.x + 6, w.y + 6, w.w - 12, th - 12); }
      }
      g.lineWidth = 1;
    }
    // Murs de pierre en blocs, avec joints sombres et créneaux discrets.
    const brick = (x,y,w,h) => { g.fillStyle=mapStyle.wall;g.fillRect(x,y,w,h);g.fillStyle='#718078';g.fillRect(x+1,y+1,w-2,2);g.fillStyle='#263a34';g.fillRect(x,y+h-3,w,3);g.fillRect(x+w-2,y,2,h); };
    g.fillStyle='#1b2926'; g.fillRect(ARENA.x-10,ARENA.y-18,ARENA.w+20,26);
    for(let x=ARENA.x-10;x<ARENA.x+ARENA.w+10;x+=28){brick(x,ARENA.y-16,26,22);}
    for(let y=ARENA.y;y<ARENA.y+ARENA.h;y+=28){brick(ARENA.x-16,y,22,26);brick(ARENA.x+ARENA.w-6,y,22,26);}
    g.fillStyle='#1b2926';g.fillRect(ARENA.x-10,ARENA.y+ARENA.h-4,ARENA.w+20,22);
    for(let x=ARENA.x-10;x<ARENA.x+ARENA.w+10;x+=28){brick(x,ARENA.y+ARENA.h-3,26,20);}
    // Quelques éléments de décor fixes : torches, buissons, arbre et stèle centrale.
    const shrub=(x,y)=>{g.fillStyle=mapStyle.grass[2];g.fillRect(x-9,y-4,18,9);g.fillStyle=mapStyle.accent;g.fillRect(x-7,y-8,8,7);g.fillRect(x+1,y-6,7,6);};
    shrub(ARENA.x+120,ARENA.y+105); shrub(ARENA.x+ARENA.w-145,ARENA.y+155); shrub(ARENA.x+220,ARENA.y+ARENA.h-90);
    // Arbre pixelisé dans le coin supérieur droit.
    const tx=ARENA.x+ARENA.w-125, ty=ARENA.y+105; g.fillStyle='#513b28';g.fillRect(tx-5,ty-4,10,35);g.fillStyle='#183a25';g.fillRect(tx-20,ty-25,40,26);g.fillRect(tx-14,ty-36,28,16);g.fillStyle='#315c32';g.fillRect(tx-15,ty-22,13,9);g.fillRect(tx+3,ty-31,12,10);
    // Stèle de pierre au centre, repère visuel de l'arène.
    const cx=ARENA.x+ARENA.w/2, cy=ARENA.y+ARENA.h/2; g.fillStyle=mapStyle.grass[2];g.fillRect(cx-26,cy-23,52,48);g.fillStyle=mapStyle.wall;g.fillRect(cx-18,cy-30,36,39);g.fillStyle='#a5a18a';g.fillRect(cx-11,cy-35,22,10);g.fillStyle='#4b574e';g.fillRect(cx-11,cy-20,22,5);g.fillRect(cx-6,cy-10,12,17);
    // Torches murales.
    for(const x of [ARENA.x+90, W/2, ARENA.x+ARENA.w-90]){g.fillStyle='#e7b65c';g.fillRect(x-2,ARENA.y-9,4,8);g.fillStyle='#f9d56e';g.fillRect(x-3,ARENA.y-15,6,6);}
    // Les étages profonds sont plus sombres, avec leur numéro.
    if (mapId.includes('#f')) {
      const f = parseInt(mapId.split('#f')[1], 10) || 0;
      g.fillStyle = 'rgba(2,6,23,' + Math.min(.5, f * .17) + ')';
      g.fillRect(-20, -20, ARENA.w + 40, ARENA.h + 40);
      g.font = 'bold 22px monospace'; g.fillStyle = 'rgba(226,232,240,.8)'; g.textAlign = 'left';
      g.fillText('ÉTAGE ' + (f + 1), 24, 42);
    }
    BG_CACHE[mapId] = bg;
    return bg;
  }

  // Sprite d'arme détaillé : lame, hache, marteau, arc ou canon selon l'arme.
  function drawWeaponSprite(x, y, ang, weapon, ws) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.fillStyle = ws.color; ctx.strokeStyle = ws.accent; ctx.lineWidth = 1.5;
    if (weapon.kind === 'melee') {
      const L = weapon.id === 'hammer' || weapon.id === 'axe' ? 18 : 16;
      ctx.fillStyle = '#7c5a3a'; ctx.fillRect(8, -1.5, L, 3); // manche
      ctx.fillStyle = ws.color;
      if (weapon.id === 'axe') { ctx.beginPath(); ctx.moveTo(8 + L - 5, -8); ctx.lineTo(8 + L + 7, -2); ctx.lineTo(8 + L + 7, 2); ctx.lineTo(8 + L - 5, 8); ctx.closePath(); ctx.fill(); ctx.strokeStyle = ws.accent; ctx.stroke(); }
      else if (weapon.id === 'hammer') { ctx.fillRect(8 + L - 2, -7, 10, 14); ctx.strokeStyle = ws.accent; ctx.strokeRect(8 + L - 2, -7, 10, 14); }
      else if (weapon.id === 'scythe') { ctx.beginPath(); ctx.arc(8 + L, -2, 9, -2.2, 0.4); ctx.stroke(); ctx.fillStyle = ws.color; ctx.fillRect(8 + L - 1, -6, 3, 9); }
      else if (weapon.id === 'katana') { ctx.fillRect(8 + L - 2, -1.5, 12, 3); ctx.fillStyle = ws.accent; ctx.fillRect(8 + L - 4, -3, 2, 6); }
      else { ctx.fillRect(8 + L, -2, 8, 4); ctx.beginPath(); ctx.moveTo(8 + L, -2); ctx.lineTo(8 + L + 4, 0); ctx.lineTo(8 + L, 2); ctx.fill(); }
    } else {
      const L = weapon.id === 'sniper' ? 26 : (weapon.id === 'rifle' || weapon.id === 'smg' || weapon.id === 'plasma') ? 20 : 14;
      ctx.fillRect(8, -2, L, 4); // canon
      ctx.fillStyle = ws.accent;
      ctx.fillRect(8 + L * 0.45, 1, 4, 6); // poignée
      ctx.fillRect(8 + L * 0.3, -5, 5, 3); // viseur
      if (weapon.mag && weapon.mag >= 20) ctx.fillRect(8 + L * 0.55, 2, 3, 7); // chargeur long
      if (weapon.id === 'shotgun') { ctx.fillRect(8, -4, L * 0.7, 2); }
      if (weapon.id === 'xbow') { ctx.beginPath(); ctx.moveTo(8 + L, -8); ctx.lineTo(8 + L, 8); ctx.stroke(); }
      if (weapon.id === 'plasma') { ctx.fillStyle = ws.color; ctx.beginPath(); ctx.arc(8 + L + 2, 0, 3.5, 0, 7); ctx.fill(); }
    }
    ctx.restore();
  }

  function draw(dt) {
    ctx.save();
    if (shake.t > 0) ctx.translate((Math.random()-.5) * shake.amp, (Math.random()-.5) * shake.amp);

    ctx.fillStyle = '#17251d'; ctx.fillRect(-20, -20, W + 40, H + 40);
    // Caméra : le monde (2400×1600) est plus grand que l'écran.
    updateCam();
    ctx.translate(-cam.x, -cam.y);
    const mapStyle = MAPS.find(m => m.id === (S?.mapId || selectedMapId)) || MAPS[0];
    ctx.drawImage(getBackground(mapStyle.id + floorSuffix()), -20, -20);
    // Escaliers entre étages (trappe + échelle + flèche).
    if (S) for (const st of stairsFor(S.mapId + floorSuffix())) {
      ctx.save(); ctx.translate(st.x, st.y);
      ctx.fillStyle = '#3f2d1d'; ctx.fillRect(-22, -22, 44, 44);
      ctx.fillStyle = '#5a3f28'; ctx.fillRect(-19, -19, 38, 38);
      ctx.strokeStyle = '#c9a26a'; ctx.lineWidth = 3;
      for (let i = -14; i <= 14; i += 7) { ctx.beginPath(); ctx.moveTo(-14, i); ctx.lineTo(14, i); ctx.stroke(); }
      ctx.fillStyle = st.dir > 0 ? '#a3e635' : '#fbbf24';
      ctx.beginPath();
      if (st.dir > 0) { ctx.moveTo(0, -30); ctx.lineTo(-8, -20); ctx.lineTo(8, -20); }
      else { ctx.moveTo(0, 30); ctx.lineTo(-8, 20); ctx.lineTo(8, 20); }
      ctx.fill();
      ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center';
      ctx.fillText(st.dir > 0 ? 'ÉTAGE ' + ((S.floor || 0) + 2) : (S.floor > 1 ? 'ÉTAGE ' + S.floor : 'RDC'), 0, 34);
      ctx.restore();
    }
    if (!S) { ctx.restore(); return; }

    // Gemmes : halo dessiné en 2 cercles (bien plus rapide que shadowBlur).
    for (const gem of S.gems) {
      ctx.globalAlpha = .35; ctx.fillStyle = '#3b82f6';
      ctx.beginPath(); ctx.arc(gem.x, gem.y, (gem.r || 3) + 3, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(gem.x, gem.y, gem.r || 3, 0, 7); ctx.fill();
    }
    for (const h of S.hearts) {
      ctx.font = '18px system-ui'; ctx.textAlign = 'center';
      ctx.globalAlpha = (h.t || 10) < 3 ? (Math.sin(S.t * 12) + 1) / 2 * .8 + .2 : 1;
      ctx.fillText('❤️', h.x, h.y + 6);
    }
    ctx.globalAlpha = 1;
    for (const p of S.parts) { ctx.globalAlpha = Math.max(0, p.life / .4); ctx.fillStyle = p.c; ctx.fillRect(p.x - 2, p.y - 2, 4, 4); }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#f472b6';
    for (const b of S.ebullets) { ctx.globalAlpha = .3; ctx.beginPath(); ctx.arc(b.x, b.y, 9, 0, 7); ctx.fill(); ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(b.x, b.y, 5, 0, 7); ctx.fill(); }
    const trail = getTrailSkin();
    ctx.fillStyle = trail.color;
    for (const b of S.bullets) { ctx.globalAlpha = .3; ctx.beginPath(); ctx.arc(b.x, b.y, 8, 0, 7); ctx.fill(); ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, 7); ctx.fill(); }

    for (const e of S.enemies) {
      // Rendu détaillé si peu d'ennemis, silhouette rapide en horde (performance).
      if (S.enemies.length <= 25) {
        const unit = Math.max(2, Math.round(e.r / 5));
        pixelActor(e.x, e.y, e.color || '#f87171', '#7f1d1d', unit, 1);
      } else {
        ctx.fillStyle = e.slowT > 0 ? '#93c5fd' : (e.color || '#f87171');
        ctx.beginPath(); ctx.arc(e.x, e.y - e.r * 0.25, e.r * 0.55, 0, 7); ctx.fill();
        ctx.fillRect(e.x - e.r * 0.6, e.y - e.r * 0.1, e.r * 1.2, e.r * 0.9);
        ctx.fillStyle = '#7f1d1d'; ctx.fillRect(e.x - e.r * 0.6, e.y + e.r * 0.8, e.r * 0.45, e.r * 0.35); ctx.fillRect(e.x + e.r * 0.15, e.y + e.r * 0.8, e.r * 0.45, e.r * 0.35);
      }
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
        if (p.dead || ((p.floor || 0) !== (S.floor || 0) && p.id !== (S.localPid || 'me'))) continue; // pas la même étage → invisible
        const isMe = p.id === (S.localPid || 'me');
        const skin = isMe ? getSkin() : SKINS[0];
        const otherSkin = getSkin(p.skin || 'cyan');
        pixelActor(p.x, p.y, isMe ? skin.body : otherSkin.body, isMe ? skin.accent : otherSkin.accent, 4, 1);
        const ws = getWeaponSkin(isMe ? save.equippedWeaponSkin : (p.weaponSkin || 'steel'));
        const weapon = getWeapon(isMe ? save.equippedWeapon : 'knife');
        drawWeaponSprite(p.x, p.y, p.faceAng || 0, weapon, ws);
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
      drawWeaponSprite(S.px, S.py, ang, weapon, ws);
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
      ctx.fillText('🔥 ×' + S.combo, cam.x + W/2, cam.y + 70);
    }
    // Zone dangereuse et caisses (événements)
    if (S.zone) {
      ctx.save();
      ctx.globalAlpha = .28 + Math.sin(S.t * 4) * .08;
      ctx.fillStyle = '#fb923c';
      ctx.beginPath(); ctx.arc(S.zone.x, S.zone.y, S.zone.r, 0, 7); ctx.fill();
      ctx.globalAlpha = .9; ctx.strokeStyle = '#fdba74'; ctx.lineWidth = 3; ctx.stroke();
      ctx.restore();
    }
    for (const c of (S.crates || [])) {
      ctx.fillStyle = '#92400e'; ctx.fillRect(c.x - 14, c.y - 14, 28, 28);
      ctx.fillStyle = '#d97706'; ctx.fillRect(c.x - 11, c.y - 11, 22, 22);
      ctx.strokeStyle = '#78350f'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(c.x - 11, c.y - 11); ctx.lineTo(c.x + 11, c.y + 11); ctx.moveTo(c.x + 11, c.y - 11); ctx.lineTo(c.x - 11, c.y + 11); ctx.stroke();
    }
    // Indicateur de munitions au-dessus du joueur local.
    const lw = getWeapon();
    if (lw.mag) {
      ctx.font = 'bold 11px monospace'; ctx.textAlign = 'center';
      ctx.fillStyle = S.reloadT > 0 ? '#fbbf24' : '#a7f3d0';
      ctx.fillText(S.reloadT > 0 ? '⟳ ' + S.reloadT.toFixed(1) + 's' : S.ammo + '/' + lw.mag, S.px, S.py - 34);
    }
    ctx.restore();

    // ---- Overlays plein écran (espace écran) ----
    if (S && evActive('fog')) {
      ctx.save();
      ctx.fillStyle = 'rgba(148,163,184,.45)';
      for (let i = 0; i < 3; i++) {
        const fx = ((S.t * 18 * (i + 1)) % (W + 300)) - 150;
        ctx.beginPath(); ctx.arc(fx, H * (0.25 + 0.25 * i), 190 + i * 40, 0, 7); ctx.fill();
      }
      ctx.fillStyle = 'rgba(148,163,184,.18)'; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (S && evActive('dark')) {
      ctx.save();
      ctx.fillStyle = 'rgba(2,6,23,.72)'; ctx.fillRect(0, 0, W, H);
      const me = S.mp ? S.players.find(p => p.id === (S.localPid || 'me')) : null;
      const lx = me ? me.x - cam.x : S.px - cam.x, ly = me ? me.y - cam.y : S.py - cam.y;
      const grad = ctx.createRadialGradient(lx, ly, 40, lx, ly, 240);
      grad.addColorStop(0, 'rgba(2,6,23,0)'); grad.addColorStop(1, 'rgba(2,6,23,.72)');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    // ---- Minimap ----
    // Viseur du sniper : vignette + réticule.
    if (S && S.scoped) {
      ctx.save();
      const lx = S.px - cam.x, ly = S.py - cam.y;
      const grad = ctx.createRadialGradient(lx, ly, 90, lx, ly, Math.max(W, H) * 0.75);
      grad.addColorStop(0, 'rgba(2,6,23,0)'); grad.addColorStop(1, 'rgba(2,6,23,.66)');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(248,113,113,.85)'; ctx.lineWidth = 1.5;
      const mxx = mouse.x, myy = mouse.y;
      ctx.beginPath(); ctx.arc(mxx, myy, 14, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(mxx - 22, myy); ctx.lineTo(mxx - 6, myy); ctx.moveTo(mxx + 6, myy); ctx.lineTo(mxx + 22, myy);
      ctx.moveTo(mxx, myy - 22); ctx.lineTo(mxx, myy - 6); ctx.moveTo(mxx, myy + 6); ctx.lineTo(mxx, myy + 22); ctx.stroke();
      ctx.font = 'bold 10px monospace'; ctx.fillStyle = '#fca5a5'; ctx.textAlign = 'left';
      ctx.fillText('🎯 VISEUR — tir parfait ×1.5 (X ou clic droit)', 14, H - 14);
      ctx.restore();
    }
    drawMinimap();
  }

  function drawMinimap() {
    const mw = 150, mh = 100, mx = W - mw - 14, my = 14;
    ctx.save();
    ctx.globalAlpha = .88;
    ctx.fillStyle = 'rgba(7,12,25,.85)'; ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = 'rgba(125,155,205,.4)'; ctx.lineWidth = 1; ctx.strokeRect(mx, my, mw, mh);
    const sx = mw / ARENA.w, sy = mh / ARENA.h;
    ctx.fillStyle = 'rgba(148,163,184,.5)';
    for (const w of wallsFor((S ? S.mapId : selectedMapId) + floorSuffix())) ctx.fillRect(mx + w.x * sx, my + w.y * sy, Math.max(1, w.w * sx), Math.max(1, w.h * sy));
    if (S) {
      ctx.fillStyle = '#fbbf24';
      for (const g of S.gems) ctx.fillRect(mx + g.x * sx - 1, my + g.y * sy - 1, 2, 2);
      if (S.zone) { ctx.strokeStyle = '#fb923c'; ctx.beginPath(); ctx.arc(mx + S.zone.x * sx, my + S.zone.y * sy, S.zone.r * sx, 0, 7); ctx.stroke(); }
      ctx.fillStyle = '#ef4444';
      for (const e of S.enemies) ctx.fillRect(mx + e.x * sx - 1, my + e.y * sy - 1, 3, 3);
      for (const p of (S.players || [])) {
        if (p.dead) continue;
        const isMe = p.id === (S.localPid || 'me');
        ctx.fillStyle = isMe ? '#22d3ee' : '#a3e635';
        ctx.fillRect(mx + p.x * sx - 2, my + p.y * sy - 2, 4, 4);
      }
      if (!S.mp) { ctx.fillStyle = '#22d3ee'; ctx.fillRect(mx + S.px * sx - 2, my + S.py * sy - 2, 4, 4); }
    }
    ctx.font = '9px monospace'; ctx.fillStyle = '#94a3b8'; ctx.textAlign = 'left';
    ctx.fillText('CARTE : ' + ((MAPS.find(m => m.id === ((S ? S.mapId : selectedMapId).split('#')[0])) || MAPS[0]).name || '') + ' • Étage ' + (((S && S.floor) || 0) + 1), mx + 4, my + mh - 4);
    ctx.restore();
  }



/* ---- game4.js ---- */
  // ---- Boutique : armes et apparences ----
  function openShop() {
    const list = document.getElementById('shop-list');
    const scrollKeep = list.scrollTop; // garde la position de défilement après un achat
    document.getElementById('shop-gold').textContent = save.gold;
    const gemsEl = document.getElementById('shop-gems');
    if (gemsEl) gemsEl.textContent = save.gems || 0;
    list.innerHTML = '';
    // ---- Rotation quotidienne ----
    const rotHead = document.createElement('div');
    rotHead.style.width = '100%';
    rotHead.innerHTML = `<h3 style="color:#a78bfa;">🗓️ OFFRES DU JOUR</h3><p class="stats" id="shop-timer"></p>`;
    list.appendChild(rotHead);
    const timerEl = rotHead.querySelector('#shop-timer');
    const fmt = s => Math.floor(s / 3600) + 'h ' + String(Math.floor((s % 3600) / 60)).padStart(2, '0') + 'm ' + String(Math.floor(s % 60)).padStart(2, '0') + 's';
    const openSlot = shopSlot();
    const tick = () => {
      const el = document.getElementById('shop-timer');
      if (el) el.textContent = 'Nouvelle sélection dans : ' + fmt(shopSecondsLeft());
      if (shopSlot() !== openSlot && !document.getElementById('shop').classList.contains('hidden')) openShop(); // changement de jour
    };
    tick();
    clearInterval(window.__shopTimer);
    window.__shopTimer = setInterval(tick, 1000);
    const buyRot = (it) => {
      const price = it.cur === 'gem' ? (LEGENDARY_ITEMS.find(l => l.id === it.id) || {}).price || 0 : it.cost;
      const cur = it.cur === 'gem' ? 'gems' : 'gold';
      if (save[cur] < price) return;
      save[cur] -= price;
      if (it.cur === 'gem') grantLegendary(LEGENDARY_ITEMS.find(l => l.id === it.id) || it);
      else { const lk = WEAPONS.some(w => w.id === it.id) ? 'unlockedWeapons' : SKINS.some(s => s.id === it.id) ? 'unlockedSkins' : 'unlockedTrailSkins'; save[lk].push(it.id); if (lk === 'unlockedWeapons') save.equippedWeapon = it.id; if (lk === 'unlockedSkins') save.equippedSkin = it.id; if (lk === 'unlockedTrailSkins') save.equippedTrailSkin = it.id; }
      save.purchaseLog.unshift(`[${new Date().toLocaleString('fr-FR')}] ${it.name} (${price} ${it.cur === 'gem' ? '💎' : '💰'})`);
      save.purchaseLog = save.purchaseLog.slice(0, 30);
      persist(); sfx.buy(); openShop();
    };
    for (const it of shopRotation()) {
      const owned = WEAPONS.some(w => w.id === it.id) ? save.unlockedWeapons.includes(it.id) : SKINS.some(s => s.id === it.id) ? save.unlockedSkins.includes(it.id) : save.unlockedTrailSkins.includes(it.id);
      const d = document.createElement('div'); d.className = 'card'; d.tabIndex = 0; d.setAttribute('role', 'button');
      d.innerHTML = `<b><i class="swatch" style="background:${it.body || it.color || '#e2e8f0'};"></i>${it.name}</b><span>${it.desc}<br><br>${owned ? 'Possédé' : '💰 ' + it.cost + ' or'}</span>`;
      const act = () => { if (owned) return; buyRot(it); };
      d.onclick = act; d.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
      list.appendChild(d);
    }
    // ---- Légendaires (gemmes) ----
    const legHead = document.createElement('h3'); legHead.textContent = '💎 LÉGENDAIRES'; legHead.style.width = '100%'; legHead.style.color = '#f472b6'; list.appendChild(legHead);
    for (const it of LEGENDARY_ITEMS) {
      const owned = legendaryOwned(it.id);
      const d = document.createElement('div'); d.className = 'card'; d.tabIndex = 0; d.setAttribute('role', 'button');
      d.innerHTML = `<b>${it.name}</b><span>${it.desc}<br><br>${owned ? 'Possédé — équipé' : '💎 ' + it.price + ' gemmes'}</span>`;
      const act = () => { if (owned) return; buyRot({ ...it, cur: 'gem' }); };
      d.onclick = act; d.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
      list.appendChild(d);
    }
    if (save.purchaseLog.length) {
      const h = document.createElement('h3'); h.textContent = '📜 HISTORIQUE DES ACHATS'; h.style.width = '100%'; h.style.color = '#94a3b8'; list.appendChild(h);
      for (const line of save.purchaseLog.slice(0, 8)) {
        const p = document.createElement('p'); p.className = 'stats'; p.textContent = line; list.appendChild(p);
      }
    }
    document.getElementById('shop').classList.remove('hidden');
    list.scrollTop = scrollKeep;
  }

  // ---- Boutique à rotation 12h + objets légendaires ----
  const LEGENDARY_ITEMS = [
    { id: 'lg_golden', name: 'Skin Doré Royal', kind: 'skin', price: 45, cur: 'gem', desc: 'Skin légendaire • lueur dorée permanente' },
    { id: 'lg_rainbow', name: 'Effet Arc-en-ciel', kind: 'trail', price: 35, cur: 'gem', desc: 'Effet de tir légendaire • couleurs animées' },
    { id: 'plasma', name: 'Arme à plasma', kind: 'weapon', price: 60, cur: 'gem', desc: 'Arme légendaire • boules d’énergie lentes' },
  ];
  const RAINBOW = ['#f87171', '#fbbf24', '#a3e635', '#22d3ee', '#a78bfa', '#f472b6'];
  // Une nouvelle sélection chaque jour (minuit UTC, identique pour tous les joueurs).
  function shopSlot() { return Math.floor(Date.now() / 86400000); }
  function shopRotation() {
    const rng = seededRng('shop-' + shopSlot());
    const pool = [...WEAPONS.filter(w => w.cost > 0), ...SKINS.filter(s => s.cost > 0), ...TRAIL_SKINS.filter(s => s.cost > 0)];
    const picks = [];
    const used = new Set();
    while (picks.length < 6 && used.size < pool.length) {
      const it = pool[Math.floor(rng() * pool.length)];
      if (used.has(it.id)) continue;
      used.add(it.id); picks.push(it);
    }
    return picks;
  }
  function shopSecondsLeft() {
    const slot = shopSlot();
    return Math.max(0, Math.ceil(((slot + 1) * 86400000 - Date.now()) / 1000));
  }
  function legendaryOwned(id) { return save.unlockedLegendary.includes(id); }
  function grantLegendary(it) {
    if (!legendaryOwned(it.id)) save.unlockedLegendary.push(it.id);
    if (it.kind === 'skin') save.equippedSkin = it.id;
    if (it.kind === 'trail') save.equippedTrailSkin = it.id;
    if (it.kind === 'weapon' && !save.unlockedWeapons.includes(it.id)) { save.unlockedWeapons.push(it.id); save.equippedWeapon = it.id; }
  }
  // Patch des getters pour les légendaires.
  const _getSkin = getSkin;
  getSkin = function (id) {
    if ((id || save.equippedSkin) === 'lg_golden') return { id: 'lg_golden', name: 'Doré Royal', body: '#fbbf24', accent: '#fde68a' };
    return _getSkin(id);
  };
  const _getTrailSkin = getTrailSkin;
  getTrailSkin = function (id) {
    if ((id || save.equippedTrailSkin) === 'lg_rainbow') return { id: 'lg_rainbow', name: 'Arc-en-ciel', color: RAINBOW[Math.floor(Date.now() / 120) % RAINBOW.length] };
    return _getTrailSkin(id);
  };

  // ---- Défis quotidiens / hebdo ----
  function dayKey() { return new Date().toISOString().slice(0, 10); }
  function weekKey() { const d = new Date(); const onejan = new Date(d.getFullYear(), 0, 1); return d.getFullYear() + '-S' + Math.ceil(((d - onejan) / 86400000 + onejan.getDay() + 1) / 7); }
  const DAILY_CHALLENGES = [
    { id: 'd_kills', name: 'Élimine 30 ennemis', key: 'kills', goal: 30, reward: 2 },
    { id: 'd_runs', name: 'Joue 3 parties', key: 'runs', goal: 3, reward: 2 },
    { id: 'd_gold', name: 'Récolte 300 or', key: 'gold', goal: 300, reward: 3 },
  ];
  const WEEKLY_CHALLENGES = [
    { id: 'w_wins', name: 'Gagne 3 matchs PvP', key: 'wins', goal: 3, reward: 10 },
    { id: 'w_waves', name: 'Atteins la vague 10', key: 'wave', goal: 10, reward: 8 },
  ];
  function ensureChallenges() {
    if (!save.daily || save.daily.day !== dayKey()) save.daily = { day: dayKey(), prog: {} };
    if (!save.weekly || save.weekly.week !== weekKey()) save.weekly = { week: weekKey(), prog: {} };
  }
  function challengeProgress(list, store, key, amount) {
    ensureChallenges();
    for (const ch of list) {
      if (ch.key !== key) continue;
      const before = store.prog[ch.id] || 0;
      if (before >= ch.goal) continue;
      store.prog[ch.id] = Math.min(ch.goal, before + amount);
      if (store.prog[ch.id] >= ch.goal) {
        save.gems = (save.gems || 0) + ch.reward;
        addText(cam.x + W / 2, cam.y + 110, '✅ DÉFI : ' + ch.name + ' (+' + ch.reward + ' 💎)', '#a3e635', 16);
      }
    }
    persist();
  }
  function dailyProgress(key, amount) { if (S && !S.mp) challengeProgress(DAILY_CHALLENGES, save.daily, key, amount); }
  function weeklyProgress(key, amount) { challengeProgress(WEEKLY_CHALLENGES, save.weekly, key, amount); }

  function openInventory() {
    const ov = document.getElementById('inventory');
    if (!ov) return;
    const tabs = document.getElementById('inv-tabs');
    const list = document.getElementById('inv-list');
    let tab = tabs.dataset.tab || 'weapons';
    const TABS = [
      ['weapons', '🗡️ Armes', WEAPONS.map(w => ({ id: w.id, name: w.name, desc: w.desc + ' • Dégâts ' + w.damage, owned: save.unlockedWeapons.includes(w.id), equipped: save.equippedWeapon === w.id, eqKey: 'equippedWeapon', listKey: 'unlockedWeapons' }))],
      ['skins', '👤 Skins', SKINS.map(s => ({ id: s.id, name: s.name, desc: s.desc, owned: save.unlockedSkins.includes(s.id), equipped: save.equippedSkin === s.id, eqKey: 'equippedSkin', listKey: 'unlockedSkins' }))],
      ['wskins', '🔫 Finitions', WEAPON_SKINS.map(s => ({ id: s.id, name: s.name, desc: s.desc, owned: save.unlockedWeaponSkins.includes(s.id), equipped: save.equippedWeaponSkin === s.id, eqKey: 'equippedWeaponSkin', listKey: 'unlockedWeaponSkins' }))],
      ['trails', '✨ Effets', TRAIL_SKINS.map(s => ({ id: s.id, name: s.name, desc: s.desc, owned: save.unlockedTrailSkins.includes(s.id), equipped: save.equippedTrailSkin === s.id, eqKey: 'equippedTrailSkin', listKey: 'unlockedTrailSkins' }))],
      ['legend', '💎 Légendaires', LEGENDARY_ITEMS.map(it => ({ id: it.id, name: it.name, desc: it.desc, owned: legendaryOwned(it.id), equipped: [save.equippedSkin, save.equippedTrailSkin, save.equippedWeapon].includes(it.id), legendary: true }))],
    ];
    const render = () => {
      tabs.innerHTML = '';
      for (const [id, label] of TABS.map(t => [t[0], t[1]])) {
        const b = document.createElement('button');
        b.className = 'ghost' + (tab === id ? '' : ' dim');
        b.textContent = label;
        b.onclick = () => { tab = id; render(); };
        tabs.appendChild(b);
      }
      list.innerHTML = '';
      const items = TABS.find(t => t[0] === tab)[2];
      for (const it of items) {
        const d = document.createElement('div');
        d.className = 'card'; d.tabIndex = 0; d.setAttribute('role', 'button');
        d.innerHTML = `<b>${it.name}${it.legendary ? ' 💎' : ''}</b><span>${it.desc}<br><br>${it.equipped ? '✅ Équipé' : it.owned ? 'Possédé — cliquer pour équiper' : '🔒 Non possédé (boutique / légendaire)'}</span>`;
        const act = () => {
          if (it.legendary) { if (it.owned) grantLegendary(it); }
          else if (it.owned) { save[it.eqKey] = it.id; }
          persist(); sfx.buy(); render(); refreshMenu();
        };
        d.onclick = act;
        d.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
        list.appendChild(d);
      }
      tabs.dataset.tab = tab;
    };
    render();
    ov.classList.remove('hidden');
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
  // Offre un cadeau à un joueur du match (ou à soi si vide / introuvable).
  function giveGift(kind, v) {
    if (!S) return alert('Lance une partie d\'abord.');
    const nm = ((document.getElementById('gift-player') || {}).value || '').trim().toLowerCase();
    let p = nm ? S.players.find(q => (q.name || '').toLowerCase().includes(nm)) : S.players.find(q => q.id === (S.localPid || 'me'));
    if (!p) p = S.players.find(q => q.id === (S.localPid || 'me'));
    if (!p) return alert('Aucun joueur trouvé.');
    alog('🎁 Cadeau ' + kind + ' → ' + (p.name || p.id));
    if (p.id === (S.localPid || 'me')) {
      if (kind === 'gold') { S.gold += v; addText(S.px, S.py - 34, '+' + v + ' 💰', '#fbbf24', 16); }
      else if (kind === 'gems') { save.gems = (save.gems || 0) + v; persist(); addText(S.px, S.py - 34, '+' + v + ' 💎', '#67e8f9', 16); }
      else if (kind === 'heal') { S.hp = S.s.maxHp; if (S.mp && S.players[0]) S.players[0].hp = S.players[0].s.maxHp; addText(S.px, S.py - 34, '❤️ Soin complet', '#f87171', 16); }
      else if (kind === 'weapon') { if (!save.unlockedWeapons.includes(v)) save.unlockedWeapons.push(v); save.equippedWeapon = v; S.ammo = getWeapon().mag || S.ammo; S.reloadT = 0; persist(); addText(S.px, S.py - 34, '🎁 Plasma !', '#f472b6', 16); }
      else if (kind === 'ammo') { S.ammo = getWeapon().mag || S.ammo; S.reloadT = 0; addText(S.px, S.py - 34, '🔁 Rechargé', '#a7f3d0', 14); }
    } else if (p.cid && p.cid.open) {
      if (kind === 'heal') { p.hp = p.s.maxHp; } // appliqué côté hôte, visible par tous
      else if (kind === 'weapon') p.cid.send({ t: 'gift', kind: 'weapon', w: v });
      else if (kind === 'gold') p.cid.send({ t: 'gift', kind: 'gold', v });
      else if (kind === 'gems') p.cid.send({ t: 'gift', kind: 'gems', v });
      else if (kind === 'ammo') p.cid.send({ t: 'gift', kind: 'ammo' });
    }
  }

  const ADMIN_ACTIONS = {
    gold:    () => { if (S) S.gold += 1000; else { save.gold += 1000; persist(); } alog('💰 +1000 or'); },
    gems:    () => { save.gems = (save.gems || 0) + 10; persist(); alog('💎 +10 gemmes'); },
    killall: () => { if (!S) return alert('Lance une partie d\'abord.'); S.kills += S.enemies.length; S.enemies = []; S.ebullets = []; alog('☠️ Tous les ennemis éliminés'); },
    skip:    () => { if (!S) return alert('Lance une partie d\'abord.'); S.enemies = []; alog('⏭️ Vague ' + S.wave + ' sautée'); },
    inv:     () => { if (!S) return alert('Lance une partie d\'abord.'); S.adm.inv = !S.adm.inv; alog('🛡️ Invincibilité : ' + (S.adm.inv ? 'ON' : 'OFF')); },
    oneshot: () => { if (!S) return alert('Lance une partie d\'abord.'); S.adm.oneshot = !S.adm.oneshot; alog('🔥 One-shot : ' + (S.adm.oneshot ? 'ON' : 'OFF')); },
    maxxp:   () => { if (!S) return alert('Lance une partie d\'abord.'); gainXp(S.xpNext - S.xp); alog('⬆️ Niveau immédiat'); },
    heal:    () => { if (!S) return alert('Lance une partie d\'abord.'); S.hp = S.s.maxHp; alog('❤️ Soin complet'); },
    pass:    () => { const p = prompt('Nouveau mot de passe admin :'); if (p) { save.adminPass = p; persist(); alog('🔑 Mot de passe admin modifié'); } },
    log:     () => { document.getElementById('admin-log').textContent = save.abuseLog.join('\n') || 'Aucune action enregistrée.'; },
    // ---- Cadeaux à un joueur (nom exact, vide = toi) ----
    giftGold: () => giveGift('gold', 1000),
    giftGems: () => giveGift('gems', 10),
    giftHeal: () => giveGift('heal'),
    giftWeapon: () => giveGift('weapon', 'plasma'),
    giftAmmo: () => giveGift('ammo'),
  };

  // ---- UI ----
  function refreshMenu() {
    if (window.awRefreshAccount) window.awRefreshAccount();
    ensureChallenges();
    const titles = [[15, '👑 Légende de l\'arène'], [10, '🔥 Vétéran'], [5, '⚔ Guerrier confirmé'], [2, '🗡 Apprenti']];
    const title = (titles.find(t => save.metaLvl >= t[0]) || ['', '🗡 Recrue'])[1];
    const dDone = DAILY_CHALLENGES.filter(ch => (save.daily.prog[ch.id] || 0) >= ch.goal).length;
    const wDone = WEEKLY_CHALLENGES.filter(ch => (save.weekly.prog[ch.id] || 0) >= ch.goal).length;
    const hist = save.history.length ? '<br><b>Historique :</b> ' + save.history.slice(0, 3).map(h => `${h.d} ${h.mp ? 'PvP' : 'v.' + h.wave} ${h.win ? '🏆' : ''}`).join(' • ') : '';
    document.getElementById('profile-stats').innerHTML =
      `${title} — Niveau d'arène : <b>${save.metaLvl}</b> • XP : ${save.xp}/${save.xpNext}<br>` +
      `Or : <b>${save.gold} 💰</b> • Gemmes : <b>${save.gems || 0} 💎</b><br>` +
      `Meilleure vague : <b>${save.bestWave}</b> • Parties : ${save.runs} • Éliminations : ${save.totalKills}<br>` +
      `Arme : ${getWeapon().name} • Skin : ${getSkin().name}<br>` +
      `Défis du jour : ${dDone}/${DAILY_CHALLENGES.length} ✅ • Défis de la semaine : ${wDone}/${WEEKLY_CHALLENGES.length} ✅` + hist;
    // Bouton récompense quotidienne
    const db = document.getElementById('btn-daily');
    if (db) {
      const info = dailyRewardInfo();
      if (info.claimable) { db.classList.remove('hidden'); db.textContent = `🎁 Récompense du jour (série ${info.streak}) : +${info.gold} or${info.gems ? ' +' + info.gems + ' 💎' : ''} — CLIQUER`; }
      else { db.textContent = `🎁 Récompense réclamée ✔ — série de ${info.streak} jour(s), reviens demain`; }
    }
  }

  function backToMenu() {
    state = 'menu'; S = null;
    ['gameover', 'levelup', 'pause'].forEach(id => document.getElementById(id).classList.add('hidden'));
    refreshMenu();
    document.getElementById('menu').classList.remove('hidden');
  }

  // Solo : l'écran de carte s'ouvre après avoir cliqué sur JOUER.
  document.getElementById('btn-play').onclick = () => {
    if (!window.awRequireLogin || window.awRequireLogin()) {
      document.getElementById('menu').classList.add('hidden');
      buildMapPicker('solo-maps', false);
      document.getElementById('map-select').classList.remove('hidden');
    }
  };
  const mapConfirm = document.getElementById('btn-map-confirm');
  if (mapConfirm) mapConfirm.onclick = () => {
    document.getElementById('map-select').classList.add('hidden');
    startRun();
  };
  const mapCancel = document.getElementById('btn-map-cancel');
  if (mapCancel) mapCancel.onclick = () => {
    document.getElementById('map-select').classList.add('hidden');
    document.getElementById('menu').classList.remove('hidden');
  };
  document.getElementById('btn-host').onclick = () => { if (!window.awRequireLogin || window.awRequireLogin()) hostGame(); };
  const mapSelect = document.getElementById('host-map');
  if (mapSelect) {
    mapSelect.innerHTML = MAPS.map(m => `<option value="${m.id}">${m.name}</option>`).join('');
    for (const opt of mapSelect.options) opt.selected = opt.value === selectedMapId;
    mapSelect.onchange = () => { const picked = Array.from(mapSelect.selectedOptions); if (picked.length) selectedMapId = picked[0].value; drawMapPreview(); };
    drawMapPreview();
  }
  // ---- Sélecteur de cartes en grille avec aperçu pixel art ----
  const hostVotes = {}; // votes multi : clé = id du votant, valeur = id de carte
  function buildMapPicker(containerId, multi) {
    const box = document.getElementById(containerId);
    if (!box) return;
    box.innerHTML = '';
    for (const m of MAPS) {
      const d = document.createElement('div');
      d.className = 'card map-card'; d.tabIndex = 0; d.setAttribute('role', 'button');
      const cv = document.createElement('canvas');
      cv.width = 120; cv.height = 80;
      const g = cv.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.fillStyle = m.grass ? m.grass[1] : '#234'; g.fillRect(0, 0, cv.width, cv.height);
      const sx = cv.width / ARENA.w, sy = cv.height / ARENA.h;
      g.fillStyle = '#dbe4ee';
      for (const w of wallsFor(m.id)) g.fillRect(w.x * sx, w.y * sy, Math.max(1, w.w * sx), Math.max(1, w.h * sy));
      g.strokeStyle = 'rgba(125,155,205,.5)'; g.strokeRect(.5, .5, cv.width - 1, cv.height - 1);
      const label = document.createElement('b');
      label.textContent = m.name;
      const desc = document.createElement('span');
      desc.textContent = MAP_DESC[m.id] || '';
      d.appendChild(cv); d.appendChild(label); d.appendChild(desc);
      const refresh = () => {
        const on = multi ? hostVotes[containerId === 'host-maps' ? '__host' : 'me'] === m.id : selectedMapId === m.id;
        d.classList.toggle('map-on', on);
      };
      const act = () => {
        if (multi) {
          hostVotes['__host'] = m.id; // le vote de l'hôte
          selectedMapId = m.id;
          refreshVote();
          return; // pas de préview lobby : le vote décide
        }
        selectedMapId = m.id;
        if (mapSelect) for (const opt of mapSelect.options) opt.selected = opt.value === selectedMapId;
        drawMapPreview();
        box.querySelectorAll('.map-card').forEach(c => c.classList.remove('map-on'));
        refresh();
      };
      d.onclick = act;
      d.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
      refresh();
      box.appendChild(d);
    }
  }
  buildMapPicker('solo-maps', false);
  buildMapPicker('host-maps', true);
  // ---- Vote des cartes en multijoueur ----
  let myVote = '';
  function voteCounts() {
    const counts = {};
    for (const k of Object.keys(hostVotes)) {
      const id = hostVotes[k];
      if (MAPS.some(m => m.id === id)) counts[id] = (counts[id] || 0) + 1;
    }
    for (const c of net.conns) {
      if (c.open && c._vote && MAPS.some(m => m.id === c._vote)) counts[c._vote] = (counts[c._vote] || 0) + 1;
    }
    return counts;
  }
  function refreshVote() {
    const counts = voteCounts();
    // Côté hôte : mets en surbrillance les cartes votées et diffuse aux invités.
    const box = document.getElementById('host-maps');
    if (box) {
      Array.from(box.children).forEach((c, i) => {
        c.querySelectorAll('b')[0] && (c.querySelector('b').textContent = MAPS[i].name + (counts[MAPS[i].id] ? '  🗳️ ' + counts[MAPS[i].id] : ''));
        c.classList.toggle('map-on', hostVotes['__host'] === MAPS[i].id);
      });
    }
    const names = ['Hôte'].concat(net.conns.filter(c => c.open && c._name).map(c => c._name));
    for (const c of net.conns) if (c.open) send(c, { t: 'vote', counts, names });
  }
  function showVoteOverlay(counts, names) {
    const ov = document.getElementById('vote');
    if (!ov) return;
    ov.classList.remove('hidden');
    const box = document.getElementById('vote-maps');
    if (!box) return;
    box.innerHTML = '';
    for (const m of MAPS) {
      const d = document.createElement('div');
      d.className = 'card map-card' + (myVote === m.id ? ' map-on' : ''); d.tabIndex = 0; d.setAttribute('role', 'button');
      const label = document.createElement('b');
      label.textContent = m.name + (counts && counts[m.id] ? '  🗳️ ' + counts[m.id] : '');
      const desc = document.createElement('span');
      desc.textContent = (MAP_DESC[m.id] || '') + (myVote === m.id ? ' — ton vote ✔' : '');
      d.appendChild(label); d.appendChild(desc);
      d.onclick = () => {
        myVote = m.id;
        if (net.mode === 'guest' && net.hostConn) send(net.hostConn, { t: 'voteCast', id: m.id });
        showVoteOverlay(counts, names);
      };
      box.appendChild(d);
    }
    const st = document.getElementById('vote-status');
    if (st) st.textContent = (myVote ? 'Ton vote : ' + (MAPS.find(m => m.id === myVote) || {}).name + '. ' : 'Clique sur une carte pour voter. ') + 'Total : ' + (names ? names.length : 1) + ' joueur(s).';
  }
  function drawMapPreview() {
    const cvp = document.getElementById('map-preview');
    if (!cvp) return;
    const c2 = cvp.getContext('2d');
    const m = MAPS.find(x => x.id === selectedMapId) || MAPS[0];
    const desc = document.getElementById('map-desc');
    if (desc) desc.textContent = (m.name || '') + ' — ' + (MAP_DESC[m.id] || 'Grande arène avec couvertures et passages.');
    c2.fillStyle = '#0b1220'; c2.fillRect(0, 0, cvp.width, cvp.height);
    const sx = cvp.width / ARENA.w, sy = cvp.height / ARENA.h;
    c2.fillStyle = m.grass ? m.grass[1] : '#234'; c2.fillRect(0, 0, cvp.width, cvp.height);
    c2.fillStyle = '#e2e8f0';
    for (const w of wallsFor(selectedMapId)) c2.fillRect(w.x * sx, w.y * sy, Math.max(1, w.w * sx), Math.max(1, w.h * sy));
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
    // La carte gagnante du vote (égalité → tirage au sort parmi les premières).
    const counts = voteCounts();
    let best = [], bestN = -1;
    for (const id of MAPS.map(m => m.id)) {
      const n = counts[id] || 0;
      if (n > bestN) { bestN = n; best = [id]; }
      else if (n === bestN) best.push(id);
    }
    const chosenMaps = best;
    const mapPool = chosenMaps.length ? chosenMaps : [selectedMapId];
    selectedMapId = mapPool[Math.floor(Math.random() * mapPool.length)];
    pvpEventClock = 35; pvpEventUntil = 0; pvpEventName = ''; pvpEventId = ''; pvpEventLast = '';
    S = newRun(); S.mapId = selectedMapId;
    const hostSp = spawnPoint(220);
    S.players = [{ id: 'me', name: 'Hôte', x: hostSp.x, y: hostSp.y, hp: S.s.maxHp, s: JSON.parse(JSON.stringify(S.s)), dead: false, invuln: 10, floor: 0, skin: save.equippedSkin, weaponSkin: save.equippedWeaponSkin, trailSkin: save.equippedTrailSkin }];
    S.px = hostSp.x; S.py = hostSp.y;
    for (const conn of net.conns) {
      if (!conn.open) continue;
      const id = 'p' + (S.players.length + 1) + '_' + Math.floor(Math.random() * 99);
      conn._pid = id;
      const st = JSON.parse(JSON.stringify(S.s));
      const sp = spawnPoint(220); // spawn aléatoire, jamais dans un mur
      const player = { id, cid: conn, name: conn._name || 'Joueur', x: sp.x, y: sp.y, hp: st.maxHp, s: st, dead: false, invuln: 10, floor: 0, skin: conn._skin || 'cyan', weaponSkin: conn._weaponSkin || 'steel', trailSkin: conn._trailSkin || 'classic' };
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
  document.getElementById('btn-shop-close').onclick = () => { clearInterval(window.__shopTimer); document.getElementById('shop').classList.add('hidden'); refreshMenu(); };
  const invBtn = document.getElementById('btn-inventory');
  if (invBtn) invBtn.onclick = openInventory;
  // ---- Récompense quotidienne : à réclamer chaque jour, série bonus ----
  function dailyRewardInfo() {
    const today = dayKey();
    const last = save.dailyReward ? save.dailyReward.last : null;
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const claimable = last !== today;
    const streak = claimable ? (last === yesterday ? ((save.dailyReward && save.dailyReward.streak) || 0) + 1 : 1) : ((save.dailyReward && save.dailyReward.streak) || 0);
    return { claimable, streak, gold: 100 + 50 * Math.min(streak, 7), gems: streak % 3 === 0 ? 2 + Math.floor(streak / 3) : 0 };
  }
  function claimDailyReward() {
    const info = dailyRewardInfo();
    if (!info.claimable) return;
    save.dailyReward = { last: dayKey(), streak: info.streak };
    save.gold += info.gold;
    if (info.gems) save.gems = (save.gems || 0) + info.gems;
    persist();
    sfx.buy();
    alert(`🎁 Récompense jour ${info.streak} !\n+${info.gold} or${info.gems ? `  •  +${info.gems} gemmes` : ''}\nReviens demain pour garder ta série !`);
    refreshMenu();
  }
  const dailyBtn = document.getElementById('btn-daily');
  if (dailyBtn) dailyBtn.onclick = () => { if (dailyRewardInfo().claimable) claimDailyReward(); };
  const invClose = document.getElementById('btn-inv-close');
  if (invClose) invClose.onclick = () => document.getElementById('inventory').classList.add('hidden');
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
    pvpEventClock = 40; pvpEventUntil = 0; pvpEventName = ''; pvpEventId = ''; pvpEventLast = '';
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
    if (k === 'r' && state === 'play' && S) {
      const w = getWeapon();
      if (w.mag && S.reloadT <= 0 && S.ammo < w.mag) { S.reloadT = w.reload; addText(S.px, S.py - 30, 'Rechargement...', '#fbbf24', 13); }
    }
    if (e.ctrlKey && e.shiftKey && k === 'a') { e.preventDefault(); openAdmin(); }
  });
  addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);
  cv.addEventListener('mousemove', e => { const r = cv.getBoundingClientRect(); mouse.x = (e.clientX - r.left) * W / r.width; mouse.y = (e.clientY - r.top) * H / r.height; });
  cv.addEventListener("mousedown", e => { if (e.button === 2) mouse.right = true; else mouse.down = true; });
  cv.addEventListener("contextmenu", e => e.preventDefault());
  addEventListener("mouseup", e => { mouse.down = false; if (e.button === 2) mouse.right = false; });
  addEventListener('mouseup', () => mouse.down = false);

  refreshMenu();
  requestAnimationFrame(loop);
})();

