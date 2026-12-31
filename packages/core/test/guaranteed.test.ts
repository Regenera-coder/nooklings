import { describe, expect, it } from 'vitest';
import { contentWithSeries2 as c } from '@nooklings/content';
import { applyCommand, deserialize, newGame, parcelOdds, serialize, type GameState } from '@nooklings/core';

const at = (level: number, wallet: Partial<GameState['wallet']> = {}): GameState => {
  const g = newGame(c);
  return { ...g, hearts: c.levels.find((l) => l.level === level)!.hearts, wallet: { ...g.wallet, ...wallet } };
};

describe('the guaranteed first friend', () => {
  it('is still guaranteed after a Furniture Parcel is opened first', () => {
    const first = applyCommand(at(3, { buttons: 500, wishStamps: 1 }), { id: 'a', type: 'open_parcel', poolId: 'first_residents', kind: 'furniture' }, c);
    if (!first.ok) throw new Error(first.error);
    expect(parcelOdds(first.state, c, 'first_residents', 'friend')).toEqual([{ kind: 'resident', id: 'mischi', chance: 1 }]);
    const second = applyCommand(first.state, { id: 'b', type: 'open_parcel', poolId: 'first_residents', kind: 'friend' }, c);
    if (!second.ok) throw new Error(second.error);
    expect(second.state.residents.mischi).toBeDefined();
  });

  it('gives a player who was locked out one more Friend Parcel, once', () => {
    const stuck: GameState = { ...at(20, { wishStamps: 0, mendingThread: 5 }), parcelsOpened: 3, parcelsByPool: { first_residents: 3 } };
    const loaded = deserialize(serialize(stuck), c);
    expect(loaded.wallet.wishStamps).toBe(1);
    expect(deserialize(serialize(loaded), c).wallet.wishStamps).toBe(1);
  });

  it('gives nothing to a player who has not opened a parcel, or already has the friend', () => {
    expect(deserialize(serialize(at(3)), c).wallet.wishStamps).toBe(at(3).wallet.wishStamps);
    const has: GameState = { ...at(5), parcelsOpened: 1, parcelsByPool: { first_residents: 1 } };
    has.residents = { ...has.residents, mischi: { ...has.residents.snug! } };
    expect(deserialize(serialize(has), c).wallet.wishStamps).toBe(0);
  });

  it('never hands out Treats: those can always be baked', () => {
    const s: GameState = { ...at(14, { treats: 1 }), parcelsOpened: 2, parcelsByPool: { teatime: 2 } };
    expect(deserialize(serialize(s), c).wallet.treats).toBe(1);
  });

  it('never pays out Wish Stamps once only Teatime Friends are left to find', () => {
    const late = c.tasks.filter((t) => (t.fromLevel ?? 1) >= 11);
    expect(late.length).toBeGreaterThan(10);
    expect(late.filter((t) => t.reward.wishStamps)).toEqual([]);
  });
});
