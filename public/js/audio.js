// ElevenLabs Music v2.5 + SFX v3 + Live Santa Announcer Holiday Sound Engine
// Plays real studio MP3 soundtracks (auto-crossfading by district!) and crisp ElevenLabs SFX,
// with graceful WebAudio fallback if files are loading or offline.

class HolidayAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicPlaying = false;
    this.ducked = false;
    this.baseMusicVolume = 0.34;
    this.currentTrackKey = 'vintage-1964';
    this.musicEl = null;
    this.fadeInterval = null;
    this.announcerEl = null;

    this.tracks = {
      'vintage-1964': {
        url: '/assets/audio/music/vintage-1964.mp3',
        label: '1964 Vintage Holiday',
      },
      'nashville-christmas': {
        url: '/assets/audio/music/nashville-christmas.mp3',
        label: 'North Pole Nashville',
      },
      'hoboken-cozy': {
        url: '/assets/audio/music/hoboken-cozy.mp3',
        label: 'Hoboken Cozy Jazz',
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

  // Live ElevenLabs Santa Welcome Announcement on Big TV (when music/sound is active!)
  async playAnnouncement(text) {
    if (this.muted || !this.musicPlaying || !text) return;
    try {
      const res = await fetch('/api/tts/announce', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) return;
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
      a.onerror = cleanup;
      a.play().catch(cleanup);
    } catch (_) {}
  }

  trackKeyForDistrict(districtId) {
    if (districtId === 'nashville') return 'nashville-christmas';
    if (districtId === 'hoboken') return 'hoboken-cozy';
    return 'vintage-1964';
  }

  targetMusicVolume() {
    return this.ducked ? 0.06 : this.baseMusicVolume;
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
      this.fadeToVolume(this.musicEl, this.targetMusicVolume(), 380);
    }
  }

  setDistrictTrack(districtId) {
    const nextKey = this.trackKeyForDistrict(districtId);
    if (nextKey === this.currentTrackKey) return;
    this.currentTrackKey = nextKey;
    if (!this.musicPlaying || this.muted) return;

    const oldEl = this.musicEl;
    const nextTrack = this.tracks[nextKey] || this.tracks['vintage-1964'];
    const nextEl = new Audio(nextTrack.url);
    nextEl.loop = true;
    nextEl.volume = 0.01;
    this.musicEl = nextEl;

    nextEl
      .play()
      .then(() => {
        this.fadeToVolume(nextEl, this.targetMusicVolume(), 900);
        if (oldEl) {
          this.fadeToVolume(oldEl, 0, 800);
          setTimeout(() => {
            try { oldEl.pause(); } catch (_) {}
          }, 850);
        }
      })
      .catch(() => {});
  }

  toggleMusic(districtId = null) {
    if (this.musicPlaying) {
      this.stopMusic();
      return false;
    }
    this.muted = false;
    if (districtId) this.currentTrackKey = this.trackKeyForDistrict(districtId);
    const track = this.tracks[this.currentTrackKey] || this.tracks['vintage-1964'];
    this.musicPlaying = true;

    const el = new Audio(track.url);
    el.loop = true;
    el.volume = 0.02;
    this.musicEl = el;
    el.play()
      .then(() => this.fadeToVolume(el, this.targetMusicVolume(), 700))
      .catch(() => {
        this.musicPlaying = false;
      });
    return true;
  }

  stopMusic() {
    this.musicPlaying = false;
    if (this.musicEl) {
      try {
        this.musicEl.pause();
        this.musicEl.currentTime = 0;
      } catch (_) {}
      this.musicEl = null;
    }
  }

  // =========================================================================
  // North Pole Holiday Feud Game Show Soundboard
  // =========================================================================

  // Iconic bright "DING!" survey board flip chime
  playFeudDing(isTopAnswer = false) {
    this.playTone(987.77, 0.42, 0, 0.16, 'triangle');
    this.playTone(1318.51, 0.55, 0.055, 0.18, 'triangle');
    if (isTopAnswer) {
      this.playTone(1567.98, 0.65, 0.11, 0.16, 'triangle');
      this.playTone(1975.53, 0.75, 0.165, 0.14, 'sine');
      this.playSleighBells(0.18, 0.45);
    }
  }

  // Classic harsh game-show "BZZZT!" red-X strike horn
  playFeudStrike() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [116, 123, 174];
    freqs.forEach((f) => {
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
  }

  // Dramatic Face-Off buzzer slam!
  playFeudBuzz() {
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
  }

  // Fast Money duplicate answer "UH-UH!" double-honk
  playFeudDuplicate() {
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
  }

  // Fast Money countdown clock tick
  playFeudTick(urgent = false) {
    this.playTone(urgent ? 1046.5 : 740, 0.06, 0, urgent ? 0.1 : 0.06, 'sine');
  }

  // Steal / Board Cleared / Round Win brass fanfare!
  playFeudRoundWin() {
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    chord.forEach((n, i) => this.playTone(n, 0.52, i * 0.075, 0.13, 'triangle'));
    this.playSleighBells(0.25, 0.85);
  }

  // Grand Championship Trophy Fanfare!
  playFeudVictory() {
    const fanfare = [
      [523.25, 0], [659.25, 0.1], [783.99, 0.2], [1046.5, 0.32],
      [783.99, 0.48], [1046.5, 0.6], [1318.51, 0.72], [1567.98, 0.86],
    ];
    fanfare.forEach(([f, off]) => this.playTone(f, 0.65, off, 0.14, 'triangle'));
    this.playSleighBells(0.35, 1.4);
  }
}

window.HolidayAudio = new HolidayAudio();
