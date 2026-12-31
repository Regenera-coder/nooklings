/**
 * The game's music: a small music box that plays original tunes written for Momolumi (below, as scale steps), picks the
 * order as it goes, leaves pauses between them, and changes with where the player is and the time of day.
 * Everything is made with Web Audio, so there is nothing to download.
 */

export type Mood = 'home' | 'outdoors' | 'arcade';

/** One bar: the chord (scale step of its root, 0 = home chord) and the tune as [scale step or null for a rest, beats]. */
type Bar = [chord: number, ...notes: Array<[number | null, number]>];
interface Tune {
  beats: 3 | 4;
  bars: Bar[];
}

/** Scale steps count up from the home note: 0 = do, 1 = re, 2 = mi ... 7 = do an octave higher. */
const WALTZ_A: Tune = { beats: 3, bars: [
  [0, [2, 1], [4, 1], [7, 1]], [5, [5, 2], [4, 1]], [3, [3, 1], [5, 1], [4, 1]], [4, [1, 3]],
  [0, [2, 1], [4, 1], [9, 1]], [5, [7, 2], [5, 1]], [3, [3, 1], [2, 1], [1, 1]], [0, [0, 3]],
] };
const WALTZ_B: Tune = { beats: 3, bars: [
  [3, [5, 1.5], [6, 0.5], [7, 1]], [4, [6, 1], [4, 2]], [2, [4, 1], [2, 1], [6, 1]], [5, [5, 3]],
  [1, [3, 1], [5, 1], [8, 1]], [4, [6, 1], [4, 1], [1, 1]], [0, [2, 2], [1, 1]], [0, [0, 2], [null, 1]],
] };
const WALTZ_C: Tune = { beats: 3, bars: [
  [5, [7, 1], [5, 1], [2, 1]], [3, [3, 2], [5, 1]], [0, [4, 1], [2, 1], [0, 1]], [4, [1, 2], [4, 1]],
  [5, [7, 1], [9, 1], [7, 1]], [3, [5, 2], [3, 1]], [4, [1, 1], [3, 1], [6, 1]], [0, [7, 3]],
] };
const WALK_A: Tune = { beats: 4, bars: [
  [0, [4, 1], [2, 0.5], [4, 0.5], [7, 2]], [4, [6, 1], [4, 1], [1, 2]], [5, [5, 1], [4, 0.5], [2, 0.5], [5, 2]], [3, [3, 1.5], [2, 0.5], [3, 1], [5, 1]],
  [0, [4, 1], [7, 1], [9, 2]], [4, [8, 1], [6, 1], [4, 2]], [3, [5, 1], [3, 1], [2, 1], [1, 1]], [0, [0, 3], [null, 1]],
] };
const WALK_B: Tune = { beats: 4, bars: [
  [3, [5, 0.5], [7, 0.5], [10, 1], [9, 2]], [4, [8, 1], [6, 1], [4, 2]], [2, [6, 1], [4, 1], [2, 2]], [5, [5, 3], [null, 1]],
  [1, [3, 0.5], [5, 0.5], [8, 1], [7, 2]], [4, [6, 1], [4, 1], [3, 1], [1, 1]], [0, [2, 2], [4, 2]], [0, [0, 3], [null, 1]],
] };

interface Style {
  tunes: Tune[];
  /** Frequency of the home note the tune sits on. */
  root: number;
  /** Beats per minute by day and at night. */
  day: number;
  night: number;
  /** Bars of quiet accompaniment between tunes. */
  rest: number;
  /** How long a tune note rings, in seconds. */
  ring: number;
}

const STYLES: Record<Mood, Style> = {
  home: { tunes: [WALTZ_A, WALTZ_B, WALTZ_C], root: 523.25, day: 84, night: 66, rest: 4, ring: 1.9 },
  outdoors: { tunes: [WALK_A, WALK_B], root: 392, day: 88, night: 68, rest: 4, ring: 1.7 },
  arcade: { tunes: [WALK_B, WALK_A], root: 523.25, day: 116, night: 116, rest: 1, ring: 0.9 },
};

const MAJOR = [0, 2, 4, 5, 7, 9, 11];

/** Frequency of a scale step above (or below) a home note. */
function step(root: number, n: number): number {
  const octave = Math.floor(n / 7);
  return root * 2 ** (octave + MAJOR[n - octave * 7]! / 12);
}

/** Small repeatable random numbers, so a tune can be rendered the same way twice when testing. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class MusicBox {
  /** Everything has been scheduled up to this time (audio clock, seconds). */
  private until = 0;
  private queue: Array<{ bar: Bar; beats: number; tune: boolean }> = [];
  private turn = 0;
  mood: Mood = 'home';
  night = false;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly out: AudioNode,
    private readonly random: () => number = Math.random,
  ) {}

  /** Begin (or begin again after a break) from this time. */
  start(at: number): void {
    this.until = at;
    this.queue = [];
    this.turn = 0;
  }

  setMood(mood: Mood): void {
    if (this.mood === mood) return;
    this.mood = mood;
    this.queue = [];
    this.turn = 0;
  }

  /** Schedule whole bars until this time. Call it a little ahead of the clock. */
  fill(to: number): void {
    // After a long pause, carry on from now instead of rushing through what was missed.
    if (this.until < this.ctx.currentTime) this.until = this.ctx.currentTime + 0.05;
    while (this.until < to) this.playBar();
  }

  private next(): { bar: Bar; beats: number; tune: boolean } {
    if (!this.queue.length) {
      const style = STYLES[this.mood];
      const tune = style.tunes[this.turn % style.tunes.length]!;
      // First two bars alone, then the tune, then a rest that keeps the accompaniment turning over.
      if (this.turn === 0) for (const c of [0, 4]) this.queue.push({ bar: [c], beats: tune.beats, tune: false });
      for (const bar of tune.bars) this.queue.push({ bar, beats: tune.beats, tune: true });
      const quiet = [0, 5, 3, 4];
      for (let i = 0; i < style.rest; i++) this.queue.push({ bar: [quiet[i % 4]!], beats: tune.beats, tune: false });
      this.turn++;
    }
    return this.queue.shift()!;
  }

  private playBar(): void {
    const style = STYLES[this.mood];
    const { bar, beats, tune } = this.next();
    const beat = 60 / (this.night ? style.night : style.day);
    const t = this.until;
    const [chord, ...notes] = bar;
    const low = style.root / 2;
    // A soft low note, the chord held behind it, and light plucks on the other beats.
    this.bass(step(low / 2, chord), t, beat * beats * 0.9);
    if (this.mood !== 'arcade') this.pad([chord, chord + 2, chord + 4].map((n) => step(low, n)), t, beat * beats);
    const picks = beats === 3 ? [[1, 2], [2, 4]] : [[1, 2], [1.5, 4], [2, 2], [3, 4]];
    for (const [at, up] of picks) {
      if (this.night && at! % 1 !== 0) continue;
      this.pluck(step(low, chord + up!), t + at! * beat + this.drift(), this.mood === 'arcade' ? 0.055 : 0.042);
    }
    if (tune) {
      let at = 0;
      for (const [n, len] of notes) {
        if (n !== null) {
          const when = t + at * beat + this.drift();
          // Now and then a note is left out, or answered an octave up, so a tune never comes back quite the same.
          const roll = this.random();
          if (roll > 0.07 || at === 0) this.bell(step(style.root, n), when, style.ring, at === 0 ? 0.15 : 0.12);
          if (roll > 0.93 && len >= 1) this.bell(step(style.root, n + 7), when + beat * 0.5, style.ring * 0.7, 0.045);
        }
        at += len;
      }
    }
    this.until = t + beat * beats;
  }

  /** Tiny timing differences, like a real music box. */
  private drift(): number {
    return this.random() * 0.012;
  }

  private tone(type: OscillatorType, freq: number, at: number, peak: number, attack: number, decay: number, to: AudioNode = this.out): void {
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(peak, at + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
    osc.connect(amp).connect(to);
    osc.start(at);
    osc.stop(at + attack + decay + 0.02);
  }

  /** The music-box note: a pure tone with two short, quiet overtones. */
  private bell(freq: number, at: number, ring: number, peak: number): void {
    this.tone('sine', freq, at, peak, 0.004, ring);
    this.tone('sine', freq * 2, at, peak * 0.28, 0.003, ring * 0.45);
    this.tone('sine', freq * 4.07, at, peak * 0.09, 0.002, 0.16);
  }

  private pluck(freq: number, at: number, peak: number): void {
    this.tone('triangle', freq, at, peak, 0.006, 0.55);
  }

  private bass(freq: number, at: number, len: number): void {
    this.tone('sine', freq, at, 0.13, 0.03, Math.max(0.6, len));
    this.tone('triangle', freq * 2, at, 0.022, 0.03, Math.max(0.4, len * 0.6));
  }

  private pad(freqs: number[], at: number, len: number): void {
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = this.night ? 520 : 760;
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(0, at);
    amp.gain.linearRampToValueAtTime(0.022, at + len * 0.4);
    amp.gain.linearRampToValueAtTime(0.018, at + len * 0.9);
    amp.gain.linearRampToValueAtTime(0, at + len * 1.35);
    filter.connect(amp).connect(this.out);
    for (const f of freqs) for (const cents of [-5, 5]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = f;
      osc.detune.value = cents;
      osc.connect(filter);
      osc.start(at);
      osc.stop(at + len * 1.4);
    }
  }
}
