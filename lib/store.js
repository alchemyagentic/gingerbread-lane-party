const fs = require('fs');
const path = require('path');

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const VILLAGES_DIR = path.join(DATA_DIR, 'villages');
const DEFAULT_SLUG = 'langtry-and-friends';

fs.mkdirSync(VILLAGES_DIR, { recursive: true });

const cache = new Map();

function sanitizeSlug(raw) {
  const clean = String(raw || DEFAULT_SLUG)
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return clean || DEFAULT_SLUG;
}

function getVillageDir(slug) {
  const s = sanitizeSlug(slug);
  const dir = path.join(VILLAGES_DIR, s);
  const uploads = path.join(dir, 'uploads');
  fs.mkdirSync(uploads, { recursive: true });
  return { slug: s, dir, uploads, stateFile: path.join(dir, 'state.json') };
}

function formatSlugTitle(slug) {
  return slug
    .split('-')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function defaultStateFor(slug, customTitle, customSubtitle) {
  const isFlagship = slug === DEFAULT_SLUG;
  return {
    slug,
    partyTitle: customTitle || (isFlagship ? 'Langtry & Friends' : formatSlugTitle(slug)),
    partySubtitle: customSubtitle || (isFlagship ? 'Nashville Christmas Party • 2026' : 'Holiday Village • 2026'),
    activeScene: 'panorama',
    focusDistrict: 0,
    autoDirector: false,
    snowLevel: 'cozy',
    vintageGrain: true,
    createdAt: Date.now(),
    customDistricts: [], // Dynamically forged Nano Banana 3 panoramic districts!
    posters: [], // AI-generated Group Christmas Movie Posters!
    snowballStats: { totalThrown: 0, hitsByChar: {}, thrownByChar: {} },
    feudWinners: [], // Hall of Fame champions from North Pole Holiday Feud!
    characters: [],
  };
}

function getVillage(rawSlug) {
  const slug = sanitizeSlug(rawSlug);
  if (cache.has(slug)) return cache.get(slug);

  const { stateFile } = getVillageDir(slug);
  let state;
  try {
    if (fs.existsSync(stateFile)) {
      const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      state = {
        ...defaultStateFor(slug),
        ...parsed,
        slug,
        customDistricts: Array.isArray(parsed.customDistricts) ? parsed.customDistricts : [],
        posters: Array.isArray(parsed.posters) ? parsed.posters : [],
        snowballStats: parsed.snowballStats || { totalThrown: 0, hitsByChar: {}, thrownByChar: {} },
        feudWinners: Array.isArray(parsed.feudWinners) ? parsed.feudWinners : [],
        characters: Array.isArray(parsed.characters) ? parsed.characters : [],
      };
    } else {
      state = defaultStateFor(slug);
      saveVillageState(slug, state);
    }
  } catch (err) {
    console.error(`Failed loading village ${slug}:`, err.message);
    state = defaultStateFor(slug);
  }

  cache.set(slug, state);
  return state;
}

function createVillage({ name, subtitle, slug: requestedSlug }) {
  const slug = sanitizeSlug(requestedSlug || name);
  const { stateFile } = getVillageDir(slug);
  if (fs.existsSync(stateFile)) return getVillage(slug);
  const state = defaultStateFor(slug, String(name || '').trim().slice(0, 48), String(subtitle || '').trim().slice(0, 60));
  cache.set(slug, state);
  saveVillageState(slug, state);
  return state;
}

function listVillages() {
  const slugs = fs
    .readdirSync(VILLAGES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  if (!slugs.includes(DEFAULT_SLUG)) {
    getVillage(DEFAULT_SLUG);
    slugs.unshift(DEFAULT_SLUG);
  }

  return slugs.map((s) => {
    const v = getVillage(s);
    return {
      slug: v.slug,
      partyTitle: v.partyTitle,
      partySubtitle: v.partySubtitle,
      guestCount: v.characters.length,
      districtCount: 3 + (v.customDistricts?.length || 0),
    };
  });
}

function saveVillageState(slug, state) {
  const { stateFile } = getVillageDir(slug);
  try {
    const tmp = `${stateFile}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, stateFile);
  } catch (err) {
    console.error(`Failed saving village ${slug}:`, err.message);
  }
}

function updateStageSettings(slug, patch) {
  const state = getVillage(slug);
  const allowed = ['partyTitle', 'partySubtitle', 'activeScene', 'focusDistrict', 'autoDirector', 'snowLevel', 'vintageGrain'];
  for (const key of allowed) {
    if (patch[key] !== undefined) state[key] = patch[key];
  }
  saveVillageState(state.slug, state);
  return state;
}

function addCustomDistrict(slug, district) {
  const state = getVillage(slug);
  state.customDistricts.push(district);
  saveVillageState(state.slug, state);
  return district;
}

function addPoster(slug, poster) {
  const state = getVillage(slug);
  state.posters.unshift(poster);
  if (state.posters.length > 20) state.posters.length = 20;
  saveVillageState(state.slug, state);
  return poster;
}

function recordSnowball(slug, fromId, targetId) {
  const state = getVillage(slug);
  state.snowballStats.totalThrown = (state.snowballStats.totalThrown || 0) + 1;
  if (fromId) {
    state.snowballStats.thrownByChar[fromId] = (state.snowballStats.thrownByChar[fromId] || 0) + 1;
  }
  if (targetId) {
    state.snowballStats.hitsByChar[targetId] = (state.snowballStats.hitsByChar[targetId] || 0) + 1;
  }
  saveVillageState(state.slug, state);
  return state.snowballStats;
}

function addCharacter(slug, character) {
  const state = getVillage(slug);
  state.characters.push(character);
  saveVillageState(state.slug, state);
  return character;
}

function getCharacter(slug, id) {
  return getVillage(slug).characters.find((c) => c.id === id) || null;
}

function updateCharacter(slug, id, patch) {
  const state = getVillage(slug);
  const char = state.characters.find((c) => c.id === id);
  if (!char) return null;
  Object.assign(char, patch, { updatedAt: Date.now() });
  saveVillageState(state.slug, state);
  return char;
}

function removeCharacter(slug, id) {
  const state = getVillage(slug);
  const idx = state.characters.findIndex((c) => c.id === id);
  if (idx === -1) return null;
  const [removed] = state.characters.splice(idx, 1);
  saveVillageState(state.slug, state);
  return removed;
}

function recordFeudWinner(slug, entry) {
  const state = getVillage(slug);
  if (!Array.isArray(state.feudWinners)) state.feudWinners = [];
  state.feudWinners.unshift({ ...entry, at: Date.now() });
  if (state.feudWinners.length > 20) state.feudWinners.length = 20;
  saveVillageState(state.slug, state);
  return state.feudWinners;
}

getVillage(DEFAULT_SLUG);

module.exports = {
  DATA_DIR,
  VILLAGES_DIR,
  DEFAULT_SLUG,
  sanitizeSlug,
  getVillageDir,
  getVillage,
  createVillage,
  listVillages,
  updateStageSettings,
  addCustomDistrict,
  addPoster,
  recordSnowball,
  addCharacter,
  getCharacter,
  updateCharacter,
  removeCharacter,
  recordFeudWinner,
};
