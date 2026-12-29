import { EX_BY_ID } from '../content/exercises';
import { MUSCLES } from '../content/muscles';
import type { Session } from '../engine/model';
/** Draws a workout summary image (1080×1350, Instagram/WhatsApp friendly) and shares it. */

export interface ShareCard {
  title: string;
  date: string;
  stats: [string, string][];
  muscles: string;
  prs: string[];
  /** One line per exercise: name and best set. */
  lines?: string[];
  level: { n: number; title: string };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function drawCard(c: ShareCard): Promise<Blob> {
  const W = 1080; const H = 1350;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d')!;
  try { await Promise.all([document.fonts?.load('900 80px Rubik'), document.fonts?.load('700 64px Fredoka', 'סט נעים')]); } catch { /* use fallback font */ }
  const font = (w: number, px: number) => `${w} ${px}px Rubik, Arial, sans-serif`;

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#262D58'); bg.addColorStop(1, '#161A36');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // soft gold glow
  const glow = ctx.createRadialGradient(W / 2, 260, 40, W / 2, 260, 520);
  glow.addColorStop(0, 'rgba(255,107,74,.32)'); glow.addColorStop(1, 'rgba(255,107,74,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FF6B4A';
  ctx.font = `700 64px Fredoka, Rubik, Arial, sans-serif`;
  ctx.fillText('סט נעים', W / 2, 120);

  const gold = ctx.createLinearGradient(0, 200, 0, 330);
  gold.addColorStop(0, '#FFE08A'); gold.addColorStop(1, '#FFC72C');
  ctx.fillStyle = gold;
  ctx.font = font(900, 110);
  ctx.fillText(c.title, W / 2, 310);
  ctx.fillStyle = '#aab5d8';
  ctx.font = font(500, 40);
  ctx.fillText(c.date, W / 2, 380);

  const bw = 300; const gap = 30; const x0 = (W - (bw * 3 + gap * 2)) / 2;
  c.stats.slice(0, 3).forEach(([v, l], i) => {
    const x = x0 + (2 - i) * (bw + gap);
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    roundRect(ctx, x, 440, bw, 200, 36); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = font(900, 84);
    ctx.direction = 'ltr'; ctx.fillText(v, x + bw / 2, 550); ctx.direction = 'rtl';
    ctx.fillStyle = '#aab5d8'; ctx.font = font(500, 36);
    ctx.fillText(l, x + bw / 2, 610);
  });

  let y = 720;
  ctx.fillStyle = '#e8ecff'; ctx.font = font(700, 42);
  ctx.fillText(`עבדתי על: ${c.muscles}`, W / 2, y, W - 120);
  y += 80;

  if (c.prs.length) {
    ctx.fillStyle = 'rgba(255,176,32,.15)';
    roundRect(ctx, 90, y, W - 180, 80 + c.prs.slice(0, 3).length * 56, 36); ctx.fill();
    ctx.strokeStyle = '#ffb020'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#ffd25a'; ctx.font = font(900, 46);
    ctx.fillText('🎉 שיאים אישיים חדשים', W / 2, y + 62);
    ctx.fillStyle = '#ffffff'; ctx.font = font(500, 40);
    c.prs.slice(0, 3).forEach((p, i) => ctx.fillText(p, W / 2, y + 122 + i * 56, W - 220));
    y += 120 + c.prs.slice(0, 3).length * 56;
  }

  const room = Math.floor((H - 190 - y) / 62);
  const lines = (c.lines ?? []).slice(0, Math.max(0, room));
  if (lines.length) {
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    roundRect(ctx, 90, y, W - 180, 30 + lines.length * 62, 36); ctx.fill();
    ctx.fillStyle = '#e8ecff'; ctx.font = font(500, 38);
    lines.forEach((l, i) => ctx.fillText(l, W / 2, y + 66 + i * 62, W - 240));
  }

  ctx.fillStyle = '#ffd25a'; ctx.font = font(900, 48);
  ctx.fillText(`רמה ${c.level.n} · ${c.level.title}`, W / 2, H - 110);
  ctx.fillStyle = '#6f7bb0'; ctx.font = font(500, 30);
  ctx.fillText('נבנה עם סט נעים', W / 2, H - 55);

  return new Promise((res) => cv.toBlob((b) => res(b!), 'image/png'));
}

/** Opens the phone's share sheet (WhatsApp, Instagram…) or downloads the image as a fallback. */
export async function shareCard(c: ShareCard): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = await drawCard(c);
  const file = new File([blob], 'set-naim-workout.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: `${c.title} 💪 #בונה_גוף` });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return 'downloaded';
}


/** Builds the share card for a finished session. */
export function cardFor(s: Session, prIds: string[], lv: { n: number; title: string }): ShareCard {
  const done = s.exercises.flatMap((e) => e.sets.filter((x) => x.done).map((x) => ({ ...x, ex: EX_BY_ID[e.exerciseId] })));
  const volume = Math.round(done.reduce((a, x) => a + Math.max(0, x.weight ?? 0) * x.reps, 0));
  const minutes = s.end ? Math.max(1, Math.round((s.end - s.start) / 60000)) : 0;
  const muscles = [...new Set(s.exercises.flatMap((e) => EX_BY_ID[e.exerciseId]?.primary ?? []))].slice(0, 5).map((m) => MUSCLES[m].he).join(' · ');
  return {
    title: s.loose ? 'זזתי היום ✔' : s.light ? 'יום קל ✔' : 'אימון הושלם!',
    date: new Date(s.start).toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' }),
    stats: [
      [String(done.length), 'סטים'],
      s.loose ? [String(s.exercises.length), 'תרגילים'] : [String(minutes), 'דקות'],
      volume > 0 ? [volume.toLocaleString('en-US'), 'ק״ג נפח'] : [String(done.reduce((a, x) => a + x.reps, 0)), 'חזרות'],
    ],
    muscles,
    prs: prIds.map((id) => EX_BY_ID[id]?.he).filter(Boolean),
    lines: s.exercises.filter((e) => e.sets.some((x) => x.done) && EX_BY_ID[e.exerciseId]).map((e) => {
      const ex = EX_BY_ID[e.exerciseId];
      const sets = e.sets.filter((x) => x.done);
      const best = sets.reduce((a, x) => ((x.weight ?? 0) * 100 + x.reps > (a.weight ?? 0) * 100 + a.reps ? x : a), sets[0]);
      // \u2066…\u2069 isolates the numbers so "10×8" isn't flipped inside right-to-left text
      const top = ex.track === 'weight' && best.weight ? `\u2066${best.weight}×${best.reps}\u2069 ק״ג` : `${best.reps} ${ex.hold ? 'שניות' : 'חזרות'}`;
      return `${ex.he}  ·  ${sets.length === 1 ? 'סט אחד' : `${sets.length} סטים`}  ·  ${top}`;
    }),
    level: lv,
  };
}
