const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { fal } = require('@fal-ai/client');
const { getOutfit, getProp, getStyle } = require('./catalog');

const runtimeKeys = {
  fal: process.env.FAL_KEY || '',
  gemini: process.env.GEMINI_API_KEY || '',
};

function syncFalConfig() {
  if (runtimeKeys.fal) {
    fal.config({ credentials: runtimeKeys.fal });
  }
}
syncFalConfig();

function getEngineStatus() {
  return {
    ready: Boolean(runtimeKeys.fal || runtimeKeys.gemini),
    falEnabled: Boolean(runtimeKeys.fal),
    geminiEnabled: Boolean(runtimeKeys.gemini),
    supportsVideo: Boolean(runtimeKeys.fal),
    supports3d: Boolean(runtimeKeys.fal),
    modelName: runtimeKeys.fal ? 'Nano Banana 3 + fal.ai' : runtimeKeys.gemini ? 'Gemini Nano Banana 3' : null,
  };
}

function setRuntimeKey(provider, key) {
  const clean = typeof key === 'string' ? key.trim() : '';
  if (provider === 'fal') {
    runtimeKeys.fal = clean;
    syncFalConfig();
  } else if (provider === 'gemini') {
    runtimeKeys.gemini = clean;
  }
  return getEngineStatus();
}

// Reusable cached 2x2 transparent alignment grid uploaded once to fal storage
let cachedGridUrl = null;
async function getAlignmentGridUrl() {
  if (cachedGridUrl) return cachedGridUrl;
  const gridSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024">
    <rect width="1024" height="1024" fill="none"/>
    <line x1="512" y1="0" x2="512" y2="1024" stroke="#888888" stroke-width="4"/>
    <line x1="0" y1="512" x2="1024" y2="512" stroke="#888888" stroke-width="4"/>
  </svg>`;
  const gridBuf = await sharp(Buffer.from(gridSvg)).png().toBuffer();
  cachedGridUrl = await fal.storage.upload(new Blob([gridBuf], { type: 'image/png' }));
  return cachedGridUrl;
}

async function uploadBufferToFal(buf, mimeType = 'image/png') {
  syncFalConfig();
  return fal.storage.upload(new Blob([buf], { type: mimeType }));
}

async function fetchBuffer(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

/**
 * Trim transparent sprite tightly and normalize onto a clean centered feet-aligned canvas
 * so multi-pose stop-motion frames swap with zero vertical jumping!
 */
async function normalizeTransparentSprite(pngBuf, targetW = 640, targetH = 820) {
  const trimmed = await sharp(pngBuf)
    .ensureAlpha()
    .trim({ threshold: 16 })
    .resize({
      width: Math.round(targetW * 0.9),
      height: Math.round(targetH * 0.92),
      fit: 'inside',
      withoutEnlargement: false,
    })
    .png()
    .toBuffer({ resolveWithObject: true });

  const left = Math.max(0, Math.round((targetW - trimmed.info.width) / 2));
  const top = Math.max(0, targetH - trimmed.info.height - 14);

  return sharp({
    create: {
      width: targetW,
      height: targetH,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: trimmed.data, left, top }])
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toBuffer();
}

/**
 * Step 1: Forge a full-body transparent Rankin/Bass x Frosty Character from 1-3 reference photos!
 * If baseHeroBuf is supplied (for outfit swapping!), passes BOTH the original photo(s) AND the
 * locked base character sheet so the sculpted likeness stays 100% consistent across outfits!
 */
async function forgeHeroCharacter({
  refPhotoBuffers,
  baseHeroBuf = null,
  outfitId = 'ugly-sweater',
  propId = 'auto',
  styleId = 'mix',
  customNotes = '',
}) {
  if (!runtimeKeys.fal) {
    throw new Error('FAL_KEY is required to forge Nano Banana 3 characters.');
  }
  syncFalConfig();

  const outfit = getOutfit(outfitId);
  const prop = getProp(propId);
  const style = getStyle(styleId);

  // Prep clean oriented JPEGs for reference photos (max 3)
  const refUrls = [];
  for (const rawBuf of (refPhotoBuffers || []).slice(0, 3)) {
    const cleanJpg = await sharp(rawBuf)
      .rotate()
      .resize({ width: 960, height: 960, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 90 })
      .toBuffer();
    refUrls.push(await uploadBufferToFal(cleanJpg, 'image/jpeg'));
  }

  if (baseHeroBuf) {
    refUrls.push(await uploadBufferToFal(baseHeroBuf, 'image/png'));
  }

  const propClause = prop.prompt ? `, and ${prop.prompt}` : '';
  const extraClause = customNotes ? ` Additional fun personal touch: ${customNotes}.` : '';

  const prompt = baseHeroBuf
    ? [
        `Re-dress the exact same ${style.prompt} character shown in the last reference image (preserving their EXACT sculpted face, likeness from the photo reference, hair, eyes, smile, and proportions) into a brand new holiday outfit:`,
        `${outfit.prompt}${propClause}.${extraClause}`,
        `Full body visible head-to-toe including boots or shoes, standing cheerfully front-facing in a warm joyful holiday pose.`,
        `Clean native transparent background, zero floor, zero shadows, zero text, zero borders.`,
      ].join(' ')
    : [
        `Transform the person in the reference photo(s) into an adorable, iconic full-body ${style.prompt} character.`,
        `Faithfully preserve their real facial likeness, hair color, hairstyle, smile, glasses if worn, and joyful personality with endearing handcrafted rosy winter cheeks and expressive glossy eyes.`,
        `They are standing cheerfully front-facing head-to-toe, ${outfit.prompt}${propClause}.${extraClause}`,
        `Full body visible from head to boots/shoes, charming slightly whimsical miniature figurine proportions.`,
        `Clean native transparent background, zero floor, zero ground shadows, zero text, zero borders.`,
      ].join(' ');

  const res = await fal.subscribe('google/nano-banana-3/edit', {
    input: {
      prompt,
      image_urls: refUrls,
      background: 'transparent',
      output_format: 'png',
      aspect_ratio: '3:4',
      resolution: '1K',
      thinking_level: 'minimal',
    },
  });

  const url = res?.data?.images?.[0]?.url;
  if (!url) throw new Error('Nano Banana 3 returned no character image');
  const rawPng = await fetchBuffer(url);
  const normalizedPng = await normalizeTransparentSprite(rawPng, 640, 820);
  return { rawPng, normalizedPng, falUrl: url };
}

/**
 * Step 2: Forge a 2x2 Transparent Stop-Motion Action Sprite Sheet from the Master Character
 * and slice it into 4 aligned stop-motion poses: idle, wave, dance, snowball!
 */
async function forgeActionSpriteSheet({ heroBuffer, heroFalUrl = null, styleId = 'mix' }) {
  if (!runtimeKeys.fal) throw new Error('FAL_KEY is required for action sprite sheets');
  syncFalConfig();

  const heroUrl = heroFalUrl || (await uploadBufferToFal(heroBuffer, 'image/png'));
  const gridUrl = await getAlignmentGridUrl();
  const style = getStyle(styleId);

  const prompt = [
    `Using the EXACT same ${style.prompt} holiday character from the first image (identical face, hair, clothing, colors, boots, hat, accessories, proportions) and the 2x2 cell alignment layout from the second image (REMOVE all grid lines completely in the output!),`,
    `create a clean 2x2 transparent 4-pose stop-motion action sheet where each full-body pose is neatly centered inside its own quadrant with matching height:`,
    `TOP-LEFT: cheerful smiling idle pose facing front;`,
    `TOP-RIGHT: big joyful greeting wave hello with right arm raised high and wide smile;`,
    `BOTTOM-LEFT: exuberant Nashville holiday dance boogie with knees bent, feet stepping, and festive energy;`,
    `BOTTOM-RIGHT: playful snowball-fight pose raising a snowy white snowball high ready to toss with a cheeky grin.`,
    `Zero grid lines, zero text labels, zero ground shadows, clean native transparent background.`,
  ].join(' ');

  const res = await fal.subscribe('google/nano-banana-3/edit', {
    input: {
      prompt,
      image_urls: [heroUrl, gridUrl],
      background: 'transparent',
      output_format: 'png',
      aspect_ratio: '1:1',
      resolution: '2K',
      thinking_level: 'minimal',
    },
  });

  const sheetUrl = res?.data?.images?.[0]?.url;
  if (!sheetUrl) throw new Error('Nano Banana 3 returned no sprite sheet');

  const sheetBuf = await fetchBuffer(sheetUrl);
  const meta = await sharp(sheetBuf).metadata();
  const halfW = Math.floor(meta.width / 2);
  const halfH = Math.floor(meta.height / 2);
  const inset = 10; // avoid any stray edge pixel along quadrant seams

  const quadrants = [
    { key: 'idle', left: inset, top: inset, width: halfW - inset * 2, height: halfH - inset * 2 },
    { key: 'wave', left: halfW + inset, top: inset, width: halfW - inset * 2, height: halfH - inset * 2 },
    { key: 'dance', left: inset, top: halfH + inset, width: halfW - inset * 2, height: halfH - inset * 2 },
    { key: 'snowball', left: halfW + inset, top: halfH + inset, width: halfW - inset * 2, height: halfH - inset * 2 },
  ];

  const frames = {};
  for (const q of quadrants) {
    const cropped = await sharp(sheetBuf)
      .extract({ left: q.left, top: q.top, width: q.width, height: q.height })
      .png()
      .toBuffer();
    frames[q.key] = await normalizeTransparentSprite(cropped, 640, 820);
  }

  return { sheetBuf, frames };
}

/**
 * Step 3: Turn the character into a 5-second living Rankin/Bass stop-motion mini-movie WITH SOUND
 * using fal.ai MiniMax H3 Max Image-to-Video!
 */
async function forgeLivingVideo({ heroBuffer, name = 'Friend', districtName = 'Nashville Gingerbread Lane', outfitId = 'ugly-sweater' }) {
  if (!runtimeKeys.fal) throw new Error('FAL_KEY is required for Living Stop-Motion Video');
  syncFalConfig();

  // Composite the transparent character onto a cozy snowy miniature Nashville bokeh studio stage
  // so H3 Max generates a rich, warm Rankin/Bass Christmas Special scene instead of animating on black/white!
  const bgPath = path.join(__dirname, '..', 'public', 'assets', 'scenes', 'nashville.jpg');
  const composedStart = await composeCharacterOnBackdrop(heroBuffer, bgPath);
  const startUrl = await uploadBufferToFal(composedStart, 'image/jpeg');

  const outfit = getOutfit(outfitId);
  const prompt = [
    `Charming 1964 Rankin/Bass stop-motion claymation Christmas television special shot in ${districtName}:`,
    `this adorable handcrafted wool-felt and clay character (${outfit.name}) comes alive with authentic 12fps stop-motion warmth — smiling warmly, blinking their glossy eyes, happily waving to the camera, doing a cheerful little holiday bounce and festive shimmy as gentle snowflakes drift down and warm golden C9 Christmas bulbs twinkle behind them.`,
    `Cozy synchronized soundtrack of cheerful jingling sleigh bells, soft warm Nashville acoustic guitar holiday chime, and joyful laughter.`,
  ].join(' ');

  const res = await fal.subscribe('minimax/h3-max/image-to-video', {
    input: {
      prompt,
      image_url: startUrl,
      duration: 5,
      resolution: '768P',
    },
  });

  const videoUrl = res?.data?.video?.url;
  if (!videoUrl) throw new Error('MiniMax H3 Max returned no video');
  const mp4Buf = await fetchBuffer(videoUrl);
  return { mp4Buf, remoteUrl: videoUrl };
}

/**
 * Composite transparent figurine cleanly centered over a softly blurred festive holiday backdrop
 * for rich Image-to-Video first frames.
 */
async function composeCharacterOnBackdrop(heroPngBuf, backdropPath) {
  const width = 960;
  const height = 720;
  const bg = await sharp(backdropPath)
    .resize(width, height, { fit: 'cover' })
    .blur(4)
    .modulate({ brightness: 0.88 })
    .toBuffer();

  const charResized = await sharp(heroPngBuf)
    .ensureAlpha()
    .trim({ threshold: 16 })
    .resize({ width: 520, height: 610, fit: 'inside' })
    .png()
    .toBuffer({ resolveWithObject: true });

  const left = Math.round((width - charResized.info.width) / 2);
  const top = Math.max(20, height - charResized.info.height - 26);

  return sharp(bg)
    .composite([{ input: charResized.data, left, top }])
    .jpeg({ quality: 92 })
    .toBuffer();
}

/**
 * Step 4: Turn the Nano Banana 3 Master Character into a real 360-degree 3D claymation .glb toy!
 */
async function forge3dModel({ heroBuffer }) {
  if (!runtimeKeys.fal) throw new Error('FAL_KEY is required for 3D Clay Figurines');
  syncFalConfig();

  // Place cleanly on neutral studio backdrop for best 3D reconstruction geometry
  const cleanWhite = await sharp({
    create: { width: 1024, height: 1024, channels: 4, background: { r: 245, g: 245, b: 245, alpha: 1 } },
  })
    .composite([
      {
        input: await sharp(heroBuffer)
          .ensureAlpha()
          .trim({ threshold: 16 })
          .resize({ width: 880, height: 880, fit: 'inside' })
          .png()
          .toBuffer(),
        gravity: 'center',
      },
    ])
    .png()
    .toBuffer();

  const imgUrl = await uploadBufferToFal(cleanWhite, 'image/png');
  const res = await fal.subscribe('tripo3d/p2/image-to-3d', {
    input: {
      image_url: imgUrl,
    },
  });

  const glbUrl = res?.data?.model_mesh?.url || res?.data?.model_urls?.glb?.url;
  if (!glbUrl) throw new Error('Tripo3D returned no GLB model');
  const glbBuf = await fetchBuffer(glbUrl);
  return { glbBuf, remoteUrl: glbUrl };
}

module.exports = {
  getEngineStatus,
  setRuntimeKey,
  forgeHeroCharacter,
  forgeActionSpriteSheet,
  forgeLivingVideo,
  forge3dModel,
};
