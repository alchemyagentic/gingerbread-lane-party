const http = require('http');
const path = require('path');
const fs = require('fs');
const express = require('express');
const multer = require('multer');
const sharp = require('sharp');
const QRCode = require('qrcode');
const { v4: uuidv4 } = require('uuid');
const { WebSocketServer } = require('ws');

const catalog = require('./lib/catalog');
const store = require('./lib/store');
const engine = require('./lib/character-engine');

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.set('trust proxy', true);

app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Static assets — images cached long-term, HTML/CSS/JS always fresh
app.use('/assets', express.static(path.join(__dirname, 'public', 'assets'), { maxAge: '7d' }));
app.use(
  express.static(path.join(__dirname, 'public'), {
    maxAge: 0,
    etag: true,
    setHeaders: (res) => {
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    },
  })
);

// Serve per-village uploaded & AI-generated media (PNGs, MP4s, GLBs)
app.get('/media/:slug/:filename', (req, res) => {
  const { uploads } = store.getVillageDir(req.params.slug);
  const safeName = path.basename(req.params.filename);
  const fullPath = path.join(uploads, safeName);
  if (!fs.existsSync(fullPath)) return res.status(404).end();
  if (safeName.endsWith('.glb')) {
    res.setHeader('Content-Type', 'model/gltf-binary');
  }
  res.setHeader('Cache-Control', 'public, max-age=604800');
  res.sendFile(fullPath);
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 30 * 1024 * 1024 },
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

function broadcastToVillage(rawSlug, payload) {
  const slug = store.sanitizeSlug(rawSlug);
  const msg = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === 1 && client.villageSlug === slug) {
      client.send(msg);
    }
  }
}

wss.on('connection', (ws, req) => {
  const u = new URL(req.url || '/ws', 'http://localhost');
  const slug = store.sanitizeSlug(u.searchParams.get('village'));
  ws.villageSlug = slug;
  ws.isAlive = true;

  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.send(
    JSON.stringify({
      type: 'state:sync',
      state: store.getVillage(slug),
      ai: engine.getEngineStatus(),
    })
  );
});

const pingInterval = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 25000);
wss.on('close', () => clearInterval(pingInterval));

function getBaseUrl(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '');
  const proto = req.headers['x-forwarded-proto']?.split(',')[0] || req.protocol || 'http';
  const host = req.headers['x-forwarded-host']?.split(',')[0] || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function resolveSlug(req) {
  return store.sanitizeSlug(req.params.slug || req.query.village || req.body?.village || store.DEFAULT_SLUG);
}

// Health check
app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    villages: store.listVillages().length,
    flagshipGuests: store.getVillage(store.DEFAULT_SLUG).characters.length,
    ai: engine.getEngineStatus(),
  });
});

// Clean shareable family village routes (both TV & Phone!)
app.get('/v/:slug', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/v/:slug/join', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'join.html'));
});

app.get('/join', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'join.html'));
});

// List & create shareable family villages ("make your own family world!")
app.get('/api/villages', (_req, res) => {
  res.json({ villages: store.listVillages(), defaultSlug: store.DEFAULT_SLUG });
});

app.post('/api/villages', (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Give your holiday village a name!' });
  const subtitle = String(req.body?.subtitle || 'Family Christmas Village • 2026').trim();
  const village = store.createVillage({ name, subtitle, slug: req.body?.slug });
  res.status(201).json({
    village,
    tvUrl: `${getBaseUrl(req)}/v/${village.slug}`,
    joinUrl: `${getBaseUrl(req)}/v/${village.slug}/join`,
  });
});

// Full village state + catalog + join URL
app.get('/api/state', (req, res) => {
  const slug = resolveSlug(req);
  const baseUrl = getBaseUrl(req);
  res.json({
    state: store.getVillage(slug),
    ai: engine.getEngineStatus(),
    tvUrl: slug === store.DEFAULT_SLUG ? baseUrl : `${baseUrl}/v/${slug}`,
    joinUrl: slug === store.DEFAULT_SLUG ? `${baseUrl}/join` : `${baseUrl}/v/${slug}/join`,
    catalog: {
      outfits: catalog.OUTFITS,
      props: catalog.PROPS,
      styles: catalog.STYLES,
      districts: catalog.DISTRICTS,
      zones: catalog.ALL_ZONES,
      phrases: catalog.QUICK_PHRASES,
    },
  });
});

// Live QR code SVG pointing to the right village's phone booth
app.get('/api/qr', async (req, res) => {
  try {
    const slug = resolveSlug(req);
    const baseUrl = getBaseUrl(req);
    const joinUrl = slug === store.DEFAULT_SLUG ? `${baseUrl}/join` : `${baseUrl}/v/${slug}/join`;
    const svg = await QRCode.toString(joinUrl, {
      type: 'svg',
      margin: 1,
      width: 240,
      color: { dark: '#231812', light: '#FFF7E8' },
    });
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'no-cache');
    res.send(svg);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * CREATE A REAL CHARACTER!
 * Accepts 1-3 photos (field `photos`) and/or a video clip (`video`) + `poster`.
 * Runs Nano Banana 3 live (~12s) to sculpt their actual Rankin/Bass x Frosty transparent character,
 * adds them to the village immediately, AND kicks off background 4-Pose Animated Sprite Sheet
 * generation (~12s) so their character upgrades seamlessly into true stop-motion poses!
 */
app.post(
  '/api/characters',
  upload.fields([
    { name: 'photos', maxCount: 3 },
    { name: 'video', maxCount: 1 },
    { name: 'poster', maxCount: 1 },
  ]),
  async (req, res) => {
    const slug = resolveSlug(req);
    const { uploads } = store.getVillageDir(slug);
    const mediaPrefix = `/media/${slug}`;

    try {
      const name = String(req.body.name || 'Holiday Friend').trim().slice(0, 28) || 'Holiday Friend';
      const tagline = String(req.body.tagline || '').trim().slice(0, 48);
      const customNotes = String(req.body.customNotes || '').trim().slice(0, 120);
      const outfitId = catalog.getOutfit(req.body.outfitId).id;
      const propId = catalog.getProp(req.body.propId).id;
      const styleId = catalog.getStyle(req.body.styleId).id;
      const zone = catalog.getZone(req.body.zone).id;

      const photoFiles = req.files?.photos || [];
      const videoFile = req.files?.video?.[0] || null;
      const posterFile = req.files?.poster?.[0] || null;

      if (!photoFiles.length && !posterFile) {
        return res.status(400).json({ error: 'Please take or upload at least one photo (or a video clip) first!' });
      }

      const id = uuidv4().slice(0, 10);
      const refPhotoUrls = [];
      const refPhotoBuffers = [];

      // Save oriented reference photos
      const sourceImages = photoFiles.length ? photoFiles : [posterFile];
      for (let i = 0; i < sourceImages.length; i++) {
        const cleanJpg = await sharp(sourceImages[i].buffer)
          .rotate()
          .resize({ width: 960, height: 960, fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 88, mozjpeg: true })
          .toBuffer();
        const fname = `ref-${id}-${i}.jpg`;
        fs.writeFileSync(path.join(uploads, fname), cleanJpg);
        refPhotoUrls.push(`${mediaPrefix}/${fname}`);
        refPhotoBuffers.push(cleanJpg);
      }

      // Optional guest-recorded video clip
      let guestVideoUrl = null;
      if (videoFile) {
        const ext = videoFile.mimetype.includes('mp4') ? '.mp4' : videoFile.mimetype.includes('quicktime') ? '.mov' : '.webm';
        const vName = `guestvid-${id}${ext}`;
        fs.writeFileSync(path.join(uploads, vName), videoFile.buffer);
        guestVideoUrl = `${mediaPrefix}/${vName}`;
      }

      // Forge TRUE Rankin/Bass x Frosty transparent Character via Nano Banana 3!
      let heroUrl = null;
      let heroFalUrl = null;
      let heroPngBuf = null;
      let forgeStatus = 'ready';

      if (engine.getEngineStatus().falEnabled) {
        const forged = await engine.forgeHeroCharacter({
          refPhotoBuffers,
          outfitId,
          propId,
          styleId,
          customNotes,
        });
        heroPngBuf = forged.normalizedPng;
        heroFalUrl = forged.falUrl;
        const heroFname = `char-${id}-${outfitId}.png`;
        fs.writeFileSync(path.join(uploads, heroFname), heroPngBuf);
        heroUrl = `${mediaPrefix}/${heroFname}`;
        forgeStatus = 'animating'; // Stage 2 sprite sheet will run immediately in background!
      }

      const existingChars = store.getVillage(slug).characters;
      const pos = catalog.pickPositionInZone(zone, existingChars);

      const wardrobe = {};
      if (heroUrl) {
        wardrobe[outfitId] = {
          outfitId,
          propId,
          heroUrl,
          frames: { idle: heroUrl },
          sheetStatus: forgeStatus === 'animating' ? 'generating' : 'none',
        };
      }

      const character = {
        id,
        name,
        tagline,
        customNotes,
        styleId,
        outfitId,
        propId,
        refPhotoUrls,
        guestVideoUrl,
        baseHeroUrl: heroUrl,
        heroUrl,
        frames: heroUrl ? { idle: heroUrl } : null,
        wardrobe,
        livingVideoUrl: null,
        livingVideoStatus: 'idle', // 'idle' | 'generating' | 'ready' | 'error'
        model3dUrl: null,
        model3dStatus: 'idle', // 'idle' | 'generating' | 'ready' | 'error'
        sheetStatus: forgeStatus === 'animating' ? 'generating' : 'none',
        zone,
        districtId: pos.districtId,
        x: pos.x,
        y: pos.y,
        scale: 1,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      store.addCharacter(slug, character);
      broadcastToVillage(slug, { type: 'character:added', character });

      // Respond immediately so the character drops onto the TV right away!
      res.status(201).json({ character });

      // Background Stage 2: Forge the 2x2 Animated Stop-Motion Sprite Sheet (idle, wave, dance, snowball)!
      if (heroPngBuf && engine.getEngineStatus().falEnabled) {
        generateSpriteSheetInBackground({ slug, charId: id, outfitId, heroPngBuf, heroFalUrl, styleId });
      }
    } catch (err) {
      console.error('Character creation error:', err);
      res.status(500).json({ error: err.message || 'Could not sculpt your character — try again!' });
    }
  }
);

async function generateSpriteSheetInBackground({ slug, charId, outfitId, heroPngBuf, heroFalUrl, styleId }) {
  const { uploads } = store.getVillageDir(slug);
  const mediaPrefix = `/media/${slug}`;
  try {
    const { frames } = await engine.forgeActionSpriteSheet({
      heroBuffer: heroPngBuf,
      heroFalUrl,
      styleId,
    });

    const frameUrls = {};
    for (const [poseKey, buf] of Object.entries(frames)) {
      const fname = `pose-${charId}-${outfitId}-${poseKey}.png`;
      fs.writeFileSync(path.join(uploads, fname), buf);
      frameUrls[poseKey] = `${mediaPrefix}/${fname}`;
    }

    const current = store.getCharacter(slug, charId);
    if (!current) return;

    const wardrobe = { ...(current.wardrobe || {}) };
    wardrobe[outfitId] = {
      ...(wardrobe[outfitId] || { outfitId, heroUrl: current.heroUrl }),
      frames: frameUrls,
      sheetStatus: 'ready',
    };

    const patch = { wardrobe };
    if (current.outfitId === outfitId) {
      patch.frames = frameUrls;
      patch.sheetStatus = 'ready';
    }

    const updated = store.updateCharacter(slug, charId, patch);
    broadcastToVillage(slug, { type: 'character:updated', character: updated, sheetReady: true });
  } catch (err) {
    console.error(`Sprite sheet generation failed for ${charId}:`, err.message);
    const current = store.getCharacter(slug, charId);
    if (current) {
      const updated = store.updateCharacter(slug, charId, { sheetStatus: 'error' });
      broadcastToVillage(slug, { type: 'character:updated', character: updated });
    }
  }
}

/**
 * TRUE WARDROBE CHANGE!
 * If this outfit was already sculpted for this character, switches in 0ms!
 * Otherwise passes their reference photo + locked Base Character Sheet into Nano Banana 3
 * to re-dress THEIR REAL CHARACTER in the new outfit + generate a fresh 4-pose action sheet!
 */
app.post('/api/characters/:id/outfit', async (req, res) => {
  const slug = resolveSlug(req);
  const { uploads } = store.getVillageDir(slug);
  const mediaPrefix = `/media/${slug}`;

  try {
    const char = store.getCharacter(slug, req.params.id);
    if (!char) return res.status(404).json({ error: 'Character not found' });

    const outfitId = catalog.getOutfit(req.body.outfitId).id;
    const propId = req.body.propId !== undefined ? catalog.getProp(req.body.propId).id : char.propId;
    const forceRegen = Boolean(req.body.force);
    const cacheKey = `${outfitId}__${propId}`;

    // Check Wardrobe Closet cache for instant 0ms switch!
    const existingLook = !forceRegen && (char.wardrobe?.[cacheKey] || (propId === char.propId ? char.wardrobe?.[outfitId] : null));
    if (existingLook && existingLook.heroUrl) {
      const updated = store.updateCharacter(slug, char.id, {
        outfitId,
        propId,
        heroUrl: existingLook.heroUrl,
        frames: existingLook.frames || { idle: existingLook.heroUrl },
        sheetStatus: existingLook.sheetStatus || 'ready',
      });
      broadcastToVillage(slug, { type: 'character:updated', character: updated, outfitChanged: true });
      return res.json({ character: updated, cached: true });
    }

    if (!engine.getEngineStatus().falEnabled) {
      return res.status(400).json({ error: 'FAL_KEY is required to forge new outfits.' });
    }

    const refPhotoBuffers = [];
    for (const u of (char.refPhotoUrls || []).slice(0, 2)) {
      const p = path.join(uploads, path.basename(u));
      if (fs.existsSync(p)) refPhotoBuffers.push(fs.readFileSync(p));
    }
    let baseHeroBuf = null;
    if (char.baseHeroUrl) {
      const bp = path.join(uploads, path.basename(char.baseHeroUrl));
      if (fs.existsSync(bp)) baseHeroBuf = fs.readFileSync(bp);
    }

    const forged = await engine.forgeHeroCharacter({
      refPhotoBuffers,
      baseHeroBuf,
      outfitId,
      propId,
      styleId: char.styleId || 'mix',
      customNotes: char.customNotes || '',
    });

    const fname = `char-${char.id}-${outfitId}-${Date.now().toString(36)}.png`;
    fs.writeFileSync(path.join(uploads, fname), forged.normalizedPng);
    const heroUrl = `${mediaPrefix}/${fname}`;

    const wardrobe = { ...(char.wardrobe || {}) };
    wardrobe[cacheKey] = {
      outfitId,
      propId,
      heroUrl,
      frames: { idle: heroUrl },
      sheetStatus: 'generating',
    };
    wardrobe[outfitId] = wardrobe[cacheKey];

    const updated = store.updateCharacter(slug, char.id, {
      outfitId,
      propId,
      heroUrl,
      frames: { idle: heroUrl },
      wardrobe,
      sheetStatus: 'generating',
    });

    broadcastToVillage(slug, { type: 'character:updated', character: updated, outfitChanged: true });
    res.json({ character: updated, cached: false });

    // Upgrade new outfit with 4-pose animated sprite sheet in background
    generateSpriteSheetInBackground({
      slug,
      charId: char.id,
      outfitId,
      heroPngBuf: forged.normalizedPng,
      heroFalUrl: forged.falUrl,
      styleId: char.styleId || 'mix',
    });
  } catch (err) {
    console.error('Outfit swap error:', err);
    res.status(500).json({ error: err.message || 'Could not change outfit' });
  }
});

/**
 * STAGE 3: Generate a 5-second Living Rankin/Bass Stop-Motion Video WITH SOUND via fal.ai MiniMax H3 Max!
 */
app.post('/api/characters/:id/living-video', async (req, res) => {
  const slug = resolveSlug(req);
  const { uploads } = store.getVillageDir(slug);
  const mediaPrefix = `/media/${slug}`;

  try {
    const char = store.getCharacter(slug, req.params.id);
    if (!char) return res.status(404).json({ error: 'Character not found' });
    if (!char.heroUrl) return res.status(400).json({ error: 'Character figurine not forged yet' });

    const heroPath = path.join(uploads, path.basename(char.heroUrl));
    if (!fs.existsSync(heroPath)) return res.status(404).json({ error: 'Character image file missing' });

    store.updateCharacter(slug, char.id, { livingVideoStatus: 'generating' });
    broadcastToVillage(slug, { type: 'character:updated', character: store.getCharacter(slug, char.id) });

    const district = catalog.DISTRICTS.find((d) => d.id === char.districtId) || catalog.DISTRICTS[1];
    const { mp4Buf } = await engine.forgeLivingVideo({
      heroBuffer: fs.readFileSync(heroPath),
      name: char.name,
      districtName: district.name,
      outfitId: char.outfitId,
    });

    const vName = `living-${char.id}-${Date.now().toString(36)}.mp4`;
    fs.writeFileSync(path.join(uploads, vName), mp4Buf);
    const livingVideoUrl = `${mediaPrefix}/${vName}`;

    const updated = store.updateCharacter(slug, char.id, {
      livingVideoUrl,
      livingVideoStatus: 'ready',
    });

    broadcastToVillage(slug, { type: 'character:updated', character: updated, videoReady: true });
    res.json({ character: updated });
  } catch (err) {
    console.error('Living video error:', err);
    const failed = store.updateCharacter(slug, req.params.id, { livingVideoStatus: 'error' });
    if (failed) broadcastToVillage(slug, { type: 'character:updated', character: failed });
    res.status(500).json({ error: err.message || 'Could not generate living video' });
  }
});

/**
 * STAGE 4: Sculpt a real 360-degree 3D Claymation Figurine (.glb) via fal.ai Tripo3D P2!
 */
app.post('/api/characters/:id/model-3d', async (req, res) => {
  const slug = resolveSlug(req);
  const { uploads } = store.getVillageDir(slug);
  const mediaPrefix = `/media/${slug}`;

  try {
    const char = store.getCharacter(slug, req.params.id);
    if (!char) return res.status(404).json({ error: 'Character not found' });
    if (!char.heroUrl) return res.status(400).json({ error: 'Character figurine not forged yet' });

    const heroPath = path.join(uploads, path.basename(char.heroUrl));
    if (!fs.existsSync(heroPath)) return res.status(404).json({ error: 'Character image file missing' });

    store.updateCharacter(slug, char.id, { model3dStatus: 'generating' });
    broadcastToVillage(slug, { type: 'character:updated', character: store.getCharacter(slug, char.id) });

    const { glbBuf } = await engine.forge3dModel({ heroBuffer: fs.readFileSync(heroPath) });
    const gName = `toy3d-${char.id}-${Date.now().toString(36)}.glb`;
    fs.writeFileSync(path.join(uploads, gName), glbBuf);
    const model3dUrl = `${mediaPrefix}/${gName}`;

    const updated = store.updateCharacter(slug, char.id, {
      model3dUrl,
      model3dStatus: 'ready',
    });

    broadcastToVillage(slug, { type: 'character:updated', character: updated, model3dReady: true });
    res.json({ character: updated });
  } catch (err) {
    console.error('3D model error:', err);
    const failed = store.updateCharacter(slug, req.params.id, { model3dStatus: 'error' });
    if (failed) broadcastToVillage(slug, { type: 'character:updated', character: failed });
    res.status(500).json({ error: err.message || 'Could not sculpt 3D figurine' });
  }
});

// Update position, zone, name, scale
app.patch('/api/characters/:id', (req, res) => {
  const slug = resolveSlug(req);
  const existing = store.getCharacter(slug, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Character not found' });

  const patch = {};
  if (req.body.name !== undefined) patch.name = String(req.body.name).trim().slice(0, 28) || existing.name;
  if (req.body.tagline !== undefined) patch.tagline = String(req.body.tagline).trim().slice(0, 48);
  if (req.body.zone !== undefined && req.body.zone !== existing.zone) {
    const z = catalog.getZone(req.body.zone);
    patch.zone = z.id;
    const pos = catalog.pickPositionInZone(
      z.id,
      store.getVillage(slug).characters.filter((c) => c.id !== existing.id)
    );
    patch.x = pos.x;
    patch.y = pos.y;
    patch.districtId = pos.districtId;
  }
  if (req.body.x !== undefined) patch.x = Math.max(4, Math.min(296, Number(req.body.x)));
  if (req.body.y !== undefined) patch.y = Math.max(58, Math.min(94, Number(req.body.y)));
  if (req.body.districtId !== undefined) patch.districtId = req.body.districtId;
  if (req.body.scale !== undefined) patch.scale = Math.max(0.7, Math.min(1.5, Number(req.body.scale)));

  const updated = store.updateCharacter(slug, req.params.id, patch);
  broadcastToVillage(slug, { type: 'character:updated', character: updated });
  res.json({ character: updated });
});

// Remove character
app.delete('/api/characters/:id', (req, res) => {
  const slug = resolveSlug(req);
  const removed = store.removeCharacter(slug, req.params.id);
  if (!removed) return res.status(404).json({ error: 'Character not found' });
  broadcastToVillage(slug, { type: 'character:removed', id: req.params.id });
  res.json({ ok: true });
});

// Trigger live action (wave, dance, snowball, jump, spin, say, spotlight, spotlight-video, spotlight-3d)
app.post('/api/characters/:id/action', (req, res) => {
  const slug = resolveSlug(req);
  const char = store.getCharacter(slug, req.params.id);
  if (!char) return res.status(404).json({ error: 'Character not found' });

  const action = String(req.body.action || 'wave');
  const text = req.body.text ? String(req.body.text).trim().slice(0, 64) : undefined;
  const event = { type: 'character:action', id: char.id, action, text, at: Date.now() };
  broadcastToVillage(slug, event);
  res.json({ ok: true, event });
});

// Global stage events & settings
app.post('/api/stage/event', (req, res) => {
  const slug = resolveSlug(req);
  const { event, payload = {} } = req.body || {};

  if (event === 'settings') {
    const state = store.updateStageSettings(slug, payload);
    broadcastToVillage(slug, { type: 'stage:settings', state });
    return res.json({ ok: true, state });
  }

  broadcastToVillage(slug, { type: 'stage:event', event, payload, at: Date.now() });
  res.json({ ok: true });
});

// Runtime key setter (Host drawer fallback)
app.post('/api/host/ai-key', (req, res) => {
  const { provider, apiKey } = req.body || {};
  if (!['fal', 'gemini'].includes(provider)) {
    return res.status(400).json({ error: 'Provider must be fal or gemini' });
  }
  const status = engine.setRuntimeKey(provider, apiKey);
  res.json({ ai: status });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Langtry & Friends Holiday World listening on http://0.0.0.0:${PORT}`);
  console.log(`AI Character Engine:`, engine.getEngineStatus());
});
