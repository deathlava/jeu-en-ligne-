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

