import * as Phaser from 'phaser';
import type { Placement } from '@nooklings/core';
import type { DrawnItem } from './art';
import type { RoomLayout } from './layout';

/**
 * The time of day in the rooms. A soft tint is laid over the picture (morning gold, clear day, amber evening, blue night)
 * and lamps glow once it gets dark. It is only light: no art is changed, and it is off while building.
 */

/** Tint (multiplied over the room) and how strongly lamps shine, by hour of the day. Blended between entries. */
const HOURS: Array<{ h: number; tint: [number, number, number]; lamps: number }> = [
  { h: 0, tint: [150, 152, 214], lamps: 1 },
  { h: 5, tint: [156, 156, 214], lamps: 1 },
  { h: 6.5, tint: [240, 208, 206], lamps: 0.45 },
  { h: 8, tint: [255, 246, 232], lamps: 0 },
  { h: 10, tint: [255, 255, 255], lamps: 0 },
  { h: 16, tint: [255, 255, 255], lamps: 0 },
  { h: 17.5, tint: [255, 232, 204], lamps: 0.15 },
  { h: 19, tint: [232, 190, 204], lamps: 0.6 },
  { h: 20.5, tint: [176, 166, 218], lamps: 1 },
  { h: 24, tint: [150, 152, 214], lamps: 1 },
];

export interface Daylight {
  tint: number;
  lamps: number;
  night: boolean;
}

export function daylightAt(hour: number): Daylight {
  const h = ((hour % 24) + 24) % 24;
  const i = Math.max(0, HOURS.findIndex((x) => x.h > h) - 1);
  const a = HOURS[i]!;
  const b = HOURS[i + 1] ?? a;
  const t = b.h > a.h ? (h - a.h) / (b.h - a.h) : 0;
  const mix = (x: number, y: number) => Math.round(x + (y - x) * t);
  const [r, g, bl] = [0, 1, 2].map((k) => mix(a.tint[k]!, b.tint[k]!)) as [number, number, number];
  return { tint: (r << 16) | (g << 8) | bl, lamps: a.lamps + (b.lamps - a.lamps) * t, night: h >= 20 || h < 6 };
}

/** Furniture that gives light: where the light sits in its picture (from the top, 0..1), how wide it reaches in cells, and its colour. */
const LAMPS: Record<string, { y: number; reach: number; colour?: number }> = {
  floor_lamp: { y: 0.22, reach: 3.4 },
  moon_lantern: { y: 0.6, reach: 3 },
  paper_lanterns: { y: 0.6, reach: 3.4 },
  lantern_string: { y: 0.55, reach: 3.2 },
  firefly_jar: { y: 0.55, reach: 2.2, colour: 0xe8f08a },
  wishing_lantern: { y: 0.35, reach: 3.6 },
  magnifier_lamp: { y: 0.25, reach: 2.4 },
  mini_oven: { y: 0.6, reach: 1.6, colour: 0xff9a4a },
  little_oven: { y: 0.6, reach: 1.8, colour: 0xff9a4a },
  old_oven: { y: 0.6, reach: 1.8, colour: 0xff9a4a },
};

const WARM = 0xffc873;
const GLOW_KEY = 'light_glow';
/** Above residents and furniture, below the pieces being placed. */
const TINT_DEPTH = 4000;

function glowTexture(scene: Phaser.Scene): string {
  if (scene.textures.exists(GLOW_KEY)) return GLOW_KEY;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d')!;
  const fade = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  fade.addColorStop(0.6, 'rgba(255,255,255,0.14)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, size, size);
  scene.textures.addCanvas(GLOW_KEY, canvas);
  return GLOW_KEY;
}

/** A friend's light: a bright heart with a soft warm halo. */
function sparkTexture(scene: Phaser.Scene): string {
  const key = 'light_spark';
  if (scene.textures.exists(key)) return key;
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d')!;
  const fade = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  fade.addColorStop(0, 'rgba(255,252,236,1)');
  fade.addColorStop(0.09, 'rgba(255,244,205,1)');
  fade.addColorStop(0.16, 'rgba(255,214,130,0.62)');
  fade.addColorStop(0.42, 'rgba(255,186,92,0.2)');
  fade.addColorStop(1, 'rgba(255,170,80,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, size, size);
  scene.textures.addCanvas(key, canvas);
  return key;
}

interface Lamp {
  image: Phaser.GameObjects.Image;
  strength: number;
  phase: number;
}

interface Firefly {
  image: Phaser.GameObjects.Image;
  x: number;
  y: number;
  phase: number;
}

export class RoomLight {
  private readonly tint: Phaser.GameObjects.Rectangle;
  private lamps: Lamp[] = [];
  private flies: Firefly[] = [];
  /** One small light for every friend whose whole story has been heard, drifting under the ceiling. */
  private lights: Firefly[] = [];
  private lit = 0;
  private place: { l: RoomLayout; outdoors: boolean } | null = null;
  private now: Daylight = daylightAt(12);
  private t = 0;
  private shown = true;

  constructor(private readonly scene: Phaser.Scene, private readonly still: () => boolean) {
    this.tint = scene.add.rectangle(0, 0, 10, 10, 0xffffff).setOrigin(0, 0).setDepth(TINT_DEPTH).setBlendMode(Phaser.BlendModes.MULTIPLY).setVisible(false);
  }

  get night(): boolean {
    return this.now.night;
  }

  /** Rebuild for this room: called when furniture, the room or its size changes. */
  layout(l: RoomLayout, placements: readonly Placement[], drawn: ReadonlyMap<string, DrawnItem>, outdoors: boolean): void {
    this.place = { l, outdoors };
    this.tint.setPosition(l.ox, l.wallTop).setSize(l.width, l.wallH + l.floorH);
    for (const x of this.lamps) x.image.destroy();
    this.lamps = [];
    for (const p of placements) {
      const def = LAMPS[p.defId];
      const d = drawn.get(p.uid);
      if (!def || !d) continue;
      const { x0, x1, y0, y1 } = d.bounds;
      const image = this.scene.add.image((x0 + x1) / 2, y0 + (y1 - y0) * def.y, glowTexture(this.scene));
      image.setDisplaySize(def.reach * l.cw, def.reach * l.cw).setTint(def.colour ?? WARM).setBlendMode(Phaser.BlendModes.ADD).setDepth(TINT_DEPTH + 1);
      this.lamps.push({ image, strength: 0.4, phase: p.col * 1.7 + p.row });
    }
    for (const f of this.flies) f.image.destroy();
    this.flies = [];
    if (outdoors) {
      // A few fireflies over the grass on dark evenings.
      for (let i = 0; i < 7; i++) {
        const image = this.scene.add.image(0, 0, glowTexture(this.scene)).setDisplaySize(l.cw * 0.42, l.cw * 0.42).setTint(0xf3f59a).setBlendMode(Phaser.BlendModes.ADD).setDepth(TINT_DEPTH + 2);
        this.flies.push({ image, x: l.ox + l.width * (0.08 + (0.84 * ((i * 0.37) % 1))), y: l.floorTop + l.floorH * (0.05 + 0.7 * ((i * 0.61) % 1)), phase: i * 1.9 });
      }
    }
    this.hangLights();
    this.apply();
  }

  /** How many friends' lights are on. */
  setLights(count: number): void {
    if (count === this.lit) return;
    this.lit = count;
    this.hangLights();
  }

  private hangLights(): void {
    for (const f of this.lights) f.image.destroy();
    this.lights = [];
    if (!this.place) return;
    const { l, outdoors } = this.place;
    const rows = outdoors ? 0.2 : 0.16;
    for (let i = 0; i < this.lit; i++) {
      // Spread along the whole wall from the first one on, so a few lights never bunch up in a corner.
      const t = (0.5 + i * 0.618034) % 1;
      const image = this.scene.add.image(0, 0, sparkTexture(this.scene)).setDisplaySize(l.cw * 0.62, l.cw * 0.62).setBlendMode(Phaser.BlendModes.ADD).setDepth(TINT_DEPTH + 3);
      this.lights.push({ image, x: l.ox + l.width * (0.04 + 0.92 * t), y: l.wallTop + l.wallH * (rows + 0.13 * Math.sin(i * 2.4)), phase: i * 1.3 });
    }
    this.apply();
  }

  /** Set the hour (0..24), or null to switch the effect off. */
  setHour(hour: number | null): void {
    this.now = hour === null ? { tint: 0xffffff, lamps: 0, night: false } : daylightAt(hour);
    this.apply();
  }

  setVisible(on: boolean): void {
    this.shown = on;
    this.apply();
  }

  private apply(): void {
    this.tint.setFillStyle(this.now.tint, 1).setVisible(this.shown && this.now.tint !== 0xffffff);
    const lit = this.shown && this.now.lamps > 0.01;
    for (const x of this.lamps) x.image.setVisible(lit).setAlpha(x.strength * this.now.lamps);
    for (const f of this.flies) {
      f.image.setVisible(this.shown && this.now.night).setPosition(f.x, f.y).setAlpha(0.6);
    }
    for (const f of this.lights) f.image.setVisible(this.shown).setPosition(f.x, f.y).setAlpha(this.now.lamps > 0.3 ? 0.95 : 0.8);
  }

  update(dtMs: number): void {
    if (!this.shown || this.still() || (this.now.lamps <= 0.01 && !this.lights.length)) return;
    this.t += Math.min(dtMs, 100) / 1000;
    for (const f of this.lights) {
      const a = this.t * 0.5 + f.phase;
      const reach = f.image.displayWidth;
      f.image.setPosition(f.x + Math.sin(a * 0.7) * reach * 0.22, f.y + Math.sin(a) * reach * 0.16).setAlpha((this.now.lamps > 0.3 ? 0.9 : 0.75) + 0.1 * Math.sin(this.t * 1.3 + f.phase));
    }
    if (this.now.lamps <= 0.01) return;
    // A slow, small breath rather than a flicker.
    for (const x of this.lamps) x.image.setAlpha(x.strength * this.now.lamps * (0.93 + 0.07 * Math.sin(this.t * 1.6 + x.phase)));
    if (!this.now.night) return;
    for (const f of this.flies) {
      const a = this.t * 0.35 + f.phase;
      const reach = f.image.displayWidth;
      f.image.setPosition(f.x + Math.sin(a) * reach * 2.2, f.y + Math.sin(a * 1.7) * reach * 0.9).setAlpha(0.15 + 0.6 * Math.max(0, Math.sin(this.t * 0.9 + f.phase * 2)));
    }
  }
}
