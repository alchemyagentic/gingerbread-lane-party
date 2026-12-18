(function () {
  function getVillageSlug() {
    const m = location.pathname.match(/^\/v\/([^/]+)/);
    if (m) return decodeURIComponent(m[1]);
    return new URLSearchParams(location.search).get('village') || 'langtry-and-friends';
  }

  const villageSlug = getVillageSlug();
  const STORAGE_KEY = `holiday_world_kids_${villageSlug}`;

  let catalog = null;
  let allCharacters = [];
  let myKidIds = loadSavedKidIds();
  let activeCharId = null;
  let activeTab = 'studio';
  let worldFrameLoaded = false;

  const draft = {
    name: '',
    customNotes: '',
    styleId: 'mix',
    outfitId: 'nashville-cowboy',
    propId: 'auto',
    zone: 'opry-stage',
    photoItems: [], // { file, url }
    videoFile: null,
    posterBlob: null,
  };

  function loadSavedKidIds() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveKidId(id) {
    if (!myKidIds.includes(id)) {
      myKidIds.push(id);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(myKidIds));
      } catch (_) {}
    }
  }

  function showStatus(elId, msg, isError = false) {
    const el = document.getElementById(elId);
    if (!msg) {
      el.className = 'status-banner';
      el.textContent = '';
      return;
    }
    el.className = `status-banner is-show ${isError ? 'is-error' : 'is-ok'}`;
    el.textContent = msg;
  }

  function upsertChar(ch) {
    const idx = allCharacters.findIndex((c) => c.id === ch.id);
    if (idx >= 0) allCharacters[idx] = ch;
    else allCharacters.push(ch);
  }

  // =========================================================================
  // Tab Navigation (Studio | Live World | My Character)
  // =========================================================================
  function switchTab(tab) {
    activeTab = tab;
    document.getElementById('view-studio').classList.toggle('is-hidden', tab !== 'studio');
    document.getElementById('view-world').classList.toggle('is-hidden', tab !== 'world');
    document.getElementById('view-play').classList.toggle('is-hidden', tab !== 'play');

    document.querySelectorAll('.pocket-tab').forEach((btn) =>
      btn.classList.toggle('is-active', btn.dataset.tab === tab)
    );

    if (tab === 'world' && !worldFrameLoaded) {
      const embedSrc =
        villageSlug === 'langtry-and-friends'
          ? '/?embed=1'
          : `/v/${encodeURIComponent(villageSlug)}?embed=1`;
      document.getElementById('world-embed-frame').src = embedSrc;
      worldFrameLoaded = true;
    }

    if (tab === 'play') {
      const ch = allCharacters.find((c) => c.id === activeCharId) ||
        myKidIds.map((id) => allCharacters.find((c) => c.id === id)).filter(Boolean).pop();
      if (ch) {
        activeCharId = ch.id;
        renderPlayView(ch);
      } else {
        switchTab('studio');
      }
    }

    renderKidSwitcher();
  }

  function renderKidSwitcher() {
    const el = document.getElementById('kid-switcher');
    const mine = myKidIds.map((id) => allCharacters.find((c) => c.id === id)).filter(Boolean);
    if (!mine.length) {
      el.innerHTML = '';
      return;
    }
    el.innerHTML = '';
    for (const k of mine) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `kid-chip${activeTab === 'play' && activeCharId === k.id ? ' is-active' : ''}`;
      chip.textContent = `🎄 ${k.name}`;
      chip.onclick = () => {
        activeCharId = k.id;
        switchTab('play');
      };
      el.appendChild(chip);
    }
    const addChip = document.createElement('button');
    addChip.type = 'button';
    addChip.className = `kid-chip${activeTab === 'studio' ? ' is-active' : ''}`;
    addChip.textContent = '➕ New Character';
    addChip.onclick = () => switchTab('studio');
    el.appendChild(addChip);
  }

  // =========================================================================
  // Studio Pickers & Multi-Photo / Video Upload
  // =========================================================================
  function renderStudioPickers() {
    if (!catalog) return;

    const stylesEl = document.getElementById('studio-styles');
    stylesEl.innerHTML = '';
    for (const s of catalog.styles) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `style-tile${draft.styleId === s.id ? ' is-selected' : ''}`;
      b.innerHTML = `<strong>${s.name}</strong><span>${s.desc}</span>`;
      b.onclick = () => {
        draft.styleId = s.id;
        renderStudioPickers();
      };
      stylesEl.appendChild(b);
    }

    const outfitsEl = document.getElementById('studio-outfits');
    outfitsEl.innerHTML = '';
    for (const o of catalog.outfits) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `picker-tile${draft.outfitId === o.id ? ' is-selected' : ''}`;
      b.innerHTML = `<span class="tile-emoji">${o.emoji}</span><span class="tile-name">${o.name}</span><span class="tile-badge">${o.badge}</span>`;
      b.onclick = () => {
        draft.outfitId = o.id;
        renderStudioPickers();
      };
      outfitsEl.appendChild(b);
    }

    const propsEl = document.getElementById('studio-props');
    propsEl.innerHTML = '';
    for (const p of catalog.props) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `picker-tile${draft.propId === p.id ? ' is-selected' : ''}`;
      b.innerHTML = `<span class="tile-emoji">${p.emoji}</span><span class="tile-name">${p.name}</span>`;
      b.onclick = () => {
        draft.propId = p.id;
        renderStudioPickers();
      };
      propsEl.appendChild(b);
    }

    renderZoneRow('studio-zones', draft.zone, (zoneId) => {
      draft.zone = zoneId;
      renderStudioPickers();
    });
  }

  function renderZoneRow(containerId, selectedId, onSelect) {
    const el = document.getElementById(containerId);
    el.innerHTML = '';
    for (const z of catalog.zones) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `zone-pill${z.id === selectedId ? ' is-selected' : ''}`;
      btn.textContent = `${z.emoji} ${z.name}`;
      btn.onclick = () => onSelect(z.id);
      el.appendChild(btn);
    }
  }

  function renderPhotoThumbs() {
    const wrap = document.getElementById('photo-thumbs');
    wrap.innerHTML = '';
    draft.photoItems.forEach((item, idx) => {
      const box = document.createElement('div');
      box.className = 'photo-thumb-item';
      box.innerHTML = `<img src="${item.url}" alt="Reference photo ${idx + 1}" />`;
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'photo-thumb-del';
      del.textContent = '×';
      del.onclick = () => {
        URL.revokeObjectURL(item.url);
        draft.photoItems.splice(idx, 1);
        renderPhotoThumbs();
      };
      box.appendChild(del);
      wrap.appendChild(box);
    });

    if (draft.videoFile) {
      const box = document.createElement('div');
      box.className = 'photo-thumb-item';
      box.style.display = 'flex';
      box.style.alignItems = 'center';
      box.style.justifyContent = 'center';
      box.style.color = '#ffe291';
      box.style.fontSize = '12px';
      box.style.fontWeight = '700';
      box.textContent = '🎥 Video';
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'photo-thumb-del';
      del.textContent = '×';
      del.onclick = () => {
        draft.videoFile = null;
        draft.posterBlob = null;
        renderPhotoThumbs();
      };
      box.appendChild(del);
      wrap.appendChild(box);
    }
  }

  function extractVideoPoster(file) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const v = document.createElement('video');
      v.src = url;
      v.muted = true;
      v.playsInline = true;
      const done = () => {
        try {
          const c = document.createElement('canvas');
          c.width = v.videoWidth || 640;
          c.height = v.videoHeight || 640;
          c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
          c.toBlob((blob) => {
            URL.revokeObjectURL(url);
            resolve(blob);
          }, 'image/jpeg', 0.88);
        } catch (_) {
          URL.revokeObjectURL(url);
          resolve(null);
        }
      };
      v.addEventListener('seeked', done, { once: true });
      v.addEventListener('loadeddata', () => {
        try {
          v.currentTime = Math.min(0.4, (v.duration || 1) / 3);
        } catch (_) {
          done();
        }
      });
      v.addEventListener('error', () => {
        URL.revokeObjectURL(url);
        resolve(null);
      }, { once: true });
      setTimeout(() => resolve(null), 4000);
    });
  }

  // =========================================================================
  // Forge New Character via Nano Banana 3!
  // =========================================================================
  async function forgeNewCharacter() {
    const name = document.getElementById('kid-name').value.trim();
    if (!name) {
      showStatus('studio-status', 'Type your name first!', true);
      document.getElementById('kid-name').focus();
      return;
    }
    if (!draft.photoItems.length && !draft.posterBlob) {
      showStatus('studio-status', 'Add at least 1 photo (or video clip) so Nano Banana 3 can sculpt your character!', true);
      return;
    }

    const btn = document.getElementById('btn-forge-char');
    const prog = document.getElementById('forge-progress');
    const progText = document.getElementById('forge-progress-text');
    btn.disabled = true;
    prog.classList.remove('is-hidden');
    showStatus('studio-status', '');

    const messages = [
      'Sculpting your Rankin/Bass clay & felt figurine with Nano Banana 3...',
      'Stitching your festive holiday outfit & boots...',
      'Dropping you right into North Pole Nashville...',
    ];
    let mIdx = 0;
    const msgTimer = setInterval(() => {
      mIdx = (mIdx + 1) % messages.length;
      progText.textContent = messages[mIdx];
    }, 3600);

    try {
      const form = new FormData();
      form.append('village', villageSlug);
      form.append('name', name);
      form.append('customNotes', document.getElementById('kid-notes').value.trim());
      form.append('styleId', draft.styleId);
      form.append('outfitId', draft.outfitId);
      form.append('propId', draft.propId);
      form.append('zone', draft.zone);

      draft.photoItems.slice(0, 3).forEach((item, i) => {
        form.append('photos', item.file, `photo-${i}.jpg`);
      });
      if (draft.videoFile) {
        form.append('video', draft.videoFile, draft.videoFile.name || 'clip.mp4');
      }
      if (draft.posterBlob) {
        form.append('poster', draft.posterBlob, 'poster.jpg');
      }

      const res = await fetch(`/api/characters?village=${encodeURIComponent(villageSlug)}`, {
        method: 'POST',
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not forge character');

      upsertChar(data.character);
      saveKidId(data.character.id);
      activeCharId = data.character.id;

      // Clear draft for next family member
      draft.photoItems.forEach((p) => URL.revokeObjectURL(p.url));
      draft.photoItems = [];
      draft.videoFile = null;
      draft.posterBlob = null;
      document.getElementById('kid-name').value = '';
      document.getElementById('kid-notes').value = '';
      renderPhotoThumbs();

      switchTab('play');
      showStatus('play-status', `🎉 ${data.character.name} is LIVE on the big screen! Your 4 animated poses are finishing now...`, false);
    } catch (err) {
      showStatus('studio-status', err.message, true);
    } finally {
      clearInterval(msgTimer);
      prog.classList.add('is-hidden');
      btn.disabled = false;
    }
  }

  // =========================================================================
  // Play, Wardrobe Closet, Living 5s Movie & 3D Spin Toy View
  // =========================================================================
  function renderPlayView(char) {
    if (!char || !catalog) return;
    document.getElementById('play-kid-name').textContent = char.name;
    const heroImg = document.getElementById('play-hero-img');
    heroImg.src = (char.frames && char.frames.idle) || char.heroUrl;

    const badge = document.getElementById('play-status-badge');
    badge.textContent =
      char.sheetStatus === 'generating'
        ? '✨ Forging 4 animated stop-motion poses (~12s)...'
        : char.sheetStatus === 'ready'
          ? '✨ 4-Pose Stop-Motion Active • Live on TV!'
          : '📡 Live in North Pole Nashville!';

    // 4-pose thumbnail strip
    const strip = document.getElementById('play-pose-strip');
    strip.innerHTML = '';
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
        b.className = `pose-btn${idx === 0 ? ' is-active' : ''}`;
        b.innerHTML = `<img src="${char.frames[key]}" alt="${label}" /><span>${label}</span>`;
        b.onclick = () => {
          heroImg.src = char.frames[key];
          strip.querySelectorAll('.pose-btn').forEach((x) => x.classList.toggle('is-active', x === b));
        };
        strip.appendChild(b);
      });
    }

    // Living 5-Second Video Slot
    const vidSlot = document.getElementById('slot-living-video');
    const vidBtn = document.getElementById('btn-forge-video');
    vidSlot.innerHTML = '';
    if (char.livingVideoUrl) {
      const v = document.createElement('video');
      v.src = char.livingVideoUrl;
      v.controls = true;
      v.loop = true;
      v.playsInline = true;
      vidSlot.appendChild(v);
      vidBtn.disabled = false;
      vidBtn.textContent = '🎬 Play on Big TV!';
      vidBtn.onclick = () => sendAction('spotlight-video');
    } else if (char.livingVideoStatus === 'generating') {
      vidSlot.innerHTML = '<div style="padding:18px 8px;font-size:12px">✨ Creating 5s stop-motion movie w/ sound...</div>';
      vidBtn.disabled = true;
      vidBtn.textContent = '✨ Generating...';
    } else {
      vidSlot.innerHTML = '<div style="padding:16px 8px;font-size:11.5px;opacity:0.85">5-sec Rankin/Bass clip with sleigh bells & music!</div>';
      vidBtn.disabled = false;
      vidBtn.textContent = '🎬 Bring Me to Life!';
      vidBtn.onclick = triggerLivingVideo;
    }

    // 3D Clay Figurine Slot
    const m3dSlot = document.getElementById('slot-model-3d');
    const m3dBtn = document.getElementById('btn-forge-3d');
    m3dSlot.innerHTML = '';
    if (char.model3dUrl) {
      const mv = document.createElement('model-viewer');
      mv.setAttribute('src', char.model3dUrl);
      mv.setAttribute('camera-controls', '');
      mv.setAttribute('auto-rotate', '');
      mv.setAttribute('shadow-intensity', '1');
      m3dSlot.appendChild(mv);
      m3dBtn.disabled = false;
      m3dBtn.textContent = '🧊 Show 3D on TV!';
      m3dBtn.onclick = () => sendAction('spotlight-3d');
    } else if (char.model3dStatus === 'generating') {
      m3dSlot.innerHTML = '<div style="padding:18px 8px;font-size:12px">✨ Sculpting your 360° 3D clay toy (~30s)...</div>';
      m3dBtn.disabled = true;
      m3dBtn.textContent = '✨ Sculpting 3D...';
    } else {
      m3dSlot.innerHTML = '<div style="padding:16px 8px;font-size:11.5px;opacity:0.85">Real 3D figurine you can spin with your finger!</div>';
      m3dBtn.disabled = false;
      m3dBtn.textContent = '🧊 Sculpt 3D Toy!';
      m3dBtn.onclick = trigger3dModel;
    }

    // True Wardrobe Closet grid (shows ✓ In Closet badge for cached outfits!)
    const outfitsEl = document.getElementById('play-outfits');
    outfitsEl.innerHTML = '';
    for (const o of catalog.outfits) {
      const inCloset = Boolean(char.wardrobe && char.wardrobe[o.id]);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `picker-tile${char.outfitId === o.id ? ' is-selected' : ''}`;
      b.innerHTML = `
        ${inCloset ? '<span class="closet-tag">✓ Instant</span>' : ''}
        <span class="tile-emoji">${o.emoji}</span>
        <span class="tile-name">${o.name}</span>
      `;
      b.onclick = () => swapWardrobeOutfit(o.id, o.name, inCloset);
      outfitsEl.appendChild(b);
    }

    // Walk across all 3 Nashville districts!
    renderZoneRow('play-zones', char.zone, async (zoneId) => {
      const res = await fetch(`/api/characters/${encodeURIComponent(char.id)}?village=${encodeURIComponent(villageSlug)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ village: villageSlug, zone: zoneId }),
      });
      const data = await res.json();
      if (data.character) {
        upsertChar(data.character);
        renderPlayView(data.character);
      }
    });
  }

  async function swapWardrobeOutfit(outfitId, outfitName, inCloset) {
    if (!activeCharId) return;
    showStatus(
      'play-status',
      inCloset ? `👕 Switching to ${outfitName}...` : `✨ Nano Banana 3 is tailoring ${outfitName} for your character (~12s)...`,
      false
    );
    try {
      const res = await fetch(`/api/characters/${encodeURIComponent(activeCharId)}/outfit?village=${encodeURIComponent(villageSlug)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ village: villageSlug, outfitId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Outfit change failed');
      upsertChar(data.character);
      renderPlayView(data.character);
      showStatus('play-status', `✨ Looking sharp in ${outfitName}! Check the big TV!`, false);
    } catch (err) {
      showStatus('play-status', err.message, true);
    }
  }

  async function triggerLivingVideo() {
    if (!activeCharId) return;
    showStatus('play-status', '🎬 Generating your 5-second Rankin/Bass stop-motion movie with sound (~10s)...', false);
    try {
      const res = await fetch(`/api/characters/${encodeURIComponent(activeCharId)}/living-video?village=${encodeURIComponent(villageSlug)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ village: villageSlug }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Video generation failed');
      upsertChar(data.character);
      renderPlayView(data.character);
      showStatus('play-status', '🎬 Your Living Stop-Motion Movie is ready! Tap "Play on Big TV!"', false);
    } catch (err) {
      showStatus('play-status', err.message, true);
    }
  }

  async function trigger3dModel() {
    if (!activeCharId) return;
    showStatus('play-status', '🧊 Sculpting your 360° 3D Clay Figurine (~25–45s)... you can keep playing while it sculpts!', false);
    try {
      const res = await fetch(`/api/characters/${encodeURIComponent(activeCharId)}/model-3d?village=${encodeURIComponent(villageSlug)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ village: villageSlug }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '3D sculpting failed');
      upsertChar(data.character);
      renderPlayView(data.character);
      showStatus('play-status', '🧊 Your 3D Clay Toy is ready! Drag it with your finger to spin 360°!', false);
    } catch (err) {
      showStatus('play-status', err.message, true);
    }
  }

  function sendAction(action, text) {
    if (!activeCharId) return;
    fetch(`/api/characters/${encodeURIComponent(activeCharId)}/action?village=${encodeURIComponent(villageSlug)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ village: villageSlug, action, text }),
    }).catch(() => {});
  }

  function renderPhrases() {
    const el = document.getElementById('play-phrases');
    el.innerHTML = '';
    for (const phrase of catalog.phrases) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'phrase-btn';
      b.textContent = phrase;
      b.onclick = () => sendAction('say', phrase);
      el.appendChild(b);
    }
  }

  // =========================================================================
  // WebSocket Live Sync & Event Wiring
  // =========================================================================
  function connectWs() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${location.host}/ws?village=${encodeURIComponent(villageSlug)}`);
    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.type === 'character:updated' && msg.character) {
          upsertChar(msg.character);
          if (activeCharId === msg.character.id && activeTab === 'play') {
            renderPlayView(msg.character);
          }
        }
        if (msg.type === 'character:removed') {
          allCharacters = allCharacters.filter((c) => c.id !== msg.id);
          if (activeCharId === msg.id) {
            activeCharId = null;
            switchTab('studio');
          } else {
            renderKidSwitcher();
          }
        }
      } catch (_) {}
    };
    ws.onclose = () => setTimeout(connectWs, 3000);
  }

  function wireEvents() {
    document.querySelectorAll('.pocket-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    document.getElementById('btn-pick-photo').addEventListener('click', () => {
      document.getElementById('input-photo').click();
    });

    document.getElementById('btn-pick-video').addEventListener('click', () => {
      document.getElementById('input-video').click();
    });

    document.getElementById('input-photo').addEventListener('change', (e) => {
      const files = [...(e.target.files || [])];
      for (const f of files) {
        if (draft.photoItems.length >= 3) break;
        draft.photoItems.push({ file: f, url: URL.createObjectURL(f) });
      }
      e.target.value = '';
      renderPhotoThumbs();
      showStatus('studio-status', '');
    });

    document.getElementById('input-video').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      draft.videoFile = file;
      draft.posterBlob = await extractVideoPoster(file);
      e.target.value = '';
      renderPhotoThumbs();
      showStatus('studio-status', '🎥 Video added! Nano Banana 3 will sculpt your character from it!', false);
    });

    document.getElementById('btn-forge-char').addEventListener('click', forgeNewCharacter);

    document.querySelectorAll('.remote-action-btn').forEach((btn) => {
      btn.addEventListener('click', () => sendAction(btn.dataset.action));
    });

    document.getElementById('btn-send-phrase').addEventListener('click', () => {
      const inp = document.getElementById('custom-phrase');
      const text = inp.value.trim();
      if (!text) return;
      sendAction('say', text);
      inp.value = '';
    });

    document.getElementById('btn-add-another').addEventListener('click', () => switchTab('studio'));

    document.getElementById('btn-world-sleigh').addEventListener('click', () => {
      fetch(`/api/stage/event?village=${encodeURIComponent(villageSlug)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ village: villageSlug, event: 'sleigh' }),
      });
    });

    document.getElementById('btn-world-jam').addEventListener('click', () => {
      fetch(`/api/stage/event?village=${encodeURIComponent(villageSlug)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ village: villageSlug, event: 'opry-jam' }),
      });
    });

    document.getElementById('btn-new-family').addEventListener('click', async () => {
      const name = document.getElementById('new-family-name').value.trim();
      if (!name) return;
      const res = await fetch('/api/villages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (data.tvUrl) {
        document.getElementById('new-family-link').innerHTML =
          `✨ Ready! Open <a href="${data.joinUrl}" style="color:#fff7e8;text-decoration:underline">${data.joinUrl}</a>`;
      }
    });
  }

  async function init() {
    wireEvents();
    const res = await fetch(`/api/state?village=${encodeURIComponent(villageSlug)}`);
    const data = await res.json();
    catalog = data.catalog;
    allCharacters = data.state.characters || [];

    document.getElementById('booth-party-title').textContent = `🎸 ${data.state.partyTitle}`;
    document.getElementById('booth-party-sub').textContent = `${data.state.partySubtitle} • Become a Real 1960s Character!`;
    document.getElementById('link-full-tv').href =
      villageSlug === 'langtry-and-friends' ? '/' : `/v/${encodeURIComponent(villageSlug)}`;

    renderStudioPickers();
    renderPhrases();

    const existingMine = myKidIds.filter((id) => allCharacters.some((c) => c.id === id));
    if (existingMine.length) {
      activeCharId = existingMine[existingMine.length - 1];
      switchTab('play');
    } else {
      renderKidSwitcher();
    }

    connectWs();
  }

  init().catch((err) => console.error('Studio init failed:', err));
})();
