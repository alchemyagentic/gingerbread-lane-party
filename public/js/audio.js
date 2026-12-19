// ElevenLabs Music v2.5 + SFX v3 + Live Santa Announcer Holiday Sound Engine
// Plays real studio MP3 soundtracks (auto-crossfading by district!) and crisp ElevenLabs SFX,
// with graceful WebAudio fallback if files are loading or offline.

class HolidayAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicPlaying = false;
    this.ducked = false;
    this.baseMusicVolume = 0.48;
    this.currentTrackKey = 'langtry-welcome';
    this.lastVillageTrackKey = 'langtry-welcome';
    this.musicEl = null;
    this.fadeInterval = null;
    this.announcerEl = null;
    this.feudVoiceEl = null;
    this.feudVoiceAbort = null;
    this.feudVoiceCache = new Map();
    this.musicListeners = new Set();

    // Suggested party play order: 1 (opener), 2 (dance), 4 (kids WOOF!), 3 (Hoboken jazz), 5 (Feud), 6 (big finale)
    this.jukeboxOrder = [
      'langtry-welcome',
      'langtry-boots',
      'langtry-heist',
      'langtry-washington',
      'langtry-feud',
      'langtry-12days',
    ];

    this.tracks = {
      'langtry-welcome': {
        url: '/assets/audio/music/langtry-welcome.m4a',
        emoji: '🎄',
        label: 'Welcome to North Pole Nashville',
        subtitle: '1960s Big Band Party Opener • Langtry & Friends',
        isCustom: true,
        lyrics: `[Intro]
(Spoken, warm narrator) Gather 'round, everybody... this is the story of the night Nashville moved to the North Pole.

[Verse 1]
Snow came down on Broadway, every neon sign aglow
The fiddles started jingling and the steel guitars said "Ho!"
From the Hudson to Music Row, the sleigh came in at eight
With a doghouse full of reindeer and two dogs who couldn't wait

[Pre-Chorus]
So pull on your ugliest sweater (yes, that one!)
Jeans and sneakers, now the party's begun

[Chorus]
Hey, hey, Langtry and Friends! (Langtry and Friends!)
North Pole Nashville, the cocoa's on again
Ring that bell till the neighbors call
Merry Christmas, y'all, one and all!

[Verse 2]
There's Franco in the doorway in a sweater three sizes wide
He's guarding all the gingerbread (mostly guarding it inside)
And Rooney shakes his sleigh bells in his tiny cowboy hat
Santa checked his list and grinned, "Now, I can work with that"

[Pre-Chorus]
So grab a cookie, grab a friend (grab two!)
There's a seat by the fire with a name tag for you

[Chorus]
Hey, hey, Langtry and Friends! (Langtry and Friends!)
North Pole Nashville, the cocoa's on again
Ring that bell till the neighbors call
Merry Christmas, y'all, one and all!

[Bridge]
(Spoken) Now some folks say Santa lives up north... and some folks say Nashville...
(Sung) Tonight it's both, tonight it's here
Every cousin, every neighbor, every friend of a friend this year

[Final Chorus]
Hey, hey, Langtry and Friends! (Langtry and Friends!)
North Pole Nashville, the cocoa's on again
Ring that bell till the neighbors call
Merry Christmas, y'all, one and all!

[Outro]
(Kids choir) One and all!
(Narrator) And a very merry Langtry Christmas to you.`,
      },
      'langtry-boots': {
        url: '/assets/audio/music/langtry-boots.m4a',
        emoji: '🤠',
        label: 'Santa Traded His Sleigh for Boots',
        subtitle: 'Honky-Tonk Country Dance • Stomp-Along!',
        isCustom: true,
        lyrics: `[Intro]
(Crowd) One, two, three, STOMP!

[Verse 1]
The reindeer threw a horseshoe out on Lower Broad
Santa saw a neon boot and gave a little nod
He walked in size thirteen, he strutted out fourteen
The shiniest red cowboy boots that Music Row has seen

[Chorus]
Santa traded his sleigh for boots! (Stomp! Stomp!)
Rhinestones on the big red suit
Ugly sweater blinking, playing half a tune
It's a ho-ho-honky-tonk Christmas, boot-scootin' by the moon!

[Verse 2]
Mrs. Claus grabbed the fiddle, the elves all formed a line
Grandma's sweater's flashing and it's flashing out of time
Jeans and sneakers stomping on a sticky wooden floor
"Hey, Santa, can you two-step?" (He said, "Never tried before!")

[Chorus]
Santa traded his sleigh for boots! (Stomp! Stomp!)
Rhinestones on the big red suit
Ugly sweater blinking, playing half a tune
It's a ho-ho-honky-tonk Christmas, boot-scootin' by the moon!

[Bridge]
Who's got the twang? (We got the twang!)
Who's got the jingle? (We got the jingle!)
Who's got the boots? (Santa's got the boots!)
Then everybody, everybody, stomp it to the roof!

[Final Chorus]
Santa traded his sleigh for boots! (Stomp! Stomp!)
Rhinestones on the big red suit
Ugly sweater blinking, playing half a tune
It's a ho-ho-honky-tonk Christmas, boot-scootin' by the moon!

[Outro]
(Spoken) Reindeer's double-parked, Santa. Let's go!
(Crowd) Yee-haw!`,
      },
      'langtry-heist': {
        url: '/assets/audio/music/langtry-heist.m4a',
        emoji: '🐾',
        label: "Franco & Rooney's Gingerbread Heist",
        subtitle: 'Kids Sing-Along • Everybody Yells WOOF!',
        isCustom: true,
        lyrics: `[Intro]
(Storyteller) Shhh... this is a true story. Mostly.

[Verse 1]
Franco's got a sweater and a very sneaky plan (WOOF!)
Floppy ears, curly tail, the cookie-snatching man (WOOF!)
He spotted Santa's gingerbread, a tower stacked up high
And he whispered to his buddy, "Rooney, wanna help me try?"

[Pre-Chorus]
But Rooney's on the Nice List, the VIP section, too
With a holly red bandana and a cowboy hat (yahoo!)

[Chorus]
Sneak, sneak, tiptoe, tiptoe (WOOF! WOOF!)
Past the tree and the mistletoe (WOOF! WOOF!)
Santa's checking twice, so you'd better be quick
It's the great big gingerbread heist!

[Verse 2]
Franco did the lookout, Rooney rang his bells too loud (WOOF!)
Jingle-jingle went the dog in front of the whole crowd (WOOF!)
Santa turned around and said, "Well, what have we got here?"
Franco had a cookie and a crumb on every ear

[Chorus]
Sneak, sneak, tiptoe, tiptoe (WOOF! WOOF!)
Past the tree and the mistletoe (WOOF! WOOF!)
Santa's checking twice, so you'd better be quick
It's the great big gingerbread heist!

[Bridge]
(Storyteller) So what did Santa do?
(Kids) What did Santa do?!
(Storyteller) He laughed, gave each a cookie, and wrote it in his book...
Franco: "Nice-ish." Rooney: "Still nice." Now everybody look!

[Final Chorus]
Sneak, sneak, tiptoe, tiptoe (WOOF! WOOF!)
Past the tree and the mistletoe (WOOF! WOOF!)
Santa's checking twice, so you'd better be quick
It's the great big gingerbread heist!

[Outro]
(Kids) One more time!
(Everyone) WOOF!
(Storyteller) Franco... put the cookie down.`,
      },
      'langtry-washington': {
        url: '/assets/audio/music/langtry-washington.m4a',
        emoji: '🗽',
        label: 'Christmas on Washington Street',
        subtitle: 'Hoboken, NJ 1950s Crooner Jazz',
        isCustom: true,
        lyrics: `[Verse 1]
The brownstones wear their wreaths like they're dressed for a dance
Every stoop's got a snowman with a scarf and a stance
There's a line round the bakery, sugar on the breeze
And somebody's grandma's yelling "Shut the door, you'll freeze!"

[Chorus]
Meet me on Washington Street
Where the snow's coming down and the pastries are sweet
The whole city's skyline is glowing red and green
Hoboken at Christmas, dressed up like a dream

[Verse 2]
We'll walk down to the river where the cold wind stings
And watch Manhattan sparkle like a box of diamond rings
Hot cocoa in a paper cup, your hand inside my coat
Just a Jersey kind of Christmas on a postcard no one wrote

[Chorus]
Meet me on Washington Street
Where the snow's coming down and the pastries are sweet
The whole city's skyline is glowing red and green
Hoboken at Christmas, dressed up like a dream

[Bridge]
New York's got the big tree, sure, and all the fancy lights
But we've got the better view of it on Christmas Eve at night

[Final Chorus]
So meet me on Washington Street
Where the snow's coming down and the pastries are sweet
The whole city's skyline is glowing red and green
Hoboken at Christmas, the best you've ever seen

[Outro]
On Washington Street...
(Spoken, warm) Save me a cannoli.`,
      },
      'langtry-feud': {
        url: '/assets/audio/music/langtry-feud.m4a',
        emoji: '🎯',
        label: 'Survey Says: Christmas!',
        subtitle: 'North Pole Holiday Feud Theme • 70s Funk Jam',
        isCustom: true,
        lyrics: `[Intro]
(Host voice) Welcome to the North Pole Holiday Feud! Let's meet our families!

[Verse 1]
Two teams lined up in sweaters, both of 'em looking bad
Hands are on the buzzer like it's the last cookie they had
"Name a famous reindeer!" Uncle buzzes in so proud
He yells out "STEVE!" and the whole room groans out loud

[Pre-Chorus]
Is it up there? Is it up there?
(Big red X!) NOPE!

[Chorus]
Buzz in, buzz in, give it all you got!
Survey says... (X!) Ooh, that's a no, that's not!
Strike one, strike two, strike three, you're out
Holiday Feud, that's what Christmas is about!

[Verse 2]
"Name something on a Christmas tree!" Cousin's got the answer down
She shouts out "Franco!" (Well, he was up there for a sec, he's back down)
Grandma steals the round with "TINSEL!" like a pro
Now she's doing a victory dance in her sneakers by the mistletoe

[Pre-Chorus]
Is it up there? Is it up there?
(Ding ding!) YES!

[Chorus]
Buzz in, buzz in, give it all you got!
Survey says... (Ding!) Ooh, now that's the spot!
Strike one, strike two, strike three, you're out
Holiday Feud, that's what Christmas is about!

[Bridge]
Bragging rights (bragging rights!)
All night long (all night long!)
Winner gets the gingerbread, the loser sings this song!

[Final Chorus]
Buzz in, buzz in, give it all you got!
Survey says... (X!) Ooh, that's a no, that's not!
Strike one, strike two, strike three, you're out
Holiday Feud, that's what Christmas is about!

[Outro]
(Host) And the winner is...
(Crowd) EVERYBODY!
(Host) ...except Uncle. "Steve" was not on the board.`,
      },
      'langtry-12days': {
        url: '/assets/audio/music/langtry-12days.m4a',
        emoji: '🎁',
        label: 'The 12 Days of Langtry Christmas',
        subtitle: 'Big Group Sing-Along Finale • SKIP TO TWELVE!',
        isCustom: true,
        lyrics: `[Intro]
(Spoken) Ready? Deep breath. Here we go!

[Verse 1-5 Highlights]
On the first day: A Rooney in a red bandana!
2nd: Two floppy ears
3rd: Three cowboy hats
4th: Four Hudson lights
5th: FIVE! GINGER! COOKIES! (Franco!)

[Bridge]
(Spoken, panicked) Wait, wait, WAIT!
Franco ate days six through eleven!
(Everyone) SKIP TO TWELVE!

[Final Chorus — EVERYBODY SING!]
On the twelfth day of Christmas the Langtrys gave to me
Twelve sneakers squeaking
Eleven fiddles fiddling
Ten snowballs flying
Nine neighbors feuding
Eight cups of cocoa
Seven bakery boxes
Six Broadway boot-scoots
FIVE! GINGER! COOKIES! (Franco!)
Four Hudson lights
Three cowboy hats
Two floppy ears
And a Rooney in a red bandana!

[Outro]
(Spoken) Merry Christmas from Langtry and Friends!
(Everyone) WOOF!`,
      },
      'vintage-1964': {
        url: '/assets/audio/music/vintage-1964.mp3',
        emoji: '🎹',
        label: '1964 Vintage Holiday (Instrumental)',
        subtitle: 'Cozy Background Score',
        isCustom: false,
      },
      'nashville-christmas': {
        url: '/assets/audio/music/nashville-christmas.mp3',
        emoji: '🎸',
        label: 'North Pole Nashville (Instrumental)',
        subtitle: 'Acoustic Holiday Picking',
        isCustom: false,
      },
      'hoboken-cozy': {
        url: '/assets/audio/music/hoboken-cozy.mp3',
        emoji: '🎷',
        label: 'Hoboken Cozy Jazz (Instrumental)',
        subtitle: 'Mellow Fireside Jazz',
        isCustom: false,
      },
      'feud-theme': {
        url: '/assets/audio/music/langtry-feud.m4a',
        emoji: '🎯',
        label: 'Survey Says: Christmas!',
        subtitle: 'Holiday Feud Theme',
        isCustom: true,
      },
      'feud-instrumental': {
        url: '/assets/audio/music/feud-theme.mp3',
        emoji: '🎺',
        label: 'Holiday Feud (Instrumental)',
        subtitle: 'Game Show Instrumental',
        isCustom: false,
      },
      'feud-fast-money': {
        url: '/assets/audio/music/feud-fast-money.mp3',
        emoji: '⏱️',
        label: 'Fast Money Countdown',
        subtitle: 'Fast Money Timer Score',
        isCustom: false,
      },
    };

    this.sfxUrls = {
      arrival: '/assets/audio/sfx/arrival.mp3',
      sleigh: '/assets/audio/sfx/sleigh-flyby.mp3',
      santa: '/assets/audio/sfx/santa-hohoho.mp3',
      snowball: '/assets/audio/sfx/snowball-pop.mp3',
      gift: '/assets/audio/sfx/gift-open.mp3',
      opry: '/assets/audio/sfx/opry-jam.mp3',
      door: '/assets/audio/sfx/door-knock.mp3',
      tree: '/assets/audio/sfx/tree-sparkle.mp3',
      feudDing: '/assets/audio/sfx/feud-ding.mp3',
      feudTopAnswer: '/assets/audio/sfx/feud-top-answer.mp3',
      feudStrike: '/assets/audio/sfx/feud-strike.mp3',
      feudBuzz: '/assets/audio/sfx/feud-buzz.mp3',
      feudDuplicate: '/assets/audio/sfx/feud-duplicate.mp3',
      feudRoundWin: '/assets/audio/sfx/feud-round-win.mp3',
      feudVictory: '/assets/audio/sfx/feud-victory.mp3',
      feudApplause: '/assets/audio/sfx/feud-applause.mp3',
      feudTick: '/assets/audio/sfx/feud-tick.mp3',
    };

    this.sfxCache = {};
    this.preloadSfx();
  }

  preloadSfx() {
    if (typeof Audio === 'undefined') return;
    for (const [key, url] of Object.entries(this.sfxUrls)) {
      const a = new Audio(url);
      a.preload = 'auto';
      this.sfxCache[key] = a;
    }
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = muted;
    if (muted) this.stopMusic();
  }

  playSfx(key, volume = 0.65, fallbackFn = null) {
    if (this.muted) return;
    const base = this.sfxCache[key];
    if (base) {
      try {
        const clone = base.cloneNode();
        clone.volume = Math.max(0, Math.min(1, volume));
        const p = clone.play();
        if (p && p.catch) {
          p.catch(() => {
            if (fallbackFn) fallbackFn();
          });
        }
        return;
      } catch (_) {}
    }
    if (fallbackFn) fallbackFn();
  }

  playTone(freq, duration = 0.3, startOffset = 0, gainPeak = 0.1, type = 'triangle') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playArrival() {
    this.playSfx('arrival', 0.68, () => {
      [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => this.playTone(n, 0.45, i * 0.08, 0.1));
    });
  }

  playSleighBells(delaySec = 0) {
    const trigger = () => {
      this.playSfx('sleigh', 0.62, () => {
        [2637, 3136, 3520, 4186].forEach((n, i) => this.playTone(n, 0.2, i * 0.11, 0.04, 'sine'));
      });
    };
    if (delaySec > 0) setTimeout(trigger, Math.round(delaySec * 1000));
    else trigger();
  }

  playSantaHoHoHo() {
    this.duckMusic(true);
    if (this.muted) return;
    try {
      const a = new Audio(this.sfxUrls.santa);
      a.volume = 0.85;
      a.onended = () => this.duckMusic(false);
      a.onerror = () => this.duckMusic(false);
      a.play().catch(() => this.duckMusic(false));
    } catch (_) {
      this.duckMusic(false);
    }
  }

  playGiftOpen() {
    this.playSfx('gift', 0.72, () => this.playTreeSparkle());
  }

  playOpryJam() {
    this.playSfx('opry', 0.68, () => this.playArrival());
  }

  playTreeSparkle() {
    this.playSfx('tree', 0.62, () => {
      [659.25, 783.99, 987.77, 1318.5].forEach((n, i) => this.playTone(n, 0.35, i * 0.06, 0.08));
    });
  }

  playDoorKnock() {
    this.playSfx('door', 0.68, () => {
      this.playTone(170, 0.09, 0, 0.14, 'sine');
      this.playTone(155, 0.09, 0.13, 0.14, 'sine');
    });
  }

  playSnowballPop() {
    this.playSfx('snowball', 0.56, () => {
      this.playTone(340, 0.12, 0, 0.09, 'sine');
    });
  }

  playGiggleChime() {
    this.playSfx('gift', 0.48, () => {
      [783.99, 987.77, 1174.66].forEach((n, i) => this.playTone(n, 0.22, i * 0.06, 0.07));
    });
  }

  // Live ElevenLabs Santa Welcome & Gift-Drop Announcement on Big TV!
  async playAnnouncement(text, { allowWhenMusicOff = false, fallbackFn = null } = {}) {
    if (this.muted || !text) return;
    if (!allowWhenMusicOff && !this.musicPlaying) return;
    if (window.SantaLiveVoice && typeof window.SantaLiveVoice.isActive === 'function' && window.SantaLiveVoice.isActive()) {
      return;
    }
    try {
      const res = await fetch('/api/tts/announce', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) {
        if (typeof fallbackFn === 'function') fallbackFn();
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      if (this.announcerEl) {
        try { this.announcerEl.pause(); } catch (_) {}
      }
      this.duckMusic(true);
      const a = new Audio(url);
      this.announcerEl = a;
      a.volume = 0.88;
      const cleanup = () => {
        URL.revokeObjectURL(url);
        this.duckMusic(false);
      };
      a.onended = cleanup;
      a.onerror = () => {
        cleanup();
        if (typeof fallbackFn === 'function') fallbackFn();
      };
      a.play().catch(cleanup);
    } catch (_) {
      if (typeof fallbackFn === 'function') fallbackFn();
    }
  }

  trackKeyForDistrict(districtId) {
    if (districtId === 'feud' || districtId === 'feud-theme') return 'langtry-feud';
    if (districtId === 'feud-fast-money') return 'feud-fast-money';
    if (districtId === 'nashville') return 'nashville-christmas';
    if (districtId === 'hoboken') return 'hoboken-cozy';
    return 'vintage-1964';
  }

  getCurrentTrack() {
    const key = this.currentTrackKey || 'langtry-welcome';
    const t = this.tracks[key] || this.tracks['langtry-welcome'];
    return { key, ...t };
  }

  getJukeboxTracks() {
    return this.jukeboxOrder
      .filter((k) => this.tracks[k])
      .map((k, idx) => ({ key: k, index: idx + 1, ...this.tracks[k] }));
  }

  getInstrumentalTracks() {
    return ['vintage-1964', 'nashville-christmas', 'hoboken-cozy', 'feud-instrumental']
      .filter((k) => this.tracks[k])
      .map((k) => ({ key: k, ...this.tracks[k] }));
  }

  onMusicChange(listener) {
    if (typeof listener === 'function') this.musicListeners.add(listener);
  }

  notifyMusicState() {
    for (const fn of this.musicListeners) {
      try { fn(this.musicPlaying, this.currentTrackKey, this.getCurrentTrack()); } catch (_) {}
    }
  }

  setVolume(vol) {
    const v = Math.max(0.05, Math.min(1, Number(vol) || 0.48));
    this.baseMusicVolume = v;
    if (this.musicEl && this.musicPlaying && !this.ducked) {
      this.musicEl.volume = v;
    }
  }

  targetMusicVolume() {
    return this.ducked ? Math.min(0.06, this.baseMusicVolume * 0.2) : this.baseMusicVolume;
  }

  fadeToVolume(el, targetVol, ms = 650) {
    if (!el) return;
    const startVol = el.volume;
    const steps = 14;
    let step = 0;
    const timer = setInterval(() => {
      step++;
      const t = Math.min(1, step / steps);
      el.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * t));
      if (t >= 1) clearInterval(timer);
    }, Math.max(20, Math.round(ms / steps)));
  }

  duckMusic(shouldDuck) {
    this.ducked = Boolean(shouldDuck);
    if (this.musicEl && this.musicPlaying) {
      this.fadeToVolume(this.musicEl, this.targetMusicVolume(), 320);
    }
  }

  playTrack(trackKey, { crossfadeMs = 650, rememberAsVillage = true } = {}) {
    const resolvedKey = this.tracks[trackKey] ? trackKey : 'langtry-welcome';
    const nextTrack = this.tracks[resolvedKey];
    this.muted = false;
    this.currentTrackKey = resolvedKey;
    if (rememberAsVillage && resolvedKey !== 'feud-fast-money' && resolvedKey !== 'feud-theme') {
      this.lastVillageTrackKey = resolvedKey;
      this.inFeudTrack = false;
    }
    this.musicPlaying = true;

    const oldEl = this.musicEl;
    const nextEl = new Audio(nextTrack.url);
    const inJukebox = this.jukeboxOrder.includes(resolvedKey);
    nextEl.loop = !inJukebox;
    nextEl.volume = 0.02;
    this.musicEl = nextEl;

    if (inJukebox) {
      nextEl.onended = () => {
        if (this.musicEl !== nextEl || !this.musicPlaying) return;
        this.nextTrack();
      };
    }

    nextEl
      .play()
      .then(() => {
        this.fadeToVolume(nextEl, this.targetMusicVolume(), crossfadeMs);
        if (oldEl && oldEl !== nextEl) {
          this.fadeToVolume(oldEl, 0, Math.min(600, crossfadeMs));
          setTimeout(() => {
            try { oldEl.pause(); } catch (_) {}
          }, Math.min(650, crossfadeMs + 50));
        }
      })
      .catch(() => {
        if (this.musicEl === nextEl) {
          this.musicPlaying = false;
          this.notifyMusicState();
        }
      });
    this.notifyMusicState();
    return true;
  }

  nextTrack() {
    const curIdx = this.jukeboxOrder.indexOf(this.currentTrackKey);
    const nextIdx = curIdx >= 0 ? (curIdx + 1) % this.jukeboxOrder.length : 0;
    return this.playTrack(this.jukeboxOrder[nextIdx], { crossfadeMs: 500 });
  }

  prevTrack() {
    const curIdx = this.jukeboxOrder.indexOf(this.currentTrackKey);
    const prevIdx =
      curIdx >= 0
        ? (curIdx - 1 + this.jukeboxOrder.length) % this.jukeboxOrder.length
        : this.jukeboxOrder.length - 1;
    return this.playTrack(this.jukeboxOrder[prevIdx], { crossfadeMs: 500 });
  }

  setDistrictTrack(districtId) {
    // Holiday Feud explicitly switches to Survey Says: Christmas! or Fast Money countdown
    if (districtId === 'feud' || districtId === 'feud-theme' || districtId === 'feud-fast-money') {
      const feudKey = this.trackKeyForDistrict(districtId);
      this.inFeudTrack = true;
      if (feudKey === this.currentTrackKey && this.musicPlaying) return;
      if (this.musicPlaying && !this.muted) {
        this.playTrack(feudKey, { crossfadeMs: 750, rememberAsVillage: false });
      } else {
        this.currentTrackKey = feudKey;
        this.notifyMusicState();
      }
      return;
    }

    // Returning from Holiday Feud restores the Langtry custom Jukebox song!
    if (this.inFeudTrack) {
      this.inFeudTrack = false;
      const resumeKey = this.lastVillageTrackKey || 'langtry-welcome';
      if (this.musicPlaying && !this.muted) {
        this.playTrack(resumeKey, { crossfadeMs: 750 });
      } else {
        this.currentTrackKey = resumeKey;
        this.notifyMusicState();
      }
      return;
    }

    // Never cut off a custom Langtry & Friends vocal song mid-verse when Auto-TV pans districts!
    const active = this.tracks[this.currentTrackKey];
    if (active && active.isCustom) return;

    const nextKey = this.trackKeyForDistrict(districtId);
    if (nextKey === this.currentTrackKey) return;
    if (!this.musicPlaying || this.muted) {
      this.currentTrackKey = nextKey;
      this.notifyMusicState();
      return;
    }
    this.playTrack(nextKey, { crossfadeMs: 850 });
  }

  startMusic(districtId = null) {
    if (this.musicPlaying) {
      if (districtId) this.setDistrictTrack(districtId);
      return true;
    }
    if (districtId === 'feud' || districtId === 'feud-theme' || districtId === 'feud-fast-money') {
      return this.playTrack(this.trackKeyForDistrict(districtId), { crossfadeMs: 650 });
    }
    return this.playTrack(this.lastVillageTrackKey || 'langtry-welcome', { crossfadeMs: 650 });
  }

  toggleMusic(districtId = null) {
    if (this.musicPlaying) {
      this.stopMusic();
      return false;
    }
    if (districtId === 'feud' || districtId === 'feud-theme' || districtId === 'feud-fast-money') {
      return this.playTrack(this.trackKeyForDistrict(districtId), { crossfadeMs: 650 });
    }
    return this.playTrack(this.lastVillageTrackKey || 'langtry-welcome', { crossfadeMs: 650 });
  }

  stopMusic() {
    this.musicPlaying = false;
    if (this.musicEl) {
      try {
        this.musicEl.onended = null;
        this.musicEl.pause();
        this.musicEl.currentTime = 0;
      } catch (_) {}
      this.musicEl = null;
    }
    this.notifyMusicState();
  }

  // =========================================================================
  // North Pole Holiday Feud — ElevenLabs Studio SFX v3 + Live AI Game Show Host!
  // =========================================================================

  stopFeudVoice() {
    if (this.feudVoiceAbort) {
      try { this.feudVoiceAbort.abort(); } catch (_) {}
      this.feudVoiceAbort = null;
    }
    if (this.feudVoiceEl) {
      try {
        this.feudVoiceEl.pause();
        this.feudVoiceEl.currentTime = 0;
      } catch (_) {}
      this.feudVoiceEl = null;
    }
    this.duckMusic(false);
  }

  /**
   * Speak a punchy Holiday Feud Host line via ElevenLabs TTS (independent of music toggle!),
   * with automatic music ducking, in-memory Blob URL caching, and clean interrupt on newer lines.
   */
  async playFeudVoice(text, voiceKey = 'star', { onStart = null, onEnd = null } = {}) {
    if (this.muted || !text) return;
    const cleanText = String(text).trim().slice(0, 260);
    if (!cleanText) return;

    this.stopFeudVoice();

    const cacheKey = `${voiceKey}:${cleanText}`;
    const controller = new AbortController();
    this.feudVoiceAbort = controller;

    try {
      let url = this.feudVoiceCache.get(cacheKey);
      if (!url) {
        const res = await fetch('/api/tts/announce', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({ text: cleanText, voiceKey }),
        });
        if (!res.ok) return;
        const blob = await res.blob();
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        if (this.feudVoiceCache.size >= 50) {
          const oldest = this.feudVoiceCache.keys().next().value;
          const oldUrl = this.feudVoiceCache.get(oldest);
          if (oldUrl) URL.revokeObjectURL(oldUrl);
          this.feudVoiceCache.delete(oldest);
        }
        this.feudVoiceCache.set(cacheKey, url);
      }

      if (controller.signal.aborted) return;
      this.duckMusic(true);
      const a = new Audio(url);
      this.feudVoiceEl = a;
      a.volume = 0.92;
      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        if (this.feudVoiceEl === a) this.feudVoiceEl = null;
        this.duckMusic(false);
        if (onEnd) onEnd();
      };
      a.onended = done;
      a.onerror = done;
      if (onStart) onStart(cleanText);
      await a.play().catch(done);
    } catch (_) {
      this.duckMusic(false);
      if (onEnd) onEnd();
    }
  }

  // Iconic bright "DING!" (or #1 Top Answer jackpot chime!) via ElevenLabs SFX v3
  playFeudDing(isTopAnswer = false) {
    const key = isTopAnswer ? 'feudTopAnswer' : 'feudDing';
    this.playSfx(key, isTopAnswer ? 0.84 : 0.78, () => {
      this.playTone(987.77, 0.42, 0, 0.16, 'triangle');
      this.playTone(1318.51, 0.55, 0.055, 0.18, 'triangle');
      if (isTopAnswer) {
        this.playTone(1567.98, 0.65, 0.11, 0.16, 'triangle');
        this.playTone(1975.53, 0.75, 0.165, 0.14, 'sine');
      }
    });
  }

  // Classic harsh TV game-show "BZZZT!" red-X strike horn
  playFeudStrike() {
    this.playSfx('feudStrike', 0.84, () => {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      [116, 123, 174].forEach((f) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.linearRampToValueAtTime(f * 0.94, now + 0.52);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(920, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.095, now + 0.02);
        gain.gain.setValueAtTime(0.09, now + 0.42);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.56);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.58);
      });
    });
  }

  // Dramatic Face-Off podium buzzer slam!
  playFeudBuzz() {
    this.playSfx('feudBuzz', 0.84, () => {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      [587.33, 880, 1174.66].forEach((f, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = i === 0 ? 'square' : 'triangle';
        osc.frequency.setValueAtTime(f, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(i === 0 ? 0.08 : 0.12, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.48);
      });
    });
  }

  // Fast Money duplicate answer "UH-UH!" double-honk
  playFeudDuplicate() {
    this.playSfx('feudDuplicate', 0.84, () => {
      const ctx = this.ensureContext();
      if (!ctx) return;
      [0, 0.2].forEach((offset, step) => {
        const now = ctx.currentTime + offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(step === 0 ? 185 : 152, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.11, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.17);
      });
    });
  }

  // Fast Money studio countdown clock tick
  playFeudTick(urgent = false) {
    this.playSfx('feudTick', urgent ? 0.65 : 0.42, () => {
      this.playTone(urgent ? 1046.5 : 740, 0.06, 0, urgent ? 0.1 : 0.06, 'sine');
    });
  }

  // Warm 1960s studio audience applause & cheer burst!
  playFeudApplause() {
    this.playSfx('feudApplause', 0.66, () => {
      this.playGiggleChime();
    });
  }

  // Steal / Board Cleared / Round Win brass fanfare + crowd applause!
  playFeudRoundWin() {
    this.playSfx('feudRoundWin', 0.84, () => {
      const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
      chord.forEach((n, i) => this.playTone(n, 0.52, i * 0.075, 0.13, 'triangle'));
      this.playSleighBells(0.25);
    });
  }

  // Grand Championship Trophy Fanfare!
  playFeudVictory() {
    this.playSfx('feudVictory', 0.88, () => {
      const fanfare = [
        [523.25, 0], [659.25, 0.1], [783.99, 0.2], [1046.5, 0.32],
        [783.99, 0.48], [1046.5, 0.6], [1318.51, 0.72], [1567.98, 0.86],
      ];
      fanfare.forEach(([f, off]) => this.playTone(f, 0.65, off, 0.14, 'triangle'));
      this.playSleighBells(0.35);
    });
  }
}

window.HolidayAudio = new HolidayAudio();
