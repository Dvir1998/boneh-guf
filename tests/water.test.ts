import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { db } from '../src/data/db';
import { addGlass, glassesHe } from '../src/lib/water';
import { nutritionDay } from '../src/engine/timing';

describe('a glass of water mid-workout', () => {
  it('adds 250 ml to the same counter as the nutrition screen, and undo takes exactly one glass back', async () => {
    const d = nutritionDay();
    await db.water.put({ date: d, ml: 500 });
    const a = await addGlass();
    expect(a.ml).toBe(750);
    expect((await db.water.get(d))?.ml).toBe(750);
    const b = await addGlass();
    expect(b.ml).toBe(1000);
    await a.undo(); // undoing an older tap still removes one glass, never resets past taps
    expect((await db.water.get(d))?.ml).toBe(750);
  });
  it('starts from nothing and never goes below zero', async () => {
    await db.water.delete(nutritionDay());
    const a = await addGlass();
    expect(a.ml).toBe(250);
    await a.undo(); await a.undo();
    expect((await db.water.get(nutritionDay()))?.ml).toBe(0);
  });
  it('Hebrew count', () => {
    expect(glassesHe(250)).toBe('כוס אחת');
    expect(glassesHe(750)).toBe('3 כוסות');
  });
});
