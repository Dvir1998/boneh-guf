import type { MuscleId } from './types';

/**
 * Anatomical body map, 200×420 per view. Each path is the figure's LEFT half (viewer's left);
 * the right half is the same path mirrored around x=100.
 * Style reference: Fitbod's recovery map — muscle plates on a softer body, thin gaps between them.
 */

export interface MusclePath { m: MuscleId; d: string }

/** Half silhouette (head to toe), closed along the centre line. */
export const SILHOUETTE_FRONT =
  'M100,6 C88,6 80,15 80,30 C80,42 84,51 90,56 L90,64 C84,70 74,73 64,76 C52,79 44,86 42,98 C40,112 40,124 41,136 ' +
  'C40,150 34,170 31,196 C30,206 29,214 30,222 C28,232 30,244 36,246 C42,246 44,236 44,224 C46,208 50,190 54,170 ' +
  'C56,160 58,150 58,140 L62,124 C64,150 66,176 66,200 C62,214 60,232 61,250 C60,280 62,306 68,326 C66,340 63,360 65,380 ' +
  'C66,392 68,400 68,406 C66,412 72,416 82,414 C86,412 86,406 84,400 C88,384 90,360 88,340 C92,320 96,290 98,262 ' +
  'C99,252 100,246 100,244 Z';
export const SILHOUETTE_BACK = SILHOUETTE_FRONT;

export const FRONT: MusclePath[] = [
  // trapezius seen from the front (slopes beside the neck)
  { m: 'upperBack', d: 'M90,62 C84,68 76,72 68,75 C76,76 84,76 90,74 Z' },
  // front deltoid (inner, borders the chest)
  { m: 'frontDelt', d: 'M68,77 C61,78 56,81 53,87 C55,96 56,105 53,114 C59,108 63,99 65,91 C66,85 68,81 68,77 Z' },
  // side deltoid (outer cap)
  { m: 'sideDelt', d: 'M52,85 C46,88 43,96 43,105 C43,112 45,117 48,121 L51,116 C54,106 54,96 52,85 Z' },
  // pectoralis
  { m: 'chest', d: 'M98,80 L98,118 C90,123 79,124 70,119 C64,114 62,106 63,98 C65,89 70,82 78,80 C86,79 92,79 98,80 Z' },
  // biceps
  { m: 'biceps', d: 'M51,121 C45,127 42,138 43,149 C45,155 50,157 55,153 C58,143 58,131 56,119 Z' },
  // forearm
  { m: 'forearms', d: 'M43,157 C37,167 33,184 33,203 C35,209 40,211 44,207 C48,191 52,176 54,159 Z' },
  // rectus abdominis — four rows of the six/eight-pack
  { m: 'abs', d: 'M87,125 L98,125 L98,143 L87,144 C86,137 86,131 87,125 Z' },
  { m: 'abs', d: 'M87,147 L98,146 L98,165 L87,166 C86,159 86,153 87,147 Z' },
  { m: 'abs', d: 'M87,169 L98,168 L98,187 L88,188 C87,181 87,175 87,169 Z' },
  { m: 'abs', d: 'M88,191 L98,190 L98,212 C94,212 91,208 89,203 C88,199 88,195 88,191 Z' },
  // obliques (grouped with abs)
  { m: 'abs', d: 'M84,127 C77,132 72,145 72,160 C72,176 76,190 84,202 L85,188 C84,168 84,148 84,127 Z' },
  // quadriceps: vastus lateralis + rectus femoris, vastus medialis
  { m: 'quads', d: 'M70,216 C62,234 60,262 63,290 C65,304 69,314 77,321 C81,300 85,270 87,238 C85,226 79,218 70,216 Z' },
  { m: 'quads', d: 'M89,240 C89,264 87,292 84,316 C90,321 96,317 97,307 C99,285 98,258 96,238 C94,233 91,234 89,240 Z' },
  // adductors: inner thigh, between the quads and the centre line
  { m: 'adductors', d: 'M90,216 C94,218 97,223 98,229 L98,251 C96,247 93,242 89,237 C88,229 88,222 90,216 Z' },
  // lower leg from the front: tibialis + the inner head of the calf
  { m: 'calves', d: 'M69,341 C64,356 64,375 68,392 C70,397 75,398 77,394 C78,378 78,358 76,342 C74,338 71,338 69,341 Z' },
  { m: 'calves', d: 'M79,343 C84,352 87,368 86,388 C85,394 81,395 80,391 C79,376 79,358 79,343 Z' },
];

export const BACK: MusclePath[] = [
  // trapezius (upper + middle) and rhomboids
  { m: 'upperBack', d: 'M90,58 C86,64 78,70 70,74 C66,76 64,78 63,80 C72,82 82,88 89,98 C94,106 97,116 99,126 L99,58 Z' },
  // teres major / infraspinatus (grouped with upper back)
  { m: 'upperBack', d: 'M64,85 C70,92 76,100 81,110 C78,112 74,113 71,112 C66,105 62,96 60,88 Z' },
  // rear deltoid
  { m: 'rearDelt', d: 'M61,79 C54,79 48,83 45,91 C50,94 56,96 61,97 C63,91 63,85 61,79 Z' },
  // side deltoid from behind
  { m: 'sideDelt', d: 'M44,94 C42,101 42,110 45,118 C49,113 53,106 57,99 Z' },
  // latissimus dorsi
  { m: 'lats', d: 'M67,112 C63,125 64,143 69,159 C75,175 83,187 91,195 L97,170 C95,152 91,135 84,121 C79,115 73,112 67,112 Z' },
  // triceps
  { m: 'triceps', d: 'M48,121 C42,129 40,142 42,153 C46,157 52,157 56,151 C58,139 58,128 56,117 Z' },
  // forearm (extensors)
  { m: 'forearms', d: 'M43,157 C37,167 33,184 33,203 C35,209 40,211 44,207 C48,191 52,176 54,159 Z' },
  // gluteus maximus
  { m: 'glutes', d: 'M99,206 C90,204 78,207 70,215 C64,225 64,241 70,251 C78,259 90,261 99,257 Z' },
  // hamstrings: biceps femoris, semitendinosus
  { m: 'hamstrings', d: 'M68,258 C64,280 64,304 70,325 L81,327 C83,304 83,282 81,262 Z' },
  { m: 'hamstrings', d: 'M84,263 C88,284 90,306 88,326 L96,325 C98,304 98,282 96,262 Z' },
  // gastrocnemius (two heads)
  { m: 'calves', d: 'M70,338 C64,350 64,367 69,381 C72,387 78,388 80,381 C80,364 79,350 77,338 Z' },
  { m: 'calves', d: 'M81,339 C87,347 89,362 87,377 C86,383 83,384 82,379 C82,365 81,351 81,339 Z' },
];

/** Where to put the percentage label for each muscle on each view (left side only). */
export const LABEL_AT: Partial<Record<MuscleId, { v: 'front' | 'back'; x: number; y: number }>> = {
  chest: { v: 'front', x: 82, y: 102 },
  abs: { v: 'front', x: 92, y: 158 },
  quads: { v: 'front', x: 76, y: 270 },
  biceps: { v: 'front', x: 50, y: 138 },
  lats: { v: 'back', x: 80, y: 150 },
  glutes: { v: 'back', x: 84, y: 232 },
  hamstrings: { v: 'back', x: 80, y: 292 },
};
