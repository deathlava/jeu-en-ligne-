const AW_VERSION = '46'; // mis à jour à chaque déploiement

/* ---- game1.js ---- */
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
    const clear = (x, y, w, h) => !(x < cx + 280 && x + w > cx - 280 && y < cy + 280 && y + h > cy - 280);
    for (let i = 0; i < 26; i++) {
      const w = 140 + Math.floor(rng() * 340), h = 40 + Math.floor(rng() * 200);
      const x = 90 + rng() * (ARENA.w - 260 - w), y = 90 + rng() * (ARENA.h - 260 - h);
      if (!clear(x, y, w, h)) continue;
      if (rng() < 0.5) {
        const gap = 150, gy = y + Math.floor(rng() * Math.max(1, h - gap));
        if (rng() < 0.5) {
          if (gy - y >= 12) walls.push({ x, y, w, h: gy - y });
          if (y + h - gy - gap >= 12) walls.push({ x, y: gy + gap, w, h: y + h - gy - gap });
        }
        else {
          const gx = x + Math.floor(rng() * Math.max(1, w - gap));
          if (gx - x >= 12) walls.push({ x, y, w: gx - x, h });
          if (x + w - gx - gap >= 12) walls.push({ x: gx + gap, y, w: x + w - gx - gap, h });
        }
      } else walls.push({ x, y, w, h });
      // Filet de sécurité : aucun mur invisible (trop fin) ne doit exister.
      for (let k = walls.length - 1; k >= 0; k--) { const q = walls[k]; if (q.w < 12 || q.h < 12) walls.splice(k, 1); }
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
  const FLOORS_PER_MAP = { garden: 2, dungeon: 2, desert: 2, backrooms: 2, ice: 2, neon: 2 };
  function floorCount(mapId) { return FLOORS_PER_MAP[(mapId || '').split('#')[0]] || 2; }
  function floorSuffix() { return ''; } // les toits réutilisent les murs du RDC
  const STAIR_CACHE = {};
  function stairsFor(mapKey) {
    if (STAIR_CACHE[mapKey]) return STAIR_CACHE[mapKey];
    const rng = seededRng('stair-' + mapKey);
    const allWalls = wallsFor(mapKey);
    // Grands murs intérieurs : chaque escalier s'appuie contre un mur.
    const big = allWalls.filter(w => !w.col && w.w >= 90 && w.h >= 40 && w.x > 60 && w.y > 60 && w.x + w.w < ARENA.w - 60 && w.y + w.h < ARENA.h - 60);
    big.sort((a, b) => (b.w * b.h) - (a.w * a.h));
    const free = (x, y) => {
      if (x < 70 || y < 70 || x > ARENA.w - 70 || y > ARENA.h - 70) return false;
      for (const w of allWalls) if (x + 26 > w.x && x - 26 < w.x + w.w && y + 26 > w.y && y - 26 < w.y + w.h) return false;
      return true;
    };
    const list = [];
    for (const w of big) {
      if (list.length >= 3) break;
      const sides = [[0, 1], [0, -1], [1, 0], [-1, 0]].sort(() => rng() - .5);
      for (const [sx, sy] of sides) {
        const x = Math.round(sx ? (sx > 0 ? w.x + w.w + 44 : w.x - 44) : w.x + w.w / 2);
        const y = Math.round(sy ? (sy > 0 ? w.y + w.h + 44 : w.y - 44) : w.y + w.h / 2);
        if (!free(x, y)) continue;
        list.push({ x, y, dir: 1, w });
        break;
      }
    }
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
  // Quelqu'un est-il sur les toits ? (les tirs ennemis passent alors au-dessus des murs)
  function anyOnRoof() {
    if (!S) return false;
    if (!S.mp) return S.floor > 0;
    return S.players.some(p => !p.dead && (p.floor || 0) > 0);
  }
  function moveWithWalls(x, y, dx, dy, r) {
    let nx = Math.max(ARENA.x + r, Math.min(ARENA.x + ARENA.w - r, x + dx));
    if (wallAt(nx, y, r)) nx = x;
    let ny = Math.max(ARENA.y + r, Math.min(ARENA.y + ARENA.h - r, y + dy));
    if (wallAt(nx, ny, r)) ny = y;
    return [nx, ny];
  }
  function spawnPoint(minDist = 0) {
    for (let i = 0; i < 400; i++) {
      const x = 140 + Math.random() * (ARENA.w - 280), y = 140 + Math.random() * (ARENA.h - 280);
      if (wallAt(x, y, 60)) continue; // très large marge : jamais coincé ni collé aux murs
      let nearStair = false;
      for (const st of stairsFor((S ? S.mapId : selectedMapId))) if (Math.hypot(st.x - x, st.y - y) < 90) { nearStair = true; break; }
      if (nearStair) continue;
      if (minDist && S && S.players && S.players.some(p => !p.dead && Math.hypot(p.x - x, p.y - y) < minDist)) continue;
      return { x, y };
    }
    // Secours : balayage de la grille pour trouver une case libre garantie.
    for (let gx = 100; gx < ARENA.w - 100; gx += 60) for (let gy = 100; gy < ARENA.h - 100; gy += 60) {
      if (!wallAt(gx, gy, 60)) return { x: gx, y: gy };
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
    { id: 'cyan', name: 'Recrue', cost: 0, body: '#22d3ee', accent: '#155e75', desc: 'La tenue de départ. Simple et efficace.' },
    { id: 'sans', name: 'Squelette relax (Undertale)', cost: 250, body: '#3b82f6', accent: '#1e3a8a', desc: 'Veste bleue, capuche et humour. Boit du ketchup. Undertale.' },
    { id: 'papyrus', name: 'Garde royal (Undertale)', cost: 280, body: '#e5e7eb', accent: '#f97316', desc: 'Armure blanche et écharpe orange, flambant ! Undertale.' },
    { id: 'frisk', name: 'Humain tombé (Undertale)', cost: 180, body: '#6366f1', accent: '#a855f7', desc: 'Pull rayé violet, détermination à fond. Undertale.' },
    { id: 'chara', name: 'Premier tombé (Undertale)', cost: 260, body: '#84cc16', accent: '#fde047', desc: 'Pull vert et jaune... sourire figé. Undertale.' },
    { id: 'scp173', name: 'SCP-173 La Sculpture', cost: 300, body: '#cdc7a5', accent: '#8a8266', desc: 'Béton et marbre. Ne cligne pas des yeux. Fondation SCP.' },
    { id: 'scp096', name: 'SCP-096 Le Timide', cost: 320, body: '#e5e7eb', accent: '#dc2626', desc: 'Pâle, larmes de sang. Ne le regarde PAS. Fondation SCP.' },
    { id: 'scp049', name: 'SCP-049 Le Docteur', cost: 420, body: '#0a0a0a', accent: '#e5e7eb', desc: 'Peste noire, bec de masque. "La guérison est à portée." SCP.' },
    { id: 'mtf', name: 'MTF Epsilon-11 (SCP)', cost: 450, body: '#334155', accent: '#fbbf24', desc: 'Nine-Tailed Fox : visière ambre, ordre et suppression. SCP.' },
    { id: 'f_1x1', name: '1x1x1x1 (Forsaken)', cost: 500, body: '#111827', accent: '#22c55e', desc: 'Le hacker légendaire. Yeux verts, code vert. Forsaken.' },
    { id: 'f_johndoe', name: 'John Doe (Forsaken)', cost: 460, body: '#7f1d1d', accent: '#111827', desc: 'Compte maudit du 24 mars. Rouge sombre. Forsaken.' },
    { id: 'f_guest', name: 'Guest 1337 (Forsaken)', cost: 120, body: '#e5e7eb', accent: '#64748b', desc: 'Casquette grise du légendaire invité. Forsaken.' },
    { id: 'f_twotime', name: 'Two Time (Forsaken)', cost: 480, body: '#0f172a', accent: '#facc15', desc: 'Deux fois la douleur, jaune sur noir. Forsaken.' },
    { id: 'chick', name: 'Poussin de Pâques', cost: 90, body: '#fde047', accent: '#f97316', desc: 'Piou piou ! Bec orange et houppette. Œuf de Pâques.' },
    { id: 'bunny', name: 'Lapin de Pâques', cost: 150, body: '#f9a8d4', accent: '#fbcfe8', desc: 'Grandes oreilles roses, il cache des gemmes. Pâques.' },
    { id: 'choco', name: 'Œuf en chocolat', cost: 200, body: '#78350f', accent: '#fbbf24', desc: 'Coque croustillante, ruban doré. Croque-moi. Pâques.' },
    { id: 'noel_pere', name: 'Père Noël', cost: 350, body: '#dc2626', accent: '#ffffff', desc: 'Costume rouge, barbe blanche. Ho ho ho ! Noël.' },
    { id: 'noel_sapin', name: 'Sapin de Noël', cost: 300, body: '#166534', accent: '#fbbf24', desc: 'Étoile dorée et guirlandes. Sapin de Noël.' },
    { id: 'noel_elfe', name: 'Elfe du Père Noël', cost: 260, body: '#16a34a', accent: '#dc2626', desc: 'Bonnet pointu et oreilles fines. Atelier du pôle Nord.' },
    { id: 'noel_bonhomme', name: 'Bonhomme de neige', cost: 280, body: '#f8fafc', accent: '#0ea5e9', desc: 'Carotte au nez, chapeau haut de forme. Brrr !' },
    { id: 'hallow_citrouille', name: 'Citrouille hantée', cost: 340, body: '#f97316', accent: '#166534', desc: 'Jack-o\'-lantern : yeux triangles et sourire denté. Halloween.' },
    { id: 'hallow_squelette', name: 'Squelette d\'Halloween', cost: 300, body: '#e5e7eb', accent: '#0a0a0a', desc: 'Os croisés et côtes visibles. Halloween.' },
    { id: 'hallow_fantome', name: 'Fantôme', cost: 250, body: '#f1f5f9', accent: '#94a3b8', desc: 'Drap flottant, yeux creux. Bouuuu ! Halloween.' },
    { id: 'hallow_sorciere', name: 'Sorcière', cost: 400, body: '#6d28d9', accent: '#22c55e', desc: 'Chapeau pointu, peau verte, chaudron bouillant. Halloween.' },
    { id: 'scp682', name: 'SCP-682 Le Lézard', cost: 480, body: '#4d7c0f', accent: '#1a2e05', desc: 'Reptile géant indestructible, échiné et furieux. Fondation SCP.' },
    { id: 'mettaton', name: 'Mettaton (Undertale)', cost: 440, body: '#c084fc', accent: '#f0abfc', desc: 'Robot écran rose, EX-QUI-SITE ! Undertale.' },
    { id: 'asriel', name: 'Asriel (Undertale)', cost: 380, body: '#f8fafc', accent: '#22c55e', desc: 'Prince des monstres, cornes et robe rayée. Undertale.' },
    { id: 'toriel', name: 'Toriel (Undertale)', cost: 360, body: '#7c3aed', accent: '#f8fafc', desc: 'Mère Toriel, robe violette, longues oreilles. Undertale.' },
    { id: 'flowey', name: 'Flowey (Undertale)', cost: 340, body: '#fde047', accent: '#e5e7eb', desc: 'Une fleur qui rit... gare à ses pétales. Undertale.' },
    { id: 'kris', name: 'Kris (Deltarune)', cost: 300, body: '#312e81', accent: '#64748b', desc: 'Armure bleu nuit, cheveux sombres. Deltarune.' },
    { id: 'ralsei', name: 'Ralsei (Deltarune)', cost: 320, body: '#166534', accent: '#f472b6', desc: 'Prince des ténèbres, chapeau vert et écharpe rose. Deltarune.' },
    { id: 'spamton', name: 'Spamton (Deltarune)', cost: 380, body: '#f8fafc', accent: '#f43f5e', desc: 'GRAND SHOT SPAMTON ! Lunettes roses, long nez. [SPAM] Deltarune.' },
    { id: 'jevil', name: 'Jevil (Deltarune)', cost: 420, body: '#4c1d95', accent: '#fde047', desc: 'Bouffon fou, chapeau de jester. "Je peux tout faire !" Deltarune.' },
    { id: 'n7', name: '007n7 (Forsaken)', cost: 300, body: '#1d4ed8', accent: '#dc2626', desc: 'Veste bleue et casquette rouge, cloneur. Forsaken.' },
    { id: 'shedletsky', name: 'Shedletsky (Forsaken)', cost: 320, body: '#facc15', accent: '#78350f', desc: 'Le créateur légendaire, lunettes noires et poulet. Forsaken.' },
    { id: 'elliot', name: 'Elliot (Forsaken)', cost: 280, body: '#dc2626', accent: '#fbbf24', desc: 'Livreur de pizza, soutien de l\'équipe. Forsaken.' },
    { id: 'noob', name: 'Noob (Forsaken)', cost: 100, body: '#3b82f6', accent: '#22c55e', desc: 'Torse bleu, jambes vertes. Le classique. Forsaken.' },
    { id: 'c00lkidd', name: 'C00lkidd (Forsaken)', cost: 400, body: '#dc2626', accent: '#7f1d1d', desc: 'Tout en rouge, l\'enfant terreur. Forsaken.' },
    { id: 'jason', name: 'Jason (Forsaken)', cost: 360, body: '#1e293b', accent: '#e5e7eb', desc: 'Masque de hockey blanc, machette au clair de lune. Forsaken.' },
    { id: 'taph', name: 'Taph (Forsaken)', cost: 340, body: '#78350f', accent: '#292524', desc: 'Capuche marron, silencieux et rapide. Forsaken.' },
    { id: 'chance', name: 'Chance (Forsaken)', cost: 380, body: '#e5e7eb', accent: '#7f1d1d', desc: 'Fédora et cartes en main : tout est question de chance. Forsaken.' },
    { id: 'x4', name: '1x4 (Forsaken)', cost: 440, body: '#f8fafc', accent: '#dc2626', desc: 'Version corrompue, croix rouge et épines noires. Forsaken.' },
    { id: 'dusekkar', name: 'Dusekkar (Forsaken)', cost: 430, body: '#f97316', accent: '#0f172a', desc: 'Tête de citrouille et manteau de mage. Forsaken.' },
    { id: 'spectre', name: 'The Spectre (Forsaken)', cost: 460, body: '#1e1b4b', accent: '#7c3aed', desc: 'Ombre spectrale aux yeux violets. Forsaken.' },
    { id: 'mafioso', name: 'Mafioso (Forsaken)', cost: 450, body: '#0a0a0a', accent: '#dc2626', desc: 'Costume noir, fédora et cravate rouge. Il ne discute pas. Forsaken.' },
    { id: 'builderman', name: 'Builderman (Forsaken)', cost: 330, body: '#2563eb', accent: '#facc15', desc: 'Casque de chantier jaune, le bâtisseur. Forsaken.' },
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
  if (!SKINS.some(s => s.id === save.equippedSkin)) save.equippedSkin = 'cyan';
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
    return { maxHp: b.maxHp + (save.metaLvl-1)*5, dmg: 1 + Math.max(0, (b.dmg - 10)) * 0.05, fireCd: 1, speed: b.speed, shots: b.shots, pierce: b.pierce, regen: b.regen, magnet: b.magnet, dashCd: 1.4 };
  }

  function newRun() {
    const st = baseStats();
    return {
      t: 0, wave: 1, kills: 0, xp: 0, xpNext: 8 + save.metaLvl * 2, gold: 0,
      px: ARENA.w / 2, py: ARENA.h / 2, pvx: 0, pvy: 0, fireT: 0, dashT: 0, dashing: 0,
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
      players: [],
      // Power-ups solo
      powerups: [], powerupT: 8,
      shieldT: 0, dblxpT: 0, magnetT: 0, rapidT: 0,
      tauntT: 0, taunt: '', tauntCd: 0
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
      if (wallAt(x, y, r + 24)) continue;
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
    else if (!S.mp) {
      // Tuto : visee automatique UNIQUEMENT pendant la premiere partie du compte.
      if (save.runs === 0 && S.enemies.length) {
        let target = S.enemies[0], best = Infinity;
        for (const enemy of S.enemies) { const d = Math.hypot(enemy.x - S.px, enemy.y - S.py); if (d < best) { best = d; target = enemy; } }
        ang = Math.atan2(target.y - S.py, target.x - S.px);
      } else ang = Math.atan2(mouse.y + cam.y - S.py, mouse.x + cam.x - S.px);
    } else {
      // PvP : visee a la souris.
      ang = Math.atan2(mouse.y + cam.y - S.py, mouse.x + cam.x - S.px);
    }
    fireVolley(ang, undefined, undefined, undefined, undefined, S.mp ? (S.localPid || 'me') : 'me');
    if (S.mp && net.mode === 'guest') send(net.hostConn, { t: 's', a: ang, w: save.equippedWeapon });
  }

  function fireVolley(ang, px, py, dmg, shots, ownerId, weaponId) {
    const x = px !== undefined ? px : S.px, y = py !== undefined ? py : S.py;
    const weapon = getWeapon(weaponId || save.equippedWeapon);
    const n = weapon.kind === 'melee' ? 1 : (shots !== undefined ? shots : Math.max(weapon.pellets || 1, S.s.shots));
    const mine = ownerId === undefined || ownerId === (S.localPid || 'me');
    let d = weapon.damage * (mine ? (S.s.dmg || 1) : 1) * (evActive('dmg') ? 2 : 1);
    // Mécanique unique par arme
    let spread = weapon.spread !== undefined ? weapon.spread : 0.14;
    if (weapon.id === 'smg') spread += Math.min(.14, S.bloom || 0); // bloom : dispersion qui augmente en tirant
    if (weapon.id === 'sniper' && (S.scoped || ownerId !== 'me' && ownerId !== undefined)) { spread = 0; d *= 1.5; } // viseur : tir parfait ×1.5
    const pierce = weapon.pierce !== undefined ? weapon.pierce : weapon.id === 'sniper' ? 4 : (weapon.kind === 'melee' && (weapon.id === 'hammer' || weapon.id === 'axe' || weapon.id === 'scythe') ? 99 : undefined);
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
    const gain = S.dblxpT > 0 ? v * 2 : v;
    S.xp += gain;
    save.xp += gain; // l'XP alimente aussi le niveau d'arene du compte
    while (save.xp >= save.xpNext) {
      save.xp -= save.xpNext; save.metaLvl++;
      save.base.maxHp += 5; save.base.dmg += 1;
      save.xpNext = Math.floor(save.xpNext * 1.5);
      addText(W / 2, H / 2 - 90, "⭐ NIVEAU D'ARÈNE " + save.metaLvl + " ! (+5 PV, +5% dégâts)", '#fde047', 22);
      sfx.level(); persist();
      if (typeof updateHud === 'function') updateHud();
    }
    if (S.dblxpT > 0) addText(S.px, S.py - 40, '⭐ XP ×2', '#fde047', 12);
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

  // ---- Power-ups solo ----
  const POWERUPS = [
    { id: 'shield', e: '🛡️', n: 'Bouclier', c: '#67e8f9' },
    { id: 'dblxp', e: '⭐', n: 'XP ×2', c: '#fde047' },
    { id: 'magnet', e: '🧲', n: 'Aimant à gemmes', c: '#f472b6' },
    { id: 'rapid', e: '⚡', n: 'Tir rapide', c: '#a3e635' }
  ];
  function updatePowerups(dt) {
    if (!S || S.mp) return;
    S.shieldT = Math.max(0, S.shieldT - dt);
    S.dblxpT = Math.max(0, S.dblxpT - dt);
    S.magnetT = Math.max(0, S.magnetT - dt);
    S.rapidT = Math.max(0, S.rapidT - dt);
    // Apparition
    S.powerupT -= dt;
    if (S.powerupT <= 0) {
      S.powerupT = 12 + Math.random() * 8;
      if (S.powerups.length < 2) {
        const sp = spawnPoint(180);
        const pu = POWERUPS[Math.floor(Math.random() * POWERUPS.length)];
        S.powerups.push({ id: pu.id, x: sp.x, y: sp.y, t: 20 });
      }
    }
    // Ramassage + aimant
    for (let i = S.powerups.length - 1; i >= 0; i--) {
      const pu = S.powerups[i];
      pu.t -= dt;
      if (Math.hypot(S.px - pu.x, S.py - pu.y) < 26 || pu.t <= 0) {
        if (pu.t > 0) {
          const def = POWERUPS.find(q => q.id === pu.id);
          if (pu.id === 'shield') S.shieldT = 8;
          else if (pu.id === 'dblxp') S.dblxpT = 12;
          else if (pu.id === 'magnet') S.magnetT = 10;
          else if (pu.id === 'rapid') S.rapidT = 10;
          addText(S.px, S.py - 34, def.e + ' ' + def.n + ' !', def.c, 17);
          sfx.gem(); burst(pu.x, pu.y, def.c, 14, 200);
        }
        S.powerups.splice(i, 1);
      }
    }
    if (S.magnetT > 0) {
      for (const g of S.gems) {
        const d = Math.hypot(S.px - g.x, S.py - g.y);
        if (d < 420 && d > 1) { g.x += (S.px - g.x) / d * 260 * dt; g.y += (S.py - g.y) / d * 260 * dt; }
      }
    }
  }

  // ---- Taunts (touches 1-4) ----
  const TAUNT_EMOJIS = { '1': '😂', '2': '🔥', '3': '💀', '4': '👋' };
  function doTaunt(k) {
    if (!S || S.tauntCd > 0) return;
    const e = TAUNT_EMOJIS[k] || '👋';
    S.tauntCd = 1.5; S.taunt = e; S.tauntT = 2;
    if (net.mode === 'guest' && net.hostConn) send(net.hostConn, { t: 'taunt', e });
    else if (net.mode === 'host') for (const c of net.conns) if (c.open) send(c, { t: 'taunt', pid: 'me', e });
  }
  const tauntBubbles = {};
  function applyTaunt(p, e) {
    tauntBubbles[p ? p.id : 'me'] = { e, t: 2 };
  }

  function playerDies(p, killer) {
    p.dead = true;
    // Crédit de l'élimination au tueur (PvP)
    if (killer && killer !== p && S.mp) {
      killer.kills = (killer.kills || 0) + 1;
      addText(p.x, p.y - 44, '💀 ' + (killer.name || 'Joueur') + ' a éliminé ' + (p.name || 'Joueur') + ' !', '#fca5a5', 15);
    }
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
      // Seul l'hôte peut lancer la revanche ; les invités attendent son lancement.
      document.getElementById('btn-rematch').classList.toggle('hidden', net.mode !== 'host');
      document.getElementById('btn-retry').classList.toggle('hidden', net.mode === 'host');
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
    document.getElementById('btn-rematch').classList.add('hidden');
    document.getElementById('btn-retry').classList.remove('hidden');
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

