const fs = require('fs');
const path = require('path');

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const STATE_FILE = path.join(DATA_DIR, 'village-state.json');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const DEFAULT_STATE = {
  partyTitle: 'Gingerbread Lane',
  partySubtitle: 'Christmas Party 2026',
  activeScene: 'village', // 'village' | 'interior'
  snowLevel: 'cozy', // 'gentle' | 'cozy' | 'blizzard'
  vintageGrain: true,
  characters: [],
};

let state = loadState();

function loadState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_STATE,
        ...parsed,
        characters: Array.isArray(parsed.characters) ? parsed.characters : [],
      };
    }
  } catch (err) {
    console.error('Failed to read village-state.json, starting fresh:', err.message);
  }
  return { ...DEFAULT_STATE, characters: [] };
}

function saveState() {
  try {
    const tmp = `${STATE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, STATE_FILE);
  } catch (err) {
    console.error('Failed to persist state:', err.message);
  }
}

function getState() {
  return state;
}

function updateStageSettings(patch) {
  const allowed = ['partyTitle', 'partySubtitle', 'activeScene', 'snowLevel', 'vintageGrain'];
  for (const key of allowed) {
    if (patch[key] !== undefined) {
      state[key] = patch[key];
    }
  }
  saveState();
  return state;
}

function addCharacter(character) {
  state.characters.push(character);
  saveState();
  return character;
}

function getCharacter(id) {
  return state.characters.find((c) => c.id === id) || null;
}

function updateCharacter(id, patch) {
  const char = getCharacter(id);
  if (!char) return null;
  Object.assign(char, patch, { updatedAt: Date.now() });
  saveState();
  return char;
}

function removeCharacter(id) {
  const idx = state.characters.findIndex((c) => c.id === id);
  if (idx === -1) return null;
  const [removed] = state.characters.splice(idx, 1);
  saveState();

  // Clean up uploaded files belonging to this character (only inside UPLOADS_DIR)
  for (const url of [removed.mediaUrl, removed.posterUrl, removed.aiFigurineUrl]) {
    if (url && url.startsWith('/uploads/')) {
      const filePath = path.join(UPLOADS_DIR, path.basename(url));
      fs.unlink(filePath, () => {});
    }
  }
  return removed;
}

module.exports = {
  DATA_DIR,
  UPLOADS_DIR,
  getState,
  updateStageSettings,
  addCharacter,
  getCharacter,
  updateCharacter,
  removeCharacter,
};
