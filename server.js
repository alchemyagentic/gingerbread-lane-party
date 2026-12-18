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
const aiMakeover = require('./lib/ai-makeover');

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.set('trust proxy', true);

app.use(express.json({ limit: '12mb' }));
app.use(express.urlencoded({ extended: true, limit: '12mb' }));

// Static assets and uploaded party media
app.use('/assets', express.static(path.join(__dirname, 'public', 'assets'), { maxAge: '7d' }));
app.use(express.static(path.join(__dirname, 'public'), { maxAge: 0, etag: true }));
app.use('/uploads', express.static(store.UPLOADS_DIR, { maxAge: '7d' }));

// Multer in-memory upload handling (max 25MB for short kid videos)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

function broadcast(payload) {
  const msg = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === 1) {
      client.send(msg);
    }
  }
}

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  // Send immediate snapshot on connect
  ws.send(
    JSON.stringify({
      type: 'state:sync',
      state: store.getState(),
      ai: aiMakeover.getAiStatus(),
    })
  );
});

// Keepalive ping for Railway proxy & mobile Wi-Fi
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

// Health check for Railway
app.get('/health', (_req, res) => {
  res.json({ ok: true, characters: store.getState().characters.length, ai: aiMakeover.getAiStatus() });
});

// Clean mobile join route
app.get('/join', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'join.html'));
});

// Full initial state + catalog + join URL
app.get('/api/state', (req, res) => {
  const baseUrl = getBaseUrl(req);
  res.json({
    state: store.getState(),
    ai: aiMakeover.getAiStatus(),
    joinUrl: `${baseUrl}/join`,
    catalog: {
      outfits: catalog.OUTFITS,
      hats: catalog.HATS,
      zones: catalog.ZONES,
      phrases: catalog.QUICK_PHRASES,
    },
  });
});

// Live QR code SVG pointing directly to /join
app.get('/api/qr', async (req, res) => {
  try {
    const joinUrl = `${getBaseUrl(req)}/join`;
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

// Add a new kid character (photo or short looping video!)
app.post(
  '/api/characters',
  upload.fields([
    { name: 'media', maxCount: 1 },
    { name: 'poster', maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const name = String(req.body.name || 'Holiday Friend').trim().slice(0, 28) || 'Holiday Friend';
      const tagline = String(req.body.tagline || '').trim().slice(0, 40);
      const outfitId = catalog.getOutfit(req.body.outfitId).id;
      const hatId = catalog.getHat(req.body.hatId).id;
      const zone = catalog.getZone(req.body.zone).id;
      const vintageFilter = req.body.vintageFilter !== 'false';

      let crop = { x: 0, y: 0, zoom: 1 };
      if (req.body.crop) {
        try {
          const parsed = JSON.parse(req.body.crop);
          crop = {
            x: Math.max(-50, Math.min(50, Number(parsed.x) || 0)),
            y: Math.max(-50, Math.min(50, Number(parsed.y) || 0)),
            zoom: Math.max(0.8, Math.min(2.6, Number(parsed.zoom) || 1)),
          };
        } catch (_) {}
      }

      const mediaFile = req.files?.media?.[0];
      if (!mediaFile) {
        return res.status(400).json({ error: 'Please take a photo or record a short video first!' });
      }

      const id = uuidv4().slice(0, 10);
      const isVideo = mediaFile.mimetype.startsWith('video/');
      let mediaUrl = '';
      let posterUrl = null;

      if (isVideo) {
        const ext = mediaFile.mimetype.includes('mp4')
          ? '.mp4'
          : mediaFile.mimetype.includes('quicktime')
            ? '.mov'
            : '.webm';
        const filename = `vid-${id}${ext}`;
        fs.writeFileSync(path.join(store.UPLOADS_DIR, filename), mediaFile.buffer);
        mediaUrl = `/uploads/${filename}`;

        // Save poster thumbnail if captured on client (used for postcard snapshots & AI makeover!)
        const posterFile = req.files?.poster?.[0];
        if (posterFile) {
          const posterName = `poster-${id}.jpg`;
          const posterBuf = await sharp(posterFile.buffer)
            .rotate()
            .resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true })
            .jpeg({ quality: 86 })
            .toBuffer();
          fs.writeFileSync(path.join(store.UPLOADS_DIR, posterName), posterBuf);
          posterUrl = `/uploads/${posterName}`;
        }
      } else {
        // Auto-rotate iPhone/Android EXIF orientation and save crisp portrait JPEG
        const filename = `photo-${id}.jpg`;
        const processed = await sharp(mediaFile.buffer)
          .rotate()
          .resize({ width: 800, height: 800, fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 88, mozjpeg: true })
          .toBuffer();
        fs.writeFileSync(path.join(store.UPLOADS_DIR, filename), processed);
        mediaUrl = `/uploads/${filename}`;
        posterUrl = mediaUrl;
      }

      const pos = catalog.pickPositionInZone(zone, store.getState().characters);

      const character = {
        id,
        name,
        tagline,
        mediaType: isVideo ? 'video' : 'photo',
        mediaUrl,
        posterUrl,
        aiFigurineUrl: null,
        displayMode: 'puppet',
        outfitId,
        hatId,
        vintageFilter,
        crop,
        zone,
        x: pos.x,
        y: pos.y,
        scale: 1,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      store.addCharacter(character);
      broadcast({ type: 'character:added', character });

      res.status(201).json({ character });
    } catch (err) {
      console.error('Error creating character:', err);
      res.status(500).json({ error: err.message || 'Could not add character' });
    }
  }
);

// Update a character live (outfit, hat, zone, position, displayMode, crop, filter)
app.patch('/api/characters/:id', (req, res) => {
  const existing = store.getCharacter(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Character not found' });

  const patch = {};
  if (req.body.name !== undefined) patch.name = String(req.body.name).trim().slice(0, 28) || existing.name;
  if (req.body.tagline !== undefined) patch.tagline = String(req.body.tagline).trim().slice(0, 40);
  if (req.body.outfitId !== undefined) patch.outfitId = catalog.getOutfit(req.body.outfitId).id;
  if (req.body.hatId !== undefined) patch.hatId = catalog.getHat(req.body.hatId).id;
  if (req.body.vintageFilter !== undefined) patch.vintageFilter = Boolean(req.body.vintageFilter);
  if (req.body.displayMode === 'puppet' || (req.body.displayMode === 'ai' && existing.aiFigurineUrl)) {
    patch.displayMode = req.body.displayMode;
  }
  if (req.body.crop && typeof req.body.crop === 'object') {
    patch.crop = {
      x: Math.max(-50, Math.min(50, Number(req.body.crop.x) || 0)),
      y: Math.max(-50, Math.min(50, Number(req.body.crop.y) || 0)),
      zoom: Math.max(0.8, Math.min(2.6, Number(req.body.crop.zoom) || 1)),
    };
  }
  if (req.body.zone !== undefined && req.body.zone !== existing.zone) {
    patch.zone = catalog.getZone(req.body.zone).id;
    const pos = catalog.pickPositionInZone(
      patch.zone,
      store.getState().characters.filter((c) => c.id !== existing.id)
    );
    patch.x = pos.x;
    patch.y = pos.y;
  }
  if (req.body.x !== undefined) patch.x = Math.max(6, Math.min(94, Number(req.body.x)));
  if (req.body.y !== undefined) patch.y = Math.max(58, Math.min(94, Number(req.body.y)));
  if (req.body.scale !== undefined) patch.scale = Math.max(0.7, Math.min(1.5, Number(req.body.scale)));

  const updated = store.updateCharacter(req.params.id, patch);
  broadcast({ type: 'character:updated', character: updated });
  res.json({ character: updated });
});

// Remove a character
app.delete('/api/characters/:id', (req, res) => {
  const removed = store.removeCharacter(req.params.id);
  if (!removed) return res.status(404).json({ error: 'Character not found' });
  broadcast({ type: 'character:removed', id: req.params.id });
  res.json({ ok: true });
});

// Trigger a live animation / speech bubble / snowball / spotlight on the TV
app.post('/api/characters/:id/action', (req, res) => {
  const char = store.getCharacter(req.params.id);
  if (!char) return res.status(404).json({ error: 'Character not found' });

  const action = String(req.body.action || 'wave');
  const text = req.body.text ? String(req.body.text).trim().slice(0, 64) : undefined;
  const event = {
    type: 'character:action',
    id: char.id,
    action,
    text,
    at: Date.now(),
  };
  broadcast(event);
  res.json({ ok: true, event });
});

// AI Rankin/Bass + Frosty Magic Makeover!
app.post('/api/characters/:id/magic', async (req, res) => {
  try {
    const char = store.getCharacter(req.params.id);
    if (!char) return res.status(404).json({ error: 'Character not found' });

    const outfitId = req.body.outfitId ? catalog.getOutfit(req.body.outfitId).id : char.outfitId;
    const hatId = req.body.hatId !== undefined ? catalog.getHat(req.body.hatId).id : char.hatId;
    const styleMix = ['mix', 'rudolph', 'frosty'].includes(req.body.styleMix) ? req.body.styleMix : 'mix';

    const sourceUrl = char.posterUrl || (char.mediaType === 'photo' ? char.mediaUrl : null);
    if (!sourceUrl || !sourceUrl.startsWith('/uploads/')) {
      return res.status(400).json({ error: 'Need a photo (or video snapshot) for AI Claymation Magic!' });
    }

    const sourcePath = path.join(store.UPLOADS_DIR, path.basename(sourceUrl));
    const pngBuffer = await aiMakeover.createAiFigurine({
      sourceFilePath: sourcePath,
      outfitId,
      hatId,
      styleMix,
    });

    const aiFilename = `ai-${char.id}-${Date.now().toString(36)}.png`;
    fs.writeFileSync(path.join(store.UPLOADS_DIR, aiFilename), pngBuffer);
    const aiFigurineUrl = `/uploads/${aiFilename}`;

    // Clean up previous AI figurine file if re-rolling
    if (char.aiFigurineUrl && char.aiFigurineUrl.startsWith('/uploads/')) {
      fs.unlink(path.join(store.UPLOADS_DIR, path.basename(char.aiFigurineUrl)), () => {});
    }

    const updated = store.updateCharacter(char.id, {
      outfitId,
      hatId,
      aiFigurineUrl,
      displayMode: 'ai',
    });

    broadcast({ type: 'character:updated', character: updated, celebrate: true });
    res.json({ character: updated });
  } catch (err) {
    console.error('AI Makeover error:', err.message);
    res.status(400).json({ error: err.message });
  }
});

// Global stage events & host settings
app.post('/api/stage/event', (req, res) => {
  const { event, payload = {} } = req.body || {};

  if (event === 'settings') {
    const state = store.updateStageSettings(payload);
    broadcast({ type: 'stage:settings', state });
    return res.json({ ok: true, state });
  }

  broadcast({ type: 'stage:event', event, payload, at: Date.now() });
  res.json({ ok: true });
});

// Configure optional AI API key at runtime from Host panel (never echoed back)
app.post('/api/host/ai-key', (req, res) => {
  const { provider, apiKey } = req.body || {};
  if (!['gemini', 'openai'].includes(provider)) {
    return res.status(400).json({ error: 'Provider must be gemini or openai' });
  }
  const status = aiMakeover.setRuntimeApiKey(provider, apiKey);
  broadcast({ type: 'ai:status', ai: status });
  res.json({ ai: status });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Gingerbread Lane Village listening on http://0.0.0.0:${PORT}`);
  console.log(`AI Magic status:`, aiMakeover.getAiStatus());
});
