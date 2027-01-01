import { VOICES, type Voice } from '@nooklings/content';
import { happyStatus, type Content, type GameState } from '@nooklings/core';

/** Which words a friend says, and when. The bubble they appear in is in talk.ts. */
export type Moment = 'tap' | 'play' | 'treat' | 'hello' | 'aside';

export interface Setting {
  state: GameState;
  content: Content;
  hour: number;
  /** Everyone in the room right now. */
  here: string[];
  asleep: boolean;
}

/** What a friend could say at this moment, best-fitting lines included more than once. */
export function linesFor(id: string, moment: Moment, at: Setting): string[] {
  const v = VOICES[id];
  if (!v) return [];
  if (at.asleep) return moment === 'aside' ? [] : [v.sleep];
  if (moment === 'play') return v.play;
  if (moment === 'treat') return [v.treat];
  const out = moment === 'aside' ? [] : [...v.hi];
  if (at.hour >= 5 && at.hour < 10) out.push(v.morning);
  if (at.hour >= 20 || at.hour < 5) out.push(v.night);
  if (happyStatus(at.state, at.content, id)?.happy) out.push(v.love);
  if (moment !== 'hello') for (const other of at.here) if (v.about[other]) out.push(v.about[other]);
  return out;
}

/** One of these, but not the one this friend said last time. */
export function pickLine(lines: readonly string[], last: string | undefined, roll = Math.random()): string | null {
  const fresh = lines.length > 1 ? lines.filter((l) => l !== last) : lines;
  return fresh[Math.floor(roll * fresh.length)] ?? null;
}

export function voiceOf(id: string): Voice | null {
  return VOICES[id] ?? null;
}
