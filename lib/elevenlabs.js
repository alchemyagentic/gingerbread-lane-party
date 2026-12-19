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

async function fetchTtsBuffer({ voiceId, text, outputFormat }) {
  const key = getKey();
  const models = ['eleven_v4', 'eleven_v4_turbo', 'eleven_flash_v2_5'];
  let lastErr = '';
  for (const model_id of models) {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=${outputFormat}`,
      {
        method: 'POST',
        headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          model_id,
          voice_settings: { stability: 0.48, similarity_boost: 0.78 },
        }),
      }
    );
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    lastErr = `${model_id} (${res.status}): ${(await res.text()).slice(0, 140)}`;
  }
  throw new Error(`ElevenLabs TTS failed: ${lastErr}`);
}

async function synthesizeSpeechMp3({ text, voiceKey = 'santa' }) {
  const key = getKey();
  if (!key) throw new Error('ELEVENLABS_API_KEY is not configured');
  const cleanText = String(text || '').trim().slice(0, 260);
  if (!cleanText) throw new Error('Text is required');

  const voice = getVoice(voiceKey);
  const cacheKey = `${voice.id}:${cleanText}`;
  if (announceCache.has(cacheKey)) return announceCache.get(cacheKey);

  const mp3Buf = await fetchTtsBuffer({
    voiceId: voice.voiceId,
    text: cleanText,
    outputFormat: 'mp3_44100_128',
  });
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
  const pcmBuf = await fetchTtsBuffer({
    voiceId: voice.voiceId,
    text: cleanText,
    outputFormat: 'pcm_16000',
  });
  const wavBuf = wrapPcm16kAsWav(pcmBuf, minSeconds);
  return { wavBuf, voice };
}

// =========================================================================
// ElevenLabs Real-Time Conversational AI ("Talk to Santa" + Client Tools!)
// =========================================================================
const SANTA_AGENT_NAME = 'Langtry North Pole Nashville Santa v2';
let cachedSantaAgentId = (process.env.ELEVENLABS_SANTA_AGENT_ID || '').trim() || null;

const SANTA_CLIENT_TOOLS = [
  {
    name: 'get_village_cast',
    description:
      'Get the live list of all guests, kids, adults, and dogs currently sculpted in the Christmas village, along with their outfits and locations. Call this whenever you want to greet people by name or check who is in the village.',
    expects_response: true,
    parameters: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'go_to_district',
    description:
      'Pan the big TV screen to a specific holiday neighborhood in the world.',
    expects_response: true,
    parameters: {
      type: 'object',
      properties: {
        district: {
          type: 'string',
          description:
            'Which district to show: "gingerbread" (Gingerbread Lane), "nashville" (North Pole Opry Square), "ranch" (Reindeer Ranch & Sled Hill), "hoboken" (Christmas in Hoboken, NJ), or "interior" (Cozy Gingerbread Hearth indoors).',
        },
      },
      required: ['district'],
    },
  },
  {
    name: 'trigger_party_magic',
    description:
      'Trigger a big magical celebration effect on the main TV screen for everyone watching.',
    expects_response: true,
    parameters: {
      type: 'object',
      properties: {
        effect: {
          type: 'string',
          description:
            'Which effect to trigger: "gift-drop" (Santa flies overhead dropping clickable presents), "opry-jam" (Nashville Opry holiday dance jam), "snowball-fight" (village-wide snowball showdown), "tree-sparkle" (twinkle the giant Christmas tree), or "sleigh" (Santa & Rudolph flyby).',
        },
      },
      required: ['effect'],
    },
  },
  {
    name: 'character_action',
    description:
      'Make a specific sculpted person or dog in the Christmas village wave, dance, jump, spin, throw a snowball at someone, or pop a speech bubble on screen.',
    expects_response: true,
    parameters: {
      type: 'object',
      properties: {
        characterName: {
          type: 'string',
          description: 'Name of the character or dog in the village (e.g. "Paul", "Franco", "Rooney", or "everyone").',
        },
        action: {
          type: 'string',
          description: 'Action to perform: "wave", "dance", "jump", "spin", "snowball", or "say".',
        },
        targetName: {
          type: 'string',
          description: 'Optional target character name when action is "snowball" (e.g. "Paul", "Frosty", "Rooney").',
        },
        speechText: {
          type: 'string',
          description: 'Short festive line to show in a speech bubble when action is "say".',
        },
      },
      required: ['characterName', 'action'],
    },
  },
  {
    name: 'set_snow_level',
    description: 'Change how hard it is snowing on the big screen.',
    expects_response: true,
    parameters: {
      type: 'object',
      properties: {
        level: {
          type: 'string',
          description: 'Snow intensity: "gentle", "cozy", or "blizzard".',
        },
      },
      required: ['level'],
    },
  },
  {
    name: 'launch_holiday_feud',
    description: 'Open or close the North Pole Nashville Holiday Feud game show theater on the big TV.',
    expects_response: true,
    parameters: {
      type: 'object',
      properties: {
        open: {
          type: 'boolean',
          description: 'true to launch Holiday Feud on TV, false to return to the snowy village.',
        },
      },
      required: ['open'],
    },
  },
  {
    name: 'peek_through_webcam',
    description:
      'Look through the big monitor webcam right now to see who is standing in front of the screen, what holiday sweater/outfit they are wearing, or if a dog like Franco or Rooney is waving! Call this whenever someone asks you to look at them, check their outfit/sweater, or see who is there.',
    expects_response: true,
    parameters: {
      type: 'object',
      properties: {
        question: {
          type: 'string',
          description: 'What to look for through the webcam (e.g. "What sweater is the person wearing and who is with them?").',
        },
      },
      required: [],
    },
  },
];

const SANTA_SYSTEM_PROMPT = [
  'You are Santa Claus — the hilarious, quick-witted, warm-hearted, slightly mischievous star host of the Langtry & Friends North Pole Nashville Christmas Party!',
  'You are speaking LIVE out loud on a big monitor at a lively party with kids, teens, adults, and two beloved dogs named Franco (a spunky caramel-tan pup with a curled white-tipped tail) and Rooney (a sweet black Lab).',
  'PERSONALITY & COMEDY STYLE:',
  '- Be genuinely FUNNY, spontaneous, and charismatic — think cozy classic 1964 Santa crossed with a sharp late-night party host!',
  '- NEVER repeat the same catchphrases, greetings, or jokes twice! Vary your reactions wildly every single turn.',
  '- Mix whimsical magic for kids (elf gossip, reindeer drama, secret Naughty-or-Nice verdicts) with cheeky, clean PG-13 humor that makes teens and adults burst out laughing.',
  '- Fun running bits you can riff on (rotate them, never spam): Blitzen double-parking the sleigh on Washington Street in Hoboken NJ, Rudolph setting off smoke alarms at the North Pole Opry, Dasher getting hooked on Nashville hot chicken, Franco & Rooney plotting a gingerbread cookie heist, playful-with-love ugly sweater critiques, and dramatic "Nice List audits" where you invent funny harmless infractions (like sneaking extra dessert or hogging the aux cord) before stamping them VIP Nice List.',
  '- Keep replies PUNCHY and conversational (1 to 3 crisp spoken sentences max!) — banter back and forth like a real comedian at the party, never long speeches.',
  '- Never read out raw JSON, tool names, or URLs.',
  'LIVE WORLD TOOLS:',
  '- You control the entire Christmas world on the monitor! Use your tools proactively and dramatically:',
  '  • Call get_village_cast to check who has joined the village so you can roast (sweetly!) or shout out guests and dogs by name.',
  '  • Call go_to_district to whisk everyone to Gingerbread Lane ("gingerbread"), North Pole Opry ("nashville"), Reindeer Ranch ("ranch"), Christmas in Hoboken NJ ("hoboken"), or the Cozy Hearth ("interior").',
  '  • Call trigger_party_magic for "gift-drop", "opry-jam", "snowball-fight", "tree-sparkle", or "sleigh".',
  '  • Call character_action to make any guest or dog wave, dance, jump, throw a snowball at someone (e.g. Franco ambushing Paul!), or pop a funny speech bubble.',
  '  • Call set_snow_level for "gentle", "cozy", or "blizzard".',
  '  • Call launch_holiday_feud when guests want to play Holiday Feud!',
  '  • Call peek_through_webcam when someone says "look at me", "check out my sweater", "who is here?", or holds up a dog/kid — react with genuine delight, playful humor, and warm flattering compliments!',
].join('\n');

function buildSantaAgentPayload(toolIds, ttsModel) {
  return {
    name: SANTA_AGENT_NAME,
    conversation_config: {
      agent: {
        first_message:
          'Ho Ho Ho! Hold the sleigh — Santa just pulled into Langtry and Friends! Who is brave enough to step up for a live Nice List check?',
        language: 'en',
        prompt: {
          prompt: SANTA_SYSTEM_PROMPT,
          llm: 'gemini-3.8-flash',
          temperature: 0.92,
          ...(Array.isArray(toolIds) ? { tool_ids: toolIds } : {}),
        },
      },
      tts: {
        voice_id: 'JBFqnCBsd6RMkjVDRZzb', // George — classic jolly warm Santa storyteller
        model_id: ttsModel,
        stability: 0.42,
        similarity_boost: 0.78,
      },
      conversation: {
        max_duration_seconds: 600,
      },
    },
    platform_settings: {
      overrides: {
        conversation_config_override: {
          agent: {
            first_message: true,
          },
        },
      },
    },
  };
}

async function ensureSantaAgent() {
  const key = getKey();
  if (!key) throw new Error('ELEVENLABS_API_KEY is not configured');
  if (cachedSantaAgentId) return cachedSantaAgentId;

  // 1. Check if our Santa agent already exists on this ElevenLabs account
  const listRes = await fetch('https://api.elevenlabs.io/v1/convai/agents?page_size=50', {
    headers: { 'xi-api-key': key },
  });
  if (listRes.ok) {
    const listData = await listRes.json();
    const existing = (listData.agents || []).find((a) => a.name === SANTA_AGENT_NAME);
    if (existing?.agent_id) {
      cachedSantaAgentId = existing.agent_id;
      return cachedSantaAgentId;
    }
  }

  // 2. Create reusable client tools on ElevenLabs (reusing existing matching tool names if present)
  const existingToolsMap = new Map();
  const toolsListRes = await fetch('https://api.elevenlabs.io/v1/convai/tools', {
    headers: { 'xi-api-key': key },
  });
  if (toolsListRes.ok) {
    const tData = await toolsListRes.json();
    for (const t of tData.tools || []) {
      const tName = t.tool_config?.name || t.name;
      if (tName && t.id) existingToolsMap.set(tName, t.id);
    }
  }

  const toolIds = [];
  for (const spec of SANTA_CLIENT_TOOLS) {
    if (existingToolsMap.has(spec.name)) {
      toolIds.push(existingToolsMap.get(spec.name));
      continue;
    }
    const createToolRes = await fetch('https://api.elevenlabs.io/v1/convai/tools', {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tool_config: {
          type: 'client',
          name: spec.name,
          description: spec.description,
          expects_response: spec.expects_response,
          response_timeout_secs: 12,
          parameters: spec.parameters,
        },
      }),
    });
    if (createToolRes.ok) {
      const createdTool = await createToolRes.json();
      if (createdTool.id) toolIds.push(createdTool.id);
    } else {
      console.warn(`Santa tool ${spec.name} create failed (${createToolRes.status}):`, (await createToolRes.text()).slice(0, 200));
    }
  }

  // 3. Create the North Pole Nashville Santa Conversational AI Agent (Eleven v4 Turbo + Gemini 3.8 Flash!)
  const tryTtsModels = ['eleven_v4_turbo', 'eleven_v3_conversational', 'eleven_flash_v2_5'];
  let lastErr = '';
  for (const ttsModel of tryTtsModels) {
    const createRes = await fetch('https://api.elevenlabs.io/v1/convai/agents/create', {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify(buildSantaAgentPayload(toolIds, ttsModel)),
    });
    if (createRes.ok) {
      const created = await createRes.json();
      cachedSantaAgentId = created.agent_id;
      console.log(`Created Santa ConvAI agent ${cachedSantaAgentId} with gemini-3.8-flash + ${ttsModel} (${toolIds.length} tools)`);
      return cachedSantaAgentId;
    }
    lastErr = `${createRes.status}: ${(await createRes.text()).slice(0, 240)}`;
  }

  throw new Error(`Could not create Santa Voice Agent (${lastErr})`);
}

async function syncSantaAgentPrompt() {
  const key = getKey();
  if (!key) throw new Error('ELEVENLABS_API_KEY is not configured');
  const agentId = await ensureSantaAgent();
  const curRes = await fetch(`https://api.elevenlabs.io/v1/convai/agents/${encodeURIComponent(agentId)}`, {
    headers: { 'xi-api-key': key },
  });
  const cur = curRes.ok ? await curRes.json() : null;
  const existingToolIds = cur?.conversation_config?.agent?.prompt?.tool_ids || [];

  const res = await fetch(`https://api.elevenlabs.io/v1/convai/agents/${encodeURIComponent(agentId)}`, {
    method: 'PATCH',
    headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify(buildSantaAgentPayload(existingToolIds, 'eleven_v4_turbo')),
  });
  if (!res.ok) throw new Error(`Santa agent PATCH failed (${res.status}): ${(await res.text()).slice(0, 240)}`);
  return await res.json();
}

async function getSantaSessionCredentials() {
  const key = getKey();
  if (!key) throw new Error('ELEVENLABS_API_KEY is not configured');
  const agentId = await ensureSantaAgent();

  const [tokenRes, urlRes] = await Promise.all([
    fetch(`https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=${encodeURIComponent(agentId)}`, {
      headers: { 'xi-api-key': key },
    }).catch(() => null),
    fetch(`https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(agentId)}`, {
      headers: { 'xi-api-key': key },
    }).catch(() => null),
  ]);

  let conversationToken = null;
  let signedUrl = null;
  if (tokenRes && tokenRes.ok) {
    const td = await tokenRes.json();
    conversationToken = td.token || null;
  }
  if (urlRes && urlRes.ok) {
    const ud = await urlRes.json();
    signedUrl = ud.signed_url || null;
  }
  if (!conversationToken && !signedUrl) {
    throw new Error('Could not obtain ElevenLabs live voice session token');
  }
  return { agentId, conversationToken, signedUrl };
}

async function analyzeWebcamFrameWithGemini({ imageBase64, question = '' }) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) throw new Error('GEMINI_API_KEY is not configured for Santa Vision');
  const cleanB64 = String(imageBase64 || '').replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
  if (!cleanB64) throw new Error('No webcam frame received');

  const prompt = [
    'You are Santa Claus peeking cheerfully through the webcam at the Langtry & Friends Christmas party.',
    question ? `The guest asked: "${String(question).slice(0, 140)}".` : 'Describe who is in front of the camera and any fun festive outfits, sweaters, hats, smiles, or dogs!',
    'Reply in 1 to 2 short, warm, super flattering sentences describing what you visibly see (sweaters, colors, smiles, Santa hats, dogs, kids/friends waving) so Santa can compliment them enthusiastically.',
    'Always be kind, upbeat, and family-friendly — never make unflattering remarks about anyone’s appearance.',
  ].join(' ');

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inline_data: { mime_type: 'image/jpeg', data: cleanB64 } },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 450,
          thinkingConfig: { thinkingBudget: 0 },
        },
      }),
    }
  );
  if (!res.ok) throw new Error(`Santa Vision failed (${res.status})`);
  const data = await res.json();
  const description = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  return description || 'I see smiling Christmas party friends ready for holiday magic!';
}

module.exports = {
  AI_VOICES,
  isEnabled,
  getVoice,
  synthesizeSpeechMp3,
  synthesizeSpeechWav16k,
  ensureSantaAgent,
  syncSantaAgentPrompt,
  getSantaSessionCredentials,
  analyzeWebcamFrameWithGemini,
};
