import { CREDITS, ENDING, LAST_LETTER, OPENING } from '@nooklings/content';
import { lights, taleStatus, type Content, type GameState } from '@nooklings/core';
import { artUrl, charKey, type Pose } from '../assets';
import type { CommandInput } from '../store';
import { sound } from '../sound/sound';
import { button, el } from './dom';
import { gentleMotion } from './prefs';
import { daylightAt } from '../game/light';

export interface StoryDeps {
  content: Content;
  getState: () => GameState;
  run: (cmd: CommandInput) => void;
  /** A story has just covered the game, or got out of its way. */
  onShown: (on: boolean) => void;
}

/**
 * Everything told full screen: the opening, a friend's story, the ending and Momo's letters.
 * Built from pictures the game already has; nothing here changes the save except `hear_chapter` and the `seen:` flags.
 */
export class StoryView {
  private readonly root: HTMLElement;
  private next: (() => void) | null = null;
  private lastTap = 0;

  constructor(private readonly d: StoryDeps) {
    this.root = el('div');
    this.root.id = 'story';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    document.body.append(this.root);
    this.root.addEventListener('click', (e) => {
      if ((e.target as Element).closest('button')) return;
      this.advance();
    });
    window.addEventListener('keydown', (e) => {
      if (this.root.hidden || (e.target as Element)?.tagName === 'BUTTON') return;
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') this.advance();
    });
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  // ---------- the opening ----------

  /** The premise, once, before the first room. `again` when it is being read again from the Book. */
  opening(done?: () => void, again = false): void {
    const finish = () => {
      if (!again) this.d.run({ type: 'set_flag', flag: 'seen:opening' });
      this.close();
      done?.();
    };
    const step = (i: number) => {
      const page = OPENING[i];
      if (!page) return finish();
      this.stage(`scene-${page.scene}`);
      this.backdrop(page.scene === 'lane' ? 'room_yard_background' : 'room_living_background');
      if (page.scene === 'dark') this.root.append(el('i', 'st-dying'));
      if (page.scene === 'lane') this.root.append(this.pic('furn_mailbox', 'st-post'));
      if (page.scene === 'snug') {
        const bed = el('div', 'st-bed');
        bed.append(this.pic('furn_cloud_bed', 'bed'), this.pic(charKey('snug', 'sleep', false), 'sleeper'));
        this.root.append(bed);
      }
      if (page.scene === 'letter') this.letter(page.text, [button(again ? 'Close' : 'Open the door', 'btn primary big', finish)]);
      else {
        this.caption(page.text, () => step(i + 1));
        this.root.append(button('Skip', 'btn small st-skip', finish));
      }
    };
    step(0);
    this.show();
  }

  // ---------- a friend's story ----------

  /** The next part if it can be told now, otherwise the last one heard. */
  friend(id: string): void {
    const t = taleStatus(this.d.getState(), this.d.content, id, Date.now());
    if (!t) return;
    this.chapter(id, t.ready ? t.heard + 1 : Math.max(1, t.heard));
  }

  chapter(id: string, n: number): void {
    const { content } = this.d;
    const def = content.residents[id];
    const tale = content.tales?.[id];
    const part = tale?.[n - 1];
    if (!def || !tale || !part) return;
    const before = taleStatus(this.d.getState(), content, id, Date.now())!;
    const isNew = before.ready && n === before.heard + 1;
    if (n > before.heard && !isNew) return;
    // Counted as heard as soon as it is opened: closing the phone half way never loses it.
    if (isNew) this.d.run({ type: 'hear_chapter', residentId: id, chapter: n, at: Date.now() });
    const s = this.d.getState();
    const owned = s.residents[id]!;
    const now = taleStatus(s, content, id, Date.now())!;
    const last = n === tale.length;

    this.stage(`scene-tale${last ? ' lit' : ''}`);
    this.backdrop(`room_${content.rooms[owned.room]?.theme ?? 'living'}_background`);
    const who = el('div', 'st-who');
    if (last) who.append(el('i', 'st-halo'));
    const pose: Pose = last ? 'happy' : n === 4 ? 'sit' : 'idle';
    who.append(this.pic(charKey(id, pose, owned.form === 'decorated', owned.costume) ?? charKey(id, 'idle', owned.form === 'decorated', owned.costume), 'teller'));
    const card = el('div', 'st-card');
    const head = el('div', 'st-head');
    head.append(el('span', 'st-name', def.name), this.pips(now.heard, now.total));
    const body = el('p', 'st-text');
    const foot = el('div', 'st-foot');
    card.append(head, el('h2', '', part.title), body, foot);
    this.root.append(who, card);
    const nav = el('div', 'st-nav');
    for (const [dir, label, to] of [['back', 'Earlier part', n - 1], ['on', 'Later part', n + 1]] as Array<[string, string, number]>) {
      const b = button('', `st-arrow ${dir}`, () => this.chapter(id, to), to < 1 || to > now.heard);
      b.setAttribute('aria-label', label);
      nav.append(b);
    }
    const arrows = now.heard > 1;
    const ending = () => {
      const all = lights(this.d.getState(), content);
      foot.replaceChildren();
      if (arrows) foot.append(nav);
      const note = el('span', 'st-note');
      if (last) note.textContent = all.all ? 'Every light is on.' : `${def.name}’s light is on. ${all.on} of ${all.total}.`;
      else if (n === now.heard && now.needsBond) note.textContent = now.tomorrow ? `${def.name} will tell you more tomorrow.` : now.ready ? '' : `Bond ${now.needsBond} for the next part.`;
      foot.append(note);
      if (!last && now.ready && n === now.heard) foot.append(button('Next part', 'btn primary', () => this.chapter(id, n + 1)));
      const shut = button(last && isNew && all.all ? 'Look up' : 'Close', `btn${!last && now.ready && n === now.heard ? '' : ' primary'}`, () => {
        if (last && isNew && all.all) return this.ending();
        this.close();
      });
      foot.append(shut);
    };
    if (isNew) {
      sound.voice(id, 'chat', 0.6);
      this.tell(body, part.text, () => {
        ending();
        if (last) {
          this.root.classList.add('glowing');
          sound.play('level');
          sound.buzz(30);
        }
      });
    } else {
      body.textContent = part.text;
      this.next = null;
      if (last) this.root.classList.add('glowing');
      ending();
    }
    this.show();
  }

  // ---------- the ending ----------

  ending(again = false): void {
    const { content } = this.d;
    if (!again) this.d.run({ type: 'set_flag', flag: 'seen:ending' });
    const gather = (glowing: boolean, shape: 'string' | 'sides' = 'string') => {
      this.stage(`scene-end${glowing ? ' glowing' : ''}`);
      this.backdrop('game_lantern_backdrop');
      this.sky(glowing ? 20 : 0, shape);
      this.crowd();
    };
    const step = (i: number) => {
      const text = ENDING[i];
      if (text === undefined) {
        this.stage('scene-letter');
        this.backdrop('room_living_background');
        this.sky(20, 'sides');
        this.letter(LAST_LETTER, [button('Fold it up', 'btn primary big', () => credits())]);
        sound.play('open');
        return;
      }
      gather(i === ENDING.length - 1);
      if (i === ENDING.length - 1) { sound.play('best'); sound.buzz(40); }
      this.caption(text, () => step(i + 1));
    };
    const credits = () => {
      gather(true, 'sides');
      this.root.classList.add('credits');
      const card = el('div', 'st-credits');
      card.append(el('h1', 'logo', 'Momolumi'), el('p', 'st-def', 'The small light a home makes when everyone in it is loved.'));
      const s = this.d.getState();
      const home = el('p', 'st-home', `${s.homeName} · Home Level ${content.levels[content.levels.length - 1]!.level} · ${s.residentOrder.length} friends`);
      card.append(home);
      for (const c of CREDITS) card.append(el('p', 'st-credit', c));
      card.append(button('Back to the cottage', 'btn primary big', () => this.close()));
      this.root.append(card);
      this.next = null;
    };
    step(0);
    this.show();
  }

  /** A short letter on its own, such as Momo's on a Sunday. */
  note(text: string, done?: () => void): void {
    this.stage('scene-letter');
    this.backdrop('room_living_background');
    this.letter(text, [button('Fold it up', 'btn primary big', () => { this.close(); done?.(); })]);
    this.show();
  }

  close(): void {
    if (this.root.hidden) return;
    this.next = null;
    this.root.hidden = true;
    this.root.replaceChildren();
    this.d.onShown(false);
  }

  // ---------- pieces ----------

  private show(): void {
    if (!this.root.hidden) return;
    this.root.hidden = false;
    this.d.onShown(true);
  }

  private stage(cls: string): void {
    this.next = null;
    this.root.className = cls;
    this.root.replaceChildren();
  }

  private advance(): void {
    // One tap, one step: a double tap must not skip a page nobody has read.
    if (Date.now() - this.lastTap < 220) return;
    this.lastTap = Date.now();
    this.next?.();
  }

  private backdrop(key: string): void {
    const back = el('div', 'st-back');
    const url = artUrl(key);
    if (url) back.style.backgroundImage = `url("${url}")`;
    this.root.append(back);
  }

  private pic(key: string | null, cls: string): HTMLElement {
    const url = key ? artUrl(key) : null;
    const img = el('img', cls);
    img.alt = '';
    if (url) img.src = url;
    else img.hidden = true;
    return img;
  }

  /** Words over the picture. The first tap shows them all, the second turns the page. */
  private caption(text: string, then: () => void): void {
    const box = el('div', 'st-caption');
    const p = el('p', 'st-text');
    const more = el('span', 'st-more');
    more.setAttribute('aria-hidden', 'true');
    box.append(p, more);
    this.root.append(box);
    this.tell(p, text, () => {
      box.classList.add('told');
      this.next = then;
    });
  }

  private letter(text: string, acts: HTMLElement[]): void {
    const paper = el('div', `st-letter${text.length > 260 ? ' long' : ''}`);
    const scroll = el('div', 'st-sheet');
    for (const para of text.split('\n\n')) {
      const p = el('p');
      para.split('\n').forEach((line, i) => { if (i) p.append(el('br')); p.append(line); });
      scroll.append(p);
    }
    const foot = el('div', 'st-foot');
    foot.append(...acts);
    paper.append(scroll, foot);
    this.root.append(paper);
    this.next = null;
  }

  /** Words arrive one after another at about speaking pace. A tap brings the rest at once. */
  private tell(p: HTMLElement, text: string, told: () => void): void {
    p.replaceChildren();
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timer);
      p.classList.add('all');
      this.next = null;
      told();
    };
    const words = text.split(' ');
    let at = 0;
    for (const w of words) {
      const span = el('span', 'w', w);
      span.style.animationDelay = `${at}ms`;
      at += 46 + w.length * 11 + (/[.!?…]”?$/.test(w) ? 260 : /[,:]$/.test(w) ? 110 : 0);
      p.append(span, ' ');
    }
    const timer = window.setTimeout(finish, gentleMotion() ? 0 : at + 250);
    if (gentleMotion()) p.classList.add('all');
    this.next = finish;
  }

  private pips(on: number, total: number): HTMLElement {
    return pips(on, total);
  }

  /** The twenty lights: strung over everyone's heads, or to either side of the credits. */
  private sky(count: number, shape: 'string' | 'sides' = 'string'): void {
    const sky = el('div', 'st-sky');
    for (let i = 0; i < count; i++) {
      const light = el('i', 'light');
      const t = (i + 0.5) / count;
      const side = i % 2 ? 76 + 21 * ((i * 0.618) % 1) : 3 + 21 * ((i * 0.618) % 1);
      light.style.left = `${shape === 'string' ? 2 + 96 * t : side}%`;
      light.style.top = `${shape === 'string' ? 45 + 7 * Math.abs(Math.sin(t * Math.PI * 4)) : 6 + 52 * t}%`;
      light.style.animationDelay = `${((i * 7) % 20) * 90}ms, ${i * 370}ms`;
      sky.append(light);
    }
    this.root.append(sky);
  }

  /** Everyone together, in two rows. */
  private crowd(): void {
    const s = this.d.getState();
    const box = el('div', 'st-crowd');
    const ids = s.residentOrder;
    const back = ids.filter((_, i) => i % 2 === 1);
    const front = ids.filter((_, i) => i % 2 === 0);
    for (const [cls, list] of [['row back', back], ['row front', front]] as Array<[string, string[]]>) {
      const row = el('div', cls);
      list.forEach((id, i) => {
        const r = s.residents[id]!;
        const img = this.pic(charKey(id, i % 3 === 1 ? 'happy' : 'idle', r.form === 'decorated', r.costume) ?? charKey(id, 'idle', r.form === 'decorated', r.costume), '');
        img.style.animationDelay = `${(i * 137) % 900}ms`;
        row.append(img);
      });
      box.append(row);
    }
    this.root.append(box);
  }
}

/** How much of a story has been heard, as small lights. */
export function pips(on: number, total: number): HTMLElement {
  const row = el('span', 'pips');
  row.setAttribute('aria-label', `${on} of ${total} parts heard`);
  for (let i = 0; i < total; i++) row.append(el('i', i < on ? 'on' : ''));
  return row;
}

/** The sky over the title screen and stories at this hour, as a CSS filter-free tint. */
export function hourTint(hour: number): string {
  const { tint } = daylightAt(hour);
  return `rgb(${tint >> 16}, ${(tint >> 8) & 255}, ${tint & 255})`;
}
