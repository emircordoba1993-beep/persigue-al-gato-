import type { WorldThemeId } from './types';

const MUTE_KEY = 'guau_bros_muted_v1';

// Major cheerful bouncy melody (MIDI notes, 0 = rest), 32 eighth-note steps
const MELODY_MAIN: number[] = [
  76, 0, 76, 0, 79, 0, 76, 72,
  74, 0, 79, 0, 76, 0, 72, 0,
  77, 0, 81, 0, 79, 0, 76, 74,
  72, 74, 76, 0, 79, 0, 74, 0,
  76, 0, 79, 0, 84, 0, 81, 79,
  77, 0, 76, 74, 72, 0, 74, 76,
  79, 0, 76, 72, 74, 79, 76, 74,
  72, 0, 79, 0, 72, 0, 0, 0,
];

const BASS_MAIN: number[] = [
  48, 0, 55, 0, 48, 0, 55, 0,
  55, 0, 50, 0, 48, 0, 52, 0,
  53, 0, 57, 0, 48, 0, 55, 0,
  50, 0, 55, 0, 55, 0, 47, 0,
  48, 0, 52, 0, 57, 0, 52, 0,
  53, 0, 55, 0, 48, 0, 55, 0,
  53, 0, 52, 0, 50, 0, 55, 0,
  48, 0, 55, 0, 48, 0, 55, 0,
];

// Fast glistening Star Tennis Ball riff
const MELODY_STAR: number[] = [
  72, 76, 79, 84, 79, 76, 72, 79,
  74, 77, 81, 86, 81, 77, 74, 81,
];

function midiToFreq(m: number): number {
  return 440 * Math.pow(2, (m - 69) / 12);
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted: boolean = false;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicActive = false;
  private starMode = false;
  private hurryMode = false;
  private themeId: WorldThemeId = 'park';
  private boneChainCount = 0;
  private lastBoneAt = 0;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.48;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMuted(val: boolean): void {
    this.muted = val;
    try {
      localStorage.setItem(MUTE_KEY, val ? '1' : '0');
    } catch {
      // ignore
    }
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(val ? 0 : 0.48, this.ctx.currentTime, 0.02);
    }
  }

  public toggleMute(): boolean {
    this.unlock();
    this.setMuted(!this.muted);
    return this.muted;
  }

  public startMusic(themeId: WorldThemeId): void {
    this.themeId = themeId;
    this.musicActive = true;
    if (this.musicTimer !== null) return;
    this.scheduleNextBeat();
  }

  public stopMusic(): void {
    this.musicActive = false;
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public setMusicMood(opts: { star: boolean; hurry: boolean; theme?: WorldThemeId }): void {
    this.starMode = opts.star;
    this.hurryMode = opts.hurry;
    if (opts.theme) this.themeId = opts.theme;
  }

  private scheduleNextBeat(): void {
    if (!this.musicActive) {
      this.musicTimer = null;
      return;
    }

    const baseMs = this.starMode ? 112 : this.hurryMode ? 136 : 156;
    if (this.ctx && this.master && !this.muted && this.ctx.state === 'running') {
      const now = this.ctx.currentTime;
      if (this.starMode) {
        const note = MELODY_STAR[this.musicStep % MELODY_STAR.length];
        this.playMusicTone(midiToFreq(note), now, 0.1, 'triangle', 0.16);
        this.playMusicTone(midiToFreq(note - 12), now, 0.08, 'sine', 0.1);
      } else {
        const idx = this.musicStep % MELODY_MAIN.length;
        const shift = this.themeId === 'sunset' ? 2 : this.themeId === 'night' ? -3 : 0;
        const mNote = MELODY_MAIN[idx];
        const bNote = BASS_MAIN[idx];

        if (mNote > 0) {
          const wave: OscillatorType = this.themeId === 'night' ? 'sine' : 'triangle';
          this.playMusicTone(midiToFreq(mNote + shift), now, 0.14, wave, 0.14);
          // Warm sparkling bell overtone
          this.playMusicTone(midiToFreq(mNote + shift + 12), now, 0.06, 'sine', 0.032);
        }
        if (bNote > 0) {
          this.playMusicTone(midiToFreq(bNote + shift), now, 0.13, 'triangle', 0.11);
        }
        // Soft light hi-hat puff on off-beats
        if (idx % 2 === 1) {
          this.playNoiseTick(now, 0.025, 0.018);
        }
      }
      this.musicStep = (this.musicStep + 1) % 64;
    }

    this.musicTimer = window.setTimeout(() => this.scheduleNextBeat(), baseMs);
  }

  private playMusicTone(freq: number, start: number, dur: number, type: OscillatorType, vol: number): void {
    if (!this.ctx || !this.master) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(vol, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(start);
    osc.stop(start + dur + 0.015);
  }

  private playNoiseTick(start: number, dur: number, vol: number): void {
    if (!this.ctx || !this.master) return;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 5000;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(start);
  }

  private ready(): boolean {
    if (this.muted || !this.ctx || !this.master) return false;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx.state === 'running';
  }

  public jump(isSuper = false): void {
    this.unlock();
    if (!this.ready() || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const base = isSuper ? 260 : 320;
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 2.25, t + 0.14);
    g.gain.setValueAtTime(0.26, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  public bounce(): void {
    if (!this.ready() || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(760, t + 0.19);
    osc.frequency.exponentialRampToValueAtTime(590, t + 0.28);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.31);
  }

  public bark(): void {
    this.unlock();
    if (!this.ready() || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    // Playful happy double puppy "guau!" chirp
    const burst = (offset: number, f1: number, f2: number, dur: number) => {
      if (!this.ctx || !this.master) return;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f1, t + offset);
      osc.frequency.exponentialRampToValueAtTime(f2, t + offset + dur * 0.45);
      osc.frequency.exponentialRampToValueAtTime(f1 * 0.72, t + offset + dur);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(920, t + offset);
      filter.Q.value = 1.6;
      g.gain.setValueAtTime(0.001, t + offset);
      g.gain.linearRampToValueAtTime(0.32, t + offset + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + offset + dur);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.master);
      osc.start(t + offset);
      osc.stop(t + offset + dur + 0.01);
    };
    burst(0, 390, 620, 0.095);
    burst(0.085, 440, 690, 0.08);
  }

  public meow(cheeky = true): void {
    if (!this.ready() || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const startF = cheeky ? 640 : 540;
    const peakF = cheeky ? 980 : 780;
    const endF = cheeky ? 560 : 480;
    osc.frequency.setValueAtTime(startF, t);
    osc.frequency.exponentialRampToValueAtTime(peakF, t + 0.09);
    osc.frequency.exponentialRampToValueAtTime(endF, t + 0.28);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1200, t);
    filter.Q.value = 1.2;
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  public bone(isBig = false): void {
    if (!this.ready() || !this.ctx || !this.master) return;
    const now = performance.now();
    if (now - this.lastBoneAt < 550) {
      this.boneChainCount = Math.min(this.boneChainCount + 1, 7);
    } else {
      this.boneChainCount = 0;
    }
    this.lastBoneAt = now;

    const t = this.ctx.currentTime;
    const pitchBoost = Math.pow(1.059463, this.boneChainCount);
    const notes = isBig ? [988, 1319, 1568] : [988 * pitchBoost, 1319 * pitchBoost];
    notes.forEach((f, i) => {
      if (!this.ctx || !this.master) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const st = t + i * 0.055;
      const dur = i === notes.length - 1 ? 0.2 : 0.065;
      osc.frequency.setValueAtTime(Math.min(f, 2600), st);
      g.gain.setValueAtTime(0.22, st);
      g.gain.exponentialRampToValueAtTime(0.001, st + dur);
      osc.connect(g);
      g.connect(this.master);
      osc.start(st);
      osc.stop(st + dur + 0.01);
    });
  }

  public blockHit(): void {
    if (!this.ready() || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(200, t);
    osc.frequency.exponentialRampToValueAtTime(88, t + 0.09);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.11);
  }

  public brickBreak(): void {
    if (!this.ready() || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    // Punch + filtered crunch burst
    const len = Math.floor(this.ctx.sampleRate * 0.14);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.5);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(880, t);
    flt.Q.value = 0.9;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.38, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    src.start(t);

    const thud = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thud.type = 'square';
    thud.frequency.setValueAtTime(165, t);
    thud.frequency.exponentialRampToValueAtTime(62, t + 0.09);
    tg.gain.setValueAtTime(0.18, t);
    tg.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    thud.connect(tg);
    tg.connect(this.master);
    thud.start(t);
    thud.stop(t + 0.11);
  }

  public powerupAppear(): void {
    if (!this.ready() || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const notes = [392, 494, 587, 784];
    notes.forEach((f, i) => {
      this.playMusicTone(f, t + i * 0.055, 0.09, 'triangle', 0.22);
    });
  }

  public powerupGet(): void {
    if (!this.ready() || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const notes = [523, 659, 784, 659, 784, 1047, 1319];
    notes.forEach((f, i) => {
      this.playMusicTone(f, t + i * 0.055, 0.14, 'triangle', 0.26);
    });
  }

  public oneUp(): void {
    if (!this.ready() || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const notes = [659, 784, 1319, 1047, 1175, 1568];
    notes.forEach((f, i) => {
      this.playMusicTone(f, t + i * 0.075, 0.13, 'triangle', 0.25);
    });
  }

  public stomp(combo = 1): void {
    if (!this.ready() || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const scale = [330, 392, 440, 523, 587, 659, 784, 880];
    const f = scale[Math.min(combo - 1, scale.length - 1)];
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f * 0.72, t);
    osc.frequency.exponentialRampToValueAtTime(f * 1.45, t + 0.085);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  public shellKick(): void {
    if (!this.ready() || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480, t);
    osc.frequency.exponentialRampToValueAtTime(160, t + 0.1);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  public hurt(): void {
    if (!this.ready() || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const notes = [440, 349, 277, 220];
    notes.forEach((f, i) => {
      this.playMusicTone(f, t + i * 0.065, 0.11, 'sawtooth', 0.14);
    });
  }

  public loseLife(): void {
    if (!this.ready() || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const notes = [523, 494, 466, 440, 392, 330, 262];
    notes.forEach((f, i) => {
      const dur = i === notes.length - 1 ? 0.34 : 0.1;
      this.playMusicTone(f, t + i * 0.09, dur, 'triangle', 0.24);
    });
  }

  public catchCatFanfare(): void {
    if (!this.ready() || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    // Celebratory cheerful Nintendo victory riff!
    const seq: Array<[number, number, number]> = [
      [523, 0.0, 0.11],
      [659, 0.09, 0.11],
      [784, 0.18, 0.11],
      [1047, 0.27, 0.18],
      [784, 0.45, 0.11],
      [1047, 0.57, 0.42],
    ];
    for (const [f, off, dur] of seq) {
      this.playMusicTone(f, t + off, dur, 'triangle', 0.28);
      this.playMusicTone(f * 1.5, t + off, dur * 0.6, 'sine', 0.07);
    }
    // Cute puppy celebratory bark echo
    window.setTimeout(() => this.bark(), 280);
  }

  public uiClick(): void {
    this.unlock();
    if (!this.ready() || !this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    this.playMusicTone(660, t, 0.055, 'triangle', 0.18);
    this.playMusicTone(880, t + 0.04, 0.07, 'triangle', 0.18);
  }
}
