import { describe, expect, it } from 'vitest';
import { content as c } from '@nooklings/content';
import { applyCommand, conditionMet, newGame, taskProgress, type GameState } from '@nooklings/core';

const base = newGame(c);
const friend = (room: string) => ({ ...base.residents.snug!, room });
const s: GameState = { ...base, residents: { snug: friend('living_room'), tinker: friend('sunroom'), mischi: friend('living_room') }, residentOrder: ['snug', 'tinker', 'mischi'] };

describe('swapping rooms', () => {
  it('trades the rooms of two friends and says so for both', () => {
    const res = applyCommand(s, { id: 'a', type: 'swap_residents', residentId: 'snug', withId: 'tinker' }, c);
    if (!res.ok) throw new Error(res.error);
    expect(res.state.residents.snug!.room).toBe('sunroom');
    expect(res.state.residents.tinker!.room).toBe('living_room');
    expect(res.events.filter((e) => e.type === 'resident_moved')).toHaveLength(2);
  });

  it('refuses friends who share a room or are not home yet', () => {
    expect(applyCommand(s, { id: 'b', type: 'swap_residents', residentId: 'snug', withId: 'mischi' }, c)).toMatchObject({ ok: false, error: 'already_done' });
    expect(applyCommand(s, { id: 'c', type: 'swap_residents', residentId: 'snug', withId: 'luma' }, c)).toMatchObject({ ok: false, error: 'not_owned' });
  });
});

describe('task progress', () => {
  it('counts towards the goal and never past it, in step with the rule that finishes the task', () => {
    const goal = { kind: 'gathered', count: 3 } as const;
    expect(taskProgress({ ...s, gatherCount: 2 }, c, goal)).toEqual({ have: 2, need: 3 });
    expect(taskProgress({ ...s, gatherCount: 9 }, c, goal)).toEqual({ have: 3, need: 3 });
    for (const t of c.tasks) {
      const p = taskProgress(s, c, t.condition);
      if (p) expect(p.have >= p.need).toBe(conditionMet(s, c, t.condition));
    }
  });
});
