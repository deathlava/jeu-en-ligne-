  function update(dt) {
    S.t += dt;
    if (shake.t > 0) { shake.t -= dt; if (shake.t <= 0) shake.amp = 0; }

    updatePowerups(dt);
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
      if (e.bleedT > 0) { e.bleedT -= dt; e.hp -= (e.bleedDps || 0) * dt; if (e.hp <= 0 && !e._bled) { e._bled = true; killEnemy(e, S.enemies.indexOf(e)); continue; } } // katana : saignement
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
        if (d < e.r + 10 && S.dashing <= 0 && !(S.floor > 0)) {
          if (S.adm.inv) continue;
          if (!(S.shieldT > 0)) S.hp -= (e.boss ? 30 : e.type === 'runner' ? 8 : 12) * dt * 3;
          if (S.hp <= 0) { playerDies({ id: 'me', x: S.px, y: S.py }); return; }
        }
      } else {
        for (const p of S.players) {
          if (p.dead) continue;
          if (Math.hypot(p.x - e.x, p.y - e.y) < e.r + 10 && !(p.floor > 0)) {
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
      if (b.life <= 0 || (!anyOnRoof() && bulletHitsWall(b.x, b.y))) { S.ebullets.splice(i, 1); continue; }
      const hitP = (x, y) => Math.hypot(b.x - x, b.y - y) < 12;
      let hit = false;
      if (!S.mp) {
        if (hitP(S.px, S.py)) {
          if (!S.adm.inv && !(S.shieldT > 0)) { S.hp -= 10; sfx.hurt(); doShake(5); burst(S.px, S.py, '#ef4444', 8); }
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
      if (b.life <= 0 || b.x < ARENA.x || b.x > ARENA.x + ARENA.w || b.y < ARENA.y || b.y > ARENA.y + ARENA.h || (b.floor > 0 ? false : bulletHitsWall(b.x, b.y))) { S.bullets.splice(i, 1); continue; }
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
        if (b.weapon === 'knife' && (b.owner === 'me' || b.owner === (S.localPid || 'me'))) { // couteau : vol de vie
          S.hp = Math.min(S.s.maxHp, (S.hp || 0) + 3); addText(S.px, S.py - 40, '+3 PV', '#f87171', 12); if (typeof updateHud === 'function') updateHud();
        }
        if (b.weapon === 'katana' && !e.bleedT) {                                // katana : saignement
          e.bleedT = 2; e.bleedDps = dmg * 0.25; addText(e.x, e.y - e.r - 12, '🩸', '#f87171', 13);
        }
        if (b.weapon === 'axe') {                                                // hache : assomme et repousse
          e.slowT = Math.max(e.slowT || 0, 0.9);
          const ka = Math.atan2(e.y - b.y, e.x - b.x); e.x += Math.cos(ka) * 26; e.y += Math.sin(ka) * 26;
        }
        if (b.weapon === 'hammer') {                                             // marteau : onde de choc
          burst(e.x, e.y, '#fbbf24', 14, 260); doShake(6, 0.2);
          for (const o of S.enemies) { if (o === e) continue; if (Math.hypot(o.x - e.x, o.y - e.y) < 90) { o.hp -= dmg * 0.4; const oa = Math.atan2(o.y - e.y, o.x - e.x); o.x += Math.cos(oa) * 34; o.y += Math.sin(oa) * 34; if (o.hp <= 0) killEnemy(o, S.enemies.indexOf(o)); } }
        }
        if (b.weapon === 'revolver' && Math.random() < 0.25) {                   // revolver : tir du juste (crit 25%)
          e.hp -= dmg; addText(e.x, e.y - e.r - 22, 'CRIT !', '#f87171', 15);
        }
        if (b.weapon === 'pistol' && S.fireT !== undefined) { S.fireT = Math.max(0, S.fireT - 0.06); } // pistolet : enchainement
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
      if (d < 18 && !(S.floor > 0)) {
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
      if (Math.hypot(S.px - h.x, S.py - h.y) < 22 && !(S.floor > 0)) {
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
        if (b.life <= 0 || b.x < ARENA.x || b.x > ARENA.x + ARENA.w || b.y < ARENA.y || b.y > ARENA.y + ARENA.h || (b.floor > 0 ? false : bulletHitsWall(b.x, b.y))) { S.bullets.splice(i, 1); continue; }
        let consumed = false;
        for (const target of S.players) {
          if (target.dead || target.id === b.owner || (target.invuln || 0) > 0 || ((b.floor || 0) === 0 && (target.floor || 0) !== 0)) continue;
          if (Math.hypot(target.x - b.x, target.y - b.y) > (b.kind === 'melee' ? 30 : 12)) continue;
          target.hp -= b.dmg || 10;
          burst(b.x, b.y, '#fb7185', 5, 120);
          addText(target.x, target.y - 20, '-' + Math.round(b.dmg || 10), '#fecdd3', 12);
          consumed = true;
          if (target.hp <= 0) playerDies(target, S.players.find(q => q.id === b.owner) || null);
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
          ps: S.players.map(p => [p.id, Math.round(p.x), Math.round(p.y), Math.max(0, Number.isFinite(p.hp) ? Math.round(p.hp) : 0), p.s.maxHp, p.dead ? 1 : 0, p.name || 'Joueur', p.invuln ? Math.round(p.invuln * 10) / 10 : 0, p.skin || 'cyan', p.weaponSkin || 'steel', p.trailSkin || "classic", p.floor || 0, p.kills || 0]) });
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
    if (S.floor > 0) {
      // Toits : on marche sur les murs.
      const nx = Math.max(ARENA.x + 13, Math.min(ARENA.x + ARENA.w - 13, S.px + dx / len * sp * dt + S.pvx * dt));
      const ny = Math.max(ARENA.y + 13, Math.min(ARENA.y + ARENA.h - 13, S.py + dy / len * sp * dt + S.pvy * dt));
      const wantDown = keys.c || keys.C;
      if (wallAt(nx, ny, 13)) { S.px = nx; S.py = ny; }
      else if (!wantDown) {
        // Saut de mur en mur : si un autre toit est tout proche dans la direction du déplacement, on saute.
        let landed = null;
        for (let step = 8; step <= 84; step += 6) {
          const jx = S.px + dx / len * step, jy = S.py + dy / len * step;
          if (wallAt(jx, jy, 13)) { landed = { x: jx, y: jy }; break; }
        }
        if (landed) {
          S.px = landed.x; S.py = landed.y;
          sfx.dash(); burst(S.px, S.py, '#a5f3fc', 6, 120);
          addText(S.px, S.py - 28, '🦘', '#a5f3fc', 14);
        } else {
          S.floor = 0; S.px = nx; S.py = ny;
          doShake(3, 0.2); sfx.dash();
          addText(S.px, S.py - 30, '⬇ Au sol !', '#94a3b8', 12);
          if (S.mp && net.mode === 'guest') send(net.hostConn, { t: 'i', x: S.px, y: S.py, f: 0 });
        }
      } else {
        // Touche C enfoncée : descente volontaire.
        S.floor = 0; S.px = nx; S.py = ny;
        sfx.dash();
        if (S.mp && net.mode === 'guest') send(net.hostConn, { t: 'i', x: S.px, y: S.py, f: 0 });
      }
    } else {
      const moved = moveWithWalls(S.px, S.py, dx / len * sp * dt + S.pvx * dt, dy / len * sp * dt + S.pvy * dt, 13);
      S.px = moved[0]; S.py = moved[1];
    }
    // ---- Escaliers vers les toits des murs ----
    S.tpCd = Math.max(0, (S.tpCd || 0) - dt);
    if ((S.tpCd || 0) <= 0 && !(S.floor > 0)) {
      for (const st of stairsFor(S.mapId)) {
        if (Math.hypot(S.px - st.x, S.py - st.y) < 26) {
          // On grimpe : le joueur se retrouve sur le toit du mur attenant.
          const w = st.w;
          S.floor = 1;
          S.px = Math.max(w.x + 13, Math.min(w.x + w.w - 13, S.px));
          S.py = Math.max(w.y + 13, Math.min(w.y + w.h - 13, S.py));
          S.tpCd = 1;
          doShake(4, 0.25); sfx.dash();
          addText(cam.x + W / 2, cam.y + 70, '🪜 TOITS ! Saute de mur en mur — C pour descendre', '#a5f3fc', 16);
          if (S.mp && net.mode === 'guest') send(net.hostConn, { t: 'i', x: S.px, y: S.py, f: 1 });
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
      shootLocal(); S.fireT = getWeapon().fireCd * (S.s.fireCd || 1) * (S.rapidT > 0 ? 0.5 : 1);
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
      document.getElementById('gameover').classList.add('hidden');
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
      S.players = d.ps.map(p => ({ id: p[0], x: p[1], y: p[2], hp: p[3], maxHp: p[4], dead: !!p[5], name: p[6] || 'Joueur', invuln: p[7] || 0, skin: p[8] || 'cyan', weaponSkin: p[9] || 'steel', trailSkin: p[10] || "classic", floor: p[11] || 0, kills: p[12] || 0 }));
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
    else if (d.t === 'taunt') {
      const p = S.players.find(q => q.id === d.pid) || (S.localPid && d.pid ? null : null);
      applyTaunt(p, TAUNT_EMOJIS[d.e] || '👋');
    }
    else if (d.t === 'gift') {
      if (d.kind === 'gold') { save.gold += d.v; addText(S.px, S.py - 34, '+' + d.v + ' 💰 (admin)', '#fbbf24', 16); }
      else if (d.kind === 'gems') { save.gems = (save.gems || 0) + d.v; addText(S.px, S.py - 34, '+' + d.v + ' 💎 (admin)', '#67e8f9', 16); }
      else if (d.kind === 'weapon') { if (!save.unlockedWeapons.includes(d.w)) save.unlockedWeapons.push(d.w); save.equippedWeapon = d.w; S.ammo = getWeapon().mag || S.ammo; S.reloadT = 0; addText(S.px, S.py - 34, '🎁 ' + getWeapon().name + ' (admin)', '#f472b6', 16); }
      else if (d.kind === 'ammo') { S.ammo = getWeapon().mag || S.ammo; S.reloadT = 0; addText(S.px, S.py - 34, '🔁 Rechargé (admin)', '#a7f3d0', 14); }
      persist();
    }
    else if (d.t === 'over') { state = 'over'; persistRun(); document.getElementById('go-title').textContent = d.winner ? '🏆 Victoire : ' + d.winner : 'FIN DE PARTIE'; document.getElementById('go-stats').textContent = 'Match PvP terminé.'; document.getElementById('btn-rematch').classList.add('hidden'); document.getElementById('btn-retry').classList.remove('hidden'); document.getElementById('gameover').classList.remove('hidden'); }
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
    else if (d.t === 'taunt') {
      const p = S.players.find(q => q.cid === conn);
      applyTaunt(p, TAUNT_EMOJIS[d.e] || '👋');
      for (const c of net.conns) if (c.open && c !== conn) send(c, { t: 'taunt', pid: p ? p.id : '', e: d.e });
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

  // Couleur de cheveux propre à chaque skin (plus de "t-shirt teint" uniquement).
  const SKIN_HAIR = { sans:'#e5e7eb', papyrus:'#e5e7eb', frisk:'#4b2e1e', chara:'#4b2e1e', scp173:'#8a8266', scp096:'#e5e7eb', scp049:'#0a0a0a', mtf:'#1e293b', f_1x1:'#0a0a0a', f_johndoe:'#111827', f_guest:'#94a3b8', f_twotime:'#0f172a', chick:'#fde047', bunny:'#f9a8d4', choco:'#78350f', noel_pere:'#f1f5f9', noel_sapin:'#166534', noel_elfe:'#16a34a', noel_bonhomme:'#f8fafc', hallow_citrouille:'#166534', hallow_squelette:'#e5e7eb', hallow_fantome:'#f1f5f9', hallow_sorciere:'#22c55e', scp682:'#1a2e05', mettaton:'#0a0a0a', asriel:'#f8fafc', toriel:'#f8fafc', flowey:'#e5e7eb', kris:'#1e293b', ralsei:'#0a0a0a', spamton:'#0a0a0a', jevil:'#0a0a0a', n7:'#78350f', shedletsky:'#f0c49a', elliot:'#78350f', noob:'#facc15', c00lkidd:'#dc2626', jason:'#0a0a0a', taph:'#292524', chance:'#78350f', x4:'#0a0a0a', dusekkar:'#f97316', spectre:'#0a0a0a', mafioso:'#0a0a0a', builderman:'#facc15', cyan:'#0e7490', crimson:'#7f1d1d', emerald:'#166534', violet:'#6d28d9', rose:'#be185d', sunset:'#c2410c', ocean:'#0369a1', forest:'#3f6212', sand:'#a16207', shadow:'#0f172a', blood:'#7f1d1d', mint:'#0f766e', royal:'#4338ca', lava:'#b91c1c', phoenix:'#ea580c', void:'#312e81', toxic:'#4d7c0f', cyber:'#7c3aed', galaxy:'#1e1b4b', ninja:'#0a0a0a', arctic:'#bae6fd', gold:'#92400e', vampire:'#450a0a', bubblegum:'#db2777', slime:'#065f46' };
  // Palettes par skin : couleurs exactes (visage S, yeux E, bras A, torse C, jambes L) pour ressembler aux vrais persos.
  const SKIN_PAL = {
    noob:{S:'#f5cd30',A:'#f5cd30',C:'#1d6fd6',L:'#3f9e3f'},
    f_guest:{S:'#f5cd30',A:'#f5cd30',C:'#e5e7eb',L:'#9aa3ad'},
    builderman:{S:'#f5cd30',A:'#f5cd30',C:'#2563eb',L:'#6b7280'},
    shedletsky:{S:'#f5cd30',A:'#f5cd30',C:'#facc15',L:'#1f2937'},
    elliot:{S:'#f5cd30',A:'#f5cd30',C:'#dc2626',L:'#1f2937'},
    n7:{S:'#f5cd30',A:'#f5cd30',C:'#1d4ed8',L:'#1f2937'},
    f_twotime:{S:'#f5cd30',A:'#0f172a',C:'#0f172a',L:'#0f172a'},
    mafioso:{S:'#f5cd30',A:'#0a0a0a',C:'#0a0a0a',L:'#0a0a0a'},
    chance:{S:'#f5cd30',A:'#e5e7eb',C:'#e5e7eb',L:'#7f1d1d'},
    c00lkidd:{S:'#e0362a',A:'#e0362a',C:'#dc2626',L:'#b91c1c',E:'#450a0a'},
    f_johndoe:{S:'#b91c1c',A:'#111827',C:'#111827',L:'#7f1d1d',E:'#ef4444'},
    f_1x1:{S:'#d7dade',A:'#111827',C:'#111827',L:'#334155',E:'#22c55e'},
    jason:{S:'#ececec',A:'#1e293b',C:'#1e293b',L:'#1e293b',E:'#111827'},
    taph:{S:'#78350f',A:'#78350f',C:'#78350f',L:'#292524'},
    x4:{S:'#f8fafc',A:'#e5e7eb',C:'#f8fafc',L:'#dc2626',E:'#dc2626'},
    dusekkar:{S:'#f97316',E:'#166534',A:'#0f172a',C:'#0f172a',L:'#0f172a'},
    spectre:{S:'#312e81',E:'#a78bfa',A:'#1e1b4b',C:'#1e1b4b',L:'#312e81'},
    sans:{S:'#e5e7eb'},
    papyrus:{S:'#e5e7eb',A:'#e5e7eb'},
    scp173:{S:'#cdc7a5',A:'#cdc7a5',L:'#cdc7a5'},
    scp096:{S:'#e9e9e9',A:'#e9e9e9'},
    scp049:{S:'#e5e7eb',A:'#0a0a0a',L:'#0a0a0a'},
    scp682:{S:'#4d7c0f',A:'#4d7c0f',L:'#3f6212'},
    mettaton:{S:'#c084fc',A:'#c084fc',L:'#7e22ce'},
    asriel:{S:'#f8fafc',A:'#f8fafc',L:'#334155'},
    flowey:{S:'#fde047',A:'#16a34a',L:'#166534'},
    kris:{S:'#312e81',A:'#312e81',L:'#1e293b'},
    ralsei:{S:'#f1e4cf',A:'#166534',L:'#14532d'},
    spamton:{S:'#f8fafc',A:'#0f172a',C:'#0f172a',L:'#0f172a'},
    jevil:{S:'#c4b5fd',A:'#4c1d95',L:'#4c1d95'},
    chick:{S:'#fde047',A:'#fde047',L:'#f97316'},
    bunny:{S:'#f9a8d4',A:'#f9a8d4',L:'#f9a8d4'},
    noel_pere:{A:'#dc2626',L:'#dc2626'},
    noel_bonhomme:{A:'#f8fafc',L:'#f8fafc'},
    hallow_citrouille:{S:'#f97316',A:'#f97316',L:'#166534'},
    hallow_squelette:{S:'#e5e7eb',A:'#e5e7eb',L:'#e5e7eb'},
    hallow_fantome:{A:'#f1f5f9',L:'#f1f5f9',E:'#0f172a'},
    hallow_sorciere:{S:'#84cc16',A:'#6d28d9',L:'#4c1d95'},
  };
  // Accessoire unique par skin (chapeau, casque, couronne, capuche...).
  function drawSkinDeco(g, id, px) {
    const P = (rx, ry, col) => { g.fillStyle = col; g.fillRect((rx - 6) * px, (ry - 7) * px, px, px); };
    if (!id) return;
    switch (id) {
      case 'royal': case 'gold':
        for (let i = -2; i <= 2; i++) P(i, -3, '#fbbf24');
        P(-2, -4, '#fbbf24'); P(2, -4, '#fbbf24'); P(0, -4, '#fde68a'); break; // couronne
      case 'violet': case 'galaxy':
        for (let j = -5; j <= -2; j++) for (let i = -2; i <= 2; i++) if (Math.abs(i) <= j + 5) P(i, j, id === 'galaxy' ? '#4c1d95' : '#6d28d9');
        P(-2, -2, '#a78bfa'); P(2, -2, '#a78bfa'); break; // chapeau de mage
      case 'shadow': case 'ninja': case 'arctic':
        for (let i = -2; i <= 2; i++) { P(i, -3, id === 'arctic' ? '#e0f2fe' : '#1e293b'); P(i, -2, id === 'arctic' ? '#e0f2fe' : '#1e293b'); }
        P(-3, -2, id === 'arctic' ? '#e0f2fe' : '#1e293b'); P(3, -2, id === 'arctic' ? '#e0f2fe' : '#1e293b'); break; // capuche
      case 'rose': case 'crimson':
        for (let i = -3; i <= 3; i++) P(i, -3, id === 'rose' ? '#f472b6' : '#991b1b');
        P(-3, -2, id === 'rose' ? '#f472b6' : '#991b1b'); P(3, -2, id === 'rose' ? '#f472b6' : '#991b1b'); break; // casque
      case 'sunset': case 'bubblegum': case 'cyber':
        for (let i = -3; i <= 3; i++) P(i, -3, id === 'sunset' ? '#ea580c' : id === 'bubblegum' ? '#f472b6' : '#22d3ee');
        P(3, -2, id === 'sunset' ? '#ea580c' : id === 'bubblegum' ? '#f472b6' : '#22d3ee'); break; // casquette
      case 'sand':
        for (let i = -3; i <= 3; i++) { P(i, -3, '#d6bd8a'); P(i, -2, '#d6bd8a'); } break; // turban
      case 'blood': case 'vampire':
        P(-3, -3, '#e5e7eb'); P(3, -3, '#e5e7eb'); P(-3, -4, '#e5e7eb'); P(3, -4, '#e5e7eb'); break; // cornes
      case 'lava': case 'phoenix':
        P(-2, -4, '#f97316'); P(0, -5, '#fbbf24'); P(2, -4, '#f97316'); P(-1, -4, '#f97316'); P(1, -4, '#fbbf24'); break; // cheveux de feu
      case 'forest':
        P(0, -4, '#166534'); P(-1, -4, '#16a34a'); P(1, -4, '#16a34a'); P(0, -3, '#16a34a'); break; // feuille
      case 'mint':
        P(-3, -3, '#94a3b8'); P(3, -3, '#94a3b8'); P(-3, -2, '#e2e8f0'); P(3, -2, '#e2e8f0'); break; // cache-oreilles
      case 'toxic': case 'slime':
        P(0, -4, id === 'toxic' ? '#84cc16' : '#34d399'); P(-1, -3, id === 'toxic' ? '#84cc16' : '#34d399'); P(1, -3, id === 'toxic' ? '#84cc16' : '#34d399'); break; // antenne / slime
      case 'void':
        P(-2, -3, '#c4b5fd'); P(2, -3, '#c4b5fd'); break; // yeux luisants
      case 'ocean':
        P(-3, -2, '#0ea5e9'); P(3, -2, '#0ea5e9'); P(0, -3, '#0ea5e9'); break; // lunettes
      case 'emerald':
        for (let i = -2; i <= 2; i++) P(i, -3, '#14532d'); break; // capuche légère
      case 'cyber': break;
      // ---- Skins thématisés ----
      case 'sans':
        for (let i = -3; i <= 3; i++) { P(i, -3, '#1e3a8a'); P(i, -2, '#1e3a8a'); } // capuche bleue
        P(-2, 3, '#ffffff'); P(2, 3, '#ffffff'); break; // pupilles blanches
      case 'papyrus':
        for (let i = -2; i <= 2; i++) { P(i, 5, '#f97316'); P(i, 6, '#fb923c'); } // écharpe orange
        P(-3, -3, '#e5e7eb'); P(3, -3, '#e5e7eb'); break; // casque blanc
      case 'scp173':
        P(-2, 3, '#3f6212'); P(2, 3, '#3f6212'); P(0, 4, '#3f6212'); break; // traces vertes
      case 'scp096':
        P(-2, 4, '#dc2626'); P(2, 4, '#dc2626'); P(-2, 5, '#b91c1c'); P(2, 5, '#b91c1c'); break; // larmes de sang
      case 'scp049':
        for (let i = -3; i <= 3; i++) P(i, -3, '#0a0a0a'); // chapeau
        P(3, 4, '#e5e7eb'); P(4, 4, '#e5e7eb'); P(5, 4, '#e5e7eb'); break; // bec de masque
      case 'mtf':
        for (let i = -3; i <= 3; i++) { P(i, -3, '#1e293b'); P(i, -2, '#0f172a'); } // casque tactique
        P(-1, 3, '#fbbf24'); P(0, 3, '#fbbf24'); P(1, 3, '#fbbf24'); break; // visière ambre
      case 'f_1x1':
        P(-2, 3, '#22c55e'); P(2, 3, '#22c55e'); P(-2, 4, '#16a34a'); P(2, 4, '#16a34a'); break; // yeux verts
      case 'f_johndoe':
        P(2, 3, '#ef4444'); P(2, 4, '#b91c1c'); break; // œil rouge
      case 'f_guest':
        for (let i = -3; i <= 3; i++) P(i, -3, '#64748b'); P(3, -2, '#64748b'); break; // casquette
      case 'f_twotime':
        P(-2, -3, '#facc15'); P(-1, -4, '#facc15'); P(2, 3, '#facc15'); break; // stries jaunes
      case 'chick':
        P(0, -4, '#f97316'); P(-1, -5, '#f97316'); P(1, -5, '#f97316'); // houppette
        P(0, 4, '#f97316'); P(1, 4, '#f97316'); break; // bec
      case 'bunny':
        for (let j = -6; j <= -3; j++) { P(-1, j, '#f9a8d4'); P(1, j, '#f9a8d4'); }
        P(-1, -5, '#fbcfe8'); P(1, -5, '#fbcfe8'); break; // oreilles
      case 'choco':
        P(-2, 1, '#fbbf24'); P(2, 2, '#fbbf24'); P(0, 5, '#fbbf24'); P(3, 8, '#fbbf24'); break; // éclats dorés
      // ---- Skins festifs ----
      case 'noel_pere':
        for (let i = -3; i <= 3; i++) P(i, -3, '#dc2626'); // bonnet rouge
        P(0, -4, '#ffffff'); P(1, -4, '#ffffff'); // pompon
        for (let j = 4; j <= 5; j++) for (let i = -2; i <= 2; i++) P(i, j, '#f1f5f9'); // barbe blanche
        break;
      case 'noel_sapin':
        P(0, -5, '#fbbf24'); P(-1, -4, '#facc15'); P(1, -4, '#facc15'); // étoile
        P(-2, 8, '#f87171'); P(2, 9, '#60a5fa'); P(0, 11, '#facc15'); break; // boules
      case 'noel_elfe':
        for (let i = -2; i <= 2; i++) P(i, -4, '#166534'); P(3, -5, '#dc2626'); P(4, -6, '#dc2626'); // bonnet + pompon
        P(-3, 4, '#16a34a'); P(3, 4, '#16a34a'); break; // oreilles pointues
      case 'noel_bonhomme':
        for (let i = -2; i <= 2; i++) { P(i, -4, '#0f172a'); P(i, -3, '#0f172a'); } // chapeau noir
        P(-1, 3, '#94a3b8'); P(1, 3, '#94a3b8'); P(0, 4, '#f97316'); P(1, 4, '#f97316'); break; // charbon + nez carotte
      case 'hallow_citrouille':
        P(-1, -5, '#166534'); P(0, -6, '#166534'); // pédoncule
        P(-2, 3, '#7c2d12'); P(2, 3, '#7c2d12'); P(-1, 5, '#7c2d12'); P(0, 5, '#e5e7eb'); P(1, 5, '#7c2d12'); P(-2, 6, '#7c2d12'); P(2, 6, '#7c2d12'); break; // visage découpé
      case 'hallow_squelette':
        P(0, 8, '#0a0a0a'); P(-2, 8, '#0a0a0a'); P(2, 8, '#0a0a0a'); P(0, 9, '#0a0a0a'); P(-1, 10, '#0a0a0a'); P(1, 10, '#0a0a0a'); break; // côtes
      case 'hallow_fantome':
        P(-2, 3, '#0f172a'); P(2, 3, '#0f172a'); P(0, 5, '#0f172a'); // yeux creux + bouche
        P(-1, 10, '#e2e8f0'); P(2, 12, '#e2e8f0'); break; // ours du drap
      case 'hallow_sorciere':
        for (let i = -2; i <= 2; i++) P(i, -4, '#4c1d95'); P(0, -6, '#4c1d95'); P(1, -5, '#4c1d95'); P(3, -3, '#4c1d95'); // chapeau pointu
        P(-3, 4, '#22c55e'); P(3, 4, '#22c55e'); break; // traits verts
      // ---- Skins référence (Forsaken / Deltarune / SCP) ----
      case 'scp682':
        P(-2, -4, '#e5e7eb'); P(0, -5, '#e5e7eb'); P(2, -4, '#e5e7eb'); P(-3, 3, '#facc15'); P(3, 3, '#facc15'); break; // épines + yeux jaunes
      case 'mettaton':
        for (let i = -3; i <= 3; i++) { P(i, 2, '#f0abfc'); P(i, 4, '#f0abfc'); } P(-3, 3, '#f0abfc'); P(3, 3, '#f0abfc'); // cadre écran
        P(-1, 3, '#f43f5e'); P(1, 3, '#f43f5e'); break; // yeux écran
      case 'asriel':
        P(-3, -3, '#e2e8f0'); P(3, -3, '#e2e8f0'); P(-4, -2, '#e2e8f0'); P(4, -2, '#e2e8f0'); break; // cornes
      case 'toriel':
        P(-3, -3, '#f8fafc'); P(3, -3, '#f8fafc'); P(-4, 3, '#f8fafc'); P(-4, 5, '#f8fafc'); P(4, 3, '#f8fafc'); P(4, 5, '#f8fafc'); break; // cornes + oreilles tombantes
      case 'flowey':
        P(-3, -4, '#facc15'); P(0, -5, '#facc15'); P(3, -4, '#facc15'); P(-3, -2, '#facc15'); P(3, -2, '#facc15'); // pétales
        P(0, 3, '#4a4a4a'); break; // bouille
      case 'ralsei':
        P(-2, -4, '#14532d'); P(0, -5, '#14532d'); P(2, -4, '#14532d'); P(-3, -3, '#166534'); P(3, -3, '#166534'); // chapeau vert
        for (let i = -2; i <= 2; i++) P(i, 5, '#f472b6'); break; // écharpe rose
      case 'spamton':
        P(-2, 3, '#f43f5e'); P(2, 3, '#f43f5e'); P(-1, 3, '#f8fafc'); P(1, 3, '#f8fafc'); // lunettes bicolores
        P(3, 4, '#f8b4b4'); P(4, 4, '#f8b4b4'); break; // long nez
      case 'jevil':
        P(-3, -4, '#7c3aed'); P(-3, -5, '#fde047'); P(3, -4, '#fde047'); P(3, -5, '#7c3aed'); break; // cornes de jester
      case 'n7':
        for (let i = -3; i <= 3; i++) P(i, -3, '#dc2626'); P(3, -2, '#dc2626'); break; // casquette rouge
      case 'shedletsky':
        P(-2, 3, '#0f172a'); P(-1, 3, '#0f172a'); P(1, 3, '#0f172a'); P(2, 3, '#0f172a'); break; // lunettes noires
      case 'elliot':
        for (let i = -3; i <= 3; i++) P(i, -3, '#dc2626'); P(3, -2, '#b91c1c'); break; // casquette livreur
      case 'c00lkidd':
        P(0, 4, '#7f1d1d'); P(-2, 5, '#7f1d1d'); P(2, 5, '#7f1d1d'); break; // large sourire
      case 'jason':
        for (let j = 2; j <= 5; j++) for (let i = -2; i <= 2; i++) P(i, j, '#e5e7eb'); // masque de hockey
        P(-2, 3, '#dc2626'); P(2, 3, '#dc2626'); P(0, 4, '#0a0a0a'); P(-1, 5, '#dc2626'); P(1, 5, '#dc2626'); break; // marques rouges + trous
      case 'chance':
        for (let i = -3; i <= 3; i++) P(i, -3, '#334155'); P(0, -4, '#334155'); P(3, -2, '#334155'); break; // fédora
      case 'x4':
        P(-2, -4, '#0a0a0a'); P(0, -5, '#0a0a0a'); P(2, -4, '#0a0a0a'); // épines noires
        P(0, 3, '#dc2626'); P(-1, 4, '#dc2626'); P(1, 4, '#dc2626'); P(0, 5, '#dc2626'); break; // croix rouge
      case 'dusekkar':
        for (let i = -3; i <= 3; i++) { P(i, -4, '#0f172a'); P(i, -3, '#0f172a'); } P(4, -2, '#0f172a'); // manteau de mage
        P(-2, 3, '#22c55e'); P(2, 3, '#22c55e'); P(0, 4, '#166534'); break; // visage de citrouille
      case 'spectre':
        P(-2, 3, '#a78bfa'); P(2, 3, '#a78bfa'); P(-2, 4, '#7c3aed'); P(2, 4, '#7c3aed'); break; // yeux violets
      case 'mafioso':
        for (let i = -3; i <= 3; i++) P(i, -3, '#1e293b'); P(0, -4, '#1e293b'); P(3, -2, '#1e293b'); P(4, -2, '#1e293b'); // fédora
        P(0, 7, '#dc2626'); P(0, 8, '#dc2626'); break; // cravate rouge
      case 'builderman':
        for (let i = -3; i <= 3; i++) P(i, -3, '#facc15'); P(-3, -2, '#eab308'); P(3, -2, '#eab308'); break; // casque de chantier
    }
  }
  const ACTOR_ROWS = [
    '..HHHHHHHH..',
    '.HHHHHHHHHH.',
    '.HHSSSSSSHH.',
    '.HSSEWSEWSH.',
    '..HSSSSSSH..',
    '...HSSSSH...',
    '....CCCC....',
    '..AACCCCAA..',
    '.AACCCCCCAA.',
    '.AACCCCCCAA.',
    '..KKKKKKKK..',
    '..LLL..LLL..',
    '..LLL..LLL..',
    '..BBB..BBB..',
    '.BBBB..BBBB.',
    '.kkkk..kkkk.'
  ];
  const ACTOR_W = 14, ACTOR_H = 18; // sprite + contour d'1 px tout autour
  const SPRITE_CACHE = {};
  // Sprite pré-rendu UNE fois (contour noir, ombrage, reflet dans les yeux), puis blitté net.
  function actorSprite(color, accent, hair, pal) {
    const key = color + '|' + accent + '|' + hair + '|' + (pal ? JSON.stringify(pal) : '');
    if (SPRITE_CACHE[key]) return SPRITE_CACHE[key];
    const c = document.createElement('canvas');
    c.width = ACTOR_W; c.height = ACTOR_H;
    const g = c.getContext('2d');
    const filled = (rx, ry) => ry >= 0 && ry < ACTOR_ROWS.length && rx >= 0 && rx < ACTOR_ROWS[ry].length && ACTOR_ROWS[ry][rx] !== '.';
    const shade = (col, f) => { // assombrit une couleur hex de facteur f (0..1)
      const n = parseInt(col.slice(1), 16);
      const r = Math.round(((n >> 16) & 255) * f), gr = Math.round(((n >> 8) & 255) * f), b = Math.round((n & 255) * f);
      return 'rgb(' + r + ',' + gr + ',' + b + ')';
    };
    // 1) Contour noir autour de la silhouette
    g.fillStyle = '#0b1220';
    for (let ry = 0; ry < ACTOR_ROWS.length; ry++) for (let rx = 0; rx < ACTOR_ROWS[ry].length; rx++) {
      if (!filled(rx, ry)) continue;
      if (!filled(rx - 1, ry)) g.fillRect(rx - 1 + 1, ry + 1, 1, 1);
      if (!filled(rx + 1, ry)) g.fillRect(rx + 1 + 1, ry + 1, 1, 1);
      if (!filled(rx, ry - 1)) g.fillRect(rx + 1, ry - 1 + 1, 1, 1);
      if (!filled(rx, ry + 1)) g.fillRect(rx + 1, ry + 1 + 1, 1, 1);
    }
    // 2) Couleurs + ombrage (côté droit plus sombre, reflet blanc dans les yeux)
    for (let ry = 0; ry < ACTOR_ROWS.length; ry++) for (let rx = 0; rx < ACTOR_ROWS[ry].length; rx++) {
      const ch = ACTOR_ROWS[ry][rx]; if (ch === '.') continue;
      const base = { H: hair, S: '#f0c49a', E: '#1a2333', W: '#ffffff', C: color, A: accent, K: shade(accent, .55), L: '#2b3a52', B: '#4b5563' };
      let col = (pal && pal[ch]) || base[ch] || '#181c24';
      if (ch === 'S' && rx >= 6) col = shade(col, .82);           // joue ombrée
      if (ch === 'H' && ry <= 1 && rx >= 3 && rx <= 6) col = shade(hair, 1.35); // reflet de cheveux
      if (ch === 'C' && !filled(rx + 1, ry)) col = shade(col, .78);     // côté droit de la tunique
      if (ch === 'C' && ry === 6) col = shade(col, 1.18);               // épaules éclairées
      if (ch === 'A' && !filled(rx - 1, ry)) col = shade(col, .8);      // bras ombré
      if (ch === 'B' && ry === 14) col = shade('#4b5563', 1.2);         // dessus de botte
      g.fillStyle = col;
      g.fillRect(rx + 1, ry + 1, 1, 1);
    }
    SPRITE_CACHE[key] = c;
    return c;
  }
  function pixelActor(x, y, color, accent, scale = 3, facing = 1, skinId) {
    const px = Math.max(2, Math.round(scale * 0.8));
    const hair = SKIN_HAIR[skinId] || '#30251f';
    const spr = actorSprite(color, accent, hair, SKIN_PAL[skinId]);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(x), Math.round(y));
    if (facing < 0) ctx.scale(-1, 1);
    ctx.drawImage(spr, -6 * px - px, -7 * px - px, spr.width * px, spr.height * px);
    ctx.translate(-px, -px); // accessoires alignes comme dans l'apercu
    drawSkinDeco(ctx, skinId, px);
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
    // Éclairage de scène : clair au centre, sombre dans les coins (profondeur).
    {
      const cx = ARENA.x + ARENA.w / 2, cy = ARENA.y + ARENA.h / 2;
      const rg = g.createRadialGradient(cx, cy, 160, cx, cy, ARENA.w * 0.72);
      rg.addColorStop(0, 'rgba(255,255,255,.06)');
      rg.addColorStop(.55, 'rgba(0,0,0,0)');
      rg.addColorStop(1, 'rgba(2,6,23,.34)');
      g.fillStyle = rg;
      g.fillRect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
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

