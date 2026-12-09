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
