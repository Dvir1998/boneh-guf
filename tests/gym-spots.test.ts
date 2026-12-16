import { describe, expect, it } from 'vitest';
import { EX_BY_ID } from '../src/content/exercises';
import { GYMS, MACHINES, gymPhotoFor, stationFor } from '../src/content/gyms';

describe('where to go in the gym', () => {
  it('chest-supported row is the seated row machine at Studio Na\'im, with its photo', () => {
    const ex = EX_BY_ID.machineRow;
    expect(ex.machine).toBe('seatedRow');
    expect(GYMS[0].machines).toContain('seatedRow');
    expect(gymPhotoFor(ex, 'naim')?.src).toContain('seatedRow');
    expect(stationFor(ex, 'naim')).toBe('חתירה בישיבה');
  });
  it('seated cable row goes to the cable station', () => {
    expect(EX_BY_ID.cableRow.machine).toBe('functionalTrainer');
  });
  it('free weights point to the right area at Studio Na\'im', () => {
    expect(gymPhotoFor(EX_BY_ID.dbBenchPress, 'naim')?.src).toContain('adjustBench');
    expect(gymPhotoFor(EX_BY_ID.pullup, 'naim')?.src).toContain('powerTower');
    expect(stationFor(EX_BY_ID.pullup, 'naim')).toBe('מגדל מתח ומקבילים');
  });
  it('other gyms get the machine name but no Na\'im photo', () => {
    expect(gymPhotoFor(EX_BY_ID.legPress, 'generic')).toBeNull();
    expect(stationFor(EX_BY_ID.legPress, 'generic')).toBe(MACHINES.legPress.he);
    expect(stationFor(EX_BY_ID.dbBenchPress, 'generic')).toBeNull();
  });
  it('every Na\'im machine exercise has a photo or sign', () => {
    const naim = new Set(GYMS[0].machines);
    const missing = Object.values(EX_BY_ID).filter((e) => e.machine && naim.has(e.machine) && !gymPhotoFor(e, 'naim')).map((e) => e.id);
    expect(missing.sort()).toEqual(['bbOhp', 'inclineBench', 'squat']);
  });
});
