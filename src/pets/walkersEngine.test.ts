import { describe, expect, it } from 'vitest';
import { WalkersEngine } from './walkersEngine';
import type { WalkersPackIndexEntry } from './walkersPack';

const world = { width: 800, height: 200 };
const entries: WalkersPackIndexEntry[] = [
  { generation: 'gen1', species: 'pikachu' },
  { generation: 'gen1', species: 'bulbasaur' },
  { generation: 'gen1', species: 'charmander' },
  { generation: 'gen1', species: 'squirtle' },
];

describe('WalkersEngine spawn strategy', () => {
  it('keeps three bottom walkers apart when shrinking from a desktop to a phone', () => {
    const engine = new WalkersEngine({
      playgroundHeightPx: 150,
      speedPxPerSec: 50,
      spriteSizePx: 48,
      spreadAlongBottom: true,
    });
    const walkers = engine.spawnFromEntries(3, entries, world, 'uniqueThenCycle');
    engine.setWalkers(walkers);
    engine.tick(0, world);
    let time = 0;
    for (const width of [1440, 320, 390, 1024]) {
      for (let frame = 0; frame < 180; frame++) {
        engine.tick((time += 50), { width, height: 100 });
        for (const [i, w] of walkers.entries()) {
          expect(w.x).toBeGreaterThanOrEqual(0);
          expect(w.x + 48).toBeLessThanOrEqual(width);
          expect(w.y).toBe(52);
          if (i > 0) expect(w.x - walkers[i - 1].x).toBeGreaterThanOrEqual(55);
        }
      }
    }
  });

  it('leaves an interactive walker where the user is dragging it', () => {
    const engine = new WalkersEngine({
      playgroundHeightPx: 150,
      speedPxPerSec: 50,
      spriteSizePx: 48,
    });
    const walkers = engine.spawnFromEntries(3, entries, world);
    engine.setWalkers(walkers);
    Object.assign(walkers[0], { dragging: true, x: 679, y: 43 });
    engine.tick(0, world);
    engine.tick(50, world);
    expect(walkers[0]).toMatchObject({ x: 679, y: 43 });
    engine.tick(100, { width: 320, height: 80 });
    expect(walkers[0]).toMatchObject({ dragging: true, x: 272, y: 32 });
  });

  it('spawns selected species without duplicates when count matches chosen size', () => {
    const engine = new WalkersEngine({
      playgroundHeightPx: 150,
      speedPxPerSec: 50,
      spriteSizePx: 48,
    });

    const spawned = engine.spawnFromEntries(4, entries, world, 'uniqueThenCycle');
    expect(spawned.map((w) => w.species)).toEqual([
      'pikachu',
      'bulbasaur',
      'charmander',
      'squirtle',
    ]);
  });

  it('cycles chosen species order only after exhausting unique entries', () => {
    const engine = new WalkersEngine({
      playgroundHeightPx: 150,
      speedPxPerSec: 50,
      spriteSizePx: 48,
    });

    const spawned = engine.spawnFromEntries(6, entries, world, 'uniqueThenCycle');
    expect(spawned.map((w) => w.species)).toEqual([
      'pikachu',
      'bulbasaur',
      'charmander',
      'squirtle',
      'pikachu',
      'bulbasaur',
    ]);
  });
});
