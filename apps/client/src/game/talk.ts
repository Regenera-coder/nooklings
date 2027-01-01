import * as Phaser from 'phaser';
import { gentleMotion } from '../ui/prefs';
import type { Resident } from './resident';

/** Letters for bubbles, letters and stories. Loaded in main.ts before the room opens. */
export const HAND_FONT = '"Patrick Hand", ui-rounded, system-ui, sans-serif';

/** Long enough to read twice over, slowly. */
export const readingMs = (text: string) => 1500 + text.length * 62;

const PAPER = 0xfff8ec;
const EDGE = 0xd9b98a;
const INK = '#4a3040';

/** One speech bubble that follows whoever is talking and stays inside the picture. */
export class Bubble {
  private readonly box: Phaser.GameObjects.Container;
  private readonly paper: Phaser.GameObjects.Graphics;
  private readonly text: Phaser.GameObjects.Text;
  private who: Resident | null = null;
  private bornAt = 0;
  private until = 0;
  private w = 0;
  private h = 0;
  private tailX = Number.NaN;

  constructor(private readonly scene: Phaser.Scene, private readonly px: () => number) {
    this.paper = scene.add.graphics();
    this.text = scene.add.text(0, 0, '', { fontFamily: HAND_FONT, color: INK, align: 'center' }).setOrigin(0.5, 0.5);
    this.box = scene.add.container(0, 0, [this.paper, this.text]).setDepth(9500).setVisible(false);
  }

  get speaker(): string | null {
    return this.who?.def.id ?? null;
  }

  /** Put these words over this friend. Returns how long they stay. */
  say(who: Resident, words: string, now: number): number {
    const px = this.px();
    const ms = readingMs(words);
    this.text.setFontSize(Math.round(16 * px)).setWordWrapWidth(Math.round(176 * px), true).setLineSpacing(-1 * px).setText(words);
    this.w = Math.ceil(this.text.width + 22 * px);
    this.h = Math.ceil(this.text.height + 13 * px);
    this.who = who;
    this.bornAt = now;
    this.until = now + ms;
    this.tailX = Number.NaN;
    this.box.setVisible(true);
    this.follow(now);
    return ms;
  }

  hush(): void {
    this.who = null;
    this.box.setVisible(false);
  }

  update(now: number): void {
    if (!this.who) return;
    if (now >= this.until || !this.who.container.active) return this.hush();
    this.follow(now);
  }

  private follow(now: number): void {
    if (!this.who) return;
    const px = this.px();
    const head = this.who.followPoint();
    const edge = 4 * px;
    const tail = 9 * px;
    const x = Phaser.Math.Clamp(head.x, this.w / 2 + edge, this.scene.scale.width - this.w / 2 - edge);
    const top = head.y - head.size * 1.16 - tail - this.h;
    const y = Math.max(edge, top);
    // Redraw only when the tail has to point somewhere else.
    const tailX = Phaser.Math.Clamp(head.x - x, -this.w / 2 + 16 * px, this.w / 2 - 16 * px);
    if (Number.isNaN(this.tailX) || Math.abs(tailX - this.tailX) > 1) {
      this.tailX = tailX;
      this.draw(px, tail);
    }
    const inT = Math.min(1, (now - this.bornAt) / 170);
    const outT = Math.min(1, (this.until - now) / 220);
    const pop = gentleMotion() ? 1 : 0.82 + 0.18 * (1 - (1 - inT) ** 3);
    this.box.setPosition(Math.round(x), Math.round(y + this.h / 2)).setScale(pop).setAlpha(Math.min(inT, outT));
  }

  private draw(px: number, tail: number): void {
    const { w, h, paper: g } = this;
    const r = 13 * px;
    g.clear();
    const shape = (dy: number, grow: number) => {
      g.fillRoundedRect(-w / 2 - grow, -h / 2 + dy - grow, w + grow * 2, h + grow * 2, r + grow);
      g.fillTriangle(this.tailX - 7 * px - grow, h / 2 + dy - 1, this.tailX + 7 * px + grow, h / 2 + dy - 1, this.tailX, h / 2 + tail + dy + grow * 1.4);
    };
    g.fillStyle(0x2b1a28, 0.22);
    shape(3 * px, 1.5 * px);
    g.fillStyle(EDGE, 1);
    shape(0, 1.5 * px);
    g.fillStyle(PAPER, 1);
    shape(0, 0);
  }
}

/** Three little dots in a bubble: this friend has a story to tell. */
export class StoryMark {
  private readonly g: Phaser.GameObjects.Graphics;
  private size = 0;

  constructor(scene: Phaser.Scene, readonly id: string) {
    this.g = scene.add.graphics().setDepth(4500);
  }

  follow(r: Resident, now: number, px: number): void {
    const at = r.followPoint();
    if (this.size !== px) {
      this.size = px;
      const g = this.g;
      const w = 30 * px;
      const h = 20 * px;
      g.clear();
      for (const [colour, grow] of [[0xc98fa6, 1.5 * px], [PAPER, 0]] as Array<[number, number]>) {
        g.fillStyle(colour, 1);
        g.fillRoundedRect(-w / 2 - grow, -h - grow, w + grow * 2, h + grow * 2, h / 2 + grow);
        g.fillTriangle(-5 * px - grow, -1, 5 * px + grow, -1, 0, 7 * px + grow * 1.4);
      }
      g.fillStyle(0xb5577c, 1);
      for (const d of [-1, 0, 1]) g.fillCircle(d * 7.5 * px, -h / 2, 2.5 * px);
    }
    const bob = gentleMotion() ? 0 : Math.sin(now / 420) * 2.4 * px;
    this.g.setPosition(at.x, at.y - at.size * 1.18 - 7 * px + bob);
  }

  hit(x: number, y: number, px: number): boolean {
    return this.g.visible && Math.abs(x - this.g.x) < 24 * px && y < this.g.y + 12 * px && y > this.g.y - 32 * px;
  }

  setVisible(on: boolean): void {
    this.g.setVisible(on);
  }

  destroy(): void {
    this.g.destroy();
  }
}
