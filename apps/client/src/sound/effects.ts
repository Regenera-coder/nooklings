/**
 * Sound effects and friends' voices, made with Web Audio (nothing to download). They are soft and short, and tuned to
 * the same scale as the music so they never clash with it.
 */

export type Effect =
  | 'tap' | 'tab' | 'open' | 'pick' | 'place' | 'store' | 'flip' | 'no' | 'coin' | 'ribbon' | 'gift' | 'heart' | 'bond' | 'level'
  | 'plant' | 'harvest' | 'oven' | 'study' | 'travel' | 'sparkle' | 'rustle' | 'reveal' | 'reveal_rare' | 'door'
  | 'good' | 'tick' | 'start' | 'finish' | 'best';

/** Notes used by the effects: C major pentatonic from C5. */
const N = { c5: 523.25, d5: 587.33, e5: 659.25, g5: 783.99, a5: 880, c6: 1046.5, d6: 1174.66, e6: 1318.51, g6: 1567.98, c7: 2093 };
const LADDER = [N.c5, N.d5, N.e5, N.g5, N.a5, N.c6, N.d6, N.e6, N.g6];

export class Effects {
  private noise: AudioBuffer | null = null;

  constructor(private readonly ctx: BaseAudioContext, private readonly out: AudioNode) {}

  /** `step` raises the note for a run of good moves (Arcade). */
  play(name: Effect, at = this.ctx.currentTime, step = 0): void {
    switch (name) {
      case 'tap': this.knock(at, 620, 0.1); break;
      case 'tab': this.knock(at, 760, 0.1); this.bell(N.g5, at + 0.02, 0.18, 0.035); break;
      case 'open': this.puff(at, 0.12, 1400, 0.05); this.bell(N.e5, at + 0.02, 0.25, 0.05); break;
      case 'pick': this.slide(at, 320, 520, 0.11, 0.1); break;
      case 'place': this.thud(at); this.bell(N.c5, at + 0.05, 0.4, 0.08); this.bell(N.g5, at + 0.12, 0.5, 0.06); break;
      case 'store': this.slide(at, 520, 300, 0.13, 0.1); this.puff(at, 0.12, 900, 0.05); break;
      case 'flip': this.puff(at, 0.08, 1800, 0.06); this.knock(at + 0.07, 540, 0.08); break;
      case 'no': this.slide(at, 260, 210, 0.16, 0.09); break;
      case 'coin': [N.e6, N.g6, N.c7].forEach((f, i) => this.bell(f, at + i * 0.055, 0.28, 0.055)); break;
      case 'ribbon': [N.g5, N.d6, N.g6].forEach((f, i) => this.bell(f, at + i * 0.07, 0.4, 0.06)); break;
      case 'gift': [N.c5, N.e5, N.g5, N.c6].forEach((f, i) => this.bell(f, at + i * 0.08, 0.6, 0.08)); this.shimmer(at + 0.3, 0.02); break;
      case 'heart': [N.g5, N.c6].forEach((f, i) => this.bell(f, at + i * 0.09, 0.45, 0.075)); break;
      case 'bond': [N.c5, N.g5, N.c6, N.e6].forEach((f, i) => this.bell(f, at + i * 0.1, 0.8, 0.09)); this.shimmer(at + 0.35, 0.025); break;
      case 'level':
        [N.c5, N.e5, N.g5, N.c6, N.e6].forEach((f, i) => this.bell(f, at + i * 0.11, 1.1, 0.1));
        [N.c5, N.e5, N.g5, N.c6].forEach((f) => this.bell(f, at + 0.66, 1.8, 0.07));
        this.shimmer(at + 0.6, 0.035);
        break;
      case 'plant': this.puff(at, 0.14, 500, 0.12); this.slide(at + 0.09, 300, 620, 0.16, 0.07); break;
      case 'harvest': this.puff(at, 0.1, 2400, 0.05); [N.d5, N.g5, N.a5].forEach((f, i) => this.bell(f, at + 0.03 + i * 0.06, 0.4, 0.07)); break;
      case 'oven': this.thud(at); this.puff(at + 0.08, 0.5, 700, 0.035); break;
      case 'study': this.puff(at, 0.12, 3000, 0.04); [N.a5, N.e5, N.a5].forEach((f, i) => this.bell(f, at + 0.05 + i * 0.09, 0.4, 0.05)); break;
      case 'travel': [N.g5, N.a5, N.d6].forEach((f, i) => this.slide(at + i * 0.12, f * 0.5, f * 0.55, 0.12, 0.06)); break;
      case 'sparkle': this.shimmer(at, 0.03); break;
      case 'rustle': for (let i = 0; i < 6; i++) this.puff(at + i * 0.13, 0.1, 1100 + (i % 2) * 900, 0.055 + i * 0.008); break;
      case 'reveal': this.shimmer(at, 0.03); [N.c5, N.g5, N.e6].forEach((f, i) => this.bell(f, at + i * 0.1, 1, 0.09)); break;
      case 'reveal_rare':
        this.shimmer(at, 0.05);
        [N.c5, N.e5, N.g5, N.a5, N.c6, N.e6, N.g6].forEach((f, i) => this.bell(f, at + i * 0.085, 1.4, 0.085));
        this.shimmer(at + 0.6, 0.04);
        break;
      case 'door': this.knock(at, 420, 0.1); this.knock(at + 0.13, 420, 0.1); this.bell(N.g5, at + 0.3, 0.6, 0.06); this.bell(N.c6, at + 0.42, 0.8, 0.06); break;
      case 'good': this.bell(LADDER[Math.min(LADDER.length - 1, Math.max(0, step))]!, at, 0.32, 0.09); this.knock(at, 700, 0.05); break;
      case 'tick': this.knock(at, 980, 0.09); break;
      case 'start': [N.g5, N.g5, N.c6].forEach((f, i) => this.bell(f, at + i * 0.13, 0.4, 0.075)); break;
      case 'finish': [N.c6, N.g5, N.a5, N.c6].forEach((f, i) => this.bell(f, at + i * 0.13, 0.7, 0.085)); break;
      case 'best': [N.c5, N.e5, N.g5, N.c6, N.g5, N.c6, N.e6].forEach((f, i) => this.bell(f, at + i * 0.1, 0.9, 0.085)); this.shimmer(at + 0.6, 0.04); break;
    }
  }

  /** A few soft syllables in this friend's own voice. */
  voice(id: string, feeling: 'happy' | 'chat' | 'sleepy' = 'happy', at = this.ctx.currentTime, level = 1): void {
    const v = VOICES[id] ?? { pitch: 420 + (hash(id) % 260), pace: 0.1, wave: 'triangle' as OscillatorType };
    const count = feeling === 'sleepy' ? 1 : feeling === 'chat' ? 2 + (Math.random() < 0.5 ? 1 : 0) : 2;
    let t = at;
    for (let i = 0; i < count; i++) {
      const len = v.pace * (feeling === 'sleepy' ? 2.2 : 0.9 + Math.random() * 0.4);
      const lift = feeling === 'happy' ? 1 + i * 0.22 : feeling === 'sleepy' ? 0.8 : 0.92 + Math.random() * 0.22;
      this.syllable(t, v.pitch * lift, len, v.wave, 0.18 * level, !!v.airy, feeling === 'sleepy' ? 0.86 : feeling === 'happy' ? 1.18 : 1.05);
      t += len * 1.12;
    }
  }

  private syllable(at: number, pitch: number, len: number, wave: OscillatorType, peak: number, airy: boolean, bend: number): void {
    const osc = this.ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(pitch * 0.92, at);
    osc.frequency.linearRampToValueAtTime(pitch * bend, at + len * 0.7);
    // Two gentle resonances make it sound like a tiny mouth rather than a beep.
    const mouth = this.ctx.createBiquadFilter();
    mouth.type = 'bandpass';
    mouth.Q.value = 1.1;
    mouth.frequency.setValueAtTime(700, at);
    mouth.frequency.linearRampToValueAtTime(1250, at + len * 0.5);
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(airy ? peak * 0.55 : peak, at + len * 0.22);
    amp.gain.linearRampToValueAtTime(0, at + len);
    osc.connect(mouth).connect(amp).connect(this.out);
    osc.start(at);
    osc.stop(at + len + 0.02);
    if (airy) this.puff(at, len, 1500, peak * 0.5);
  }

  private bell(freq: number, at: number, ring: number, peak: number): void {
    this.tone('sine', freq, at, peak, 0.004, ring);
    this.tone('sine', freq * 2, at, peak * 0.25, 0.003, ring * 0.4);
  }

  private tone(type: OscillatorType, freq: number, at: number, peak: number, attack: number, decay: number): void {
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(peak, at + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    osc.connect(amp).connect(this.out);
    osc.start(at);
    osc.stop(at + attack + decay + 0.02);
  }

  private slide(at: number, from: number, to: number, len: number, peak: number): void {
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + len);
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(peak, at + len * 0.15);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + len * 1.4);
    osc.connect(amp).connect(this.out);
    osc.start(at);
    osc.stop(at + len * 1.4 + 0.02);
  }

  /** A small wooden knock. */
  private knock(at: number, freq: number, peak: number): void {
    this.slide(at, freq, freq * 0.6, 0.045, peak);
  }

  /** Something soft set down. */
  private thud(at: number): void {
    this.slide(at, 170, 75, 0.12, 0.22);
    this.puff(at, 0.07, 420, 0.08);
  }

  /** A breath of filtered noise: felt, paper, leaves. */
  private puff(at: number, len: number, freq: number, peak: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer();
    const band = this.ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = freq;
    band.Q.value = 0.8;
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(peak, at + len * 0.2);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + len);
    src.connect(band).connect(amp).connect(this.out);
    src.start(at, Math.random() * 0.5, len + 0.02);
  }

  /** A quick handful of high, quiet notes. */
  private shimmer(at: number, peak: number): void {
    for (let i = 0; i < 7; i++) this.bell(LADDER[(i * 4 + 2) % LADDER.length]! * 2, at + i * 0.045, 0.35, peak * (0.6 + ((i * 7) % 5) / 10));
  }

  private noiseBuffer(): AudioBuffer {
    if (this.noise) return this.noise;
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buffer;
    return buffer;
  }
}

function hash(text: string): number {
  let h = 0;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

/** How each friend sounds, from who they are: pitch, seconds per syllable, and a breathy whisper for the shy ones. */
const VOICES: Record<string, { pitch: number; pace: number; wave: OscillatorType; airy?: boolean }> = {
  snug: { pitch: 370, pace: 0.16, wave: 'sine' },
  tinker: { pitch: 440, pace: 0.085, wave: 'square' },
  mischi: { pitch: 640, pace: 0.075, wave: 'triangle' },
  glim: { pitch: 720, pace: 0.13, wave: 'sine' },
  bloomi: { pitch: 560, pace: 0.11, wave: 'triangle' },
  mopey: { pitch: 300, pace: 0.17, wave: 'triangle' },
  pippo: { pitch: 600, pace: 0.07, wave: 'triangle' },
  hush: { pitch: 480, pace: 0.13, wave: 'sine', airy: true },
  patcha: { pitch: 340, pace: 0.14, wave: 'triangle' },
  luma: { pitch: 800, pace: 0.14, wave: 'sine' },
  crumb: { pitch: 400, pace: 0.11, wave: 'triangle' },
  whisk: { pitch: 680, pace: 0.075, wave: 'triangle' },
  mallow: { pitch: 460, pace: 0.15, wave: 'sine' },
  pekoe: { pitch: 350, pace: 0.13, wave: 'triangle' },
  jammy: { pitch: 580, pace: 0.09, wave: 'triangle' },
  dumple: { pitch: 420, pace: 0.12, wave: 'sine' },
  sprinkle: { pitch: 740, pace: 0.08, wave: 'triangle' },
  toffee: { pitch: 380, pace: 0.1, wave: 'square' },
  souffle: { pitch: 520, pace: 0.15, wave: 'sine', airy: true },
  cherri: { pitch: 700, pace: 0.1, wave: 'triangle' },
};
