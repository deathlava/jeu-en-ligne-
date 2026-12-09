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

