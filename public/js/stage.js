(function () {
  // Resolve village slug from /v/:slug or ?village=...
  function getVillageSlug() {
    const m = location.pathname.match(/^\/v\/([^/]+)/);
    if (m) return decodeURIComponent(m[1]);
    return new URLSearchParams(location.search).get('village') || 'langtry-and-friends';
  }

  const villageSlug = getVillageSlug();
  const isEmbed = new URLSearchParams(location.search).get('embed') === '1';
  if (isEmbed) document.body.classList.add('is-embed');

  let appState = null;
  let catalog = null;
  let aiStatus = { ready: false };
  let joinUrl = `${location.origin}/join`;
  let ws = null;

  let activeDistrict = 0; // 0, 1, 2
  let isInterior = false;
  let autoCruise = false;
  let cruiseTimer = null;

  const charDomMap = new Map(); // id -> { panoEl, intEl, char, strollTimer, animTimers }
  let spotlightCharId = null;
  let spotlightTab = 'poses';
  let bannerTimer = null;

  // DOM refs
  const stageViewport = document.getElementById('stage-viewport');
  const panoramaTrack = document.getElementById('panorama-track');
  const panoLayer = document.getElementById('characters-layer-panorama');
  const intLayer = document.getElementById('characters-layer-interior');
  const partyTitleEl = document.getElementById('party-title');
  const partySubtitleEl = document.getElementById('party-subtitle');
  const guestCountEl = document.getElementById('guest-count');
  const emptyInviteEl = document.getElementById('empty-invite');
  const eventBannerEl = document.getElementById('event-banner');
  const santaSleighEl = document.getElementById('santa-sleigh');
  const frostyNpcEl = document.getElementById('frosty-npc');
  const btnCruise = document.getElementById('btn-cruise');
  const btnMusic = document.getElementById('btn-music');
  const btnPanLeft = document.getElementById('btn-pan-left');
  const btnPanRight = document.getElementById('btn-pan-right');
  const canvas = document.getElementById('fx-canvas');
  const ctx = canvas.getContext('2d');

  // Wire village-scoped QR & join URLs
  const qrSrc = `/api/qr?village=${encodeURIComponent(villageSlug)}`;
  document.getElementById('qr-thumb-img').src = qrSrc;
  document.getElementById('qr-big-img').src = qrSrc;
  const localJoinHref = villageSlug === 'langtry-and-friends' ? '/join' : `/v/${encodeURIComponent(villageSlug)}/join`;
  document.getElementById('link-add-kid').href = localJoinHref;
  document.getElementById('link-first-kid').href = localJoinHref;

  // =========================================================================
  // 1. 60fps Snowfall, Musical Notes, Sparkles & Snowball Canvas Engine
  // =========================================================================
  const snowflakes = [];
  const sparkles = [];
  const notes = [];
  const snowballs = [];

  function resizeCanvas() {
    const rect = stageViewport.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function targetFlakeCount() {
    const lvl = appState?.snowLevel || 'cozy';
    if (lvl === 'gentle') return 55;
    if (lvl === 'blizzard') return 220;
    return 115;
  }

  function makeFlake(randomY = false) {
    const w = stageViewport.clientWidth || 1280;
    const h = stageViewport.clientHeight || 720;
    const depth = 0.4 + Math.random() * 0.9;
    return {
      x: Math.random() * w,
      y: randomY ? Math.random() * h : -12,
      r: (1.8 + Math.random() * 3.1) * depth,
      vy: (0.45 + Math.random() * 0.95) * depth,
      vx: -0.35 + Math.random() * 0.7,
      wobble: Math.random() * Math.PI * 2,
      alpha: 0.45 + depth * 0.42,
    };
  }

  function worldXToViewportPercent(worldX) {
    if (isInterior) return 14 + ((worldX % 100) / 100) * 72;
    return worldX - activeDistrict * 100;
  }

  function spawnSparkleBurst(viewX, viewY, count = 24, palette = ['#ffe291', '#fff7e8', '#ff8c7a', '#8de8b0']) {
    if (viewX < -10 || viewX > 110) return;
    const w = stageViewport.clientWidth || 1280;
    const h = stageViewport.clientHeight || 720;
    const cx = (viewX / 100) * w;
    const cy = (viewY / 100) * h;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 1.6 + Math.random() * 4.2;
      sparkles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 1.2,
        life: 1,
        decay: 0.018 + Math.random() * 0.018,
        size: 3 + Math.random() * 5,
        color: palette[i % palette.length],
      });
    }
  }

  function spawnMusicalNotes(viewX, viewY, count = 8) {
    const w = stageViewport.clientWidth || 1280;
    const h = stageViewport.clientHeight || 720;
    const glyphs = ['♪', '♫', '🎸', '✨'];
    for (let i = 0; i < count; i++) {
      notes.push({
        x: ((viewX + (Math.random() - 0.5) * 16) / 100) * w,
        y: ((viewY - Math.random() * 8) / 100) * h,
        vy: -1.1 - Math.random() * 1.1,
        vx: (Math.random() - 0.5) * 0.9,
        life: 1,
        glyph: glyphs[i % glyphs.length],
      });
    }
  }

  function launchSnowball(fromViewX, fromViewY, toViewX, toViewY) {
    const w = stageViewport.clientWidth || 1280;
    const h = stageViewport.clientHeight || 720;
    snowballs.push({
      sx: (Math.max(5, Math.min(95, fromViewX)) / 100) * w,
      sy: ((fromViewY - 12) / 100) * h,
      tx: (Math.max(5, Math.min(95, toViewX)) / 100) * w,
      ty: ((toViewY - 10) / 100) * h,
      t: 0,
      arc: 70 + Math.random() * 70,
    });
  }

  function tickFx() {
    const w = stageViewport.clientWidth || 1280;
    const h = stageViewport.clientHeight || 720;
    ctx.clearRect(0, 0, w, h);

    const desired = isInterior ? 16 : targetFlakeCount();
    while (snowflakes.length < desired) snowflakes.push(makeFlake(true));
    if (snowflakes.length > desired) snowflakes.length = desired;

    const windBoost = appState?.snowLevel === 'blizzard' ? 1.8 : 0.35;

    for (const f of snowflakes) {
      f.wobble += 0.025;
      f.x += f.vx + Math.sin(f.wobble) * 0.55 + windBoost * 0.4;
      f.y += f.vy * (appState?.snowLevel === 'blizzard' ? 1.7 : 1);
      if (f.y > h + 14) {
        f.y = -10;
        f.x = Math.random() * w;
      }
      if (f.x > w + 14) f.x = -10;
      if (f.x < -14) f.x = w + 10;

      ctx.beginPath();
      ctx.fillStyle = `rgba(255, 252, 245, ${isInterior ? f.alpha * 0.28 : f.alpha})`;
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = sparkles.length - 1; i >= 0; i--) {
      const s = sparkles[i];
      s.x += s.vx;
      s.y += s.vy;
      s.vy += 0.07;
      s.life -= s.decay;
      if (s.life <= 0) {
        sparkles.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = s.color;
      ctx.translate(s.x, s.y);
      ctx.rotate(s.life * 4);
      const r = s.size;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(0, 0, r, 0);
      ctx.quadraticCurveTo(0, 0, 0, r);
      ctx.quadraticCurveTo(0, 0, -r, 0);
      ctx.quadraticCurveTo(0, 0, 0, -r);
      ctx.fill();
      ctx.restore();
    }

    for (let i = notes.length - 1; i >= 0; i--) {
      const n = notes[i];
      n.x += n.vx;
      n.y += n.vy;
      n.life -= 0.012;
      if (n.life <= 0) {
        notes.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, n.life);
      ctx.font = '700 24px Fredoka, sans-serif';
      ctx.fillStyle = '#ffe291';
      ctx.fillText(n.glyph, n.x, n.y);
      ctx.restore();
    }

    for (let i = snowballs.length - 1; i >= 0; i--) {
      const sb = snowballs[i];
      sb.t += 0.032;
      if (sb.t >= 1) {
        window.HolidayAudio.playSnowballPop();
        spawnSparkleBurst((sb.tx / w) * 100, (sb.ty / h) * 100, 14, ['#ffffff', '#e6f3ff', '#fff7e8']);
        snowballs.splice(i, 1);
        continue;
      }
      const x = sb.sx + (sb.tx - sb.sx) * sb.t;
      const y = sb.sy + (sb.ty - sb.sy) * sb.t - Math.sin(sb.t * Math.PI) * sb.arc;
      ctx.beginPath();
      ctx.fillStyle = '#fffdf9';
      ctx.shadowColor = 'rgba(20, 35, 65, 0.35)';
      ctx.shadowBlur = 8;
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    requestAnimationFrame(tickFx);
  }

  // =========================================================================
  // 2. Panoramic Camera & District Navigation (TV + Touch Swipe on Phones!)
  // =========================================================================
  function goToDistrict(target, { quiet = false } = {}) {
    if (target === 'interior') {
      isInterior = true;
      stageViewport.classList.add('mode-interior');
    } else {
      isInterior = false;
      activeDistrict = Math.max(0, Math.min(2, Number(target) || 0));
      stageViewport.classList.remove('mode-interior');
      panoramaTrack.style.transform = `translate3d(-${(activeDistrict * 100) / 3}%, 0, 0)`;
    }

    document.querySelectorAll('.district-pill').forEach((p) => {
      const val = p.dataset.district;
      const active = isInterior ? val === 'interior' : Number(val) === activeDistrict;
      p.classList.toggle('is-active', active);
    });

    btnPanLeft.classList.toggle('is-hidden', isInterior || activeDistrict === 0);
    btnPanRight.classList.toggle('is-hidden', isInterior || activeDistrict === 2);

    if (!quiet) {
      const names = ['🏠 Gingerbread Lane', '🎸 Honky-Tonk Holiday Square (Nashville!)', '🛷 Starlight Reindeer Barn'];
      if (isInterior) showBanner('🔥 Cozy inside the Gingerbread Hearth!', 2200);
      else showBanner(names[activeDistrict], 2000);
    }
  }

  function districtIndexForX(worldX) {
    if (worldX >= 200) return 2;
    if (worldX >= 100) return 1;
    return 0;
  }

  function setAutoCruise(enabled) {
    autoCruise = enabled;
    btnCruise.classList.toggle('is-active', enabled);
    btnCruise.textContent = enabled ? '🎥 Panning...' : '🎥 Scenic Pan';
    if (cruiseTimer) clearInterval(cruiseTimer);
    if (enabled) {
      cruiseTimer = setInterval(() => {
        if (isInterior) return;
        goToDistrict((activeDistrict + 1) % 3, { quiet: true });
      }, 11000);
    }
  }

  // Touch swipe left/right between Nashville districts on mobile phones!
  let swipeStartX = null;
  stageViewport.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1 && !e.target.closest('.stage-char')) {
      swipeStartX = e.touches[0].clientX;
    }
  }, { passive: true });
  stageViewport.addEventListener('touchend', (e) => {
    if (swipeStartX === null || isInterior) return;
    const dx = e.changedTouches[0].clientX - swipeStartX;
    swipeStartX = null;
    if (Math.abs(dx) > 55) {
      setAutoCruise(false);
      if (dx < 0 && activeDistrict < 2) goToDistrict(activeDistrict + 1);
      if (dx > 0 && activeDistrict > 0) goToDistrict(activeDistrict - 1);
    }
  }, { passive: true });

  // =========================================================================
  // 3. Stage State, Multi-Pose Characters & Live Actions
  // =========================================================================
  function showBanner(text, ms = 3600) {
    eventBannerEl.textContent = text;
    eventBannerEl.classList.add('is-visible');
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => eventBannerEl.classList.remove('is-visible'), ms);
  }

  function applyStageSettings() {
    if (!appState) return;
    partyTitleEl.textContent = appState.partyTitle || 'Langtry & Friends';
    partySubtitleEl.textContent = appState.partySubtitle || 'Nashville Christmas Party • 2026';
    document.getElementById('qr-modal-title').textContent = `Join ${appState.partyTitle}! 🎄🎸`;
    stageViewport.classList.toggle('no-grain', appState.vintageGrain === false);
    document.getElementById('input-party-title').value = appState.partyTitle || '';

    if (appState.activeScene === 'interior') goToDistrict('interior', { quiet: true });
    else goToDistrict(appState.focusDistrict ?? activeDistrict, { quiet: true });
  }

  function updateGuestCounters() {
    const count = appState?.characters?.length || 0;
    guestCountEl.textContent = `${count} ${count === 1 ? 'character' : 'characters'}`;
    document.getElementById('host-guest-count').textContent = String(count);
    emptyInviteEl.classList.toggle('is-hidden', count > 0);
    renderHostGuestList();
  }

  function getDepthSize(yPercent, customScale = 1) {
    const stageH = stageViewport.clientHeight || 720;
    const baseSize = Math.max(96, Math.min(205, stageH * 0.24));
    const depthFactor = 0.72 + ((Math.max(60, Math.min(94, yPercent)) - 60) / 34) * 0.42;
    return Math.round(baseSize * depthFactor * (customScale || 1));
  }

  function positionCharNodes(entry) {
    const char = entry.char;
    // Panoramic coordinate: world x is 0..300 -> percentage of 300%-wide track is x / 3!
    entry.panoEl.style.left = `${(char.x / 3).toFixed(3)}%`;
    entry.panoEl.style.top = `${char.y}%`;
    entry.panoEl.style.zIndex = String(Math.max(10, Math.min(90, Math.round(char.y))));

    // Cozy interior floor mapping (avoids standing on top of the wooden cocoa table!)
    const localX = ((char.x % 100) + 100) % 100;
    const ix = 14 + (localX / 100) * 72;
    const iy = ix > 34 && ix < 66 ? 83 + (((char.y - 60) / 35) * 6) : 77 + (((char.y - 60) / 35) * 10);
    entry.intEl.style.left = `${ix.toFixed(2)}%`;
    entry.intEl.style.top = `${iy.toFixed(2)}%`;
    entry.intEl.style.zIndex = String(Math.max(10, Math.min(90, Math.round(iy))));
  }

  function renderCharacter(char, { isNew = false, celebrateText = null } = {}) {
    if (!catalog) return;

    let entry = charDomMap.get(char.id);
    const size = getDepthSize(char.y, char.scale);

    if (!entry) {
      const panoEl = document.createElement('div');
      panoEl.className = `stage-char${isNew ? ' is-entering' : ''}`;
      panoEl.dataset.id = char.id;
      attachCharInteractions(panoEl, char.id, false);
      panoLayer.appendChild(panoEl);

      const intEl = document.createElement('div');
      intEl.className = `stage-char${isNew ? ' is-entering' : ''}`;
      intEl.dataset.id = char.id;
      attachCharInteractions(intEl, char.id, true);
      intLayer.appendChild(intEl);

      entry = { panoEl, intEl, char, strollTimer: null, animTimers: [] };
      charDomMap.set(char.id, entry);
      scheduleGentleStroll(char.id);
    } else {
      entry.char = char;
    }

    for (const container of [entry.panoEl, entry.intEl]) {
      container.innerHTML = '';
      const puppet = window.PuppetRenderer.buildPuppetElement(char, catalog, { showName: true, size });
      container.appendChild(puppet);
    }

    positionCharNodes(entry);

    if (isNew) {
      const targetDist = districtIndexForX(char.x);
      if (!isInterior && targetDist !== activeDistrict) {
        goToDistrict(targetDist, { quiet: true });
      }
      spawnSparkleBurst(worldXToViewportPercent(char.x), char.y - 12, 30);
      window.HolidayAudio.playArrival();
      showBanner(`✨ Welcome to ${appState.partyTitle}, ${char.name}! ✨`, 4200);
      setTimeout(() => {
        entry.panoEl.classList.remove('is-entering');
        entry.intEl.classList.remove('is-entering');
      }, 1100);
    } else if (celebrateText) {
      spawnSparkleBurst(worldXToViewportPercent(char.x), char.y - 12, 24);
      window.HolidayAudio.playGiggleChime();
      showBanner(celebrateText, 3600);
    }

    if (spotlightCharId === char.id) {
      renderSpotlightBody();
    }
  }

  function removeCharacterDom(id) {
    const entry = charDomMap.get(id);
    if (!entry) return;
    if (entry.strollTimer) clearTimeout(entry.strollTimer);
    entry.animTimers.forEach((t) => clearTimeout(t));
    entry.panoEl.remove();
    entry.intEl.remove();
    charDomMap.delete(id);
    if (spotlightCharId === id) closeModal('modal-spotlight');
  }

  function scheduleGentleStroll(id) {
    const entry = charDomMap.get(id);
    if (!entry) return;
    const delay = 6000 + Math.random() * 8000;
    entry.strollTimer = setTimeout(() => {
      const current = charDomMap.get(id);
      if (!current || current.panoEl.classList.contains('is-dragging')) {
        scheduleGentleStroll(id);
        return;
      }
      const zone = window.PuppetRenderer.findById(catalog.zones, current.char.zone);
      if (zone) {
        const dx = (Math.random() - 0.5) * 7;
        const dy = (Math.random() - 0.5) * 3.5;
        current.char.x = Math.max(zone.xMin, Math.min(zone.xMax, current.char.x + dx));
        current.char.y = Math.max(zone.yMin, Math.min(zone.yMax, current.char.y + dy));
      }

      for (const el of [current.panoEl, current.intEl]) {
        const rig = el.querySelector('.puppet-rig');
        if (rig && rig.classList.contains('is-idle')) {
          rig.classList.remove('is-idle');
          rig.classList.add('is-walking');
          setTimeout(() => {
            rig.classList.remove('is-walking');
            rig.classList.add('is-idle');
          }, 2200);
        }
      }
      positionCharNodes(current);
      scheduleGentleStroll(id);
    }, delay);
  }

  function attachCharInteractions(wrapper, id, inInterior) {
    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;

    wrapper.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      dragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      wrapper.setPointerCapture(e.pointerId);
    });

    wrapper.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > 6) {
        moved = true;
        wrapper.classList.add('is-dragging');
      }
      if (!moved || inInterior) return;
      const rect = stageViewport.getBoundingClientRect();
      const viewX = Math.max(4, Math.min(96, ((e.clientX - rect.left) / rect.width) * 100));
      const worldX = activeDistrict * 100 + viewX;
      const y = Math.max(58, Math.min(94, ((e.clientY - rect.top) / rect.height) * 100));
      wrapper.style.left = `${(worldX / 3).toFixed(3)}%`;
      wrapper.style.top = `${y}%`;
    });

    wrapper.addEventListener('pointerup', (e) => {
      if (!dragging) return;
      dragging = false;
      wrapper.classList.remove('is-dragging');
      if (moved && !inInterior) {
        const rect = stageViewport.getBoundingClientRect();
        const viewX = Math.max(4, Math.min(96, ((e.clientX - rect.left) / rect.width) * 100));
        const x = +(activeDistrict * 100 + viewX).toFixed(2);
        const y = +Math.max(58, Math.min(94, ((e.clientY - rect.top) / rect.height) * 100)).toFixed(2);
        const entry = charDomMap.get(id);
        if (entry) {
          entry.char.x = x;
          entry.char.y = y;
          positionCharNodes(entry);
        }
        fetch(`/api/characters/${encodeURIComponent(id)}?village=${encodeURIComponent(villageSlug)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ x, y, village: villageSlug }),
        }).catch(() => {});
      } else {
        openSpotlight(id, 'poses');
      }
    });
  }

  function showSpeechBubble(parentEl, text, ms = 3600) {
    if (!parentEl) return;
    const existing = parentEl.querySelector('.puppet-speech');
    if (existing) existing.remove();
    const bubble = document.createElement('div');
    bubble.className = 'puppet-speech';
    bubble.textContent = text;
    parentEl.appendChild(bubble);
    setTimeout(() => bubble.remove(), ms);
  }

  // Trigger REAL Nano Banana 3 multi-pose sprite animations + FX!
  function triggerCharacterAction(id, action, text) {
    const entry = charDomMap.get(id);
    if (!entry) return;

    if (action === 'spotlight') return openSpotlight(id, 'poses');
    if (action === 'spotlight-video') return openSpotlight(id, 'video');
    if (action === 'spotlight-3d') return openSpotlight(id, '3d');

    // Clear previous pose timers
    entry.animTimers.forEach((t) => clearTimeout(t));
    entry.animTimers = [];

    // Focus camera on their district if outdoor and user triggered action
    const distIdx = districtIndexForX(entry.char.x);
    if (!isInterior && distIdx !== activeDistrict && !autoCruise && action !== 'snowball') {
      goToDistrict(distIdx, { quiet: true });
    }

    const roots = [entry.panoEl.querySelector('.puppet-root'), entry.intEl.querySelector('.puppet-root')].filter(Boolean);
    const rigs = [entry.panoEl.querySelector('.puppet-rig'), entry.intEl.querySelector('.puppet-rig')].filter(Boolean);

    if (action === 'say' && text) {
      roots.forEach((r) => showSpeechBubble(r, text, 4200));
      window.HolidayAudio.playGiggleChime();
    }

    const vx = worldXToViewportPercent(entry.char.x);

    if (action === 'snowball') {
      const others = [...charDomMap.values()].filter((e) => e.char.id !== id && districtIndexForX(e.char.x) === activeDistrict);
      const target = others.length
        ? { vx: worldXToViewportPercent(others[Math.floor(Math.random() * others.length)].char.x), y: others[0].char.y }
        : { vx: vx > 50 ? 22 : 78, y: 74 };
      launchSnowball(vx, entry.char.y, target.vx, target.y);
      roots.forEach((r) => {
        if (r.setPose) r.setPose('snowball');
        showSpeechBubble(r, '❄️ Incoming!', 1700);
      });
    } else if (action === 'wave') {
      roots.forEach((r) => r.setPose && r.setPose('wave'));
      window.HolidayAudio.playGiggleChime();
    } else if (action === 'dance') {
      spawnMusicalNotes(vx, entry.char.y - 18, 6);
      // Authentic stop-motion alternating dance/idle/wave frames!
      const seq = ['dance', 'idle', 'dance', 'wave', 'dance', 'idle'];
      seq.forEach((pose, idx) => {
        entry.animTimers.push(
          setTimeout(() => roots.forEach((r) => r.setPose && r.setPose(pose)), idx * 520)
        );
      });
    }

    const animMap = { wave: 'act-wave', dance: 'act-dance', jump: 'act-jump', spin: 'act-spin', snowball: 'act-snowball' };
    const cls = animMap[action];
    if (cls) {
      rigs.forEach((rig) => {
        rig.classList.remove('is-idle', 'is-walking', 'act-wave', 'act-dance', 'act-jump', 'act-spin', 'act-snowball');
        void rig.offsetWidth;
        rig.classList.add(cls);
      });
      spawnSparkleBurst(vx, entry.char.y - 12, 16);
      entry.animTimers.push(
        setTimeout(() => {
          rigs.forEach((rig) => {
            rig.classList.remove(cls);
            rig.classList.add('is-idle');
          });
          roots.forEach((r) => r.setPose && r.setPose('idle'));
        }, action === 'dance' ? 3500 : 2200)
      );
    }
  }

  // =========================================================================
  // 4. Global Holiday & Nashville Magic Events
  // =========================================================================
  function triggerSantaFlyby() {
    santaSleighEl.classList.remove('is-flying');
    void santaSleighEl.offsetWidth;
    santaSleighEl.classList.add('is-flying');
    window.HolidayAudio.playSleighBells(0, 2.2);
    showBanner(`🛷 Ho! Ho! Ho! Santa & Rudolph flying over ${appState?.partyTitle || 'North Pole Nashville'}! ✨`, 5200);
    let step = 0;
    const trail = setInterval(() => {
      step++;
      spawnSparkleBurst(100 - step * 9, 10 + Math.sin(step * 0.7) * 4, 8);
      if (step >= 11) clearInterval(trail);
    }, 520);
  }

  function triggerOpryJam() {
    if (!isInterior && activeDistrict !== 1) goToDistrict(1, { quiet: true });
    showBanner('🎸 LIVE AT THE NORTH POLE OPRY! Holiday Jam! 🎶', 4400);
    window.HolidayAudio.playTreeSparkle();
    spawnMusicalNotes(78, 52, 14);
    spawnSparkleBurst(78, 55, 32);
    for (const entry of charDomMap.values()) {
      triggerCharacterAction(entry.char.id, 'dance');
    }
  }

  function triggerSnowballFight() {
    showBanner('❄️ SNOWBALL FIGHT ACROSS NORTH POLE NASHVILLE! ❄️', 3800);
    const all = [...charDomMap.values()];
    if (!all.length) {
      for (let i = 0; i < 6; i++) {
        setTimeout(() => launchSnowball(15 + Math.random() * 70, 82, 15 + Math.random() * 70, 68), i * 180);
      }
      return;
    }
    all.forEach((entry, idx) => {
      setTimeout(() => triggerCharacterAction(entry.char.id, 'snowball'), idx * 220);
    });
  }

  function triggerTreeSparkle() {
    window.HolidayAudio.playTreeSparkle();
    spawnSparkleBurst(78, 44, 34, ['#ffe291', '#ff6961', '#77dd77', '#80d8ff', '#fff7e8']);
    showBanner('🎄 The Gingerbread Lane Tree is twinkling! ✨', 2800);
  }

  // =========================================================================
  // 5. Giant Snowglobe Spotlight (Poses + 5s Living Movie + 360° 3D Toy!)
  // =========================================================================
  function openModal(id) {
    document.getElementById(id).classList.remove('is-hidden');
  }

  function closeModal(id) {
    document.getElementById(id).classList.add('is-hidden');
    if (id === 'modal-spotlight') {
      spotlightCharId = null;
      document.getElementById('snowglobe-content').innerHTML = '';
    }
  }

  function openSpotlight(id, initialTab = 'poses') {
    const char = (appState?.characters || []).find((c) => c.id === id);
    if (!char) return;
    spotlightCharId = id;
    spotlightTab = initialTab;
    renderSpotlightBody();
    openModal('modal-spotlight');
  }

  function renderSpotlightBody() {
    const char = (appState?.characters || []).find((c) => c.id === spotlightCharId);
    if (!char) return;

    document.querySelectorAll('.spot-tab').forEach((t) =>
      t.classList.toggle('is-active', t.dataset.spotTab === spotlightTab)
    );

    const outfit = window.PuppetRenderer.findById(catalog.outfits, char.outfitId);
    document.getElementById('spotlight-name').textContent = char.name;
    document.getElementById('spotlight-tagline').textContent =
      char.tagline || `${outfit.emoji} ${outfit.name} • ${appState.partyTitle}`;

    const orb = document.getElementById('snowglobe-orb');
    const content = document.getElementById('snowglobe-content');
    const poseStrip = document.getElementById('pose-strip');
    content.innerHTML = '';
    poseStrip.innerHTML = '';
    orb.classList.toggle('is-video-mode', spotlightTab === 'video');

    if (spotlightTab === 'poses') {
      const hero = document.createElement('img');
      hero.src = window.PuppetRenderer.getPoseUrl(char, 'idle');
      hero.alt = char.name;
      hero.style.maxHeight = '84%';
      hero.style.maxWidth = '84%';
      hero.style.objectFit = 'contain';
      hero.style.filter = 'drop-shadow(0 8px 14px rgba(0,0,0,0.45))';
      content.appendChild(hero);

      // Show 4-pose thumbnail strip if animated sprite sheet is ready!
      const poses = [
        ['idle', 'Smile'],
        ['wave', 'Wave'],
        ['dance', 'Jam'],
        ['snowball', 'Snowball'],
      ];
      if (char.frames && Object.keys(char.frames).length > 1) {
        poses.forEach(([key, label], idx) => {
          if (!char.frames[key]) return;
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `pose-thumb${idx === 0 ? ' is-active' : ''}`;
          b.title = label;
          b.innerHTML = `<img src="${char.frames[key]}" alt="${label}" />`;
          b.onclick = () => {
            hero.src = char.frames[key];
            poseStrip.querySelectorAll('.pose-thumb').forEach((x) => x.classList.toggle('is-active', x === b));
          };
          poseStrip.appendChild(b);
        });
      }
      return;
    }

    if (spotlightTab === 'video') {
      const vidUrl = char.livingVideoUrl || char.guestVideoUrl;
      if (vidUrl) {
        const vid = document.createElement('video');
        vid.className = 'snowglobe-video';
        vid.src = vidUrl;
        vid.autoplay = true;
        vid.loop = true;
        vid.controls = true;
        vid.playsInline = true;
        content.appendChild(vid);
      } else {
        const box = document.createElement('div');
        box.style.padding = '20px';
        box.style.color = '#fff7e8';
        const isGen = char.livingVideoStatus === 'generating';
        box.innerHTML = `
          <p style="margin:0 0 12px;font-weight:700;font-size:15px">
            ${isGen ? '🎬 Animating your 5-second stop-motion mini-movie with sound...' : 'Turn this character into a 5-second stop-motion movie with sound!'}
          </p>
        `;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-festive btn-brass';
        btn.disabled = isGen;
        btn.textContent = isGen ? '✨ Generating (~10s)...' : '🎬 Bring Character to Life!';
        btn.onclick = async () => {
          btn.disabled = true;
          btn.textContent = '✨ Generating (~10s)...';
          await fetch(`/api/characters/${encodeURIComponent(char.id)}/living-video?village=${encodeURIComponent(villageSlug)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ village: villageSlug }),
          }).catch(() => {});
        };
        box.appendChild(btn);
        content.appendChild(box);
      }
      return;
    }

    if (spotlightTab === '3d') {
      if (char.model3dUrl) {
        const mv = document.createElement('model-viewer');
        mv.className = 'snowglobe-3d';
        mv.setAttribute('src', char.model3dUrl);
        mv.setAttribute('alt', `${char.name} 3D claymation figurine`);
        mv.setAttribute('camera-controls', '');
        mv.setAttribute('auto-rotate', '');
        mv.setAttribute('rotation-per-second', '32deg');
        mv.setAttribute('shadow-intensity', '1');
        mv.setAttribute('exposure', '1.1');
        content.appendChild(mv);
      } else {
        const box = document.createElement('div');
        box.style.padding = '20px';
        box.style.color = '#fff7e8';
        const isGen = char.model3dStatus === 'generating';
        box.innerHTML = `
          <p style="margin:0 0 12px;font-weight:700;font-size:15px">
            ${isGen ? '🧊 Sculpting your 360° 3D clay figurine (~30s)...' : 'Sculpt a 360° spin-around 3D clay toy of this character!'}
          </p>
        `;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-festive btn-brass';
        btn.disabled = isGen;
        btn.textContent = isGen ? '✨ Sculpting 3D Toy...' : '🧊 Sculpt 3D Spin-Me Toy!';
        btn.onclick = async () => {
          btn.disabled = true;
          btn.textContent = '✨ Sculpting 3D Toy...';
          await fetch(`/api/characters/${encodeURIComponent(char.id)}/model-3d?village=${encodeURIComponent(villageSlug)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ village: villageSlug }),
          }).catch(() => {});
        };
        box.appendChild(btn);
        content.appendChild(box);
      }
    }
  }

  // =========================================================================
  // 6. Host Controls, Postcard Export & Shareable Family Villages
  // =========================================================================
  function updateAiStatusUi() {
    const chip = document.getElementById('ai-status-chip');
    if (aiStatus?.ready) {
      chip.classList.remove('is-off');
      chip.textContent = `✨ Active: ${aiStatus.modelName} (Video + 3D ready!)`;
    } else {
      chip.classList.add('is-off');
      chip.textContent = 'Connect FAL_KEY to enable Nano Banana 3 & 3D/Video';
    }
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  function renderHostGuestList() {
    const list = document.getElementById('host-guest-list');
    const chars = appState?.characters || [];
    if (!chars.length) {
      list.innerHTML = '<div style="font-size:13px; color:var(--ink-soft)">No characters created yet.</div>';
      return;
    }
    list.innerHTML = '';
    for (const c of chars) {
      const row = document.createElement('div');
      row.className = 'guest-row';
      const tags = [];
      if (c.sheetStatus === 'ready') tags.push('4-pose');
      if (c.livingVideoUrl) tags.push('🎬');
      if (c.model3dUrl) tags.push('🧊');
      const label = document.createElement('span');
      label.innerHTML = `<strong>${escapeHtml(c.name)}</strong> <small style="color:var(--ink-soft)">${tags.join(' ')}</small>`;
      const actions = document.createElement('div');
      actions.style.display = 'flex';
      actions.style.gap = '6px';

      const spotBtn = document.createElement('button');
      spotBtn.className = 'btn-festive btn-cream';
      spotBtn.style.padding = '4px 10px';
      spotBtn.style.fontSize = '12px';
      spotBtn.textContent = '🔮';
      spotBtn.onclick = () => {
        closeModal('modal-host');
        openSpotlight(c.id, 'poses');
      };

      const delBtn = document.createElement('button');
      delBtn.className = 'btn-festive';
      delBtn.style.padding = '4px 10px';
      delBtn.style.fontSize = '12px';
      delBtn.textContent = 'Remove';
      delBtn.onclick = () => {
        fetch(`/api/characters/${encodeURIComponent(c.id)}?village=${encodeURIComponent(villageSlug)}`, { method: 'DELETE' });
      };

      actions.append(spotBtn, delBtn);
      row.append(label, actions);
      list.appendChild(row);
    }
  }

  function loadImage(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  async function capturePostcard() {
    showBanner('📸 Painting your vintage holiday postcard...', 2500);
    const c = document.createElement('canvas');
    c.width = 1920;
    c.height = 1080;
    const g = c.getContext('2d');
    g.fillStyle = '#fff7e8';
    g.fillRect(0, 0, 1920, 1080);

    const pad = 28;
    const sw = 1920 - pad * 2;
    const sh = 1080 - pad * 2;
    const scenePaths = ['/assets/scenes/village.jpg', '/assets/scenes/nashville.jpg', '/assets/scenes/ranch.jpg'];
    const bgSrc = isInterior ? '/assets/scenes/interior.jpg' : scenePaths[activeDistrict];
    const bg = await loadImage(bgSrc);
    if (bg) g.drawImage(bg, pad, pad, sw, sh);

    if (!isInterior && activeDistrict === 0) {
      const frosty = await loadImage('/assets/props/npc-frosty.png');
      if (frosty) {
        const fw = sw * 0.092;
        const fh = (frosty.height / frosty.width) * fw;
        g.drawImage(frosty, pad + sw * 0.89 - fw / 2, pad + sh * 0.76 - fh * 0.78, fw, fh);
      }
    }

    const visibleChars = [...(appState?.characters || [])]
      .filter((ch) => isInterior || districtIndexForX(ch.x) === activeDistrict)
      .sort((a, b) => a.y - b.y);

    for (const ch of visibleChars) {
      const vx = isInterior ? 14 + (((ch.x % 100) + 100) % 100 / 100) * 72 : ch.x - activeDistrict * 100;
      const vy = isInterior ? (vx > 34 && vx < 66 ? 83 + (((ch.y - 60) / 35) * 6) : 77 + (((ch.y - 60) / 35) * 10)) : ch.y;
      const px = pad + (vx / 100) * sw;
      const py = pad + (vy / 100) * sh;
      const depthFactor = 0.72 + ((Math.max(60, Math.min(94, vy)) - 60) / 34) * 0.42;
      const boxW = Math.round(235 * depthFactor * (ch.scale || 1));
      const boxH = Math.round(boxW * 1.28);

      g.fillStyle = 'rgba(16, 26, 44, 0.35)';
      g.beginPath();
      g.ellipse(px, py, boxW * 0.32, 11, 0, 0, Math.PI * 2);
      g.fill();

      const img = await loadImage(window.PuppetRenderer.getPoseUrl(ch, 'idle'));
      if (img) {
        const s = Math.min(boxW / img.width, boxH / img.height);
        const dw = img.width * s;
        const dh = img.height * s;
        g.drawImage(img, px - dw / 2, py - dh, dw, dh);
      }

      g.font = '700 22px Fredoka, sans-serif';
      const tw = g.measureText(ch.name).width;
      const pillW = tw + 26;
      g.fillStyle = '#fff7e8';
      g.strokeStyle = '#a8751d';
      g.lineWidth = 3;
      g.beginPath();
      g.roundRect(px - pillW / 2, py + 2, pillW, 32, 16);
      g.fill();
      g.stroke();
      g.fillStyle = '#2c1810';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(ch.name, px, py + 19);
    }

    for (let i = 0; i < 140; i++) {
      g.fillStyle = `rgba(255,252,244,${0.35 + Math.random() * 0.5})`;
      g.beginPath();
      g.arc(pad + Math.random() * sw, pad + Math.random() * sh, 2 + Math.random() * 4, 0, Math.PI * 2);
      g.fill();
    }

    g.strokeStyle = '#a8751d';
    g.lineWidth = 6;
    g.strokeRect(pad, pad, sw, sh);

    g.fillStyle = 'rgba(255, 247, 232, 0.94)';
    g.beginPath();
    g.roundRect(pad + 30, pad + 26, 560, 74, 18);
    g.fill();
    g.strokeStyle = '#a8751d';
    g.lineWidth = 3;
    g.stroke();

    g.fillStyle = '#871c19';
    g.font = '900 32px Fraunces, Georgia, serif';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(`🎄 ${appState?.partyTitle || 'Langtry & Friends'}`, pad + 52, pad + 64);

    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = `${villageSlug}-holiday-postcard-${Date.now()}.png`;
    a.click();
    window.HolidayAudio.playArrival();
    showBanner('📸 Holiday Postcard downloaded!', 3000);
  }

  // =========================================================================
  // 7. WebSockets & UI Wiring
  // =========================================================================
  function connectWs() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${proto}//${location.host}/ws?village=${encodeURIComponent(villageSlug)}`);
    ws.onmessage = (evt) => {
      try {
        handleServerMessage(JSON.parse(evt.data));
      } catch (_) {}
    };
    ws.onclose = () => setTimeout(connectWs, 2500);
  }

  function handleServerMessage(msg) {
    if (msg.type === 'state:sync') {
      appState = msg.state;
      aiStatus = msg.ai || aiStatus;
      applyStageSettings();
      updateAiStatusUi();
      const validIds = new Set(appState.characters.map((c) => c.id));
      for (const id of [...charDomMap.keys()]) {
        if (!validIds.has(id)) removeCharacterDom(id);
      }
      for (const ch of appState.characters) renderCharacter(ch);
      updateGuestCounters();
      return;
    }

    if (msg.type === 'character:added') {
      appState.characters = appState.characters.filter((c) => c.id !== msg.character.id);
      appState.characters.push(msg.character);
      renderCharacter(msg.character, { isNew: true });
      updateGuestCounters();
      return;
    }

    if (msg.type === 'character:updated') {
      const idx = appState.characters.findIndex((c) => c.id === msg.character.id);
      if (idx >= 0) appState.characters[idx] = msg.character;
      else appState.characters.push(msg.character);
      const celebrateText = msg.outfitChanged
        ? `👕 ${msg.character.name} changed into a fresh holiday look!`
        : msg.videoReady
          ? `🎬 ${msg.character.name}'s Living Stop-Motion Movie is ready!`
          : msg.model3dReady
            ? `🧊 ${msg.character.name}'s 3D Clay Figurine is ready to spin!`
            : msg.sheetReady
              ? `✨ ${msg.character.name} unlocked 4-pose Stop-Motion Animations!`
              : null;
      renderCharacter(msg.character, { celebrateText });
      updateGuestCounters();
      return;
    }

    if (msg.type === 'character:removed') {
      appState.characters = appState.characters.filter((c) => c.id !== msg.id);
      removeCharacterDom(msg.id);
      updateGuestCounters();
      return;
    }

    if (msg.type === 'character:action') {
      triggerCharacterAction(msg.id, msg.action, msg.text);
      return;
    }

    if (msg.type === 'stage:settings') {
      appState = msg.state;
      applyStageSettings();
      return;
    }

    if (msg.type === 'stage:event') {
      if (msg.event === 'sleigh') triggerSantaFlyby();
      if (msg.event === 'snowball-fight') triggerSnowballFight();
      if (msg.event === 'dance-party' || msg.event === 'opry-jam') triggerOpryJam();
      if (msg.event === 'tree-sparkle') triggerTreeSparkle();
    }
  }

  function fireStageEvent(event, fallbackFn, payload = {}) {
    fetch(`/api/stage/event?village=${encodeURIComponent(villageSlug)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ village: villageSlug, event, payload }),
    })
      .then((r) => {
        if (!r.ok && fallbackFn) fallbackFn();
      })
      .catch(() => {
        if (fallbackFn) fallbackFn();
      });
  }

  function wireUi() {
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.close));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bg) => {
      bg.addEventListener('click', (e) => {
        if (e.target === bg) closeModal(bg.id);
      });
    });

    // District signpost pills & arrows
    document.querySelectorAll('.district-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        setAutoCruise(false);
        const target = pill.dataset.district;
        goToDistrict(target);
      });
    });

    btnPanLeft.addEventListener('click', () => {
      setAutoCruise(false);
      if (activeDistrict > 0) goToDistrict(activeDistrict - 1);
    });
    btnPanRight.addEventListener('click', () => {
      setAutoCruise(false);
      if (activeDistrict < 2) goToDistrict(activeDistrict + 1);
    });

    btnCruise.addEventListener('click', () => setAutoCruise(!autoCruise));

    // Hotspots across all 3 Nashville districts!
    document.getElementById('hotspot-door').addEventListener('click', () => {
      window.HolidayAudio.playDoorKnock();
      goToDistrict('interior');
    });
    document.getElementById('hotspot-exit').addEventListener('click', () => {
      window.HolidayAudio.playDoorKnock();
      goToDistrict(0);
    });
    document.getElementById('hotspot-tree').addEventListener('click', () => {
      fireStageEvent('tree-sparkle', triggerTreeSparkle);
    });
    document.getElementById('hotspot-pond').addEventListener('click', () => {
      window.HolidayAudio.playGiggleChime();
      spawnSparkleBurst(74, 78, 22, ['#cceeff', '#ffffff', '#ffe291']);
      for (const entry of charDomMap.values()) {
        if (districtIndexForX(entry.char.x) === 0 && entry.char.x > 55) triggerCharacterAction(entry.char.id, 'spin');
      }
      showBanner('⛸️ Twirling on the Skating Pond!', 2400);
    });
    document.getElementById('hotspot-marquee').addEventListener('click', () => {
      window.HolidayAudio.playArrival();
      spawnSparkleBurst(49, 48, 28);
      showBanner(`🎸 Welcome to ${appState?.partyTitle || 'Langtry & Friends'} at the North Pole Opry! ✨`, 3400);
    });
    document.getElementById('hotspot-opry').addEventListener('click', () => {
      fireStageEvent('opry-jam', triggerOpryJam);
    });
    document.getElementById('hotspot-sled').addEventListener('click', () => {
      window.HolidayAudio.playSleighBells(0, 1.0);
      spawnSparkleBurst(22, 68, 26, ['#ffffff', '#cceeff', '#ffe291']);
      showBanner('🛷 Wheeeee! Sledding down Starlight Hill! ❄️', 2800);
    });
    document.getElementById('hotspot-barn').addEventListener('click', () => {
      window.HolidayAudio.playSleighBells(0, 1.4);
      spawnSparkleBurst(69, 45, 24);
      showBanner('🦌 The Reindeer Barn bells are jingling! 🔔', 2800);
    });

    const frostyLines = [
      'Happy Birthday, y’all! 🎩❄️',
      'Thumpety thump thump! ⛄',
      'Catch me at the North Pole Opry! 🎸',
      'Who wants a snowball fight?! ❄️',
    ];
    let frostyIdx = 0;
    frostyNpcEl.addEventListener('click', () => {
      frostyNpcEl.classList.remove('is-hopping');
      void frostyNpcEl.offsetWidth;
      frostyNpcEl.classList.add('is-hopping');
      window.HolidayAudio.playGiggleChime();
      spawnSparkleBurst(89, 72, 20);
      showSpeechBubble(frostyNpcEl, frostyLines[frostyIdx++ % frostyLines.length], 3200);
    });

    document.getElementById('qr-badge').addEventListener('click', () => openModal('modal-qr'));
    document.getElementById('btn-show-big-qr').addEventListener('click', () => openModal('modal-qr'));
    document.getElementById('btn-santa').addEventListener('click', () => fireStageEvent('sleigh', triggerSantaFlyby));
    document.getElementById('btn-opry-jam').addEventListener('click', () => fireStageEvent('opry-jam', triggerOpryJam));
    document.getElementById('btn-snowball').addEventListener('click', () => fireStageEvent('snowball-fight', triggerSnowballFight));
    btnMusic.addEventListener('click', () => {
      const playing = window.HolidayAudio.toggleMusic();
      btnMusic.classList.toggle('is-active', playing);
      btnMusic.textContent = playing ? '🔊 Music On' : '🎵 Music';
    });
    document.getElementById('btn-postcard').addEventListener('click', capturePostcard);
    document.getElementById('btn-host').addEventListener('click', () => {
      renderHostGuestList();
      updateAiStatusUi();
      openModal('modal-host');
    });

    // Spotlight tabs & buttons
    document.querySelectorAll('.spot-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        spotlightTab = tab.dataset.spotTab;
        renderSpotlightBody();
      });
    });

    for (const [btnId, act] of [
      ['spot-wave', 'wave'],
      ['spot-dance', 'dance'],
      ['spot-snowball', 'snowball'],
    ]) {
      document.getElementById(btnId).addEventListener('click', () => {
        if (!spotlightCharId) return;
        const id = spotlightCharId;
        closeModal('modal-spotlight');
        fetch(`/api/characters/${encodeURIComponent(id)}/action?village=${encodeURIComponent(villageSlug)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ village: villageSlug, action: act }),
        });
      });
    }

    document.getElementById('spot-remove').addEventListener('click', () => {
      if (!spotlightCharId) return;
      fetch(`/api/characters/${encodeURIComponent(spotlightCharId)}?village=${encodeURIComponent(villageSlug)}`, { method: 'DELETE' });
      closeModal('modal-spotlight');
    });

    // Host Settings & Shareable Family Village Creator
    document.getElementById('btn-save-title').addEventListener('click', () => {
      const partyTitle = document.getElementById('input-party-title').value.trim() || 'Langtry & Friends';
      fireStageEvent('settings', null, { partyTitle });
    });

    for (const lvl of ['gentle', 'cozy', 'blizzard']) {
      document.getElementById(`btn-snow-${lvl}`).addEventListener('click', () => {
        fireStageEvent('settings', null, { snowLevel: lvl });
      });
    }

    document.getElementById('btn-grain-toggle').addEventListener('click', () => {
      fireStageEvent('settings', null, { vintageGrain: !appState.vintageGrain });
    });

    document.getElementById('btn-save-ai-key').addEventListener('click', async () => {
      const provider = document.getElementById('select-ai-provider').value;
      const apiKey = document.getElementById('input-ai-key').value.trim();
      if (!apiKey) return;
      const res = await fetch('/api/host/ai-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, apiKey }),
      });
      const data = await res.json();
      if (data.ai) {
        aiStatus = data.ai;
        document.getElementById('input-ai-key').value = '';
        updateAiStatusUi();
        showBanner('✨ AI Character Forge updated!', 3000);
      }
    });

    document.getElementById('btn-create-village').addEventListener('click', async () => {
      const name = document.getElementById('input-new-village').value.trim();
      if (!name) return;
      const res = await fetch('/api/villages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (data.tvUrl) {
        document.getElementById('new-village-result').innerHTML =
          `Created! Open <a href="${data.tvUrl}" style="color:var(--holly-red-dark)">${data.tvUrl}</a>`;
      }
    });

    window.addEventListener('resize', () => {
      resizeCanvas();
      for (const entry of charDomMap.values()) renderCharacter(entry.char);
    });
  }

  async function init() {
    resizeCanvas();
    wireUi();
    requestAnimationFrame(tickFx);

    const res = await fetch(`/api/state?village=${encodeURIComponent(villageSlug)}`);
    const data = await res.json();
    appState = data.state;
    catalog = data.catalog;
    aiStatus = data.ai;
    joinUrl = data.joinUrl;

    document.getElementById('join-url-pill').textContent = joinUrl;
    applyStageSettings();
    updateAiStatusUi();
    for (const ch of appState.characters) renderCharacter(ch);
    updateGuestCounters();
    connectWs();

    // Surprise Santa flyby every 3.5 minutes
    setInterval(() => {
      if (!isInterior) triggerSantaFlyby();
    }, 210000);
  }

  init().catch((err) => console.error('World init failed:', err));
})();
