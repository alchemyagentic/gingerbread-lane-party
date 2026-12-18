// Live ElevenLabs TTS + Pure-JS PCM->WAV Padder (>= 5.5s for MiniMax H3 Max Lip-Sync!)
// Enables zero-mic Type-to-Talk AI Character/Dog Voices and Live Santa Welcome Shoutouts!

const AI_VOICES = [
  {
    id: 'cowboy',
    voiceId: 'CwhRBWXzGAHq8TQ4Fs17', // Roger - Laid-Back, Casual, Resonant
    emoji: '🤠',
    name: 'Nashville Cowboy',
    desc: 'Warm southern charm (great for adults & funny dogs!)',
  },
  {
    id: 'santa',
    voiceId: 'JBFqnCBsd6RMkjVDRZzb', // George - Warm, Captivating Storyteller
    emoji: '🎅',
    name: 'Jolly Santa',
    desc: 'Classic 1964 holiday special narrator & Santa',
  },
  {
    id: 'elf',
    voiceId: 'FGY2WhTYpPnrIDTdsKH5', // Laura - Enthusiast, Quirky Attitude
    emoji: '🧝',
    name: 'Cheerful Elf',
    desc: 'Upbeat playful holiday sparkle',
  },
  {
    id: 'star',
    voiceId: 'TX3LPaxmHKxFdv7VOQHJ', // Liam - Energetic Social Media Creator
    emoji: '🎸',
    name: 'Opry Host',
    desc: 'Crisp energetic TikTok & Reels vibe',
  },
  {
    id: 'pup',
    voiceId: 'N2lVS1w4EtoT3dr4eOWO', // Callum - Husky Trickster
    emoji: '🐾',
    name: 'Mischievous Pup',
    desc: 'Hilarious raspy talking-dog personality',
  },
];

const announceCache = new Map();

function getKey() {
  return (process.env.ELEVENLABS_API_KEY || '').trim();
}

function isEnabled() {
  return Boolean(getKey());
}

function getVoice(key) {
  return AI_VOICES.find((v) => v.id === key) || AI_VOICES[0];
}

// Wrap raw 16-bit mono 16kHz PCM in a valid RIFF/WAV header padded cleanly to >= minSeconds
function wrapPcm16kAsWav(pcmBuf, minSeconds = 5.5) {
  const sampleRate = 16000;
  const bytesPerSec = sampleRate * 2;
  const leadSilenceBytes = Math.round(0.25 * sampleRate) * 2;
  const minTotalBytes = Math.ceil(minSeconds * bytesPerSec);
  const rawLen = pcmBuf.length - (pcmBuf.length % 2);
  const dataLen = Math.max(minTotalBytes, leadSilenceBytes + rawLen + Math.round(0.35 * sampleRate) * 2);

  const wav = Buffer.alloc(44 + dataLen); // Zero-filled so leading/trailing padding is crisp silence
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataLen, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // Mono
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(bytesPerSec, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataLen, 40);

  pcmBuf.copy(wav, 44 + leadSilenceBytes, 0, rawLen);
  return wav;
}

async function synthesizeSpeechMp3({ text, voiceKey = 'santa' }) {
  const key = getKey();
  if (!key) throw new Error('ELEVENLABS_API_KEY is not configured');
  const cleanText = String(text || '').trim().slice(0, 260);
  if (!cleanText) throw new Error('Text is required');

  const voice = getVoice(voiceKey);
  const cacheKey = `${voice.id}:${cleanText}`;
  if (announceCache.has(cacheKey)) return announceCache.get(cacheKey);

  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${voice.voiceId}?output_format=mp3_44100_128`,
    {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: cleanText,
        model_id: 'eleven_flash_v2_5',
        voice_settings: { stability: 0.48, similarity_boost: 0.78, style: 0.4 },
      }),
    }
  );
  if (!res.ok) throw new Error(`ElevenLabs TTS failed (${res.status}): ${(await res.text()).slice(0, 140)}`);
  const mp3Buf = Buffer.from(await res.arrayBuffer());
  if (announceCache.size > 40) announceCache.clear();
  announceCache.set(cacheKey, mp3Buf);
  return mp3Buf;
}

async function synthesizeSpeechWav16k({ text, voiceKey = 'cowboy', minSeconds = 5.5 }) {
  const key = getKey();
  if (!key) throw new Error('ELEVENLABS_API_KEY is not configured');
  const cleanText = String(text || '').trim().slice(0, 220);
  if (!cleanText) throw new Error('Type a holiday line for your character to say!');

  const voice = getVoice(voiceKey);
  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${voice.voiceId}?output_format=pcm_16000`,
    {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: cleanText,
        model_id: 'eleven_multilingual_v2',
        voice_settings: { stability: 0.45, similarity_boost: 0.78, style: 0.45 },
      }),
    }
  );
  if (!res.ok) throw new Error(`ElevenLabs TTS failed (${res.status}): ${(await res.text()).slice(0, 140)}`);
  const pcmBuf = Buffer.from(await res.arrayBuffer());
  const wavBuf = wrapPcm16kAsWav(pcmBuf, minSeconds);
  return { wavBuf, voice };
}

module.exports = {
  AI_VOICES,
  isEnabled,
  getVoice,
  synthesizeSpeechMp3,
  synthesizeSpeechWav16k,
};
