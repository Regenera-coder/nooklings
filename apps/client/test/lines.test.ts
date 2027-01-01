import { describe, expect, it } from 'vitest';
import { contentWithSeries2 as content, VOICES } from '@nooklings/content';
import { newGame } from '@nooklings/core';
import { linesFor, pickLine } from '../src/game/lines';

const at = (more: Partial<Parameters<typeof linesFor>[2]> = {}) => ({ state: newGame(content), content, hour: 13, here: [], asleep: false, ...more });

describe('what a friend says', () => {
  it('fits the hour, the company and whether they are asleep', () => {
    const v = VOICES.snug!;
    expect(linesFor('snug', 'tap', at())).toEqual(v.hi);
    expect(linesFor('snug', 'tap', at({ hour: 7 }))).toContain(v.morning);
    expect(linesFor('snug', 'tap', at({ hour: 22 }))).toContain(v.night);
    expect(linesFor('snug', 'tap', at({ here: ['tinker'] }))).toContain(v.about.tinker);
    expect(linesFor('snug', 'tap', at({ asleep: true }))).toEqual([v.sleep]);
    expect(linesFor('snug', 'aside', at({ asleep: true }))).toEqual([]);
    expect(linesFor('snug', 'aside', at({ hour: 13 }))).toEqual([]);
    expect(linesFor('nobody', 'tap', at())).toEqual([]);
  });

  it('does not say the same thing twice running', () => {
    for (const roll of [0, 0.3, 0.6, 0.999]) expect(pickLine(['a', 'b', 'c'], 'b', roll)).not.toBe('b');
    expect(pickLine(['only'], 'only', 0.5)).toBe('only');
    expect(pickLine([], undefined, 0.5)).toBeNull();
  });
});
