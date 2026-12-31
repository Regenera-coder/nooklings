import { prefs, setPrefs } from '../ui/prefs';
import { Effects, type Effect } from './effects';
import { MusicBox, type Mood } from './music';

/**
 * One place for everything the player hears. Browsers only allow sound after the first touch, so nothing is created
 * until then. Sound stops while the game is in the background and never runs when both switches are off.
 */
class Sound {
  private ctx: AudioContext | null = null;
  private effects: Effects | null = null;
  private music: MusicBox | null = null;
  private musicGain: GainNode | null = null;
  private timer = 0;
  private mood: Mood = 'home';
  /** A page or game that has its own music while it is open. */
  private over: Mood | null = null;
  private night = false;
  private lastPlayed = new Map<string, number>();

  get soundOn(): boolean {
    return prefs().sound ?? true;
  }

  get musicOn(): boolean {
    return prefs().music ?? true;
  }

  /** Listen for the first touch, and for the game going to the background. */
  install(): void {
    const wake = () => this.wake();
    window.addEventListener('pointerdown', wake, { capture: true, passive: true });
    window.addEventListener('pointerup', wake, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') void this.ctx?.suspend().catch(() => undefined);
      else if (this.ctx) this.wake();
    });
  }

  private wake(): void {
    if (!this.soundOn && !this.musicOn) return;
    try {
      if (!this.ctx) this.build();
      if (this.ctx && this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
    } catch {
      // No sound on this device: the game plays on silently.
      this.ctx = null;
    }
  }

  private build(): void {
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 6;
    limiter.connect(ctx.destination);
    const room = ctx.createConvolver();
    room.buffer = roomEcho(ctx);
    const echo = ctx.createGain();
    echo.gain.value = 0.3;
    room.connect(echo).connect(limiter);
    const effectsGain = ctx.createGain();
    effectsGain.gain.value = 0.85;
    effectsGain.connect(limiter);
    effectsGain.connect(room);
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0;
    this.musicGain.connect(limiter);
    this.musicGain.connect(room);
    this.ctx = ctx;
    this.effects = new Effects(ctx, effectsGain);
    this.music = new MusicBox(ctx, this.musicGain);
    this.music.mood = this.over ?? this.mood;
    this.music.night = this.night;
    if (this.musicOn) this.startMusic();
  }

  private startMusic(): void {
    if (!this.ctx || !this.music || !this.musicGain || this.timer) return;
    this.music.start(this.ctx.currentTime + 0.4);
    this.fade(MUSIC_LEVEL, 2.5);
    const feed = () => {
      if (this.ctx?.state === 'running') this.music?.fill(this.ctx.currentTime + 1.6);
    };
    feed();
    this.timer = window.setInterval(feed, 400);
  }

  private stopMusic(): void {
    window.clearInterval(this.timer);
    this.timer = 0;
    this.fade(0, 0.4);
  }

  private fade(to: number, seconds: number): void {
    const g = this.musicGain?.gain;
    if (!g || !this.ctx) return;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(to, t, seconds / 3);
  }

  setSound(on: boolean): void {
    setPrefs({ sound: on });
    if (on) {
      this.wake();
      this.play('heart');
    }
  }

  setMusic(on: boolean): void {
    setPrefs({ music: on });
    if (on) {
      this.wake();
      this.startMusic();
    } else this.stopMusic();
  }

  /** Where the player is and whether it is night. The tune changes at the next bar. */
  setScene(mood: Mood, night: boolean): void {
    this.mood = mood;
    this.night = night;
    if (!this.music) return;
    this.music.night = night;
    this.music.setMood(this.over ?? mood);
  }

  /** Music for a page or game over the room, or null to go back to the room's own. */
  setOver(mood: Mood | null): void {
    this.over = mood;
    this.music?.setMood(mood ?? this.mood);
  }

  play(name: Effect, step = 0): void {
    if (!this.ready() || this.tooSoon(name, 45)) return;
    this.effects!.play(name, undefined, step);
  }

  voice(id: string, feeling: 'happy' | 'chat' | 'sleepy' = 'happy', level = 1): void {
    if (!this.ready() || this.tooSoon(`voice:${id}`, 250)) return;
    this.effects!.voice(id, feeling, undefined, level);
  }

  /** A short buzz on phones that have it. Follows the sound switch. */
  buzz(ms: number): void {
    // Browsers refuse a buzz before the first touch.
    const touched = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive ?? true;
    if (!this.soundOn || !touched) return;
    try {
      navigator.vibrate?.(ms);
    } catch {
      /* not allowed here */
    }
  }

  private ready(): boolean {
    return this.soundOn && !!this.effects && this.ctx?.state === 'running';
  }

  /** The same sound asked for several times at once (a "Collect all") plays once. */
  private tooSoon(key: string, ms: number): boolean {
    const now = performance.now();
    if (now - (this.lastPlayed.get(key) ?? -1e9) < ms) return true;
    this.lastPlayed.set(key, now);
    return false;
  }
}

const MUSIC_LEVEL = 0.85;

/** The echo of a small, soft room. */
export function roomEcho(ctx: BaseAudioContext): AudioBuffer {
  const seconds = 1.5;
  const n = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let soft = 0;
    for (let i = 0; i < n; i++) {
      soft += ((Math.random() * 2 - 1) - soft) * 0.35;
      data[i] = soft * (1 - i / n) ** 3.2;
    }
  }
  return buffer;
}

export const sound = new Sound();
