(function () {
  let appState = null;
  let catalog = null;
  let aiStatus = { enabled: false, provider: null };
  let joinUrl = `${location.origin}/join`;
  let ws = null;

  const charDomMap = new Map(); // id -> { el, char, strollTimer }
  let spotlightCharId = null;
  let bannerTimer = null;

  // DOM refs
  const stageViewport = document.getElementById('stage-viewport');
  const charactersLayer = document.getElementById('characters-layer');
  const partyTitleEl = document.getElementById('party-title');
  const partySubtitleEl = document.getElementById('party-subtitle');
  const guestCountEl = document.getElementById('guest-count');
  const emptyInviteEl = document.getElementById('empty-invite');
  const eventBannerEl = document.getElementById('event-banner');
  const santaSleighEl = document.getElementById('santa-sleigh');
  const frostyNpcEl = document.getElementById('frosty-npc');
  const btnSceneToggle = document.getElementById('btn-scene-toggle');
  const btnMusic = document.getElementById('btn-music');
  const canvas = document.getElementById('fx-canvas');
  const ctx = canvas.getContext('2d');

  // =========================================================================
  // 1. Snowfall, Sparkles & Interactive Snowball Canvas Engine
  // =========================================================================
  const snowflakes = [];
  const sparkles = [];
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
      r: (1.8 + Math.random() * 3.2) * depth,
      vy: (0.45 + Math.random() * 0.95) * depth,
      vx: -0.35 + Math.random() * 0.7,
      wobble: Math.random() * Math.PI * 2,
      alpha: 0.45 + depth * 0.42,
    };
  }

  function spawnSparkleBurst(normX, normY, count = 24, palette = ['#ffe291', '#fff7e8', '#ff8c7a', '#8de8b0']) {
    const w = stageViewport.clientWidth || 1280;
    const h = stageViewport.clientHeight || 720;
    const cx = (normX / 100) * w;
    const cy = (normY / 100) * h;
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

  function launchSnowball(fromNormX, fromNormY, toNormX, toNormY) {
    const w = stageViewport.clientWidth || 1280;
    const h = stageViewport.clientHeight || 720;
    snowballs.push({
      sx: (fromNormX / 100) * w,
      sy: ((fromNormY - 12) / 100) * h,
      tx: (toNormX / 100) * w,
      ty: ((toNormY - 10) / 100) * h,
      t: 0,
      arc: 70 + Math.random() * 70,
    });
  }

  function tickFx() {
    const w = stageViewport.clientWidth || 1280;
    const h = stageViewport.clientHeight || 720;
    ctx.clearRect(0, 0, w, h);

    const desired = appState?.activeScene === 'interior' ? 18 : targetFlakeCount();
    while (snowflakes.length < desired) snowflakes.push(makeFlake(true));
    if (snowflakes.length > desired) snowflakes.length = desired;

    const windBoost = appState?.snowLevel === 'blizzard' ? 1.8 : 0.35;

    // Draw Frosty-style painterly snowflakes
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
      ctx.fillStyle = `rgba(255, 252, 245, ${appState?.activeScene === 'interior' ? f.alpha * 0.32 : f.alpha})`;
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw sparkles & fairy star dust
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
      // 4-point vintage storybook star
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

    // Draw arcing snowballs!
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
  // 2. Stage Rendering & Character Lifecycle
  // =========================================================================
  function showBanner(text, ms = 3600) {
    eventBannerEl.textContent = text;
    eventBannerEl.classList.add('is-visible');
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => eventBannerEl.classList.remove('is-visible'), ms);
  }

  function applyStageSettings() {
    if (!appState) return;
    partyTitleEl.textContent = appState.partyTitle || 'Gingerbread Lane';
    partySubtitleEl.textContent = appState.partySubtitle || 'Christmas Party 2026';
    const isInterior = appState.activeScene === 'interior';
    stageViewport.classList.toggle('mode-interior', isInterior);
    stageViewport.classList.toggle('no-grain', appState.vintageGrain === false);
    btnSceneToggle.textContent = isInterior ? '❄️ Go Outside' : '🏠 Go Inside';
    document.getElementById('input-party-title').value = appState.partyTitle || '';

    // Reposition characters gracefully for interior vs village
    for (const entry of charDomMap.values()) {
      positionCharEl(entry.el, entry.char);
    }
  }

  function updateGuestCounters() {
    const count = appState?.characters?.length || 0;
    guestCountEl.textContent = `${count} ${count === 1 ? 'kid' : 'kids'} in village`;
    document.getElementById('host-guest-count').textContent = String(count);
    emptyInviteEl.classList.toggle('is-hidden', count > 0);
    renderHostGuestList();
  }

  function getDepthScale(yPercent, customScale = 1) {
    // True perspective scaling: kids near foreground path are bigger, near porch/tree slightly smaller
    const stageH = stageViewport.clientHeight || 720;
    const baseSize = Math.max(92, Math.min(185, stageH * 0.21));
    const depthFactor = 0.72 + ((Math.max(60, Math.min(94, yPercent)) - 60) / 34) * 0.42;
    return { size: Math.round(baseSize * depthFactor * (customScale || 1)), z: Math.round(yPercent * 10) };
  }

  function positionCharEl(wrapper, char) {
    let x = char.x;
    let y = char.y;
    if (appState?.activeScene === 'interior') {
      // Spread characters cleanly on the floor in front of the fireplace, front rug, and tree (never standing on the cocoa table!)
      x = 14 + (char.x / 100) * 72;
      if (x > 34 && x < 66) {
        // Center area: stand cheerfully in front of the cocoa table on the braided rug!
        y = 83 + (((char.y - 60) / 35) * 6);
      } else {
        // Sides (by fireplace or Christmas tree): stand naturally on floor
        y = 77 + (((char.y - 60) / 35) * 10);
      }
    }
    wrapper.style.left = `${x}%`;
    wrapper.style.top = `${y}%`;
    const { z } = getDepthScale(y, char.scale);
    wrapper.style.zIndex = String(Math.max(10, Math.min(90, Math.round(z / 10))));
  }

  function renderCharacter(char, { isNew = false, celebrate = false } = {}) {
    if (!catalog) return;

    let entry = charDomMap.get(char.id);
    const { size } = getDepthScale(char.y, char.scale);

    if (!entry) {
      const wrapper = document.createElement('div');
      wrapper.className = `stage-char${isNew ? ' is-entering' : ''}`;
      wrapper.dataset.id = char.id;
      attachCharInteractions(wrapper, char.id);
      charactersLayer.appendChild(wrapper);
      entry = { el: wrapper, char, strollTimer: null };
      charDomMap.set(char.id, entry);
      scheduleGentleStroll(char.id);
    } else {
      entry.char = char;
    }

    entry.el.innerHTML = '';
    const puppet = window.PuppetRenderer.buildPuppetElement(char, catalog, { showName: true, size });
    entry.el.appendChild(puppet);
    positionCharEl(entry.el, char);

    if (isNew || celebrate) {
      spawnSparkleBurst(char.x, char.y - 10, 28);
      window.HolidayAudio.playArrival();
      showBanner(
        celebrate
          ? `✨ ${char.name} got a Magic Claymation Makeover! ✨`
          : `✨ Welcome to Gingerbread Lane, ${char.name}! ✨`
      );
      setTimeout(() => entry.el.classList.remove('is-entering'), 1100);
    }

    if (spotlightCharId === char.id) {
      openSpotlight(char.id);
    }
  }

  function removeCharacterDom(id) {
    const entry = charDomMap.get(id);
    if (!entry) return;
    if (entry.strollTimer) clearTimeout(entry.strollTimer);
    entry.el.remove();
    charDomMap.delete(id);
    if (spotlightCharId === id) closeModal('modal-spotlight');
  }

  function scheduleGentleStroll(id) {
    const entry = charDomMap.get(id);
    if (!entry) return;
    const delay = 5500 + Math.random() * 7500;
    entry.strollTimer = setTimeout(() => {
      const current = charDomMap.get(id);
      if (!current || current.el.classList.contains('is-dragging')) {
        scheduleGentleStroll(id);
        return;
      }
      const zone = window.PuppetRenderer.findById(catalog.zones, current.char.zone);
      const b = zone.villageBounds;
      const dx = (Math.random() - 0.5) * 8;
      const dy = (Math.random() - 0.5) * 4;
      const nx = Math.max(b.xMin, Math.min(b.xMax, current.char.x + dx));
      const ny = Math.max(b.yMin, Math.min(b.yMax, current.char.y + dy));
      current.char.x = nx;
      current.char.y = ny;

      const rig = current.el.querySelector('.puppet-rig');
      if (rig && rig.classList.contains('is-idle')) {
        rig.classList.remove('is-idle');
        rig.classList.add('is-walking');
        setTimeout(() => {
          rig.classList.remove('is-walking');
          rig.classList.add('is-idle');
        }, 2200);
      }
      positionCharEl(current.el, current.char);
      scheduleGentleStroll(id);
    }, delay);
  }

  // Click to spotlight OR drag to place kid anywhere in the village!
  function attachCharInteractions(wrapper, id) {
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
      if (!moved) return;
      const rect = stageViewport.getBoundingClientRect();
      const x = Math.max(6, Math.min(94, ((e.clientX - rect.left) / rect.width) * 100));
      const y = Math.max(58, Math.min(94, ((e.clientY - rect.top) / rect.height) * 100));
      wrapper.style.left = `${x}%`;
      wrapper.style.top = `${y}%`;
    });

    wrapper.addEventListener('pointerup', async (e) => {
      if (!dragging) return;
      dragging = false;
      wrapper.classList.remove('is-dragging');
      if (moved) {
        const rect = stageViewport.getBoundingClientRect();
        const x = +Math.max(6, Math.min(94, ((e.clientX - rect.left) / rect.width) * 100)).toFixed(2);
        const y = +Math.max(58, Math.min(94, ((e.clientY - rect.top) / rect.height) * 100)).toFixed(2);
        const entry = charDomMap.get(id);
        if (entry) {
          entry.char.x = x;
          entry.char.y = y;
        }
        fetch(`/api/characters/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ x, y }),
        }).catch(() => {});
      } else {
        openSpotlight(id);
      }
    });
  }

  function showSpeechBubble(parentEl, text, ms = 3600) {
    const existing = parentEl.querySelector('.puppet-speech');
    if (existing) existing.remove();
    const bubble = document.createElement('div');
    bubble.className = 'puppet-speech';
    bubble.textContent = text;
    parentEl.appendChild(bubble);
    setTimeout(() => bubble.remove(), ms);
  }

  function triggerCharacterAction(id, action, text) {
    const entry = charDomMap.get(id);
    if (!entry) return;
    const rig = entry.el.querySelector('.puppet-rig');
    const root = entry.el.querySelector('.puppet-root');

    if (action === 'spotlight') {
      openSpotlight(id);
      return;
    }

    if (action === 'say' && text && root) {
      showSpeechBubble(root, text, 4200);
      window.HolidayAudio.playGiggleChime();
    }

    if (action === 'snowball') {
      const others = [...charDomMap.values()].filter((e) => e.char.id !== id);
      const target = others.length
        ? others[Math.floor(Math.random() * others.length)].char
        : { x: 88, y: 76 }; // Throw at Frosty!
      launchSnowball(entry.char.x, entry.char.y, target.x, target.y);
      if (root) showSpeechBubble(root, '❄️ Snowball!', 1800);
    }

    const animMap = {
      wave: 'act-wave',
      dance: 'act-dance',
      jump: 'act-jump',
      spin: 'act-spin',
      snowball: 'act-snowball',
    };
    const cls = animMap[action];
    if (rig && cls) {
      rig.classList.remove('is-idle', 'is-walking', 'act-wave', 'act-dance', 'act-jump', 'act-spin', 'act-snowball');
      void rig.offsetWidth;
      rig.classList.add(cls);
      spawnSparkleBurst(entry.char.x, entry.char.y - 12, 14);
      setTimeout(() => {
        rig.classList.remove(cls);
        rig.classList.add('is-idle');
      }, action === 'dance' ? 3900 : 2100);
    }
  }

  // =========================================================================
  // 3. Global Village Magic Events
  // =========================================================================
  function triggerSantaFlyby() {
    santaSleighEl.classList.remove('is-flying');
    void santaSleighEl.offsetWidth;
    santaSleighEl.classList.add('is-flying');
    window.HolidayAudio.playSleighBells(0, 2.2);
    showBanner('🛷 Ho! Ho! Ho! Santa & Rudolph are flying over Gingerbread Lane! ✨', 5200);

    // Shimmer trail across the sky
    let step = 0;
    const trail = setInterval(() => {
      step++;
      spawnSparkleBurst(100 - step * 9, 10 + Math.sin(step * 0.7) * 4, 8);
      if (step >= 11) clearInterval(trail);
    }, 520);
  }

  function triggerSnowballFight() {
    showBanner('❄️ SNOWBALL FIGHT ON GINGERBREAD LANE! ❄️', 3800);
    const all = [...charDomMap.values()];
    if (!all.length) {
      for (let i = 0; i < 6; i++) {
        setTimeout(() => launchSnowball(15 + Math.random() * 70, 82, 15 + Math.random() * 70, 68), i * 180);
      }
      return;
    }
    all.forEach((entry, idx) => {
      setTimeout(() => triggerCharacterAction(entry.char.id, 'snowball'), idx * 240);
    });
  }

  function triggerDanceParty() {
    showBanner('💃 North Pole Dance Party! 🎶', 4200);
    window.HolidayAudio.playTreeSparkle();
    spawnSparkleBurst(50, 50, 36);
    for (const entry of charDomMap.values()) {
      triggerCharacterAction(entry.char.id, 'dance');
    }
  }

  function triggerTreeSparkle() {
    window.HolidayAudio.playTreeSparkle();
    spawnSparkleBurst(78, 44, 34, ['#ffe291', '#ff6961', '#77dd77', '#80d8ff', '#fff7e8']);
    showBanner('🎄 The Village Christmas Tree is twinkling! ✨', 2800);
  }

  function toggleScene() {
    const next = appState?.activeScene === 'interior' ? 'village' : 'interior';
    window.HolidayAudio.playDoorKnock();
    spawnSparkleBurst(45, 60, 24);
    fetch('/api/stage/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'settings', payload: { activeScene: next } }),
    })
      .then((r) => {
        if (!r.ok && appState) {
          appState.activeScene = next;
          applyStageSettings();
        }
      })
      .catch(() => {
        if (appState) {
          appState.activeScene = next;
          applyStageSettings();
        }
      });
  }

  // =========================================================================
  // 4. Snowglobe Spotlight, Host Panel & Vintage Postcard Export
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

  function openSpotlight(id) {
    const char = (appState?.characters || []).find((c) => c.id === id);
    if (!char) return;
    spotlightCharId = id;
    document.getElementById('spotlight-name').textContent = char.name;
    const outfit = window.PuppetRenderer.findById(catalog.outfits, char.outfitId);
    document.getElementById('spotlight-tagline').textContent =
      char.tagline || `Wearing ${outfit.name} • ${char.mediaType === 'video' ? 'Live Video' : 'Photo'}`;

    const content = document.getElementById('snowglobe-content');
    content.innerHTML = '';

    if (char.mediaType === 'video' && char.displayMode !== 'ai') {
      const vid = document.createElement('video');
      vid.className = 'snowglobe-video';
      vid.src = char.mediaUrl;
      vid.autoplay = true;
      vid.loop = true;
      vid.controls = true;
      vid.playsInline = true;
      content.appendChild(vid);
    } else {
      const bigPuppet = window.PuppetRenderer.buildPuppetElement(char, catalog, {
        showName: false,
        size: 165,
        interactive: false,
      });
      content.appendChild(bigPuppet);
    }

    const toggleModeBtn = document.getElementById('spot-toggle-mode');
    if (char.aiFigurineUrl) {
      toggleModeBtn.style.display = 'inline-flex';
      toggleModeBtn.textContent = char.displayMode === 'ai' ? '🧸 Show Puppet' : '✨ Show AI Magic';
    } else {
      toggleModeBtn.style.display = 'none';
    }

    openModal('modal-spotlight');
  }

  function updateAiStatusUi() {
    const chip = document.getElementById('ai-status-chip');
    if (aiStatus?.enabled) {
      chip.classList.remove('is-off');
      chip.textContent = `✨ AI Makeover Active (${aiStatus.provider === 'gemini' ? 'Gemini' : 'OpenAI'})`;
    } else {
      chip.classList.add('is-off');
      chip.textContent = 'AI Makeover not connected yet (Instant Puppets active!)';
    }
  }

  function renderHostGuestList() {
    const list = document.getElementById('host-guest-list');
    const chars = appState?.characters || [];
    if (!chars.length) {
      list.innerHTML = '<div style="font-size:13px; color:var(--ink-soft)">No kids have joined yet.</div>';
      return;
    }
    list.innerHTML = '';
    for (const c of chars) {
      const row = document.createElement('div');
      row.className = 'guest-row';
      const label = document.createElement('span');
      label.innerHTML = `<strong>${escapeHtml(c.name)}</strong> <small style="color:var(--ink-soft)">(${c.mediaType}${c.aiFigurineUrl ? ' + ✨AI' : ''})</small>`;
      const actions = document.createElement('div');
      actions.style.display = 'flex';
      actions.style.gap = '6px';

      const spotBtn = document.createElement('button');
      spotBtn.className = 'btn-festive btn-cream';
      spotBtn.style.padding = '4px 10px';
      spotBtn.style.fontSize = '12px';
      spotBtn.textContent = '🔮';
      spotBtn.title = 'Spotlight';
      spotBtn.onclick = () => {
        closeModal('modal-host');
        openSpotlight(c.id);
      };

      const delBtn = document.createElement('button');
      delBtn.className = 'btn-festive';
      delBtn.style.padding = '4px 10px';
      delBtn.style.fontSize = '12px';
      delBtn.textContent = 'Remove';
      delBtn.onclick = () => {
        fetch(`/api/characters/${encodeURIComponent(c.id)}`, { method: 'DELETE' }).catch(() => {});
      };

      actions.append(spotBtn, delBtn);
      row.append(label, actions);
      list.appendChild(row);
    }
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }

  // Export crisp 1920x1080 vintage holiday postcard PNG!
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

    // Cream postcard outer border
    g.fillStyle = '#fff7e8';
    g.fillRect(0, 0, 1920, 1080);

    const pad = 28;
    const sw = 1920 - pad * 2;
    const sh = 1080 - pad * 2;

    const bgSrc = appState?.activeScene === 'interior' ? '/assets/scenes/interior.jpg' : '/assets/scenes/village.jpg';
    const bg = await loadImage(bgSrc);
    if (bg) g.drawImage(bg, pad, pad, sw, sh);

    // Draw Frosty buddy in village mode
    if (appState?.activeScene !== 'interior') {
      const frosty = await loadImage('/assets/props/npc-frosty.png');
      if (frosty) {
        const fw = sw * 0.095;
        const fh = (frosty.height / frosty.width) * fw;
        g.drawImage(frosty, pad + sw * 0.885 - fw / 2, pad + sh * 0.76 - fh * 0.78, fw, fh);
      }
    }

    // Draw characters sorted by y-depth
    const sorted = [...(appState?.characters || [])].sort((a, b) => a.y - b.y);
    for (const ch of sorted) {
      let cx = ch.x;
      let cy = ch.y;
      if (appState?.activeScene === 'interior') {
        cx = 14 + (ch.x / 100) * 72;
        cy = cx > 34 && cx < 66
          ? 83 + (((ch.y - 60) / 35) * 6)
          : 77 + (((ch.y - 60) / 35) * 10);
      }
      const px = pad + (cx / 100) * sw;
      const py = pad + (cy / 100) * sh;
      const depthFactor = 0.72 + ((Math.max(60, Math.min(94, cy)) - 60) / 34) * 0.42;
      const boxW = Math.round(220 * depthFactor * (ch.scale || 1));
      const boxH = Math.round(boxW * 1.35);

      // Soft ground shadow
      g.fillStyle = 'rgba(16, 26, 44, 0.35)';
      g.beginPath();
      g.ellipse(px, py, boxW * 0.32, 11, 0, 0, Math.PI * 2);
      g.fill();

      if (ch.displayMode === 'ai' && ch.aiFigurineUrl) {
        const aiImg = await loadImage(ch.aiFigurineUrl);
        if (aiImg) {
          const scale = Math.min(boxW / aiImg.width, boxH / aiImg.height);
          const dw = aiImg.width * scale;
          const dh = aiImg.height * scale;
          g.drawImage(aiImg, px - dw / 2, py - dh, dw, dh);
        }
      } else {
        const outfit = window.PuppetRenderer.findById(catalog.outfits, ch.outfitId);
        const hat = window.PuppetRenderer.findById(catalog.hats, ch.hatId);
        const bodyImg = await loadImage(outfit.image);
        const bodyH = boxH * 0.68;
        if (bodyImg) {
          const bScale = Math.min((boxW * 0.82) / bodyImg.width, bodyH / bodyImg.height);
          const bw = bodyImg.width * bScale;
          const bh = bodyImg.height * bScale;
          g.drawImage(bodyImg, px - bw / 2, py - bh, bw, bh);
        }

        const faceImg = await loadImage(ch.posterUrl || ch.mediaUrl);
        const headW = boxW * (outfit.headScale || 0.46);
        const headH = headW * 1.08;
        const headCenterX = px + (((outfit.neckX ?? 50) - 50) / 100) * boxW;
        const collarBottom = py - bodyH * (1 - (outfit.neckY ?? 8) / 100);
        const headTopY = collarBottom + headW * 0.14 - headH;

        if (faceImg) {
          g.save();
          g.beginPath();
          g.ellipse(headCenterX, headTopY + headH / 2, headW / 2, headH / 2, 0, 0, Math.PI * 2);
          g.clip();
          const crop = ch.crop || { x: 0, y: 0, zoom: 1 };
          const fScale = Math.max(headW / faceImg.width, headH / faceImg.height) * (crop.zoom || 1);
          const fw = faceImg.width * fScale;
          const fh = faceImg.height * fScale;
          const ox = ((crop.x || 0) / 100) * headW;
          const oy = ((crop.y || 0) / 100) * headH;
          g.drawImage(faceImg, headCenterX - fw / 2 + ox, headTopY + headH / 2 - fh / 2 + oy, fw, fh);
          g.restore();

          g.strokeStyle = '#f7e4be';
          g.lineWidth = 4;
          g.beginPath();
          g.ellipse(headCenterX, headTopY + headH / 2, headW / 2, headH / 2, 0, 0, Math.PI * 2);
          g.stroke();
        }

        if (hat && hat.image) {
          const hatImg = await loadImage(hat.image);
          if (hatImg) {
            const hw = headW * (hat.scale || 1.15);
            const hh = (hatImg.height / hatImg.width) * hw;
            const hx = headCenterX + ((hat.leftOffset || 0) / 100) * headW - hw / 2;
            const hy = headTopY + ((hat.topOffset ?? -46) / 100) * headH;
            g.drawImage(hatImg, hx, hy, hw, hh);
          }
        }
      }

      // Nameplate pill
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

    // Gentle snow dots & postcard brass banner
    for (let i = 0; i < 140; i++) {
      g.fillStyle = `rgba(255,252,244,${0.35 + Math.random() * 0.5})`;
      g.beginPath();
      g.arc(pad + Math.random() * sw, pad + Math.random() * sh, 2 + Math.random() * 4, 0, Math.PI * 2);
      g.fill();
    }

    // Vintage brass frame & footer stamp
    g.strokeStyle = '#a8751d';
    g.lineWidth = 6;
    g.strokeRect(pad, pad, sw, sh);

    g.fillStyle = 'rgba(255, 247, 232, 0.94)';
    g.beginPath();
    g.roundRect(pad + 30, pad + 26, 480, 74, 18);
    g.fill();
    g.strokeStyle = '#a8751d';
    g.lineWidth = 3;
    g.stroke();

    g.fillStyle = '#871c19';
    g.font = '900 34px Fraunces, Georgia, serif';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(`🎄 ${appState?.partyTitle || 'Gingerbread Lane'}`, pad + 52, pad + 64);

    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = `gingerbread-lane-postcard-${Date.now()}.png`;
    a.click();
    window.HolidayAudio.playArrival();
    showBanner('📸 Holiday Postcard downloaded!', 3000);
  }

  // =========================================================================
  // 5. WebSocket Live Sync & Wiring
  // =========================================================================
  function connectWs() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${proto}//${location.host}/ws`);
    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        handleServerMessage(msg);
      } catch (_) {}
    };
    ws.onclose = () => {
      setTimeout(connectWs, 2500);
    };
  }

  function handleServerMessage(msg) {
    if (msg.type === 'state:sync') {
      appState = msg.state;
      aiStatus = msg.ai || aiStatus;
      applyStageSettings();
      updateAiStatusUi();
      // Reconcile DOM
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
      renderCharacter(msg.character, { celebrate: Boolean(msg.celebrate) });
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

    if (msg.type === 'ai:status') {
      aiStatus = msg.ai;
      updateAiStatusUi();
      return;
    }

    if (msg.type === 'stage:event') {
      if (msg.event === 'sleigh') triggerSantaFlyby();
      if (msg.event === 'snowball-fight') triggerSnowballFight();
      if (msg.event === 'dance-party') triggerDanceParty();
      if (msg.event === 'tree-sparkle') triggerTreeSparkle();
    }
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

    document.getElementById('qr-badge').addEventListener('click', () => openModal('modal-qr'));
    document.getElementById('btn-show-big-qr').addEventListener('click', () => openModal('modal-qr'));

    document.getElementById('hotspot-door').addEventListener('click', toggleScene);
    document.getElementById('hotspot-exit').addEventListener('click', toggleScene);
    btnSceneToggle.addEventListener('click', toggleScene);

    const fireStageEvent = (event, fallbackFn) => {
      fetch('/api/stage/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event }),
      })
        .then((r) => {
          if (!r.ok && fallbackFn) fallbackFn();
        })
        .catch(() => {
          if (fallbackFn) fallbackFn();
        });
    };

    document.getElementById('hotspot-tree').addEventListener('click', () => {
      fireStageEvent('tree-sparkle', triggerTreeSparkle);
    });

    document.getElementById('hotspot-pond').addEventListener('click', () => {
      window.HolidayAudio.playGiggleChime();
      spawnSparkleBurst(74, 78, 22, ['#cceeff', '#ffffff', '#ffe291']);
      for (const entry of charDomMap.values()) {
        if (entry.char.zone === 'pond' || entry.char.x > 55) {
          triggerCharacterAction(entry.char.id, 'spin');
        }
      }
      showBanner('⛸️ Spinning on the Frozen Skating Pond! ✨', 2400);
    });

    const frostyLines = [
      'Happy Birthday! 🎩❄️',
      'Thumpety thump thump! ⛄',
      'Come skate with me! ⛸️',
      'Look at that Gingerbread House! 🏠',
      'Who wants a snowball fight?! ❄️',
    ];
    let frostyIdx = 0;
    frostyNpcEl.addEventListener('click', () => {
      frostyNpcEl.classList.remove('is-hopping');
      void frostyNpcEl.offsetWidth;
      frostyNpcEl.classList.add('is-hopping');
      window.HolidayAudio.playGiggleChime();
      spawnSparkleBurst(88, 72, 20);
      showSpeechBubble(frostyNpcEl, frostyLines[frostyIdx++ % frostyLines.length], 3200);
    });

    document.getElementById('btn-santa').addEventListener('click', () => {
      fireStageEvent('sleigh', triggerSantaFlyby);
    });

    document.getElementById('btn-snowball').addEventListener('click', () => {
      fireStageEvent('snowball-fight', triggerSnowballFight);
    });

    document.getElementById('btn-dance').addEventListener('click', () => {
      fireStageEvent('dance-party', triggerDanceParty);
    });

    btnMusic.addEventListener('click', () => {
      const playing = window.HolidayAudio.toggleMusic();
      btnMusic.classList.toggle('is-active', playing);
      btnMusic.textContent = playing ? '🔊 Music On' : '🎵 Music Box';
    });

    document.getElementById('btn-postcard').addEventListener('click', capturePostcard);
    document.getElementById('btn-host').addEventListener('click', () => {
      renderHostGuestList();
      updateAiStatusUi();
      openModal('modal-host');
    });

    // Spotlight actions
    document.getElementById('spot-dance').addEventListener('click', () => {
      if (!spotlightCharId) return;
      const id = spotlightCharId;
      closeModal('modal-spotlight');
      fetch(`/api/characters/${encodeURIComponent(id)}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'dance' }),
      });
    });

    document.getElementById('spot-snowball').addEventListener('click', () => {
      if (!spotlightCharId) return;
      const id = spotlightCharId;
      closeModal('modal-spotlight');
      fetch(`/api/characters/${encodeURIComponent(id)}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'snowball' }),
      });
    });

    document.getElementById('spot-toggle-mode').addEventListener('click', () => {
      if (!spotlightCharId) return;
      const ch = appState.characters.find((c) => c.id === spotlightCharId);
      if (!ch || !ch.aiFigurineUrl) return;
      const next = ch.displayMode === 'ai' ? 'puppet' : 'ai';
      fetch(`/api/characters/${encodeURIComponent(ch.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayMode: next }),
      });
    });

    document.getElementById('spot-remove').addEventListener('click', () => {
      if (!spotlightCharId) return;
      const id = spotlightCharId;
      fetch(`/api/characters/${encodeURIComponent(id)}`, { method: 'DELETE' });
      closeModal('modal-spotlight');
    });

    // Host Settings handlers
    document.getElementById('btn-save-title').addEventListener('click', () => {
      const partyTitle = document.getElementById('input-party-title').value.trim() || 'Gingerbread Lane';
      fetch('/api/stage/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: 'settings', payload: { partyTitle } }),
      });
    });

    for (const lvl of ['gentle', 'cozy', 'blizzard']) {
      document.getElementById(`btn-snow-${lvl}`).addEventListener('click', () => {
        fetch('/api/stage/event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ event: 'settings', payload: { snowLevel: lvl } }),
        });
      });
    }

    document.getElementById('btn-grain-toggle').addEventListener('click', () => {
      fetch('/api/stage/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: 'settings', payload: { vintageGrain: !appState.vintageGrain } }),
      });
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
        showBanner('✨ AI Claymation Makeover is now LIVE for all phones! ✨', 3600);
      }
    });

    window.addEventListener('resize', () => {
      resizeCanvas();
      for (const entry of charDomMap.values()) {
        renderCharacter(entry.char);
      }
    });
  }

  async function init() {
    resizeCanvas();
    wireUi();
    requestAnimationFrame(tickFx);

    const res = await fetch('/api/state');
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

    // Charming surprise Santa flyby every 3.5 minutes automatically during the party!
    setInterval(() => {
      if (appState?.activeScene === 'village') triggerSantaFlyby();
    }, 210000);
  }

  init().catch((err) => console.error('Stage init failed:', err));
})();
