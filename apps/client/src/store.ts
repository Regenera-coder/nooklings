import {
  SAVE_VERSION,
  applyCommand,
  deserialize,
  levelFor,
  newGame,
  serialize,
  settleClock,
  type Command,
  type CommandError,
  type Content,
  type GameEvent,
  type GameState,
} from '@nooklings/core';
import type { SaveCopies, SaveStore } from './save/saveStore';

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type CommandInput = DistributiveOmit<Command, 'id'>;
type Listener = (state: GameState, events: GameEvent[]) => void;

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function versionOf(text: string): number {
  try {
    const v = (JSON.parse(text) as { version?: unknown }).version;
    return typeof v === 'number' ? v : 0;
  } catch {
    return 0;
  }
}

/** A save with nothing in it worth keeping: the first level, no task finished, nothing bought, only the starting friend. */
export function isFreshGame(s: GameState, content: Content): boolean {
  return levelFor(s.hearts, content) <= 1 && s.claimedTasks.length === 0 && s.craftedRecipes.length === 0 && s.parcelsOpened === 0 && Object.keys(s.residents).length <= content.starter.residents.length;
}

/** Holds the current game state, runs commands through the shared rules and autosaves. */
export class GameStore {
  private current: GameState;
  private listeners = new Set<Listener>();
  /** What this page last read or wrote. Anything else in storage was put there by another page. */
  private known: string | null = null;
  /** Another page saved with a newer version of the game: this page no longer writes anything. */
  private outdated = false;
  onNewer: (() => void) | null = null;
  /** The save could not be read and the game had to begin again: cloud save must not send this empty home up. */
  readonly startedOver: boolean;

  constructor(
    readonly content: Content,
    private readonly saves: SaveStore,
    private readonly copies: SaveCopies | null = null,
    private readonly now: () => number = () => Date.now(),
  ) {
    const opened = this.open(saves.load());
    this.current = opened.state;
    this.startedOver = opened.startedOver;
    this.write();
  }

  /** The best save there is: the current one, one put aside earlier that this version can read, or the last good copy. */
  private open(text: string | null): { state: GameState; startedOver: boolean } {
    const read = (t: string | null): GameState | null => {
      if (!t) return null;
      try {
        return settleClock(deserialize(t, this.content), this.content, this.now());
      } catch (err) {
        console.warn('A save could not be read', err);
        return null;
      }
    };
    const main = read(text);
    if (main && !isFreshGame(main, this.content)) {
      this.copies?.keepGood(text!);
      return { state: main, startedOver: false };
    }
    // Something is there that this version cannot read (damaged, or made by a newer version): keep it, untouched.
    if (text && !main) this.copies?.setAside(text);
    const aside = this.copies?.aside() ?? null;
    const rescued = aside && aside !== text ? read(aside) : null;
    if (rescued) {
      this.copies?.dropAside();
      return { state: rescued, startedOver: false };
    }
    if (text && !main) {
      const good = read(this.copies?.lastGood() ?? null);
      return { state: good ?? newGame(this.content), startedOver: true };
    }
    return { state: main ?? newGame(this.content), startedOver: !text };
  }

  private write(): void {
    this.known = serialize(this.current);
    this.saves.save(this.known);
  }

  /**
   * Another page (a browser tab beside the installed game, say) may have played on: take its progress in before doing
   * anything here, so the older page never writes over the newer one.
   */
  catchUp(): void {
    const text = this.saves.load();
    if (!text || text === this.known) return;
    if (versionOf(text) > SAVE_VERSION) {
      // Written by a newer version of the game: step aside rather than write an older save over it.
      this.outdated = true;
      this.onNewer?.();
      return;
    }
    try {
      this.current = deserialize(text, this.content);
      this.known = text;
    } catch {
      return;
    }
    for (const l of this.listeners) l(this.current, []);
  }

  /** Put right anything started while the phone's clock was wrong. */
  settle(): void {
    if (this.outdated) return;
    const next = settleClock(this.current, this.content, this.now());
    if (next === this.current) return;
    this.current = next;
    this.write();
    for (const l of this.listeners) l(this.current, []);
  }

  get state(): GameState {
    return this.current;
  }

  dispatch(input: CommandInput): { ok: true; events: GameEvent[] } | { ok: false; error: CommandError } {
    this.catchUp();
    if (this.outdated) return { ok: false, error: 'not_ready' };
    const cmd = { ...input, id: newId() } as Command;
    const res = applyCommand(this.current, cmd, this.content);
    if (!res.ok) return res;
    if (!res.duplicate) {
      this.current = res.state;
      this.write();
      for (const l of this.listeners) l(res.state, res.events);
    }
    return { ok: true, events: res.events };
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Replace the whole game with another save (used when a cloud save is brought down). Throws if it cannot be read. */
  load(text: string): void {
    this.current = settleClock(deserialize(text, this.content), this.content, this.now());
    this.write();
    for (const l of this.listeners) l(this.current, []);
  }

  /** The current game as save text. */
  snapshot(): string {
    return serialize(this.current);
  }

  reset(): void {
    this.current = newGame(this.content);
    this.write();
    for (const l of this.listeners) l(this.current, []);
  }
}
