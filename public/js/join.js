(function () {
  const STORAGE_KEY = 'gingerbread_lane_my_kids_v1';

  let catalog = null;
  let aiStatus = { enabled: false, provider: null };
  let allCharacters = [];
  let myKidIds = loadSavedKidIds();
  let activeRemoteId = null;
  let selectedMagicStyle = 'mix';

  // Draft state for creating a new character
  const draft = {
    name: '',
    mediaType: 'photo',
    mediaBlob: null,
    mediaPreviewUrl: null,
    posterBlob: null,
    outfitId: 'ugly-sweater',
    hatId: 'santa-hat',
    zone: 'courtyard',
    vintageFilter: true,
    crop: { x: 0, y: 0, zoom: 1.15 },
  };

  // Recorder handles
  let mediaStream = null;
  let mediaRecorder = null;
  let recordedChunks = [];

  // DOM refs
  const viewCreate = document.getElementById('view-create');
  const viewRemote = document.getElementById('view-remote');
  const kidSwitcher = document.getElementById('kid-switcher');
  const createPuppetMount = document.getElementById('create-puppet-mount');
  const createPreviewHint = document.getElementById('create-preview-hint');
  const remotePuppetMount = document.getElementById('remote-puppet-mount');

  function loadSavedKidIds() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = JSON.parse(raw || '[]');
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

  // Generate an adorable default placeholder smiling gingerbread face data URL before a photo is picked
  const PLACEHOLDER_FACE =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
        <rect width="120" height="120" fill="#f5dfb9"/>
        <circle cx="42" cy="48" r="6" fill="#2c1810"/>
        <circle cx="78" cy="48" r="6" fill="#2c1810"/>
        <circle cx="30" cy="64" r="9" fill="#eb8a7b" opacity="0.55"/>
        <circle cx="90" cy="64" r="9" fill="#eb8a7b" opacity="0.55"/>
        <path d="M40 70 Q60 88 80 70" fill="none" stroke="#871c19" stroke-width="5.5" stroke-linecap="round"/>
      </svg>`
    );

  // =========================================================================
  // Render Pickers & Live Previews
  // =========================================================================
  function renderOutfitGrid(containerId, selectedId, onSelect) {
    const el = document.getElementById(containerId);
    el.innerHTML = '';
    for (const outfit of catalog.outfits) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `picker-tile${outfit.id === selectedId ? ' is-selected' : ''}`;
      btn.innerHTML = `<img src="${outfit.image}" alt="${outfit.name}" /><span>${outfit.name}</span>`;
      btn.addEventListener('click', () => onSelect(outfit.id));
      el.appendChild(btn);
    }
  }

  function renderHatGrid(containerId, selectedId, onSelect) {
    const el = document.getElementById(containerId);
    el.innerHTML = '';
    for (const hat of catalog.hats) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `picker-tile${hat.id === selectedId ? ' is-selected' : ''}`;
      const thumb = hat.image
        ? `<img src="${hat.image}" alt="${hat.name}" />`
        : `<div style="height:62px;display:flex;align-items:center;justify-content:center;font-size:28px">✨</div>`;
      btn.innerHTML = `${thumb}<span>${hat.name}</span>`;
      btn.addEventListener('click', () => onSelect(hat.id));
      el.appendChild(btn);
    }
  }

  function renderZoneRow(containerId, selectedId, onSelect) {
    const el = document.getElementById(containerId);
    el.innerHTML = '';
    for (const z of catalog.zones) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `zone-pill${z.id === selectedId ? ' is-selected' : ''}`;
      btn.textContent = `${z.icon} ${z.name}`;
      btn.addEventListener('click', () => onSelect(z.id));
      el.appendChild(btn);
    }
  }

  function renderCreatePreview() {
    if (!catalog) return;
    createPuppetMount.innerHTML = '';
    const previewChar = {
      name: draft.name || 'You!',
      mediaType: draft.mediaBlob ? draft.mediaType : 'photo',
      mediaUrl: draft.mediaPreviewUrl || PLACEHOLDER_FACE,
      outfitId: draft.outfitId,
      hatId: draft.hatId,
      vintageFilter: draft.vintageFilter,
      crop: draft.crop,
      displayMode: 'puppet',
    };
    const puppet = window.PuppetRenderer.buildPuppetElement(previewChar, catalog, {
      showName: true,
      size: 148,
      interactive: false,
    });
    createPuppetMount.appendChild(puppet);
    createPreviewHint.textContent = draft.mediaBlob
      ? draft.mediaType === 'video'
        ? '🎥 Live looping video preview!'
        : '📸 Looking festive!'
      : '📸 Snap a photo or video below!';
  }

  function renderKidSwitcher() {
    const validKids = myKidIds
      .map((id) => allCharacters.find((c) => c.id === id))
      .filter(Boolean);

    if (!validKids.length) {
      kidSwitcher.innerHTML = '';
      return;
    }

    kidSwitcher.innerHTML = '';
    for (const k of validKids) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `kid-chip${activeRemoteId === k.id ? ' is-active' : ''}`;
      chip.textContent = `🎄 ${k.name}`;
      chip.addEventListener('click', () => openRemoteFor(k.id));
      kidSwitcher.appendChild(chip);
    }
    const addChip = document.createElement('button');
    addChip.type = 'button';
    addChip.className = `kid-chip${!activeRemoteId ? ' is-active' : ''}`;
    addChip.textContent = '➕ New Kid';
    addChip.addEventListener('click', () => openCreateView());
    kidSwitcher.appendChild(addChip);
  }

  function openCreateView() {
    activeRemoteId = null;
    viewRemote.classList.add('is-hidden');
    viewCreate.classList.remove('is-hidden');
    renderKidSwitcher();
    renderCreatePreview();
  }

  function openRemoteFor(id) {
    const char = allCharacters.find((c) => c.id === id);
    if (!char) {
      openCreateView();
      return;
    }
    activeRemoteId = id;
    viewCreate.classList.add('is-hidden');
    viewRemote.classList.remove('is-hidden');
    renderKidSwitcher();
    renderRemoteView(char);
  }

  function renderRemoteView(char) {
    document.getElementById('remote-kid-name').textContent = char.name;
    remotePuppetMount.innerHTML = '';
    const puppet = window.PuppetRenderer.buildPuppetElement(char, catalog, {
      showName: true,
      size: 150,
      interactive: false,
    });
    remotePuppetMount.appendChild(puppet);

    renderOutfitGrid('remote-outfits', char.outfitId, (outfitId) => patchActiveChar({ outfitId }));
    renderHatGrid('remote-hats', char.hatId, (hatId) => patchActiveChar({ hatId }));
    renderZoneRow('remote-zones', char.zone, (zone) => patchActiveChar({ zone }));

    const toggleAiBtn = document.getElementById('btn-toggle-ai-mode');
    if (char.aiFigurineUrl) {
      toggleAiBtn.style.display = 'inline-flex';
      toggleAiBtn.textContent = char.displayMode === 'ai' ? '🧸 Use Real Face Puppet' : '✨ Use Magic Figurine';
    } else {
      toggleAiBtn.style.display = 'none';
    }

    const magicBtn = document.getElementById('btn-run-magic');
    const magicDesc = document.getElementById('magic-desc');
    if (aiStatus?.enabled) {
      magicBtn.disabled = false;
      magicDesc.textContent = `Turn ${char.name}'s photo into a genuine 1960s stop-motion & Frosty cartoon figurine wearing your chosen outfit!`;
    } else {
      magicBtn.disabled = false;
      magicDesc.textContent =
        'Want a full AI Rankin/Bass figurine? Ask the party host to enable Gemini or OpenAI in ⚙️ Host Settings on the TV — your instant animated puppet is already live!';
    }
  }

  async function patchActiveChar(patch) {
    if (!activeRemoteId) return;
    try {
      const res = await fetch(`/api/characters/${encodeURIComponent(activeRemoteId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (data.character) {
        upsertChar(data.character);
        renderRemoteView(data.character);
      }
    } catch (_) {}
  }

  function upsertChar(ch) {
    const idx = allCharacters.findIndex((c) => c.id === ch.id);
    if (idx >= 0) allCharacters[idx] = ch;
    else allCharacters.push(ch);
  }

  // =========================================================================
  // Photo & Video Capture (including poster frame extraction for videos!)
  // =========================================================================
  function captureVideoPosterBlob(videoUrl) {
    return new Promise((resolve) => {
      const v = document.createElement('video');
      v.src = videoUrl;
      v.muted = true;
      v.playsInline = true;
      v.currentTime = 0.25;
      const done = () => {
        try {
          const c = document.createElement('canvas');
          const w = v.videoWidth || 480;
          const h = v.videoHeight || 480;
          c.width = w;
          c.height = h;
          c.getContext('2d').drawImage(v, 0, 0, w, h);
          c.toBlob((blob) => resolve(blob), 'image/jpeg', 0.86);
        } catch (_) {
          resolve(null);
        }
      };
      v.addEventListener('seeked', done, { once: true });
      v.addEventListener('loadeddata', () => {
        if (v.readyState >= 2) {
          try {
            v.currentTime = Math.min(0.3, v.duration / 3 || 0);
          } catch (_) {
            done();
          }
        }
      });
      v.addEventListener('error', () => resolve(null), { once: true });
      setTimeout(() => resolve(null), 4000);
    });
  }

  function setDraftMedia(fileOrBlob, isVideo, posterBlob = null) {
    if (draft.mediaPreviewUrl && draft.mediaPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(draft.mediaPreviewUrl);
    }
    draft.mediaType = isVideo ? 'video' : 'photo';
    draft.mediaBlob = fileOrBlob;
    draft.mediaPreviewUrl = URL.createObjectURL(fileOrBlob);
    draft.posterBlob = posterBlob;
    document.getElementById('crop-panel').classList.remove('is-hidden');
    showStatus('create-status', '');
    renderCreatePreview();

    if (isVideo && !posterBlob) {
      captureVideoPosterBlob(draft.mediaPreviewUrl).then((b) => {
        if (b) draft.posterBlob = b;
      });
    }
  }

  async function openCameraRecorder() {
    const box = document.getElementById('recorder-box');
    const liveVid = document.getElementById('recorder-live');
    const statusEl = document.getElementById('recorder-status');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      // Fallback to native phone camera video capture!
      document.getElementById('input-video').click();
      return;
    }

    try {
      stopCameraRecorder();
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } },
        audio: true,
      });
      liveVid.srcObject = mediaStream;
      box.classList.remove('is-hidden');
      statusEl.textContent = 'Smile, wave, or make a silly face! Ready for 3s';
    } catch (_) {
      // If camera permission blocked or HTTP without camera API, fallback smoothly to native file/camera input
      document.getElementById('input-video').click();
    }
  }

  function stopCameraRecorder() {
    if (mediaStream) {
      mediaStream.getTracks().forEach((t) => t.stop());
      mediaStream = null;
    }
    document.getElementById('recorder-box').classList.add('is-hidden');
  }

  function startThreeSecRecording() {
    if (!mediaStream) return;
    const statusEl = document.getElementById('recorder-status');
    const startBtn = document.getElementById('btn-start-rec');
    const liveVid = document.getElementById('recorder-live');
    startBtn.disabled = true;

    // Grab a sharp still poster frame right as they smile!
    let stillBlob = null;
    try {
      const c = document.createElement('canvas');
      c.width = liveVid.videoWidth || 480;
      c.height = liveVid.videoHeight || 480;
      const g = c.getContext('2d');
      g.translate(c.width, 0);
      g.scale(-1, 1);
      g.drawImage(liveVid, 0, 0, c.width, c.height);
      c.toBlob((b) => (stillBlob = b), 'image/jpeg', 0.88);
    } catch (_) {}

    recordedChunks = [];
    const mimeCandidates = ['video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';

    mediaRecorder = new MediaRecorder(mediaStream, mimeType ? { mimeType } : undefined);
    mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) recordedChunks.push(e.data);
    };
    mediaRecorder.onstop = () => {
      const blob = new Blob(recordedChunks, { type: mimeType || 'video/webm' });
      setDraftMedia(blob, true, stillBlob);
      stopCameraRecorder();
      startBtn.disabled = false;
    };

    mediaRecorder.start();
    let left = 3;
    statusEl.textContent = `🔴 Recording... ${left}!`;
    const timer = setInterval(() => {
      left--;
      if (left > 0) {
        statusEl.textContent = `🔴 Recording... ${left}!`;
      } else {
        clearInterval(timer);
        statusEl.textContent = '✨ Got it!';
        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
          mediaRecorder.stop();
        }
      }
    }, 1000);
  }

  // =========================================================================
  // Submit Character to Live Village
  // =========================================================================
  async function submitNewKid() {
    const name = document.getElementById('kid-name').value.trim();
    if (!name) {
      showStatus('create-status', 'Please type your name first!', true);
      document.getElementById('kid-name').focus();
      return;
    }
    if (!draft.mediaBlob) {
      showStatus('create-status', 'Tap Photo or 3-Sec Video to add your smiling face!', true);
      return;
    }

    const btn = document.getElementById('btn-submit-kid');
    btn.disabled = true;
    btn.textContent = '✨ Dropping you into Gingerbread Lane...';
    showStatus('create-status', '');

    try {
      const form = new FormData();
      form.append('name', name);
      form.append('outfitId', draft.outfitId);
      form.append('hatId', draft.hatId);
      form.append('zone', draft.zone);
      form.append('vintageFilter', String(draft.vintageFilter));
      form.append('crop', JSON.stringify(draft.crop));

      const ext = draft.mediaType === 'video' ? (draft.mediaBlob.type.includes('mp4') ? 'mp4' : 'webm') : 'jpg';
      form.append('media', draft.mediaBlob, `kid.${ext}`);
      if (draft.posterBlob) {
        form.append('poster', draft.posterBlob, 'poster.jpg');
      }

      const res = await fetch('/api/characters', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');

      upsertChar(data.character);
      saveKidId(data.character.id);

      // Reset draft for next sibling
      draft.name = '';
      draft.mediaBlob = null;
      draft.posterBlob = null;
      document.getElementById('kid-name').value = '';
      document.getElementById('crop-panel').classList.add('is-hidden');

      openRemoteFor(data.character.id);
    } catch (err) {
      showStatus('create-status', err.message || 'Something went wrong — try again!', true);
    } finally {
      btn.disabled = false;
      btn.textContent = '🎄 Send Me to Gingerbread Lane!';
    }
  }

  // =========================================================================
  // AI Rankin/Bass + Frosty Magic Makeover Trigger
  // =========================================================================
  async function runMagicMakeover() {
    if (!activeRemoteId) return;
    const btn = document.getElementById('btn-run-magic');
    btn.disabled = true;
    btn.textContent = '✨ Sprinkling North Pole claymation magic...';
    showStatus('magic-status', 'Painting your 1960s holiday figurine (takes ~8–15 seconds)...', false);

    try {
      const res = await fetch(`/api/characters/${encodeURIComponent(activeRemoteId)}/magic`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ styleMix: selectedMagicStyle }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create Magic Makeover');
      upsertChar(data.character);
      renderRemoteView(data.character);
      showStatus('magic-status', '🎉 Ta-da! Check out the big TV screen!', false);
    } catch (err) {
      showStatus('magic-status', err.message, true);
    } finally {
      btn.disabled = false;
      btn.textContent = '✨ Transform My Look!';
    }
  }

  // =========================================================================
  // Wire All Controls & WebSocket Updates
  // =========================================================================
  function wireControls() {
    document.getElementById('kid-name').addEventListener('input', (e) => {
      draft.name = e.target.value;
      renderCreatePreview();
    });

    document.getElementById('btn-pick-photo').addEventListener('click', () => {
      stopCameraRecorder();
      document.getElementById('input-photo').click();
    });

    document.getElementById('btn-open-recorder').addEventListener('click', openCameraRecorder);
    document.getElementById('btn-pick-video-file').addEventListener('click', () => {
      stopCameraRecorder();
      document.getElementById('input-video').click();
    });
    document.getElementById('btn-start-rec').addEventListener('click', startThreeSecRecording);
    document.getElementById('btn-cancel-rec').addEventListener('click', stopCameraRecorder);

    document.getElementById('input-photo').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) setDraftMedia(file, false);
    });

    document.getElementById('input-video').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) setDraftMedia(file, true);
    });

    for (const [id, key] of [
      ['crop-zoom', 'zoom'],
      ['crop-x', 'x'],
      ['crop-y', 'y'],
    ]) {
      document.getElementById(id).addEventListener('input', (e) => {
        draft.crop[key] = Number(e.target.value);
        renderCreatePreview();
      });
    }

    document.getElementById('check-vintage').addEventListener('change', (e) => {
      draft.vintageFilter = e.target.checked;
      renderCreatePreview();
    });

    document.getElementById('btn-submit-kid').addEventListener('click', submitNewKid);

    // Remote action buttons
    document.querySelectorAll('.remote-action-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!activeRemoteId) return;
        fetch(`/api/characters/${encodeURIComponent(activeRemoteId)}/action`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: btn.dataset.action }),
        });
      });
    });

    // Magic style selector
    document.querySelectorAll('#magic-styles .style-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        selectedMagicStyle = pill.dataset.style;
        document.querySelectorAll('#magic-styles .style-pill').forEach((p) =>
          p.classList.toggle('is-selected', p === pill)
        );
      });
    });

    document.getElementById('btn-run-magic').addEventListener('click', runMagicMakeover);
    document.getElementById('btn-toggle-ai-mode').addEventListener('click', () => {
      const ch = allCharacters.find((c) => c.id === activeRemoteId);
      if (!ch || !ch.aiFigurineUrl) return;
      patchActiveChar({ displayMode: ch.displayMode === 'ai' ? 'puppet' : 'ai' });
    });

    document.getElementById('btn-send-phrase').addEventListener('click', () => {
      const input = document.getElementById('custom-phrase');
      const text = input.value.trim();
      if (!text || !activeRemoteId) return;
      fetch(`/api/characters/${encodeURIComponent(activeRemoteId)}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'say', text }),
      });
      input.value = '';
    });

    document.getElementById('btn-trigger-sleigh').addEventListener('click', () => {
      fetch('/api/stage/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: 'sleigh' }),
      });
    });

    document.getElementById('btn-add-another').addEventListener('click', openCreateView);
  }

  function renderPhraseButtons() {
    const el = document.getElementById('remote-phrases');
    el.innerHTML = '';
    for (const phrase of catalog.phrases) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'phrase-btn';
      btn.textContent = phrase;
      btn.addEventListener('click', () => {
        if (!activeRemoteId) return;
        fetch(`/api/characters/${encodeURIComponent(activeRemoteId)}/action`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'say', text: phrase }),
        });
      });
      el.appendChild(btn);
    }
  }

  function connectWs() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${location.host}/ws`);
    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.type === 'ai:status') {
          aiStatus = msg.ai;
          if (activeRemoteId) {
            const ch = allCharacters.find((c) => c.id === activeRemoteId);
            if (ch) renderRemoteView(ch);
          }
        }
        if (msg.type === 'character:updated' && msg.character) {
          upsertChar(msg.character);
          if (activeRemoteId === msg.character.id) renderRemoteView(msg.character);
        }
        if (msg.type === 'character:removed') {
          allCharacters = allCharacters.filter((c) => c.id !== msg.id);
          if (activeRemoteId === msg.id) openCreateView();
          else renderKidSwitcher();
        }
      } catch (_) {}
    };
    ws.onclose = () => setTimeout(connectWs, 3000);
  }

  async function init() {
    wireControls();
    const res = await fetch('/api/state');
    const data = await res.json();
    catalog = data.catalog;
    aiStatus = data.ai;
    allCharacters = data.state.characters || [];

    const bindCreatePickers = () => {
      renderOutfitGrid('create-outfits', draft.outfitId, (id) => {
        draft.outfitId = id;
        bindCreatePickers();
        renderCreatePreview();
      });
      renderHatGrid('create-hats', draft.hatId, (id) => {
        draft.hatId = id;
        bindCreatePickers();
        renderCreatePreview();
      });
      renderZoneRow('create-zones', draft.zone, (id) => {
        draft.zone = id;
        bindCreatePickers();
      });
    };
    bindCreatePickers();
    renderPhraseButtons();
    renderCreatePreview();

    // If they already added a kid from this phone, show the switcher (and stay ready or open latest)
    const existingMine = myKidIds.filter((id) => allCharacters.some((c) => c.id === id));
    if (existingMine.length) {
      openRemoteFor(existingMine[existingMine.length - 1]);
    } else {
      renderKidSwitcher();
    }

    connectWs();
  }

  init().catch((err) => console.error('Booth init failed:', err));
})();
