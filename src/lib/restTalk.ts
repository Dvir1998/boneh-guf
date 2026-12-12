/**
 * The coach's rest-time show: what to say, when to deliver the punchline, and which pose to strike.
 * Pure functions (tested) + a small hook that runs them on the rest clock.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CoachId } from '../content/coaches';
import type { Exercise } from '../content/types';
import { FACTS, JOKES, PERSONA, TIPS, type Talk, type TalkKind } from '../content/restTalk';
import type { Pose } from './coach';

type Kind = TalkKind | 'move';
/** How each coach mixes the show: Moti and Lia joke more, Alon and Raz teach more, Tsvika barks orders. */
export const MIX: Record<CoachId, Record<Kind, number>> = {
  moti: { joke: 0.55, fact: 0.1, tip: 0.08, persona: 0.17, move: 0.1 },
  lia: { joke: 0.45, fact: 0.15, tip: 0.08, persona: 0.17, move: 0.15 },
  shaked: { joke: 0.32, fact: 0.15, tip: 0.13, persona: 0.25, move: 0.15 },
  noa: { joke: 0.25, fact: 0.15, tip: 0.15, persona: 0.3, move: 0.15 },
  tsvika: { joke: 0.2, fact: 0.1, tip: 0.25, persona: 0.3, move: 0.15 },
  alon: { joke: 0.15, fact: 0.3, tip: 0.22, persona: 0.13, move: 0.2 },
  raz: { joke: 0.2, fact: 0.25, tip: 0.3, persona: 0.15, move: 0.1 },
};

const POOLS: Record<TalkKind, (c: CoachId) => Talk[]> = { joke: () => JOKES, fact: () => FACTS, tip: () => TIPS, persona: (c) => PERSONA[c] };

/** A line about the exercise that comes next: one of its common mistakes, or one of its key steps. */
export function moveTalk(ex: Exercise | null | undefined, n: number): Talk | null {
  if (!ex) return null;
  const opts = [
    ...ex.mistakes.map((m, i) => ({ id: `m${ex.id}${i}`, kind: 'tip' as const, text: `⚠️ ב${ex.he}, הטעות הנפוצה: ${m}` })),
    ...ex.steps.slice(0, 2).map((s, i) => ({ id: `s${ex.id}${i}`, kind: 'tip' as const, text: `🎯 ב${ex.he}: ${s}` })),
  ];
  return opts.length ? opts[Math.abs(n) % opts.length] : null;
}

/** Pick the next line: kind by the coach's mix, then a line not seen lately (the pool refills once used up). */
export function pickTalk(coach: CoachId, seen: Set<string>, rnd: () => number, move: Talk | null, avoid?: TalkKind): Talk {
  const mix = MIX[coach] ?? MIX.alon;
  const roll = (): Kind => {
    let r = rnd() * Object.values(mix).reduce((a, b) => a + b, 0);
    for (const [k, w] of Object.entries(mix) as [Kind, number][]) { if ((r -= w) <= 0) return k; }
    return 'joke';
  };
  let kind = roll();
  if (kind === avoid && kind !== 'joke') kind = roll(); // variety: the same kind twice in a row only if the dice insist
  if (kind === 'move') {
    if (move && !seen.has(move.id)) return move;
    kind = 'tip'; // no fresh word about the next exercise: a tip keeps the coach's mix honest

  }
  const pool = POOLS[kind](coach);
  let fresh = pool.filter((t) => !seen.has(t.id));
  if (!fresh.length) { pool.forEach((t) => seen.delete(t.id)); fresh = pool; }
  return fresh[Math.floor(rnd() * fresh.length) % fresh.length];
}

export const BEAT = 9; // seconds per line
export const OPEN = 4; // the opening rest cue stays this long
export const PUNCH_AT = 3.2; // seconds into a joke before the punchline
const CYCLE: Pose[] = ['water', 'stretch', 'encourage', 'count', 'rest'];
const MOOD: Record<Pose, string> = { water: 'c-sip', stretch: 'c-sway', encourage: 'c-hop', count: 'c-nod', rest: 'c-breathe', celebrate: 'c-laugh' };

export interface Show { beat: number; pose: Pose; mood: string; showPunch: boolean; ready: boolean }

/** Where the show is at `t` seconds into a rest with `left` seconds to go. beat -1 = the opening cue. */
export function showAt(t: number, left: number, isJoke: (beat: number) => boolean): Show {
  if (left <= 10 && t > OPEN) return { beat: -2, pose: 'encourage', mood: 'c-hop', showPunch: false, ready: true };
  if (t < OPEN) return { beat: -1, pose: 'rest', mood: 'c-breathe', showPunch: false, ready: false };
  const beat = Math.floor((t - OPEN) / BEAT);
  const into = (t - OPEN) % BEAT;
  const joke = isJoke(beat);
  const showPunch = joke && into >= PUNCH_AT;
  if (showPunch && into < PUNCH_AT + 1.6) return { beat, pose: 'celebrate', mood: 'c-laugh', showPunch, ready: false };
  const pose = CYCLE[beat % CYCLE.length];
  return { beat, pose, mood: MOOD[pose], showPunch, ready: false };
}

const SEEN_KEY = 'naim-talk-seen';
function loadSeen(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]')); } catch { return new Set(); }
}
function saveSeen(s: Set<string>) {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...s].slice(-150))); } catch { /* private mode */ }
}

/** Runs the show while resting. Returns null when not resting (the caller keeps its own lines). */
export function useRestShow(resting: boolean, left: number, coach: CoachId, next: Exercise | null) {
  const startRef = useRef<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const lines = useRef<Talk[]>([]);
  const seen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!resting) { startRef.current = null; lines.current = []; return; }
    startRef.current ??= Date.now();
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [resting]);
  const t = startRef.current ? (now - startRef.current) / 1000 : 0;
  const lineFor = (beat: number): Talk => {
    seen.current ??= loadSeen();
    while (lines.current.length <= beat) {
      const talk = pickTalk(coach, seen.current, Math.random, moveTalk(next, lines.current.length + Date.now()), lines.current[lines.current.length - 1]?.kind);
      seen.current.add(talk.id);
      lines.current.push(talk);
      saveSeen(seen.current);
    }
    return lines.current[beat];
  };
  const show = useMemo(() => (resting ? showAt(t, left, (b) => b >= 0 && lineFor(b).kind === 'joke') : null), [resting, Math.floor(t * 4), left]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!show) return null;
  const talk = show.beat >= 0 ? lineFor(show.beat) : null;
  return { ...show, talk };
}
