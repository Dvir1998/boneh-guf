import { GYMS } from '../content/gyms';
import type { Profile } from '../engine/model';
import type { MachineId } from '../content/types';
import { GYM_EQUIP } from '../screens/Onboarding';

export function applyGym(p: Profile, gymId: string): Profile {
  const g = GYMS.find((x) => x.id === gymId) ?? GYMS[1];
  return { ...p, gymId: g.id, gymMachines: g.machines, gymEquip: GYM_EQUIP, gymPresetSeen: g.machines ?? undefined };
}

export const gymName = (p: Profile) => GYMS.find((g) => g.id === p.gymId)?.he ?? 'חדר הכושר';

/** Machines added to a gym preset after launch — profiles made before get them once. */
const ADDED_LATER: Record<string, MachineId[]> = { naim: ['abBench'], generic: ['abBench'] };

/**
 * Add machines that joined the user's gym preset since they last synced, without
 * re-adding ones they switched off themselves. Returns null when nothing changed.
 */
export function syncGymPreset(p: Profile): Profile | null {
  const g = GYMS.find((x) => x.id === p.gymId);
  if (!g?.machines) return null;
  // older "other gym" profiles had no list (= everything) → make it an editable list
  if (!p.gymMachines) return { ...p, gymMachines: [...g.machines], gymPresetSeen: [...g.machines] };
  const seen = p.gymPresetSeen ?? g.machines.filter((m) => !(ADDED_LATER[g.id] ?? []).includes(m));
  const fresh = g.machines.filter((m) => !seen.includes(m) && !p.gymMachines!.includes(m));
  if (!fresh.length && p.gymPresetSeen && p.gymPresetSeen.length === g.machines.length) return null;
  return { ...p, gymMachines: [...p.gymMachines, ...fresh], gymPresetSeen: [...g.machines] };
}
