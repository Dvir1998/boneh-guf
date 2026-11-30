import { GYMS } from '../content/gyms';
import type { Profile } from '../engine/model';
import { GYM_EQUIP } from '../screens/Onboarding';

export function applyGym(p: Profile, gymId: string): Profile {
  const g = GYMS.find((x) => x.id === gymId) ?? GYMS[1];
  return { ...p, gymId: g.id, gymMachines: g.machines, gymEquip: GYM_EQUIP };
}

export const gymName = (p: Profile) => GYMS.find((g) => g.id === p.gymId)?.he ?? 'חדר הכושר';
