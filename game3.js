  function draw(dt) {
    ctx.save();
    if (shake.t > 0) ctx.translate((Math.random()-.5) * shake.amp, (Math.random()-.5) * shake.amp);

    ctx.fillStyle = '#17251d'; ctx.fillRect(-20, -20, W + 40, H + 40);
    // Caméra : le monde (2400×1600) est plus grand que l'écran.
    updateCam();
    ctx.translate(-cam.x, -cam.y);
    const mapStyle = MAPS.find(m => m.id === (S?.mapId || selectedMapId)) || MAPS[0];
    ctx.drawImage(getBackground(mapStyle.id + floorSuffix()), -20, -20);
    // Toits : léger assombrissement + rappel des règles.
    if (S && S.floor > 0) {
      ctx.fillStyle = 'rgba(2,6,23,.28)'; ctx.fillRect(-20, -20, ARENA.w + 40, ARENA.h + 40);
      ctx.font = 'bold 14px monospace'; ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(226,232,240,.8)';
      ctx.fillText('🪜 TOITS : saute de mur en mur 🦘 — touche C pour descendre', cam.x + 14, cam.y + 24);
    }
    // Escaliers vers les toits (au sol uniquement, appuyés contre les murs).
    if (S && !(S.floor > 0)) for (const st of stairsFor(S.mapId)) {
      ctx.save(); ctx.translate(st.x, st.y);
      ctx.fillStyle = '#3f2d1d'; ctx.fillRect(-22, -22, 44, 44);
      ctx.fillStyle = '#5a3f28'; ctx.fillRect(-19, -19, 38, 38);
      ctx.strokeStyle = '#c9a26a'; ctx.lineWidth = 3;
      for (let i = -14; i <= 14; i += 7) { ctx.beginPath(); ctx.moveTo(-14, i); ctx.lineTo(14, i); ctx.stroke(); }
      ctx.fillStyle = '#a3e635';
      ctx.beginPath();
      ctx.moveTo(0, -30); ctx.lineTo(-8, -20); ctx.lineTo(8, -20);
      ctx.fill();
      ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center';
      ctx.fillText('TOITS', 0, 34);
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

    // Power-ups solo (au sol)
    if (S && !S.mp) {
      for (const pu of S.powerups) {
        const def = POWERUPS.find(q => q.id === pu.id);
        const bob = Math.sin(S.t * 4 + pu.x) * 3;
        ctx.font = '22px system-ui';
        ctx.textAlign = 'center';
        ctx.fillText(def.e, pu.x, pu.y + bob + 8);
        ctx.strokeStyle = def.c; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(pu.x, pu.y + bob, 16 + Math.sin(S.t * 6) * 2, 0, Math.PI * 2); ctx.stroke();
      }
      // Indicateurs de buffs actifs
      const buffs = [];
      if (S.shieldT > 0) buffs.push(['🛡️ ' + Math.ceil(S.shieldT) + 's', '#67e8f9']);
      if (S.dblxpT > 0) buffs.push(['⭐ ' + Math.ceil(S.dblxpT) + 's', '#fde047']);
      if (S.magnetT > 0) buffs.push(['🧲 ' + Math.ceil(S.magnetT) + 's', '#f472b6']);
      if (S.rapidT > 0) buffs.push(['⚡ ' + Math.ceil(S.rapidT) + 's', '#a3e635']);
      ctx.textAlign = 'left'; ctx.font = 'bold 12px system-ui';
      buffs.forEach((b, i) => { ctx.fillStyle = b[1]; ctx.fillText(b[0], cam.x + 12, cam.y + 46 + i * 17); });
    }

    // Scoreboard PvP (haut centre)
    if (S && S.mp && S.players.length >= 2) {
      const sorted = [...S.players].sort((a, b) => (b.kills || 0) - (a.kills || 0));
      ctx.textAlign = 'center';
      ctx.font = 'bold 12px system-ui';
      const bw = 230, bx = cam.x + W / 2 - bw / 2;
      ctx.fillStyle = 'rgba(8,13,24,.72)';
      ctx.fillRect(bx, cam.y + 8, bw, 18 + sorted.length * 16);
      ctx.strokeStyle = 'rgba(250,204,21,.4)'; ctx.lineWidth = 1;
      ctx.strokeRect(bx, cam.y + 8, bw, 18 + sorted.length * 16);
      ctx.fillStyle = '#facc15';
      ctx.fillText('⚔ SCORE', cam.x + W / 2, cam.y + 21);
      sorted.forEach((p, i) => {
        const isMe = p.id === (S.localPid || 'me');
        ctx.fillStyle = p.dead ? '#64748b' : (isMe ? '#67e8f9' : '#e2e8f0');
        ctx.fillText((i + 1) + '. ' + (p.name || 'Joueur') + (p.dead ? ' ☠' : '') + ' — ' + (p.kills || 0) + ' kill' + ((p.kills || 0) > 1 ? 's' : ''), cam.x + W / 2, cam.y + 37 + i * 16);
      });
    }

    // Bulles de taunt
    if (S) for (const pid of Object.keys(tauntBubbles)) {
      const tb = tauntBubbles[pid];
      if (tb.t <= 0) { delete tauntBubbles[pid]; continue; }
      let px, py;
      if (pid === 'me' && !(S.mp && S.localPid)) { px = S.px; py = S.py; }
      else { const p = (S.players || []).find(q => q.id === pid); if (!p) { tb.t -= dt; continue; } px = p.x; py = p.y; }
      ctx.font = '20px system-ui'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(8,13,24,.75)';
      const tw = 30;
      ctx.fillRect(px - tw / 2, py - 58, tw, 24);
      ctx.fillText(tb.e, px, py - 40);
      tb.t -= dt;
    }

    // Joueurs (multi)
    if (S.mp) {
      for (const p of S.players) {
        if (p.dead || ((p.floor || 0) !== (S.floor || 0) && p.id !== (S.localPid || 'me'))) continue; // pas la même étage → invisible
        const isMe = p.id === (S.localPid || 'me');
        const skin = isMe ? getSkin() : SKINS[0];
        const otherSkin = getSkin(p.skin || 'cyan');
        // Sur les toits : ombre décalée pour donner l'impression d'être SUR le mur.
        if ((p.floor || 0) > 0) {
          ctx.fillStyle = 'rgba(0,0,0,.35)';
          ctx.beginPath(); ctx.ellipse(p.x + 8, p.y + 18, 13, 6, 0, 0, 7); ctx.fill();
        }
        pixelActor(p.x, p.y, isMe ? skin.body : otherSkin.body, isMe ? skin.accent : otherSkin.accent, 4, 1, isMe ? save.equippedSkin : (p.skin || 'cyan'));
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
      else if (save.runs === 0 && S.enemies.length) { let target = S.enemies[0], best = Infinity; for (const enemy of S.enemies) { const d = Math.hypot(enemy.x-S.px, enemy.y-S.py); if (d < best) { best=d; target=enemy; } } ang = Math.atan2(target.y-S.py,target.x-S.px); }
      else if (S.lastShotAng !== undefined) ang = S.lastShotAng; // l'arme suit la vraie visee
      else ang = Math.atan2(mouse.y + cam.y - S.py, mouse.x + cam.x - S.px);
      const skin = getSkin();
      // Sur les toits : ombre décalée pour donner l'impression d'être SUR le mur.
      if (S.floor > 0) {
        ctx.fillStyle = 'rgba(0,0,0,.35)';
        ctx.beginPath(); ctx.ellipse(S.px + 8, S.py + 18, 13, 6, 0, 0, 7); ctx.fill();
      }
      // Halo lumineux sous le joueur (plus lisible et plus joli).
      const glow = ctx.createRadialGradient(S.px, S.py + 6, 4, S.px, S.py + 6, 30);
      glow.addColorStop(0, 'rgba(255,255,255,.22)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(S.px, S.py + 6, 30, 0, 7); ctx.fill();
      pixelActor(S.px, S.py, S.dashing > 0 ? '#a5f3fc' : skin.body, skin.accent, 4, Math.cos(ang) >= 0 ? 1 : -1, save.equippedSkin);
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
    // Vignette douce (profondeur visuelle).
    const vig = ctx.createRadialGradient(W / 2, H / 2, H * .45, W / 2, H / 2, H * .95);
    vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(2,6,23,.38)');
    ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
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
    // ---- Guide gemmes : comment les gagner, à quoi elles servent ----
    const guide = document.createElement('div');
    guide.style.cssText = 'width:100%;text-align:left;background:rgba(34,211,238,.07);border:1px solid rgba(34,211,238,.35);border-radius:12px;padding:12px 16px;font-size:13px;line-height:1.7;color:#cbd5e1;';
    guide.innerHTML =
      '<b style="color:#67e8f9;font-size:15px;">💎 LES GEMMES, C\'EST QUOI ?</b><br>' +
      'Les gemmes achètent les objets 💎 <b style="color:#f472b6;">LÉGENDAIRES</b> (en bas de la boutique : skins, effets, finition or, arme à plasma) et peuvent aussi <b style="color:#67e8f9;">remplacer l\'or</b> sur toutes les autres offres (1 💎 = 8 💰) !<br>' +
      '<b style="color:#fbbf24;">Comment en gagner :</b><br>' +
      '• ✅ <b>Défis du jour</b> : +2 à +3 💎 chacun (éliminations, parties, or récolté — solo)<br>' +
      '• 🗓️ <b>Défis de la semaine</b> : +8 à +10 💎 (victoires PvP, vague 10)<br>' +
      '• 🎁 <b>Récompense du jour</b> (bouton du menu) : des gemmes tous les 3 jours de série<br>' +
      '• 📦 <b>Caisses surprise</b> en partie : +1 💎 par caisse détruite<br>' +
      '<span style="color:#94a3b8;">⚠️ Les gemmes bleues ramassées en jeu donnent de l\'XP, pas des gemmes de monnaie.</span>';
    list.appendChild(guide);
    // ---- Rotations : chaque heure (petit), 12 h (gros) ----
    const fmt = s => Math.floor(s / 3600) + 'h ' + String(Math.floor((s % 3600) / 60)).padStart(2, '0') + 'm ' + String(Math.floor(s % 60)).padStart(2, '0') + 's';
    const openH = hourSlot(), openB = bigSlot();
    const tick = () => {
      const eh = document.getElementById('shop-timer-h');
      if (eh) eh.textContent = 'Nouvelles petites armes dans : ' + fmt(shopSecondsLeft('h'));
      const eb = document.getElementById('shop-timer-b');
      if (eb) eb.textContent = 'Grosses armes suivantes dans : ' + fmt(shopSecondsLeft('12h'));
      if ((hourSlot() !== openH || bigSlot() !== openB) && !document.getElementById('shop').classList.contains('hidden')) openShop();
    };
    const rotHead = document.createElement('div');
    rotHead.style.width = '100%';
    rotHead.innerHTML = `<h3 style="color:#a3e635;">⚡ PETITES OFFRES — CHAQUE HEURE</h3><p class="stats" id="shop-timer-h"></p>`;
    list.appendChild(rotHead);
    const bigHead = document.createElement('div');
    bigHead.style.width = '100%';
    bigHead.innerHTML = `<h3 style="color:#fb923c;">💥 GROSSES OFFRES — TOUTES LES 12 H</h3><p class="stats" id="shop-timer-b"></p>`;
    list.appendChild(bigHead);
    // Cartes des deux sections (les petites d'abord, insérées avant le bloc "grosses").
    const shopCard = (it) => {
      const isWeapon = WEAPONS.some(w => w.id === it.id);
      const isSkin = SKINS.some(s => s.id === it.id);
      const owned = isWeapon ? save.unlockedWeapons.includes(it.id) : isSkin ? save.unlockedSkins.includes(it.id) : save.unlockedTrailSkins.includes(it.id);
      const d = document.createElement('div'); d.className = 'card'; d.tabIndex = 0; d.setAttribute('role', 'button');
      if (owned) d.style.opacity = '.75';
      const isLeg = LEGENDARY_ITEMS.some(l => l.id === it.id);
      const legPrice = isLeg ? (LEGENDARY_ITEMS.find(l => l.id === it.id) || {}).price || 0 : 0;
      const priceTxt = owned ? 'Possédé' : isLeg ? '💎 ' + legPrice + ' gemmes' : '💰 ' + it.cost + ' or <i style="color:#67e8f9;">ou 💎 ' + Math.ceil(it.cost / 8) + '</i>';
      const statTxt = isWeapon ? '<br>⚔ Dégâts : ' + it.damage + (it.fireCd ? ' • ⏱ ' + it.fireCd + 's' : '') : '';
      d.title = it.desc + (isWeapon ? ' — Dégâts ' + it.damage : '');
      d.innerHTML = `<b><i class="swatch" style="background:${it.body || it.color || '#e2e8f0'};"></i>${it.name}</b><span>${it.desc}${statTxt}<br><br>${priceTxt}<br>${owned ? '✅ Dans ton inventaire' : '👉 Clique pour acheter'}</span>`;
      try { d.insertBefore(previewCanvas(isWeapon ? 'weapon' : isSkin ? 'skin' : 'trail', it, it.id), d.firstChild); } catch (e) {}
      const act = () => { if (owned) return; buyRot(it); };
      d.onclick = act; d.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
      return d;
    };
    for (const it of shopBigRotation()) list.appendChild(shopCard(it));
    const hourWrap = document.createElement('div');
    hourWrap.style.cssText = 'width:100%;display:contents;';
    for (const it of shopRotation()) hourWrap.appendChild(shopCard(it));
    list.insertBefore(hourWrap, bigHead); // petites offres AVANT le bloc grosses
    tick();
    clearInterval(window.__shopTimer);
    window.__shopTimer = setInterval(tick, 1000);
    const buyRot = (it) => {
      const grant = (lk) => { save[lk].push(it.id); if (lk === 'unlockedWeapons') save.equippedWeapon = it.id; if (lk === 'unlockedSkins') save.equippedSkin = it.id; if (lk === 'unlockedTrailSkins') save.equippedTrailSkin = it.id; };
      const rotKey = () => WEAPONS.some(w => w.id === it.id) ? 'unlockedWeapons' : SKINS.some(s => s.id === it.id) ? 'unlockedSkins' : 'unlockedTrailSkins';
      const gp = Math.ceil(it.cost / 8);
      let paid = null;
      const isLegBuy = !!(LEGENDARY_ITEMS.find(l => l.id === it.id));
      if (it.cur === 'gem' && isLegBuy) {
        const price = (LEGENDARY_ITEMS.find(l => l.id === it.id) || {}).price || 0;
        if ((save.gems || 0) < price) return;
        save.gems -= price; paid = price + ' 💎';
        grantLegendary(LEGENDARY_ITEMS.find(l => l.id === it.id) || it);
      } else if (save.gold >= it.cost) {
        save.gold -= it.cost; paid = it.cost + ' 💰'; grant(rotKey());
      } else if ((save.gems || 0) >= gp) {
        save.gems -= gp; paid = gp + ' 💎'; grant(rotKey());
      } else {
        return alert('Pas assez de ressources ! Il te faut ' + it.cost + ' 💰 ou ' + gp + ' 💎.');
      }
      save.purchaseLog.unshift(`[${new Date().toLocaleString('fr-FR')}] ${it.name} (${paid})`);
      save.purchaseLog = save.purchaseLog.slice(0, 30);
      persist(); sfx.buy(); openShop();
    };
    // ---- Légendaires (gemmes) ----
    const legHead = document.createElement('h3'); legHead.textContent = '💎 LÉGENDAIRES'; legHead.style.width = '100%'; legHead.style.color = '#f472b6'; list.appendChild(legHead);
    for (const it of LEGENDARY_ITEMS) {
      const owned = legendaryOwned(it.id);
      const d = document.createElement('div'); d.className = 'card'; d.tabIndex = 0; d.setAttribute('role', 'button');
      d.innerHTML = `<b>${it.name}</b><span>${it.desc}<br><br>${owned ? 'Possédé — équipé' : '💎 ' + it.price + ' gemmes'}</span>`;
      try { d.insertBefore(previewCanvas('legend', it, it.id), d.firstChild); } catch (e) {}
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
    { id: 'lg_void', name: 'Skin Néant', kind: 'skin', price: 30, cur: 'gem', desc: 'Skin légendaire • corps d’obsidienne, liseré violet' },
    { id: 'lg_candy', name: 'Skin Bonbon', kind: 'skin', price: 30, cur: 'gem', desc: 'Skin légendaire • rose sucré, liseré jaune' },
    { id: 'lg_rainbow', name: 'Effet Arc-en-ciel', kind: 'trail', price: 35, cur: 'gem', desc: 'Effet de tir légendaire • couleurs animées' },
    { id: 'lg_frost', name: 'Effet Blizzard', kind: 'trail', price: 20, cur: 'gem', desc: 'Effet de tir légendaire • traînée de glace' },
    { id: 'lg_fire', name: 'Effet Flammes', kind: 'trail', price: 20, cur: 'gem', desc: 'Effet de tir légendaire • traînée de feu' },
    { id: 'lg_shiny', name: 'Finition Or massif', kind: 'wskin', price: 25, cur: 'gem', desc: 'Finition d’arme légendaire • tout en or' },
    { id: 'plasma', name: 'Arme à plasma', kind: 'weapon', price: 60, cur: 'gem', desc: 'Arme légendaire • boules d’énergie lentes' },
  ];
  const RAINBOW = ['#f87171', '#fbbf24', '#a3e635', '#22d3ee', '#a78bfa', '#f472b6'];
  // Une nouvelle sélection chaque jour (minuit UTC, identique pour tous les joueurs).
  function shopSlot() { return Math.floor(Date.now() / 86400000); }
  function hourSlot() { return Math.floor(Date.now() / 3600000); }
  function bigSlot() { return Math.floor(Date.now() / 43200000); } // toutes les 12 h
  const pickFrom = (rng, pool, n) => {
    const picks = []; const used = new Set();
    while (picks.length < n && used.size < pool.length) {
      const it = pool[Math.floor(rng() * pool.length)];
      if (used.has(it.id)) continue;
      used.add(it.id); picks.push(it);
    }
    return picks;
  };
  // PETITES OFFRES : pas chères, renouvelées CHAQUE HEURE.
  function shopRotation() {
    const rng = seededRng('shopH-' + hourSlot());
    const cheap = [...WEAPONS.filter(w => w.cost > 0 && w.cost <= 300), ...SKINS.filter(s => s.cost > 0 && s.cost <= 300), ...TRAIL_SKINS.filter(s => s.cost > 0 && s.cost <= 300)];
    return pickFrom(rng, cheap, 4);
  }
  // GROSSES OFFRES : armes/skins chers, toutes les 12 HEURES.
  function shopBigRotation() {
    const rng = seededRng('shopB-' + bigSlot());
    const pricey = [...WEAPONS.filter(w => w.cost > 300), ...SKINS.filter(s => s.cost > 400)];
    return pickFrom(rng, pricey, 2);
  }
  function shopSecondsLeft(unit) {
    const ms = unit === 'h' ? 3600000 : unit === '12h' ? 43200000 : 86400000;
    const slot = unit === 'h' ? hourSlot() : unit === '12h' ? bigSlot() : shopSlot();
    return Math.max(0, Math.ceil(((slot + 1) * ms - Date.now()) / 1000));
  }
  function legendaryOwned(id) { return save.unlockedLegendary.includes(id); }
  function grantLegendary(it) {
    if (!legendaryOwned(it.id)) save.unlockedLegendary.push(it.id);
    if (it.kind === 'skin') save.equippedSkin = it.id;
    if (it.kind === 'trail') save.equippedTrailSkin = it.id;
    if (it.kind === 'wskin') save.equippedWeaponSkin = it.id;
    if (it.kind === 'weapon' && !save.unlockedWeapons.includes(it.id)) { save.unlockedWeapons.push(it.id); save.equippedWeapon = it.id; }
  }
  // Patch des getters pour les légendaires.
  const LG_SKINS = {
    lg_golden: { name: 'Doré Royal', body: '#fbbf24', accent: '#fde68a' },
    lg_void: { name: 'Néant', body: '#1e1b4b', accent: '#7c3aed' },
    lg_candy: { name: 'Bonbon', body: '#f472b6', accent: '#fde047' },
  };
  const _getSkin = getSkin;
  getSkin = function (id) {
    const lid = id || save.equippedSkin;
    if (LG_SKINS[lid]) return { id: lid, ...LG_SKINS[lid] };
    return _getSkin(id);
  };
  const LG_TRAILS = { lg_frost: '#93c5fd', lg_fire: '#f97316' };
  const _getTrailSkin = getTrailSkin;
  getTrailSkin = function (id) {
    const lid = id || save.equippedTrailSkin;
    if (lid === 'lg_rainbow') return { id: 'lg_rainbow', name: 'Arc-en-ciel', color: RAINBOW[Math.floor(Date.now() / 120) % RAINBOW.length] };
    if (LG_TRAILS[lid]) return { id: lid, name: lid === 'lg_frost' ? 'Blizzard' : 'Flammes', color: LG_TRAILS[lid] };
    return _getTrailSkin(id);
  };
  const _getWeaponSkin = getWeaponSkin;
  getWeaponSkin = function (id) {
    if ((id || save.equippedWeaponSkin) === 'lg_shiny') return { id: 'lg_shiny', name: 'Or massif', color: '#fbbf24', accent: '#fde68a' };
    return _getWeaponSkin(id);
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

  // ---- Aperçus dessinés partagés (inventaire + boutique) — version soignée ----
  const PREVIEW_SIZE = 84;
  const SKIN_ROWS = ACTOR_ROWS;
  // Fond commun : dégradé sombre + projecteur + sol
  function previewBackdrop(g) {
    const bg = g.createLinearGradient(0, 0, 0, PREVIEW_SIZE);
    bg.addColorStop(0, '#1c2a44'); bg.addColorStop(1, '#0b1220');
    g.fillStyle = bg; g.fillRect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
    const spot = g.createRadialGradient(PREVIEW_SIZE / 2, 26, 4, PREVIEW_SIZE / 2, 30, 52);
    spot.addColorStop(0, 'rgba(148,197,255,.30)'); spot.addColorStop(1, 'rgba(148,197,255,0)');
    g.fillStyle = spot; g.fillRect(0, 0, PREVIEW_SIZE, PREVIEW_SIZE);
    g.fillStyle = 'rgba(0,0,0,.30)';
    g.beginPath(); g.ellipse(PREVIEW_SIZE / 2, PREVIEW_SIZE - 12, 20, 5, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(148,163,184,.35)'; g.lineWidth = 2;
    g.strokeRect(1, 1, PREVIEW_SIZE - 2, PREVIEW_SIZE - 2);
  }
  function drawActorPreview(g, color, accent, ox, oy, px, skinId) {
    const hair = (typeof SKIN_HAIR !== 'undefined' && SKIN_HAIR[skinId]) || '#30251f';
    if (typeof actorSprite === 'function') {
      const spr = actorSprite(color, accent, hair, (typeof SKIN_PAL !== 'undefined' && SKIN_PAL[skinId]) || undefined);
      g.save(); g.imageSmoothingEnabled = false;
      g.drawImage(spr, ox, oy, spr.width * px, spr.height * px);
      g.restore();
    } else {
      for (let ry = 0; ry < SKIN_ROWS.length; ry++) for (let rx = 0; rx < SKIN_ROWS[ry].length; rx++) {
        const ch = SKIN_ROWS[ry][rx]; if (ch === '.') continue;
        g.fillStyle = ch === 'H' ? hair : ch === 'S' ? '#f0c49a' : ch === 'E' ? '#172033' : ch === 'C' ? color : ch === 'A' ? accent : ch === 'L' ? '#273449' : '#171717';
        g.fillRect(ox + rx * px, oy + ry * px, px, px);
      }
    }
    if (typeof drawSkinDeco === 'function') { g.save(); g.translate(ox + 6 * px, oy + 7 * px); drawSkinDeco(g, skinId, px); g.restore(); }
  }
  function drawGunPreview(g, color, accent, kind, wid) {
    g.save();
    g.translate(PREVIEW_SIZE / 2 - 12, PREVIEW_SIZE / 2 + 2);
    g.scale(1.9, 1.9);
    // Ombre portée de l'arme
    g.save(); g.translate(1.5, 2); g.globalAlpha = .35; g.fillStyle = '#000';
    g.fillStyle = '#000'; g.fillRect(4, -2, 22, 4); g.restore();
    g.fillStyle = color; g.strokeStyle = accent; g.lineWidth = 1.5;
    if (kind === 'melee') {
      const L = wid === 'hammer' || wid === 'axe' ? 18 : 16;
      g.fillStyle = '#7c5a3a'; g.fillRect(4, -1.5, L, 3);
      g.fillStyle = color;
      if (wid === 'axe') { g.beginPath(); g.moveTo(4 + L - 5, -8); g.lineTo(4 + L + 7, -2); g.lineTo(4 + L + 7, 2); g.lineTo(4 + L - 5, 8); g.closePath(); g.fill(); g.strokeStyle = accent; g.stroke(); }
      else if (wid === 'hammer') { g.fillRect(4 + L - 2, -7, 10, 14); g.strokeStyle = accent; g.strokeRect(4 + L - 2, -7, 10, 14); }
      else if (wid === 'scythe') { g.beginPath(); g.arc(4 + L, -2, 9, -2.2, 0.4); g.stroke(); g.fillStyle = color; g.fillRect(4 + L - 1, -6, 3, 9); }
      else if (wid === 'katana') { g.fillRect(4 + L - 2, -1.5, 12, 3); g.fillStyle = accent; g.fillRect(4 + L - 4, -3, 2, 6); }
      else { g.fillRect(4 + L, -2, 8, 4); g.beginPath(); g.moveTo(4 + L, -2); g.lineTo(4 + L + 4, 0); g.lineTo(4 + L, 2); g.fill(); }
    } else {
      const L = wid === 'sniper' ? 26 : (wid === 'rifle' || wid === 'smg' || wid === 'plasma') ? 20 : 14;
      g.fillRect(4, -2, L, 4);
      g.fillStyle = accent;
      g.fillRect(4 + L * 0.45, 1, 4, 6);
      g.fillRect(4 + L * 0.3, -5, 5, 3);
      if (wid === 'shotgun') g.fillRect(4, -4, L * 0.7, 2);
      if (wid === 'xbow') { g.beginPath(); g.moveTo(4 + L, -8); g.lineTo(4 + L, 8); g.stroke(); }
      if (wid === 'plasma') { g.fillStyle = '#c4b5fd'; g.beginPath(); g.arc(4 + L, 0, 3, 0, 7); g.fill(); }
    }
    g.restore();
  }
  // kind : 'weapon' | 'skin' | 'wskin' | 'trail' | 'legend'
  function previewCanvas(kind, def, id, emoji) {
    const c = document.createElement('canvas');
    c.width = PREVIEW_SIZE; c.height = PREVIEW_SIZE; c.className = 'inv-preview';
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    previewBackdrop(g);
    try {
      if (kind === 'skin') drawActorPreview(g, (def && def.body) || '#22d3ee', (def && def.accent) || '#155e75', 10, 1, 4.5, id);
      else if (kind === 'wskin') drawGunPreview(g, (def && def.color) || '#e2e8f0', (def && def.accent) || '#64748b', 'gun', 'rifle');
      else if (kind === 'trail') {
        for (let i = 0; i < 5; i++) {
          g.globalAlpha = 1 - i * 0.18;
          g.fillStyle = (def && def.color) || '#fde68a';
          g.beginPath(); g.arc(16 + i * 11, 42 + Math.sin(i) * 12, 7 - i * 0.9, 0, 7); g.fill();
        }
        g.globalAlpha = 1;
      }
      else if (kind === 'weapon') drawGunPreview(g, '#e2e8f0', '#64748b', (def && def.kind) || 'gun', id);
      else if (typeof LG_SKINS !== 'undefined' && LG_SKINS[id]) { const lg = LG_SKINS[id]; drawActorPreview(g, lg.body, lg.accent, 10, 1, 4.5, id); }
      else if (id === 'lg_rainbow') { for (let i = 0; i < 6; i++) { g.fillStyle = RAINBOW[i]; g.beginPath(); g.arc(13 + i * 10, 42 + Math.sin(i) * 12, 7 - i * 0.5, 0, 7); g.fill(); } }
      else if (id === 'lg_frost' || id === 'lg_fire') { const tc = id === 'lg_frost' ? '#93c5fd' : '#f97316'; for (let i = 0; i < 5; i++) { g.globalAlpha = 1 - i * 0.18; g.fillStyle = tc; g.beginPath(); g.arc(16 + i * 11, 42 + Math.sin(i) * 12, 7 - i * 0.9, 0, 7); g.fill(); } g.globalAlpha = 1; }
      else if (id === 'lg_shiny') drawGunPreview(g, '#fbbf24', '#fde68a', 'gun', 'rifle');
      else if (def && def.body) drawActorPreview(g, def.body, def.accent || '#155e75', 10, 1, 4.5, id);
      else if (def && def.kind === 'weapon') drawGunPreview(g, '#c4b5fd', '#7c3aed', 'gun', 'plasma');
      else if (def && def.kind === 'trail') {
        const cols = ['#f87171', '#fbbf24', '#a3e635', '#22d3ee', '#f472b6'];
        for (let i = 0; i < 5; i++) { g.fillStyle = cols[i]; g.beginPath(); g.arc(16 + i * 11, 42 + Math.sin(i) * 12, 7 - i * 0.9, 0, 7); g.fill(); }
      }
      else { g.font = '34px system-ui'; g.textAlign = 'center'; g.fillText(emoji || '💎', PREVIEW_SIZE / 2, PREVIEW_SIZE / 2 + 12); }
    } catch (e) {}
    return c;
  }

  function openInventory() {
    const ov = document.getElementById('inventory');
    if (!ov) return;
    const tabs = document.getElementById('inv-tabs');
    const list = document.getElementById('inv-list');
    let tab = tabs.dataset.tab || 'weapons';
    const TABS = [
      ['weapons', '🗡️ Armes', WEAPONS.map(w => ({ id: w.id, name: w.name, desc: w.desc + ' • Dégâts ' + w.damage, def: w, owned: save.unlockedWeapons.includes(w.id), equipped: save.equippedWeapon === w.id, eqKey: 'equippedWeapon', listKey: 'unlockedWeapons' }))],
      ['skins', '👤 Skins', SKINS.map(s => ({ id: s.id, name: s.name, desc: s.desc, def: s, owned: save.unlockedSkins.includes(s.id), equipped: save.equippedSkin === s.id, eqKey: 'equippedSkin', listKey: 'unlockedSkins' }))],
      ['wskins', '🔫 Finitions', WEAPON_SKINS.map(s => ({ id: s.id, name: s.name, desc: s.desc, def: s, owned: save.unlockedWeaponSkins.includes(s.id), equipped: save.equippedWeaponSkin === s.id, eqKey: 'equippedWeaponSkin', listKey: 'unlockedWeaponSkins' }))],
      ['trails', '✨ Effets', TRAIL_SKINS.map(s => ({ id: s.id, name: s.name, desc: s.desc, def: s, owned: save.unlockedTrailSkins.includes(s.id), equipped: save.equippedTrailSkin === s.id, eqKey: 'equippedTrailSkin', listKey: 'unlockedTrailSkins' }))],
      ['legend', '💎 Légendaires', LEGENDARY_ITEMS.map(it => ({ id: it.id, name: it.name, desc: it.desc, def: it, legendaryEmoji: it.emoji || '💎', owned: legendaryOwned(it.id), equipped: [save.equippedSkin, save.equippedTrailSkin, save.equippedWeaponSkin, save.equippedWeapon].includes(it.id), legendary: true }))],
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
      let items = TABS.find(t => t[0] === tab)[2];
      // Équipé d'abord, puis possédés, puis verrouillés.
      items = [...items].sort((a, b) => (b.equipped ? 2 : b.owned ? 1 : 0) - (a.equipped ? 2 : a.owned ? 1 : 0));
      for (const it of items) {
        const d = document.createElement('div');
        d.className = 'card'; d.tabIndex = 0; d.setAttribute('role', 'button');
        if (it.equipped) { d.style.borderColor = '#22d3ee'; d.style.boxShadow = '0 0 0 2px rgba(34,211,238,.45)'; }
        else if (it.owned) { d.style.borderColor = '#4ade80'; }
        else { d.style.opacity = '.55'; }
        d.title = it.desc;
        d.innerHTML = `<b>${it.name}${it.legendary ? ' 💎' : ''}</b><span>${it.desc}<br><br>${it.equipped ? '✅ ÉQUIPÉ — clic pour retirer' : it.owned ? '🟢 CLIC POUR ÉQUIPER' : it.legendary ? '🛒 Achète-la en boutique : 💎 ' + ((it.def && it.def.price) || '?') : '🔒 Non possédé — va en boutique'}</span>`;
        try { d.insertBefore(previewCanvas(tab === 'skins' ? 'skin' : tab === 'wskins' ? 'wskin' : tab === 'trails' ? 'trail' : tab === 'weapons' ? 'weapon' : 'legend', it.def, it.id, it.legendaryEmoji), d.firstChild); } catch (e) {}
        const act = () => {
          if (it.legendary) {
            if (it.owned) { grantLegendary(it); showEquipToast('✅ ' + it.name + ' équipé !'); }
            else { ov.classList.add('hidden'); openShop(); return; }
          } else if (it.owned) {
            if (!it.equipped) showEquipToast('✅ ' + it.name + ' équipé !');
            save[it.eqKey] = it.id;
          }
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

  // Toast "équipé" dans l'inventaire.
  let equipToastT = null;
  function showEquipToast(msg) {
    const ov = document.getElementById('inventory');
    if (!ov) return;
    let t = document.getElementById('equip-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'equip-toast';
      ov.appendChild(t);
    }
    t.textContent = msg;
    t.classList.remove('hidden');
    t.style.animation = 'none'; void t.offsetWidth; t.style.animation = 'equipPop .5s ease';
    clearTimeout(equipToastT);
    equipToastT = setTimeout(() => t.classList.add('hidden'), 1600);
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
    // Feedback immédiat en jeu, sans attendre de rouvrir le panneau.
    if (typeof addText === 'function' && S && state === 'play') addText(S.px, S.py - 40, msg, '#67e8f9', 14);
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
        const xpPct = Math.min(100, Math.round(save.xp / save.xpNext * 100));
    const chRow = (ch, pr) => '<div class="mch"><span>' + ch.name + '</span><span><b>' + Math.min(ch.goal, pr) + '/' + ch.goal + '</b> <span style="color:#67e8f9;">+' + ch.reward + ' 💎</span>' + (pr >= ch.goal ? ' ✅' : '') + '</span></div>';
    const chCard = (t, list, prog) => '<div class="mcard"><h3>' + t + '</h3>' + list.map(ch => chRow(ch, prog[ch.id] || 0)).join('') + '</div>';
    document.getElementById('profile-stats').innerHTML =
      '<div class="mcard"><h3>' + title + '</h3>Niveau d\'arène : <b>' + save.metaLvl + '</b><div class="mbar"><i style="width:' + xpPct + '%"></i></div>XP : ' + save.xp + ' / ' + save.xpNext + '<br><span style="color:#64748b;">+5 PV et +5% dégâts permanents par niveau</span></div>' +
      '<div class="mcard"><h3>📊 Records</h3>Meilleure vague : <b>' + save.bestWave + '</b><br>Parties : <b>' + save.runs + '</b> • Éliminations : <b>' + save.totalKills + '</b><br>Or : <b>' + save.gold + ' 💰</b> • Gemmes : <b>' + (save.gems || 0) + ' 💎</b></div>' +
      '<div class="mcard"><h3>🧍 Équipement</h3>Arme : <b>' + getWeapon().name + '</b><br>Skin : <b>' + getSkin().name + '</b></div>' +
      chCard('🎯 Défis du jour (' + dDone + '/' + DAILY_CHALLENGES.length + ') • solo', DAILY_CHALLENGES, save.daily.prog) +
      chCard('🗓️ Défis de la semaine (' + wDone + '/' + WEEKLY_CHALLENGES.length + ')', WEEKLY_CHALLENGES, save.weekly.prog) +
      (save.history.length ? '<div class="mcard"><h3>🕘 Historique</h3>' + save.history.slice(0, 3).map(h => h.d + ' • ' + (h.mp ? 'PvP' : 'vague ' + h.wave) + (h.win ? ' 🏆' : '')).join('<br>') + '</div>' : '');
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
    document.getElementById('gameover').classList.add('hidden');
    document.getElementById('menu').classList.add('hidden');
    state = 'play'; paused = false;
    updateHud();
  };
  document.getElementById('btn-retry').onclick = () => { document.getElementById('gameover').classList.add('hidden'); startRun(); };
  // Revanche en multi : l'hôte relance, les invités suivent automatiquement.
  document.getElementById('btn-rematch').onclick = () => {
    if (net.mode !== 'host' || !S || !S.mp) return;
    document.getElementById('gameover').classList.add('hidden');
    document.getElementById('btn-start-mp').click();
  };
  document.getElementById('btn-menu').onclick = backToMenu;
  document.getElementById('btn-reset').onclick = () => {
    const ok = confirm('⚠️ ATTENTION\n\nTu vas perdre TOUTE ta progression :\nor, gemmes, skins, armes, niveaux et défis.\n\nCette action est IRRÉVERSIBLE. Confirmer ?');
    if (!ok) return;
    localStorage.removeItem(window.awSaveKey || 'arenaWarrior');
    save = JSON.parse(JSON.stringify(DEFAULT_SAVE));
    refreshMenu();
    alog('♻️ Progression réinitialisée');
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
    return { claimable, streak, gold: 100 + 50 * Math.min(streak, 7), gems: streak % 2 === 0 ? 2 + Math.floor(streak / 2) : 0 };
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
    else if (!S.mp) { const cx2 = ARENA.w / 2, cy2 = ARENA.h / 2; const sp = wallAt(cx2, cy2, 50) ? spawnPoint() : { x: cx2, y: cy2 }; S.px = sp.x; S.py = sp.y; spawnWave(); }
    state = 'play'; paused = false; updateHud();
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
    // Taunts (touches 1-4)
    if (['1', '2', '3', '4'].includes(e.key) && state === 'play' && S) doTaunt(e.key);
  });
  addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);
  cv.addEventListener('mousemove', e => { const r = cv.getBoundingClientRect(); mouse.x = (e.clientX - r.left) * W / r.width; mouse.y = (e.clientY - r.top) * H / r.height; });
  cv.addEventListener("mousedown", e => { if (e.button === 2) mouse.right = true; else mouse.down = true; });
  cv.addEventListener("contextmenu", e => e.preventDefault());
  addEventListener("mouseup", e => { mouse.down = false; if (e.button === 2) mouse.right = false; });
  addEventListener('mouseup', () => mouse.down = false);

  refreshMenu();
  requestAnimationFrame(loop);
