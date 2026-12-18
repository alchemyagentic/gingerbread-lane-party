// Pure Web Audio API Holiday Celesta & Sleigh-Bells Soundboard
// Zero external audio dependencies — works reliably offline & online.

class HolidayAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicPlaying = false;
    this.musicTimer = null;
    this.noteIdx = 0;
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

  playTone(freq, duration = 0.35, startOffset = 0, gainPeak = 0.12, type = 'triangle') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    // Subtle music-box bell shimmer one octave up
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, now);

    const overtoneGain = ctx.createGain();
    overtoneGain.gain.setValueAtTime(gainPeak * 0.25, now);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.7);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + duration + 0.02);
    overtone.stop(now + duration + 0.02);
  }

  // Magical arrival celesta fanfare when a kid joins Gingerbread Lane!
  playArrival() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => this.playTone(n, 0.55, i * 0.085, 0.13));
    this.playSleighBells(0.2, 0.5);
  }

  // Shimmering sleigh bells (bright filtered noise bursts + high metallic bells)
  playSleighBells(startOffset = 0, duration = 0.9) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + startOffset;

    const bellFreqs = [2637, 3136, 3520, 4186, 4698];
    const hits = Math.max(3, Math.floor(duration * 7));
    for (let i = 0; i < hits; i++) {
      const t = now + i * 0.12 + (Math.random() * 0.03);
      const f = bellFreqs[i % bellFreqs.length] * (0.98 + Math.random() * 0.04);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.045, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    }
  }

  playTreeSparkle() {
    const notes = [659.25, 783.99, 987.77, 1174.66, 1318.51, 1567.98];
    notes.forEach((n, i) => this.playTone(n, 0.45, i * 0.06, 0.1));
  }

  playDoorKnock() {
    this.playTone(170, 0.09, 0, 0.16, 'sine');
    this.playTone(155, 0.09, 0.13, 0.16, 'sine');
    this.playTone(587.33, 0.4, 0.28, 0.11);
    this.playTone(880, 0.5, 0.4, 0.11);
  }

  playSnowballPop() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(380, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.12);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playGiggleChime() {
    [783.99, 880, 1046.5, 987.77, 1174.66].forEach((n, i) =>
      this.playTone(n, 0.25, i * 0.065, 0.09)
    );
  }

  // Gentle vintage music-box Jingle Bells + We Wish You a Merry Christmas loop
  toggleMusic() {
    if (this.musicPlaying) {
      this.stopMusic();
      return false;
    }
    this.muted = false;
    this.ensureContext();
    this.musicPlaying = true;
    this.noteIdx = 0;

    // [freq, beats] — warm classic holiday music-box melody
    const melody = [
      // Jingle Bells chorus
      [659.25, 1], [659.25, 1], [659.25, 2],
      [659.25, 1], [659.25, 1], [659.25, 2],
      [659.25, 1], [783.99, 1], [523.25, 1.5], [587.33, 0.5], [659.25, 4],
      [698.46, 1], [698.46, 1], [698.46, 1.5], [698.46, 0.5],
      [698.46, 1], [659.25, 1], [659.25, 1], [659.25, 1],
      [659.25, 1], [587.33, 1], [587.33, 1], [659.25, 1], [587.33, 2], [783.99, 2],
      // Pause
      [0, 2],
      // We Wish You a Merry Christmas
      [392.0, 1], [523.25, 1], [523.25, 0.5], [587.33, 0.5], [523.25, 0.5], [493.88, 0.5],
      [440.0, 1], [440.0, 1], [440.0, 1],
      [587.33, 1], [587.33, 0.5], [659.25, 0.5], [587.33, 0.5], [523.25, 0.5],
      [493.88, 1], [392.0, 1], [392.0, 1],
      [659.25, 1], [659.25, 0.5], [698.46, 0.5], [659.25, 0.5], [587.33, 0.5],
      [523.25, 1], [440.0, 1], [392.0, 0.5], [392.0, 0.5],
      [440.0, 1], [587.33, 1], [493.88, 1], [523.25, 3],
      [0, 3],
    ];

    const step = () => {
      if (!this.musicPlaying || this.muted) return;
      const [freq, beats] = melody[this.noteIdx % melody.length];
      this.noteIdx++;
      if (freq > 0) {
        this.playTone(freq, Math.min(0.9, beats * 0.34), 0, 0.065, 'triangle');
      }
      this.musicTimer = setTimeout(step, beats * 290);
    };
    step();
    return true;
  }

  stopMusic() {
    this.musicPlaying = false;
    if (this.musicTimer) {
      clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

window.HolidayAudio = new HolidayAudio();
