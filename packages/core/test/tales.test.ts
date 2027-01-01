import { describe, expect, it } from 'vitest';
import { contentWithSeries2 as content, NOTES, TALES, VOICES } from '@nooklings/content';
import { applyCommand, deserialize, lights, newGame, readySummary, serialize, taleStatus, talesReady, toldFlag, type GameState } from '../src';

const DAY = 86_400_000;
const NOW = 20_000 * DAY + 3_600_000;
const withBond = (bondXp: number): GameState => {
  const s = newGame(content);
  return { ...s, residents: { ...s.residents, snug: { ...s.residents.snug!, bondXp } } };
};
let n = 0;
const hear = (s: GameState, chapter: number, at: number) => applyCommand(s, { id: `h${n++}`, type: 'hear_chapter', residentId: 'snug', chapter, at }, content);

describe('friends’ stories', () => {
  it('opens a part with each Bond level, one a day', () => {
    let s = withBond(0);
    expect(taleStatus(s, content, 'snug', NOW)).toMatchObject({ heard: 0, total: 5, ready: true, needsBond: 1, lit: false });
    expect(talesReady(s, content, NOW)).toEqual(['snug']);
    const first = hear(s, 1, NOW);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    s = first.state;
    expect(first.events).toContainEqual({ type: 'chapter_heard', residentId: 'snug', chapter: 1, lit: false });
    expect(taleStatus(s, content, 'snug', NOW)).toMatchObject({ heard: 1, ready: false, needsBond: 2, tomorrow: false });
    expect(hear(s, 2, NOW + DAY)).toMatchObject({ ok: false, error: 'bond_too_low' });
    s = { ...s, residents: { ...s.residents, snug: { ...s.residents.snug!, bondXp: 21 } } };
    expect(taleStatus(s, content, 'snug', NOW)).toMatchObject({ ready: false, tomorrow: true });
    expect(hear(s, 2, NOW)).toMatchObject({ ok: false, error: 'daily_limit' });
    expect(taleStatus(s, content, 'snug', NOW + DAY)).toMatchObject({ ready: true, tomorrow: false });
  });

  it('turns the light on with the last part, and reading again changes nothing', () => {
    let s = withBond(21);
    for (let c = 1; c <= 5; c++) {
      const res = hear(s, c, NOW + c * DAY);
      if (!res.ok) throw new Error(res.error);
      expect(res.events.find((e) => e.type === 'chapter_heard')).toMatchObject({ lit: c === 5 });
      s = res.state;
    }
    expect(lights(s, content)).toEqual({ on: 1, total: 20, all: false });
    const again = hear(s, 3, NOW + 9 * DAY);
    expect(again.ok && again.state.flags).toEqual(s.flags);
    expect(hear(s, 6, NOW + 9 * DAY)).toMatchObject({ ok: false });
    expect(readySummary(s, content, NOW + 9 * DAY).some((r) => r.kind === 'tales')).toBe(false);
  });

  it('cannot skip ahead, and only friends at home have a story to tell', () => {
    expect(hear(withBond(21), 2, NOW)).toMatchObject({ ok: false });
    expect(taleStatus(withBond(0), content, 'luma', NOW)).toBeNull();
    expect(applyCommand(withBond(0), { id: 'x', type: 'hear_chapter', residentId: 'luma', chapter: 1, at: NOW }, content)).toMatchObject({ ok: false, error: 'not_owned' });
  });

  it('is kept in the save, and older saves open with every story still to hear', () => {
    const told = hear(withBond(3), 1, NOW);
    if (!told.ok) throw new Error(told.error);
    const back = deserialize(serialize(told.state), content);
    expect(back.flags).toContain(toldFlag('snug', 1));
    expect(back.residents.snug!.toldAt).toBe(NOW);
    expect(back).toEqual(told.state);
    expect(taleStatus(deserialize(serialize(withBond(21)), content), content, 'snug', NOW)).toMatchObject({ heard: 0, ready: true });
  });
});

describe('what friends say', () => {
  const ids = Object.keys(content.residents);

  it('gives every friend a whole story, a voice and a note', () => {
    for (const id of ids) {
      expect(TALES[id], id).toHaveLength(5);
      expect(VOICES[id], id).toBeTruthy();
      expect(NOTES[id], id).toBeTruthy();
    }
    expect(Object.keys(TALES).sort()).toEqual([...ids].sort());
  });

  it('keeps lines short enough for a bubble, and stories short enough for the card', () => {
    for (const [id, v] of Object.entries(VOICES)) {
      const lines = [...v.hi, v.morning, v.night, v.love, ...v.play, v.treat, v.sleep, ...v.say, ...v.re, ...Object.values(v.about)];
      for (const l of lines) expect(l.length, `${id}: ${l}`).toBeLessThanOrEqual(56);
      expect(new Set(lines).size, id).toBe(lines.length);
      for (const other of Object.keys(v.about)) expect(ids, `${id} about ${other}`).toContain(other);
    }
    for (const [id, tale] of Object.entries(TALES)) for (const c of tale) expect(c.text.length, `${id}: ${c.title}`).toBeLessThanOrEqual(430);
  });
});
