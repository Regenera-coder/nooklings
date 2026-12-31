import { describe, expect, it } from 'vitest';
import { contentWithSeries2 as content } from '@nooklings/content';
import { newGame, serialize } from '@nooklings/core';
import type { SaveCopies, SaveStore } from '../src/save/saveStore';
import { GameStore, isFreshGame } from '../src/store';

/** Browser storage shared by every page that opens the game. */
class Shelf implements SaveStore, SaveCopies {
  main: string | null = null;
  good: string | null = null;
  put: string | null = null;
  load() { return this.main; }
  save(t: string) { this.main = t; }
  clear() { this.main = null; }
  lastGood() { return this.good; }
  keepGood(t: string) { this.good = t; }
  setAside(t: string) { this.put = t; }
  aside() { return this.put; }
  dropAside() { this.put = null; }
}

const NOW = 1_800_000_000_000;
const H = 3_600_000;
const open = (shelf: Shelf, now = NOW) => new GameStore(content, shelf, shelf, () => now);
const played = (hearts = 300, extra: object = {}) => serialize({ ...newGame(content), hearts, claimedTasks: ['cozy'], ...extra });

describe('opening the save', () => {
  it('keeps a save it cannot read, and brings back the last good copy', () => {
    const shelf = new Shelf();
    shelf.main = played();
    open(shelf);
    shelf.main = '{"version":14,"hea';
    const again = open(shelf);
    expect(again.state.hearts).toBe(300);
    expect(again.startedOver).toBe(true); // cloud save must check before sending this copy up
    expect(shelf.put).toBe('{"version":14,"hea');
  });

  it('puts a save from a newer version aside untouched, and picks it up again once it can be read', () => {
    const shelf = new Shelf();
    const newer = played(500, { version: 99 });
    shelf.main = newer;
    const old = open(shelf);
    expect(isFreshGame(old.state, content)).toBe(true);
    expect(old.startedOver).toBe(true);
    expect(shelf.put).toBe(newer);
    // The game is updated: the save that was put aside can be read now.
    shelf.put = played(500);
    const updated = open(shelf);
    expect(updated.state.hearts).toBe(500);
    expect(updated.startedOver).toBe(false);
    expect(shelf.put).toBeNull();
  });

  it('says it started over when the save has gone missing', () => {
    expect(open(new Shelf()).startedOver).toBe(true);
    const shelf = new Shelf();
    shelf.main = played();
    expect(open(shelf).startedOver).toBe(false);
  });

  it('counts a new game with only the daily gift in it as fresh', () => {
    const shelf = new Shelf();
    const store = open(shelf);
    expect(store.dispatch({ type: 'claim_daily_gift', at: NOW }).ok).toBe(true);
    expect(store.state.hearts).toBeGreaterThan(0);
    expect(isFreshGame(store.state, content)).toBe(true);
  });
});

describe('two pages open at once', () => {
  it('takes in what the other page did before doing anything itself', () => {
    const shelf = new Shelf();
    shelf.main = played();
    const a = open(shelf);
    const b = open(shelf);
    expect(b.dispatch({ type: 'gather', spotId: 'berry_bush', at: NOW }).ok).toBe(true);
    const buttons = b.state.wallet.buttons;
    expect(a.dispatch({ type: 'gather', spotId: 'woodpile', at: NOW }).ok).toBe(true);
    expect(a.state.wallet.buttons).toBe(buttons);
    expect(JSON.parse(shelf.main!).wallet.buttons).toBe(buttons);
  });
});

describe('another page on a newer version of the game', () => {
  it('steps aside instead of writing an older save over the newer one', () => {
    const shelf = new Shelf();
    shelf.main = played();
    const old = open(shelf);
    let told = 0;
    old.onNewer = () => { told++; };
    const newer = played(400, { version: 99 });
    shelf.main = newer;
    expect(old.dispatch({ type: 'gather', spotId: 'woodpile', at: NOW }).ok).toBe(false);
    old.settle();
    expect(shelf.main).toBe(newer);
    expect(told).toBeGreaterThan(0);
  });
});

describe('a phone clock that was wrong', () => {
  it('sets things started in the future going again from now', () => {
    const shelf = new Shelf();
    const later = NOW + 300 * 24 * H;
    shelf.main = played(300, {
      purchases: ['sunroom:open', 'yard:expand'],
      expeditions: [{ routeId: 'meadow', residentId: 'snug', startAt: later, endAt: later + H }],
      gatherReadyAt: { berry_bush: later + 4 * H },
      research: { levels: {}, active: { studyId: 'quick_paws', level: 1, startAt: later, endAt: later + H } },
      residents: { snug: { bondXp: 5, form: 'original', lastPlayAt: later, playsToday: 1, room: 'living_room', costume: null, treatDay: 0 } },
    });
    const s = open(shelf).state;
    expect(s.expeditions[0]!.endAt).toBe(NOW + H);
    expect(s.research.active!.endAt).toBe(NOW + H);
    expect(s.gatherReadyAt.berry_bush).toBeLessThanOrEqual(NOW + 4 * H);
    expect(s.residents.snug!.lastPlayAt).toBe(NOW);
    expect(s.residents.snug!.bondXp).toBe(5);
  });

  it('leaves everything alone when the clock is right', () => {
    const shelf = new Shelf();
    const trip = { routeId: 'meadow', residentId: 'snug', startAt: NOW - 1000, endAt: NOW + H };
    shelf.main = played(300, { expeditions: [trip], gatherReadyAt: { berry_bush: NOW + 3 * H } });
    const s = open(shelf).state;
    expect(s.expeditions[0]).toEqual(trip);
    expect(s.gatherReadyAt.berry_bush).toBe(NOW + 3 * H);
  });
});
