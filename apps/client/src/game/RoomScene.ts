import * as Phaser from 'phaser';
import { blockedGrid, companionOf, effectiveRoom, isRoomOpen, lights, playReadyAt, playsLeftToday, residentsAtHome, taleStatus, validatePlacement, type Cell, type FurnitureDef, type GameEvent, type PlacementError, type Placement } from '@nooklings/core';
import type { GameStore } from '../store';
import { artUrl, charKey, hasArt, type Pose } from '../assets';
import { succulentInPot } from '../garden/succulentArt';
import { sound } from '../sound/sound';
import { gentleMotion, prefs } from '../ui/prefs';
import { drawFurniture, type DrawnItem } from './art';
import { computeLayout, floorCellAt, wallSlotAt, type RoomLayout } from './layout';
import { Companion } from './companion';
import { RoomLight } from './light';
import { linesFor, pickLine, voiceOf, type Moment } from './lines';
import { Bubble, StoryMark } from './talk';
import { Resident, type ResidentStatus, type World } from './resident';

export interface PendingEdit {
  mode: 'new' | 'move';
  defId: string;
  uid?: string;
  col: number;
  row: number;
  flipped: boolean;
  originalFlipped: boolean;
  valid: boolean;
  reason?: PlacementError;
}

export type Selection =
  | { kind: 'none' }
  | { kind: 'furniture'; uid: string; defId: string }
  | { kind: 'resident'; id: string; status: ResidentStatus };

export interface SceneCallbacks {
  onSelection(sel: Selection): void;
  onPending(edit: PendingEdit | null): void;
  onError(error: string): void;
  /** The player tapped a friend who wanted to play. */
  onPlay(residentId: string): void;
  /** The player tapped the speech marks over a friend with a story to tell. */
  onStory(residentId: string): void;
  /** How much of the first room has been downloaded (0..1); 1 once it is on screen. */
  onProgress(share: number): void;
}

const BG = 0x2b2130;
const POSES: Pose[] = ['idle', 'walk', 'walk2', 'sit', 'sleep', 'happy'];
/** The heart over a friend who would like to play: how long it stays, and the pause before the next one. */
const WISH_MS = 14_000;
const WISH_PAUSE_MS: [number, number] = [9_000, 18_000];
const WISH_KEY = 'icon_home_heart';
/** The pause before somebody says something to nobody in particular. */
const ASIDE_PAUSE_MS: [number, number] = [16_000, 34_000];

export class RoomScene extends Phaser.Scene {
  private store!: GameStore;
  private cb!: SceneCallbacks;
  private roomId!: string;
  private layout!: RoomLayout;
  private roomGfx!: Phaser.GameObjects.Graphics;
  private gridGfx!: Phaser.GameObjects.Graphics;
  private ghostCells!: Phaser.GameObjects.Graphics;
  private drawn = new Map<string, DrawnItem>();
  private ghost: DrawnItem | null = null;
  private residents: Resident[] = [];
  private companions: Companion[] = [];
  /** Hide and Seek: residents and companions are hidden while the game runs. */
  private hiding = false;
  private claims = new Map<string, string>();
  private roomImage!: Phaser.GameObjects.Image;
  /** The same room, wider and in shadow, so the picture carries on to the edges of the screen. */
  private roomBeyond!: Phaser.GameObjects.Image;
  private blocked: boolean[][] = [];
  private buildMode = false;
  private pending: PendingEdit | null = null;
  private drag: { offC: number; offR: number } | null = null;
  private selection: Selection = { kind: 'none' };
  private light!: RoomLight;
  private lightCheck = 0;
  /** For checking the look of an hour in development. */
  private hourOverride: number | null = null;
  /** Pictures asked for but not here yet. */
  private coming = new Set<string>();
  private failed = new Map<string, number>();
  /** Rooms shown most recently, whose pictures are kept ready. */
  private recentRooms: string[] = [];
  private firstShown = false;
  private wish: { id: string; until: number; image: Phaser.GameObjects.Image } | null = null;
  private nextWishAt = 4_000;
  private bubble!: Bubble;
  private nextAsideAt = 9_000;
  /** The last thing each friend said, so they do not say it twice running. */
  private lastLine = new Map<string, string>();
  private storyMark: StoryMark | null = null;
  private tellerId: string | null = null;
  private tellerCheck = 0;
  /** The opening or another full-screen story is in front of the room. */
  private hushed = false;
  private unsubscribe?: () => void;

  constructor() {
    super('room');
  }

  init(data: { store: GameStore; callbacks: SceneCallbacks; roomId: string }): void {
    this.store = data.store;
    this.cb = data.callbacks;
    this.roomId = data.roomId;
  }

  /** The room as it can be used now (a yard before its expansion is narrower). */
  private get room() {
    return effectiveRoom(this.store.state, this.store.content, this.roomId)!;
  }

  /** The full room, used for drawing so a locked expansion area is still visible. */
  private get fullRoom() {
    return this.store.content.rooms[this.roomId]!;
  }

  get currentRoomId(): string {
    return this.roomId;
  }

  /** Show another room: residents who live there walk around it, everyone else stays put. */
  switchRoom(roomId: string): void {
    if (roomId === this.roomId || !this.store.content.rooms[roomId]) return;
    this.cancelPending();
    this.endWish();
    this.bubble?.hush();
    for (const r of this.residents) r.container.destroy();
    this.residents = [];
    this.claims.clear();
    this.roomId = roomId;
    this.layout = computeLayout(this.fullRoom, this.scale.width, this.scale.height);
    this.blocked = blockedGrid(this.room, this.placements, this.store.content);
    this.select({ kind: 'none' });
    this.syncResidents(null);
    this.redrawAll();
    this.followClock();
    this.retryArt();
    this.dropOldArt();
    if (!gentleMotion()) this.cameras.main.fadeIn(180, 0x2b, 0x21, 0x30);
  }

  private get placements(): readonly Placement[] {
    return this.store.state.rooms[this.roomId]?.placements ?? [];
  }

  // ---------- pictures ----------
  // Only what this room needs is downloaded and kept in the phone's graphics memory. Loading all of it at once used to
  // mean over 100 MB before anything appeared.

  /** Every picture this room needs right now: the background, its furniture, and its friends as they are dressed. */
  private neededArt(roomId: string): Set<string> {
    const { state, content } = this.store;
    const keys = new Set<string>();
    const add = (key: string | null) => {
      if (key && hasArt(key)) keys.add(key);
    };
    const room = content.rooms[roomId];
    if (!room) return keys;
    add(`room_${room.theme}_background`);
    const here = residentsAtHome(state, roomId).slice(0, content.rules.maxResidentsPerRoom);
    // How everyone stands comes first, so the room fills up quickly; the other poses follow.
    for (const id of here) add(charKey(id, 'idle', state.residents[id]?.form === 'decorated', state.residents[id]?.costume ?? null));
    for (const p of state.rooms[roomId]?.placements ?? []) add(`furn_${p.defId}`);
    add(WISH_KEY);
    for (const id of here) {
      for (const pose of POSES) add(charKey(id, pose, state.residents[id]?.form === 'decorated', state.residents[id]?.costume ?? null));
      const pet = companionOf(state, id);
      if (pet) for (const pose of ['idle', 'walk']) add(`pet_${pet}_${pose}`);
    }
    return keys;
  }

  /** Ask for whatever this room is missing (and one extra item, such as furniture about to be placed). */
  private fetchArt(extra?: string): void {
    const wanted = this.neededArt(this.roomId);
    if (extra && hasArt(extra)) wanted.add(extra);
    let asked = false;
    for (const key of wanted) {
      if (this.textures.exists(key) || this.coming.has(key)) continue;
      this.coming.add(key);
      this.load.image(key, artUrl(key)!);
      asked = true;
    }
    if (asked && !this.load.isLoading()) this.load.start();
    this.reportProgress();
  }

  /** Lift the opening screen once the room looks right: its background, furniture and everyone standing. Other poses can follow. */
  private reportProgress(): void {
    if (this.firstShown) return;
    const wanted = [...this.neededArt(this.roomId)].filter((k) => !/^pet_|_(walk|walk2|sit|sleep|happy)$/.test(k));
    const done = wanted.filter((k) => this.textures.exists(k) || this.failed.has(k)).length;
    this.cb.onProgress(wanted.length ? Math.min(0.99, done / wanted.length) : 0.99);
    if (done >= wanted.length) this.showFirst();
  }

  private showFirst(): void {
    if (this.firstShown) return;
    this.firstShown = true;
    this.cb.onProgress(1);
  }

  /** Ask again for anything that did not arrive (the connection is back, or the player went to another room). */
  retryArt(): void {
    this.failed.clear();
    this.fetchArt();
    this.ensureSucculentTextures();
  }

  private watchLoader(): void {
    let redraw = false;
    this.load.on('filecomplete', (key: string) => {
      this.coming.delete(key);
      this.failed.delete(key);
      if (key.startsWith('furn_') || key.startsWith('room_')) redraw = true;
      this.reportProgress();
    });
    this.load.on('loaderror', (file: { key: string }) => {
      this.coming.delete(file.key);
      this.failed.set(file.key, (this.failed.get(file.key) ?? 0) + 1);
      this.reportProgress();
    });
    this.load.on('complete', () => {
      // The connection dropped part-way: try again, waiting a little longer each time (up to a minute).
      const tries = Math.max(0, ...this.failed.values());
      if (tries) this.time.delayedCall(Math.min(60_000, 2000 * 2 ** tries), () => this.fetchArt());
    });
    // Redraw at most once a frame, however many pictures arrived in it.
    this.events.on('postupdate', () => {
      if (!redraw) return;
      redraw = false;
      this.redrawAll();
    });
  }

  /** Free the friends and backgrounds of rooms not visited lately: each picture takes about 1.4 MB of graphics memory. */
  private dropOldArt(): void {
    this.recentRooms = [this.roomId, ...this.recentRooms.filter((r) => r !== this.roomId)].slice(0, 2);
    const keep = new Set<string>(this.recentRooms.flatMap((r) => [...this.neededArt(r)]));
    for (const key of this.textures.getTextureKeys()) {
      if (/^(char|room|pet)_/.test(key) && !keep.has(key)) this.textures.remove(key);
    }
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BG);
    this.roomBeyond = this.add.image(0, 0, '__DEFAULT').setOrigin(0, 0).setDepth(-1).setTint(0x5d4660).setVisible(false);
    this.roomGfx = this.add.graphics().setDepth(0);
    this.roomImage = this.add.image(0, 0, '__DEFAULT').setOrigin(0, 0).setDepth(1).setVisible(false);
    this.gridGfx = this.add.graphics().setDepth(12);
    this.ghostCells = this.add.graphics().setDepth(13);
    this.layout = computeLayout(this.fullRoom, this.scale.width, this.scale.height);
    this.blocked = blockedGrid(this.room, this.placements, this.store.content);
    this.light = new RoomLight(this, gentleMotion);
    this.light.setLights(this.lightsOn());
    this.bubble = new Bubble(this, () => this.px);

    this.watchLoader();
    // One slow picture must not keep the player out.
    window.setTimeout(() => this.showFirst(), 10_000);
    this.syncResidents(null);
    this.redrawAll();
    this.followClock();
    this.fetchArt();
    this.ensureSucculentTextures();
    this.dropOldArt();

    this.scale.on('resize', this.onResize, this);
    this.input.on('pointerdown', this.onPointerDown, this);
    this.input.on('pointermove', this.onPointerMove, this);
    this.input.on('pointerup', this.onPointerUp, this);
    this.input.on('pointerupoutside', this.onPointerUp, this);
    this.unsubscribe = this.store.subscribe((_s, events) => this.onStateChanged(events));
    this.events.once('shutdown', () => this.unsubscribe?.());
  }

  override update(_time: number, delta: number): void {
    const now = this.time.now;
    const world = this.world();
    for (const r of this.residents) r.update(delta, now, world);
    for (const c of this.companions) {
      const r = this.residents.find((x) => x.def.id === c.residentId);
      if (r) c.update(delta, r, this.hiding);
    }
    this.light.update(delta);
    this.lightCheck += delta;
    if (this.lightCheck > 30_000) this.followClock();
    this.updateWish(now, delta);
    this.updateTalk(now);
    if (this.selection.kind === 'resident') {
      const sel = this.selection;
      const r = this.residents.find((x) => x.def.id === sel.id);
      if (r && r.status !== sel.status) this.select({ kind: 'resident', id: sel.id, status: r.status });
    }
  }

  // ---------- time of day ----------

  /** Set the light from the phone's clock (or switch it off, if the player prefers). */
  followClock(): void {
    this.lightCheck = 0;
    const d = new Date();
    const hour = this.hourOverride ?? d.getHours() + d.getMinutes() / 60;
    this.light.setHour(prefs().daylight === false ? null : hour);
    sound.setScene(this.fullRoom.walls === false ? 'outdoors' : 'home', hour >= 20 || hour < 6);
  }

  /** How many friends' lights are on, for the ones that float under the ceiling. */
  private lightsOn(): number {
    return lights(this.store.state, this.store.content).on;
  }

  /** Development only: look at the room at another hour. */
  previewHour(hour: number | null): void {
    this.hourOverride = hour;
    this.followClock();
  }

  // ---------- "play with me" ----------

  /** Now and then one friend with plays left today shows a heart: tapping them plays straight away. */
  private updateWish(now: number, delta: number): void {
    const w = this.wish;
    if (w) {
      const r = this.residents.find((x) => x.def.id === w.id);
      if (!r || this.hiding || this.buildMode || now > w.until || !this.canPlay(w.id)) return this.endWish();
      const at = r.followPoint();
      const size = at.size * 0.42;
      const bob = gentleMotion() ? 0 : Math.sin(now / 320) * size * 0.12;
      const x = w.image.x === 0 ? at.x : w.image.x + (at.x - w.image.x) * Math.min(1, delta / 60);
      w.image.setPosition(x, at.y - at.size * 1.32 + bob).setDisplaySize(size, size);
      return;
    }
    if (now < this.nextWishAt || this.hiding || this.buildMode || !this.firstShown || !this.textures.exists(WISH_KEY)) return;
    this.nextWishAt = now + 3000;
    const ready = this.residents.filter((r) => r.status !== 'Sleeping' && r.status !== 'Chatting' && r.def.id !== this.storyMark?.id && r.def.id !== this.bubble.speaker && this.canPlay(r.def.id));
    const pick = ready[Math.floor(Math.random() * ready.length)];
    if (!pick) return;
    this.wish = { id: pick.def.id, until: now + WISH_MS, image: this.add.image(0, 0, WISH_KEY).setDepth(4500) };
  }

  private canPlay(id: string): boolean {
    const { state, content } = this.store;
    const at = Date.now();
    return playReadyAt(state, content, id) <= at && playsLeftToday(state, content, id, at) > 0;
  }

  private endWish(): void {
    if (!this.wish) return;
    this.wish.image.destroy();
    this.wish = null;
    this.nextWishAt = this.time.now + Phaser.Math.Between(...WISH_PAUSE_MS);
  }

  // ---------- talking ----------

  /** One CSS pixel, in canvas pixels. */
  private get px(): number {
    return 1 / (this.scale.zoom || 1);
  }

  private get hour(): number {
    return this.hourOverride ?? new Date().getHours();
  }

  /** Have a friend in this room say something that fits the moment. */
  speakUp(id: string, moment: Moment): void {
    const r = this.residents.find((x) => x.def.id === id);
    if (!r || this.hiding || this.buildMode || this.hushed || !this.awake) return;
    const line = pickLine(
      linesFor(id, moment, { state: this.store.state, content: this.store.content, hour: this.hour, here: this.residentIds.filter((x) => x !== id), asleep: r.status === 'Sleeping' }),
      this.lastLine.get(id),
    );
    if (line) this.showLine(r, line);
  }

  private showLine(r: Resident, line: string): number {
    this.lastLine.set(r.def.id, line);
    if (this.wish?.id === r.def.id) this.endWish();
    r.clearEmote();
    this.nextAsideAt = Math.max(this.nextAsideAt, this.time.now + ASIDE_PAUSE_MS[0]);
    return this.bubble.say(r, line, this.time.now);
  }

  /** A full-screen story is showing: nobody talks over it. */
  setHushed(on: boolean): void {
    this.hushed = on;
    if (on) this.bubble?.hush();
  }

  private updateTalk(now: number): void {
    const calm = !this.hiding && !this.buildMode && !this.hushed;
    if (!calm && this.bubble.speaker) this.bubble.hush();
    this.bubble.update(now);
    // Speech marks over the first friend here with a story, unless they are busy talking.
    if (now >= this.tellerCheck) {
      this.tellerCheck = now + 400;
      this.tellerId = this.residents.find((r) => taleStatus(this.store.state, this.store.content, r.def.id, Date.now())?.ready)?.def.id ?? null;
    }
    const teller = calm && this.tellerId ? this.residents.find((r) => r.def.id === this.tellerId) : undefined;
    if (this.storyMark && this.storyMark.id !== teller?.def.id) {
      this.storyMark.destroy();
      this.storyMark = null;
    }
    if (teller) {
      this.storyMark ??= new StoryMark(this, teller.def.id);
      this.storyMark.setVisible(this.bubble.speaker !== teller.def.id);
      this.storyMark.follow(teller, now, this.px);
      if (this.wish?.id === teller.def.id) this.endWish();
    }
    if (!calm || now < this.nextAsideAt || !this.firstShown || this.bubble.speaker) return;
    this.nextAsideAt = now + Phaser.Math.Between(...ASIDE_PAUSE_MS);
    const up = this.residents.filter((r) => r.status !== 'Sleeping' && r.status !== 'Chatting' && r.def.id !== this.storyMark?.id);
    const pick = up[Math.floor(Math.random() * up.length)];
    if (pick) this.speakUp(pick.def.id, 'aside');
  }

  // ---------- public API used by the UI ----------

  /** Nobody and nothing is selected any more (the player went to another page). */
  clearSelection(): void {
    this.selection = { kind: 'none' };
  }

  /** Select a friend as if they had been tapped. False if they are not in this room right now. */
  selectResident(id: string): boolean {
    const r = this.residents.find((x) => x.def.id === id);
    if (!r) return false;
    r.poke(this.time.now);
    sound.voice(id, r.status === 'Sleeping' ? 'sleepy' : 'happy');
    this.speakUp(id, 'tap');
    this.select({ kind: 'resident', id, status: r.status });
    return true;
  }

  /** Friends in this room, in the order they moved in. */
  get residentIds(): string[] {
    return this.residents.map((r) => r.def.id);
  }

  /** Let a friend walk in through the door (again), for the player to see. */
  welcome(id: string): void {
    const r = this.residents.find((x) => x.def.id === id);
    r?.enterFrom(this.room.door, this.world(), this.time.now);
    if (r) this.speakUp(id, 'hello');
  }

  /** Rest while the room is out of sight (another page, or an Arcade game over it): saves battery. */
  setShown(on: boolean): void {
    if (on === this.awake) return;
    this.awake = on;
    if (on) this.game.loop.wake(true);
    else this.sleepWhenReady();
  }

  private awake = true;

  private sleepWhenReady(): void {
    if (this.awake) return;
    // Let downloads finish first: the loader needs the game loop.
    if (this.load.isLoading() || !this.firstShown) {
      window.setTimeout(() => this.sleepWhenReady(), 500);
      return;
    }
    this.game.loop.sleep();
  }

  /** Hide and Seek: hide everyone (true) or bring them back (false). */
  setHiding(on: boolean): void {
    this.hiding = on;
    for (const r of this.residents) r.container.setVisible(!on);
    for (const c of this.companions) c.setVisible(!on);
  }

  /** Furniture a resident could hide behind, with screen bounds in canvas pixels. Rugs and ceiling items don't count. */
  hidingSpots(): Array<{ uid: string; defId: string; x0: number; y0: number; x1: number; y1: number }> {
    const out: Array<{ uid: string; defId: string; x0: number; y0: number; x1: number; y1: number }> = [];
    for (const p of this.placements) {
      const def = this.store.content.furniture[p.defId];
      const d = this.drawn.get(p.uid);
      if (!def || !d || def.layer === 'rug' || def.layer === 'ceiling') continue;
      out.push({ uid: p.uid, defId: p.defId, ...d.bounds });
    }
    return out;
  }

  /** The canvas element, so overlays can line up with the room. */
  get canvasElement(): HTMLCanvasElement {
    return this.game.canvas;
  }

  setBuildMode(on: boolean): void {
    this.buildMode = on;
    // Plain light while decorating, so colours and squares are easy to judge.
    this.light.setVisible(!on);
    if (on) this.endWish();
    if (!on) this.cancelPending();
    this.select({ kind: 'none' });
    this.drawGrid();
  }

  beginPlace(defId: string): void {
    const def = this.store.content.furniture[defId];
    if (!def) return;
    this.fetchArt(`furn_${defId}`);
    const spot = this.findValidSpot(def) ?? { col: Math.max(0, Math.floor((this.room.cols - def.w) / 2)), row: def.layer === 'wall' ? 0 : 2 };
    this.setPending({ mode: 'new', defId, col: spot.col, row: spot.row, flipped: false, originalFlipped: false, valid: true });
  }

  beginMove(uid: string): void {
    const p = this.placements.find((q) => q.uid === uid);
    if (!p) return;
    this.setPending({ mode: 'move', defId: p.defId, uid, col: p.col, row: p.row, flipped: p.flipped, originalFlipped: p.flipped, valid: true });
  }

  flipPending(): void {
    if (!this.pending) return;
    if (!this.store.content.furniture[this.pending.defId]?.canFlip) return;
    this.setPending({ ...this.pending, flipped: !this.pending.flipped });
  }

  /** Put the piece down where it is. False if it does not fit there (and the player has been told why). */
  finishPending(): boolean {
    if (!this.pending) return true;
    this.confirmPending();
    return !this.pending;
  }

  confirmPending(): void {
    const e = this.pending;
    if (!e) return;
    if (!e.valid) {
      this.cb.onError(reasonText(e.reason));
      return;
    }
    if (e.mode === 'new') {
      const res = this.store.dispatch({ type: 'place', roomId: this.roomId, defId: e.defId, col: e.col, row: e.row, flipped: e.flipped });
      if (!res.ok) return this.cb.onError(reasonText(res.error));
    } else if (e.uid) {
      const res = this.store.dispatch({ type: 'move', roomId: this.roomId, uid: e.uid, col: e.col, row: e.row });
      if (!res.ok) return this.cb.onError(reasonText(res.error));
      if (e.flipped !== e.originalFlipped) this.store.dispatch({ type: 'flip', roomId: this.roomId, uid: e.uid });
    }
    this.clearPending();
  }

  storePending(): void {
    const e = this.pending;
    if (!e) return;
    if (e.mode === 'move' && e.uid) {
      const res = this.store.dispatch({ type: 'store', roomId: this.roomId, uid: e.uid });
      if (!res.ok) return this.cb.onError(reasonText(res.error));
    }
    this.clearPending();
  }

  cancelPending(): void {
    if (!this.pending) return;
    this.clearPending();
  }

  // ---------- internals ----------

  private world(): World {
    return {
      room: this.room,
      content: this.store.content,
      layout: this.layout,
      placements: this.placements,
      blocked: this.blocked,
      claims: this.claims,
      residentCells: () => this.residents.map((r) => ({ id: r.def.id, cell: r.currentCell })),
      others: (id) => (this.hiding ? [] : this.residents.filter((r) => r.def.id !== id)),
      night: this.light.night,
      speak: (id, feeling) => {
        if (!this.hiding && this.awake && !this.hushed) sound.voice(id, feeling, feeling === 'chat' ? 0.4 : 1);
      },
      quiet: () => !this.bubble.speaker && !this.buildMode && !this.hushed,
      chatLine: (id, withId, part) => {
        const r = this.residents.find((x) => x.def.id === id);
        const v = voiceOf(id);
        // The player's own taps come first: a chat never talks over an answer to them.
        if (!r || !v || this.buildMode || this.hushed || (this.bubble.speaker && this.bubble.speaker !== withId && this.bubble.speaker !== id)) return;
        const lines = part === 'answers' ? v.re : v.say;
        const line = pickLine(lines, this.lastLine.get(id));
        if (line) this.showLine(r, line);
      },
    };
  }

  private onResize(size: Phaser.Structs.Size): void {
    this.cameras.main.setSize(size.width, size.height);
    this.layout = computeLayout(this.fullRoom, size.width, size.height);
    for (const r of this.residents) r.setLayout(this.layout);
    this.bubble?.hush();
    this.redrawAll();
  }

  /** Residents shown: those who live in this room and are at home, up to the room cap. */
  private syncResidents(joined: string | null): void {
    const state = this.store.state;
    const active = isRoomOpen(state, this.store.content, this.roomId)
      ? residentsAtHome(state, this.roomId).slice(0, this.store.content.rules.maxResidentsPerRoom)
      : [];
    this.residents = this.residents.filter((r) => {
      if (active.includes(r.def.id)) return true;
      r.container.destroy();
      return false;
    });
    active.forEach((id, i) => {
      const def = this.store.content.residents[id];
      if (!def) return;
      let r = this.residents.find((x) => x.def.id === id);
      if (!r) {
        const taken = new Set(this.residents.map((x) => `${x.currentCell.col},${x.currentCell.row}`));
        let start = this.firstFreeNear({ col: 3 + i * 2, row: 3 });
        for (let c = 0; taken.has(`${start.col},${start.row}`) && c < this.room.cols; c++) start = this.firstFreeNear({ col: c, row: 4 });
        r = new Resident(this, def, start);
        r.setLayout(this.layout);
        this.residents.push(r);
        if (id === joined) r.enterFrom(this.room.door, this.world(), this.time.now);
      }
      r.setDecorated(state.residents[id]?.form === 'decorated');
      r.setCostume(state.residents[id]?.costume ?? null);
    });
    this.syncCompanions();
  }

  /** One companion per shown resident who has been given one. */
  private syncCompanions(): void {
    const state = this.store.state;
    const wanted = new Map<string, string>();
    for (const r of this.residents) {
      const pet = companionOf(state, r.def.id);
      if (pet) wanted.set(pet, r.def.id);
    }
    this.companions = this.companions.filter((c) => {
      if (wanted.get(c.id) === c.residentId) return true;
      c.destroy();
      return false;
    });
    for (const [pet, residentId] of wanted) {
      if (!this.companions.some((c) => c.id === pet)) this.companions.push(new Companion(this, pet, residentId));
    }
  }

  private onStateChanged(events: GameEvent[]): void {
    this.blocked = blockedGrid(this.room, this.placements, this.store.content);
    this.fetchArt();
    this.redrawFurniture();
    this.ensureSucculentTextures();
    this.light.setLights(this.lightsOn());
    this.tellerCheck = 0;
    const now = this.time.now;
    const entering = events.find((e) => e.type === 'resident_joined' || e.type === 'resident_moved' || e.type === 'expedition_done');
    this.syncResidents(entering && 'residentId' in entering ? entering.residentId : null);
    for (const e of events) {
      if (e.type === 'companion_assigned' && e.residentId) this.residents.find((r) => r.def.id === e.residentId)?.react('♥', this.time.now);
      if (e.type === 'prize_won' && e.kind === 'companion' && e.residentId) this.residents.find((r) => r.def.id === e.residentId)?.react('✦', this.time.now);
    }
    if (events.some((e) => e.type === 'room_bought')) this.redrawAll();
    for (const r of this.residents) {
      r.setDecorated(this.store.state.residents[r.def.id]?.form === 'decorated');
      r.setCostume(this.store.state.residents[r.def.id]?.costume ?? null);
      r.onLayoutChanged(this.world(), now);
    }
    for (const e of events) {
      if (e.type === 'placed') for (const r of this.residents) r.react('♥', now);
      if (e.type === 'played') {
        this.residents.find((r) => r.def.id === e.residentId)?.react(e.bondUp ? '♥♥' : '♥', now);
        this.speakUp(e.residentId, 'play');
      }
      if (e.type === 'treat_given') this.speakUp(e.residentId, 'treat');

      if (e.type === 'form_upgraded') this.residents.find((r) => r.def.id === e.residentId)?.react('✦', now);
    }
  }

  private setPending(edit: PendingEdit): void {
    const def = this.store.content.furniture[edit.defId]!;
    const check = validatePlacement(this.room, this.placements, this.store.content, { defId: edit.defId, col: edit.col, row: edit.row }, edit.uid);
    this.pending = { ...edit, valid: check.ok, reason: check.ok ? undefined : check.reason };
    if (edit.mode === 'move' && edit.uid) this.drawn.get(edit.uid)?.container.setVisible(false);
    this.ghost?.container.destroy();
    this.ghost = drawFurniture(this, def, this.pending, this.layout);
    this.ghost.container.setDepth(5000).setAlpha(0.85);
    this.drawGhostCells(def);
    this.cb.onPending(this.pending);
  }

  private clearPending(): void {
    if (this.pending?.uid) this.drawn.get(this.pending.uid)?.container.setVisible(true);
    this.pending = null;
    this.drag = null;
    this.ghost?.container.destroy();
    this.ghost = null;
    this.ghostCells.clear();
    this.cb.onPending(null);
  }

  private drawGhostCells(def: FurnitureDef): void {
    const g = this.ghostCells;
    const e = this.pending;
    g.clear();
    if (!e) return;
    const l = this.layout;
    const color = e.valid ? 0x4fd18b : 0xff5d73;
    g.fillStyle(color, 0.32);
    g.lineStyle(2, color, 0.95);
    if (def.layer === 'wall') {
      const x = l.ox + e.col * l.cw;
      g.fillRect(x, l.wallTop + 4, def.w * l.cw, l.wallH - 8);
      g.strokeRect(x, l.wallTop + 4, def.w * l.cw, l.wallH - 8);
    } else {
      const x = l.ox + e.col * l.cw;
      const y = l.floorTop + e.row * l.ch;
      g.fillRect(x, y, def.w * l.cw, def.h * l.ch);
      g.strokeRect(x, y, def.w * l.cw, def.h * l.ch);
    }
  }

  /** Succulents put on show have no furniture image: draw each one (tinted plant in its pot) the first time it is needed. */
  private succulentPending = new Set<string>();

  private ensureSucculentTextures(): void {
    const content = this.store.content;
    const g = content.garden;
    if (!g) return;
    const s = this.store.state;
    const ids = new Set<string>(Object.keys(s.inventory));
    for (const room of Object.values(s.rooms)) for (const p of room.placements) ids.add(p.defId);
    for (const id of ids) {
      const def = content.furniture[id];
      const info = def?.succulent;
      const key = `furn_${id}`;
      if (!info || this.textures.exists(key) || this.succulentPending.has(id)) continue;
      const species = g.species[info.speciesId];
      const colour = g.colours[info.colour];
      if (!species || !colour) continue;
      this.succulentPending.add(id);
      void succulentInPot(species, { seedling: g.seedlingColour }, colour, info.pattern).catch(() => null).then((canvas) => {
        if (!canvas) {
          // A picture it is made from did not arrive: try again shortly.
          this.succulentPending.delete(id);
          if (this.sys.isActive()) this.time.delayedCall(15_000, () => this.ensureSucculentTextures());
        }
        if (!canvas || this.textures.exists(key) || !this.sys.isActive()) return;
        this.textures.addCanvas(key, canvas);
        this.redrawAll();
      });
    }
  }

  private redrawAll(): void {
    this.drawRoom();
    this.drawGrid();
    this.redrawFurniture();
    if (this.pending) this.setPending(this.pending);
  }

  private redrawFurniture(): void {
    for (const d of this.drawn.values()) d.container.destroy();
    this.drawn.clear();
    for (const p of this.placements) {
      const def = this.store.content.furniture[p.defId];
      if (!def) continue;
      const d = drawFurniture(this, def, p, this.layout);
      d.container.setDepth(d.depth);
      if (this.pending?.uid === p.uid) d.container.setVisible(false);
      this.drawn.set(p.uid, d);
    }
    this.light.layout(this.layout, this.placements, this.drawn, this.fullRoom.walls === false);
  }

  private drawRoom(): void {
    const g = this.roomGfx;
    const l = this.layout;
    const room = this.fullRoom;
    g.clear();
    const frame = Math.max(4, l.cw * 0.11);
    this.roomBeyond.setVisible(false);
    g.fillStyle(room.walls === false ? 0x5d7a45 : 0x6d4b33, 1).fillRoundedRect(l.ox - frame, l.wallTop - frame, l.width + frame * 2, l.wallH + l.floorH + frame * 2, 10);
    const bgKey = `room_${room.theme}_background`;
    if (this.textures.exists(bgKey)) {
      this.roomImage.setTexture(bgKey).setPosition(l.ox, l.wallTop).setDisplaySize(l.width, l.wallH + l.floorH).setVisible(true);
      this.roomBeyond.setTexture(bgKey).setPosition(0, 0).setDisplaySize(this.scale.width, this.scale.height).setVisible(true);
      this.drawLocks();
      return;
    }
    this.roomImage.setVisible(false);
    // Its picture is on the way: a plain frame until then, never the drawn stand-in.
    if (hasArt(bgKey)) {
      g.fillStyle(0x3b2a40, 1).fillRect(l.ox, l.wallTop, l.width, l.wallH + l.floorH);
      return;
    }
    if (room.theme === 'sunroom') this.drawSunroom();
    else if (room.walls === false) this.drawYard();
    else this.drawLiving();
    this.drawLocks();
  }

  /** Shade what can't be used yet: a whole unopened room, or a yard's unbought expansion. */
  private drawLocks(): void {
    const g = this.roomGfx;
    const l = this.layout;
    const state = this.store.state;
    if (!isRoomOpen(state, this.store.content, this.roomId)) {
      g.fillStyle(0x2b2130, 0.45).fillRect(l.ox, l.wallTop, l.width, l.wallH + l.floorH);
      return;
    }
    const usable = this.room.cols;
    if (usable < this.fullRoom.cols) {
      const x = l.ox + usable * l.cw;
      const w = (this.fullRoom.cols - usable) * l.cw;
      g.fillStyle(0x2b2130, 0.38).fillRect(x, l.wallTop, w, l.wallH + l.floorH);
      g.lineStyle(3, 0xfff4dc, 0.7);
      for (let y = l.wallTop; y < l.floorTop + l.floorH; y += 14) g.lineBetween(x, y, x, Math.min(y + 7, l.floorTop + l.floorH));
    }
  }

  private drawSunroom(): void {
    const g = this.roomGfx;
    const l = this.layout;
    const room = this.fullRoom;
    g.fillStyle(0xe6f0d8, 1).fillRect(l.ox, l.wallTop, l.width, l.wallH);
    // Tall window panes along the back wall
    for (let c = 0; c < room.cols; c += 2) {
      const x = l.ox + c * l.cw + l.cw * 0.2;
      g.fillStyle(0xbfe3f2, 1).fillRoundedRect(x, l.wallTop + l.wallH * 0.1, l.cw * 1.6, l.wallH * 0.62, { tl: l.cw * 0.5, tr: l.cw * 0.5, bl: 2, br: 2 });
      g.fillStyle(0xffffff, 0.45).fillRect(x + l.cw * 0.15, l.wallTop + l.wallH * 0.18, l.cw * 0.18, l.wallH * 0.45);
      g.lineStyle(2, 0xffffff, 0.9).lineBetween(x + l.cw * 0.8, l.wallTop + l.wallH * 0.1, x + l.cw * 0.8, l.wallTop + l.wallH * 0.72);
    }
    g.fillStyle(0xb9cf9a, 1).fillRect(l.ox, l.wallTop + l.wallH * 0.76, l.width, l.wallH * 0.24);
    g.fillStyle(0x93ad74, 1).fillRect(l.ox, l.floorTop - 4, l.width, 4);
    for (let r = 0; r < room.rows; r++)
      for (let c = 0; c < room.cols; c++) {
        g.fillStyle((r + c) % 2 === 0 ? 0xf2dcc0 : 0xe7c9a6, 1).fillRect(l.ox + c * l.cw, l.floorTop + r * l.ch, l.cw, l.ch);
      }
    this.drawDoor(0x7d9a5c, 0xa9c487);
  }

  private drawYard(): void {
    const g = this.roomGfx;
    const l = this.layout;
    const room = this.fullRoom;
    g.fillStyle(0xbfe6f5, 1).fillRect(l.ox, l.wallTop, l.width, l.wallH);
    g.fillStyle(0xffffff, 0.8);
    for (let c = 1; c < room.cols; c += 4) g.fillEllipse(l.ox + c * l.cw, l.wallTop + l.wallH * 0.25, l.cw * 1.4, l.wallH * 0.18);
    g.fillStyle(0x7fae5c, 1).fillRect(l.ox, l.wallTop + l.wallH * 0.55, l.width, l.wallH * 0.45);
    for (let c = 0; c < room.cols * 2; c++) g.fillCircle(l.ox + (c + 0.5) * (l.cw / 2), l.wallTop + l.wallH * 0.58, l.cw * 0.32);
    // Picket fence
    g.fillStyle(0xfff4dc, 1);
    g.fillRect(l.ox, l.wallTop + l.wallH * 0.74, l.width, l.wallH * 0.06);
    for (let c = 0; c < room.cols * 2; c++) g.fillRect(l.ox + c * (l.cw / 2) + l.cw * 0.12, l.wallTop + l.wallH * 0.62, l.cw * 0.2, l.wallH * 0.38);
    for (let r = 0; r < room.rows; r++) {
      g.fillStyle(r % 2 === 0 ? 0x9bcb6b : 0x92c264, 1).fillRect(l.ox, l.floorTop + r * l.ch, l.width, l.ch);
      g.fillStyle(0x7fb357, 0.8);
      for (let c = (r % 2) * 0.5; c < room.cols; c += 1.3) g.fillTriangle(l.ox + c * l.cw, l.floorTop + (r + 0.7) * l.ch, l.ox + (c + 0.08) * l.cw, l.floorTop + (r + 0.45) * l.ch, l.ox + (c + 0.16) * l.cw, l.floorTop + (r + 0.7) * l.ch);
    }
    const d = room.door;
    const dx = l.ox + d.col * l.cw;
    g.fillStyle(0xd9c3a1, 1).fillRoundedRect(dx + l.cw * 0.1, l.floorTop + l.ch * 0.1, l.cw * 0.8, l.ch * 0.8, 6);
  }

  private drawLiving(): void {
    const g = this.roomGfx;
    const l = this.layout;
    const room = this.fullRoom;
    g.fillStyle(0xf4e3c8, 1).fillRect(l.ox, l.wallTop, l.width, l.wallH);
    g.fillStyle(0xecd6b6, 1);
    for (let c = 0; c < room.cols * 2; c += 2) g.fillRect(l.ox + (c + 0.5) * (l.cw / 2), l.wallTop, l.cw / 4, l.wallH * 0.68);
    g.fillStyle(0xd9b48f, 1).fillRect(l.ox, l.wallTop + l.wallH * 0.68, l.width, l.wallH * 0.32);
    g.fillStyle(0xc49a72, 1).fillRect(l.ox, l.wallTop + l.wallH * 0.68, l.width, 3);
    g.fillStyle(0x8f6440, 1).fillRect(l.ox, l.floorTop - 4, l.width, 4);
    for (let r = 0; r < room.rows; r++) {
      g.fillStyle(r % 2 === 0 ? 0xc9976a : 0xc08d60, 1).fillRect(l.ox, l.floorTop + r * l.ch, l.width, l.ch);
      g.fillStyle(0xb07e52, 1).fillRect(l.ox, l.floorTop + (r + 1) * l.ch - 1, l.width, 1);
      const offset = r % 2 === 0 ? 0 : 1.5;
      g.fillStyle(0xb07e52, 0.7);
      for (let c = offset; c < room.cols; c += 3) g.fillRect(l.ox + c * l.cw, l.floorTop + r * l.ch, 1, l.ch);
    }
    this.drawDoor(0x8f6440, 0xb98a5e);
  }

  private drawDoor(frameColor: number, doorColor: number): void {
    const g = this.roomGfx;
    const l = this.layout;
    const d = this.fullRoom.door;
    const dx = l.ox + d.col * l.cw;
    g.fillStyle(frameColor, 1).fillRoundedRect(dx + l.cw * 0.08, l.wallTop + l.wallH * 0.22, l.cw * 0.84, l.wallH * 0.78, { tl: l.cw * 0.42, tr: l.cw * 0.42, bl: 0, br: 0 });
    g.fillStyle(doorColor, 1).fillRoundedRect(dx + l.cw * 0.16, l.wallTop + l.wallH * 0.3, l.cw * 0.68, l.wallH * 0.7, { tl: l.cw * 0.34, tr: l.cw * 0.34, bl: 0, br: 0 });
    g.fillStyle(0xffd27a, 1).fillCircle(dx + l.cw * 0.7, l.wallTop + l.wallH * 0.68, Math.max(2, l.cw * 0.05));
    g.fillStyle(0x8fc7b1, 0.9).fillRoundedRect(dx + l.cw * 0.1, l.floorTop + l.ch * 0.15, l.cw * 0.8, l.ch * 0.6, 4);
  }

  private drawGrid(): void {
    const g = this.gridGfx;
    g.clear();
    if (!this.buildMode) return;
    const l = this.layout;
    g.lineStyle(1, 0xffffff, 0.28);
    for (let c = 0; c <= this.room.cols; c++) g.lineBetween(l.ox + c * l.cw, l.floorTop, l.ox + c * l.cw, l.floorTop + l.floorH);
    for (let r = 0; r <= this.room.rows; r++) g.lineBetween(l.ox, l.floorTop + r * l.ch, l.ox + this.room.cols * l.cw, l.floorTop + r * l.ch);
    g.lineStyle(1, 0xffffff, 0.18);
    if (this.room.walls !== false) for (let c = 0; c <= this.room.cols; c++) g.lineBetween(l.ox + c * l.cw, l.wallTop, l.ox + c * l.cw, l.floorTop);
    const d = this.room.door;
    g.fillStyle(0x8fc7b1, 0.35).fillRect(l.ox + d.col * l.cw, l.floorTop + d.row * l.ch, l.cw, l.ch);
  }

  private hitTest(x: number, y: number): Selection {
    if (this.wish) {
      // The heart is part of the friend it belongs to.
      const b = this.wish.image.getBounds();
      if (x >= b.left - 10 && x <= b.right + 10 && y >= b.top - 10 && y <= b.bottom + 10) return { kind: 'resident', id: this.wish.id, status: 'Idle' };
    }
    // Friends in front first, so the one you see is the one you tap.
    for (const r of [...this.residents].sort((p, q) => q.container.depth - p.container.depth)) {
      const b = r.bounds();
      if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) return { kind: 'resident', id: r.def.id, status: r.status };
    }
    const order = [...this.drawn.entries()].sort((a, b) => b[1].depth - a[1].depth);
    for (const [uid, d] of order) {
      if (!d.container.visible) continue;
      const b = d.bounds;
      if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) {
        const p = this.placements.find((q) => q.uid === uid);
        if (p) return { kind: 'furniture', uid, defId: p.defId };
      }
    }
    return { kind: 'none' };
  }

  private select(sel: Selection): void {
    this.selection = sel;
    this.cb.onSelection(sel);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    const { x, y } = pointer;
    if (!this.buildMode) {
      if (this.storyMark?.hit(x, y, this.px)) {
        sound.buzz(8);
        this.cb.onStory(this.storyMark.id);
        return;
      }
      const hit = this.hitTest(x, y);
      if (hit.kind === 'resident') {
        const r = this.residents.find((q) => q.def.id === hit.id);
        r?.poke(this.time.now);
        sound.voice(hit.id, r?.status === 'Sleeping' ? 'sleepy' : 'happy');
        sound.buzz(8);
        if (this.wish?.id === hit.id) {
          this.endWish();
          this.cb.onPlay(hit.id);
          return;
        }
        this.speakUp(hit.id, 'tap');
      }
      this.select(hit);
      return;
    }
    if (this.pending) {
      const b = this.ghost?.bounds;
      const onGhost = b && x >= b.x0 - 8 && x <= b.x1 + 8 && y >= b.y0 - 8 && y <= b.y1 + 8;
      if (onGhost) {
        this.startDrag(x, y);
      } else {
        this.moveGhostTo(x, y, true);
        this.startDrag(x, y);
      }
      return;
    }
    const hit = this.hitTest(x, y);
    if (hit.kind === 'furniture') {
      this.beginMove(hit.uid);
      this.startDrag(x, y);
    }
  }

  private startDrag(x: number, y: number): void {
    const e = this.pending;
    if (!e) return;
    const l = this.layout;
    const fc = (x - l.ox) / l.cw;
    const fr = (y - l.floorTop) / l.ch;
    this.drag = { offC: fc - e.col, offR: fr - e.row };
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.drag || !this.pending || !pointer.isDown) return;
    // A mouse button let go outside the room is never reported to it.
    if (!pointer.wasTouch && (pointer.event as MouseEvent).buttons === 0) {
      this.drag = null;
      return;
    }
    const l = this.layout;
    const def = this.store.content.furniture[this.pending.defId]!;
    const col = Math.round((pointer.x - l.ox) / l.cw - this.drag.offC);
    const row = def.layer === 'wall' ? 0 : Math.round((pointer.y - l.floorTop) / l.ch - this.drag.offR);
    this.setGhostCell(def, col, row);
  }

  private onPointerUp(): void {
    this.drag = null;
  }

  private moveGhostTo(x: number, y: number, centre: boolean): void {
    const e = this.pending;
    if (!e) return;
    const def = this.store.content.furniture[e.defId]!;
    if (def.layer === 'wall') {
      const slot = wallSlotAt(this.layout, this.room, x, y) ?? Math.floor((x - this.layout.ox) / this.layout.cw);
      this.setGhostCell(def, slot - (centre ? Math.floor((def.w - 1) / 2) : 0), 0);
      return;
    }
    const cell = floorCellAt(this.layout, this.room, x, y);
    if (!cell) return;
    this.setGhostCell(def, cell.col - (centre ? Math.floor((def.w - 1) / 2) : 0), cell.row - (centre ? Math.floor((def.h - 1) / 2) : 0));
  }

  private setGhostCell(def: FurnitureDef, col: number, row: number): void {
    const e = this.pending;
    if (!e) return;
    const c = Math.max(0, Math.min(this.room.cols - def.w, col));
    const r = def.layer === 'wall' ? 0 : Math.max(0, Math.min(this.room.rows - def.h, row));
    if (c === e.col && r === e.row) return;
    this.setPending({ ...e, col: c, row: r });
  }

  private findValidSpot(def: FurnitureDef): Cell | null {
    const centreC = (this.room.cols - def.w) / 2;
    const candidates: Cell[] = [];
    const rows = def.layer === 'wall' ? [0] : Array.from({ length: this.room.rows - def.h + 1 }, (_, i) => i);
    for (const row of rows) for (let col = 0; col <= this.room.cols - def.w; col++) candidates.push({ col, row });
    candidates.sort((a, b) => Math.abs(a.col - centreC) + Math.abs(a.row - 3) - (Math.abs(b.col - centreC) + Math.abs(b.row - 3)));
    return candidates.find((c) => validatePlacement(this.room, this.placements, this.store.content, { defId: def.id, ...c }).ok) ?? null;
  }

  private firstFreeNear(target: Cell): Cell {
    let best: Cell = { ...this.room.door };
    let bestD = Infinity;
    for (let r = 0; r < this.room.rows; r++) {
      for (let c = 0; c < this.room.cols; c++) {
        if (this.blocked[r]?.[c]) continue;
        const d = Math.abs(c - target.col) + Math.abs(r - target.row);
        if (d < bestD) {
          bestD = d;
          best = { col: c, row: r };
        }
      }
    }
    return best;
  }
}

export function reasonText(reason: string | undefined): string {
  switch (reason) {
    case 'overlap':
      return "Something's already there";
    case 'blocks_door':
      return 'Keep the doorway clear';
    case 'unreachable':
      return 'That would block a path';
    case 'out_of_bounds':
      return "That doesn't fit there";
    case 'not_in_inventory':
      return 'None left in storage';
    case 'cannot_flip':
      return "This one can't be flipped";
    default:
      return "That can't go there";
  }
}
