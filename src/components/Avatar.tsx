import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import type { Profile } from '../engine/model';
import { compressImage } from '../lib/image';
import { NaimCat } from './Credits';
import { Sheet } from './ui';

/**
 * Profile picture. Stored on the profile as either a small JPEG data URL (own photo)
 * or "av:<id>" (one of the built-in avatars). No avatar → the first letter of the name.
 */

type Hair = 'short' | 'buzz' | 'curly' | 'quiff' | 'long' | 'ponytail' | 'bun' | 'bob' | 'bald' | 'hijab';
interface Look { skin: string; hair: Hair; hairColor: string; beard?: 'stubble' | 'full'; kippah?: string; bg: string; shirt: string; cap?: string }

const SK = { l: '#F6D2B8', m: '#E7B48F', t: '#C98E63', d: '#8D5A3B' };
const HC = { black: '#2B1E18', brown: '#5A3A24', blond: '#D7A54E', ginger: '#B3542A', gray: '#9C9C9C' };

export const AVATARS: Record<string, Look | 'alon' | 'noa' | 'cat'> = {
  alon: 'alon', noa: 'noa', cat: 'cat',
  a1: { skin: SK.m, hair: 'short', hairColor: HC.black, beard: 'stubble', bg: '#FFD9B4', shirt: '#1F2A52' },
  a2: { skin: SK.l, hair: 'quiff', hairColor: HC.brown, bg: '#CDE6F7', shirt: '#FF9A3D' },
  a3: { skin: SK.t, hair: 'curly', hairColor: HC.black, beard: 'full', bg: '#E3F5EA', shirt: '#3FB984' },
  a4: { skin: SK.m, hair: 'short', hairColor: HC.brown, kippah: '#1F2A52', beard: 'stubble', bg: '#F6C9B4', shirt: '#4EA3E0' },
  a5: { skin: SK.d, hair: 'buzz', hairColor: HC.black, beard: 'full', bg: '#FFE7A3', shirt: '#E8685A' },
  a6: { skin: SK.l, hair: 'bald', hairColor: HC.gray, beard: 'full', bg: '#E4DCF7', shirt: '#7c5cd6' },
  a7: { skin: SK.m, hair: 'buzz', hairColor: HC.brown, cap: '#FF9A3D', bg: '#D3E8FB', shirt: '#2B211D' },
  a8: { skin: SK.l, hair: 'quiff', hairColor: HC.ginger, beard: 'stubble', bg: '#FFE0CC', shirt: '#3FB984' },
  b1: { skin: SK.m, hair: 'ponytail', hairColor: HC.black, bg: '#F6C9B4', shirt: '#1F2A52' },
  b2: { skin: SK.l, hair: 'long', hairColor: HC.blond, bg: '#CDE6F7', shirt: '#E8685A' },
  b3: { skin: SK.t, hair: 'curly', hairColor: HC.black, bg: '#FFE7A3', shirt: '#7c5cd6' },
  b4: { skin: SK.m, hair: 'bun', hairColor: HC.brown, bg: '#E3F5EA', shirt: '#FF9A3D' },
  b5: { skin: SK.d, hair: 'bob', hairColor: HC.black, bg: '#E4DCF7', shirt: '#3FB984' },
  b6: { skin: SK.l, hair: 'long', hairColor: HC.ginger, bg: '#FFD9B4', shirt: '#4EA3E0' },
  b7: { skin: SK.m, hair: 'hijab', hairColor: '#1F2A52', bg: '#F6D9C0', shirt: '#1F2A52' },
  b8: { skin: SK.t, hair: 'ponytail', hairColor: HC.brown, cap: '#3FB984', bg: '#D3E8FB', shirt: '#2B211D' },
};

function Face({ L }: { L: Look }) {
  const back = L.hair === 'long' || L.hair === 'bob' || L.hair === 'hijab';
  return (
    <svg viewBox="0 0 100 100" className="w-full h-full block" aria-hidden>
      <rect width="100" height="100" fill={L.bg} />
      {back && <path d={L.hair === 'hijab' ? 'M24,48 C24,22 38,14 50,14 C62,14 76,22 76,48 L80,84 L20,84 Z' : L.hair === 'bob' ? 'M28,46 C28,24 40,17 50,17 C60,17 72,24 72,46 L73,62 L27,62 Z' : 'M28,44 C28,23 40,17 50,17 C60,17 72,23 72,44 L76,80 L24,80 Z'} fill={L.hairColor} />}
      {/* shoulders */}
      <path d="M14,100 C14,80 30,71 50,71 C70,71 86,80 86,100 Z" fill={L.shirt} />
      <path d="M44,64 L56,64 L57,74 C53,77 47,77 43,74 Z" fill={L.skin} style={{ filter: 'brightness(.92)' }} />
      {/* head */}
      <circle cx="32" cy="47" r="4.5" fill={L.skin} /><circle cx="68" cy="47" r="4.5" fill={L.skin} />
      <ellipse cx="50" cy="45" rx="18" ry="21" fill={L.skin} />
      {L.beard === 'full' && <path d="M32,46 C33,62 41,68 50,68 C59,68 67,62 68,46 C66,54 62,58 57,58 C54,56 46,56 43,58 C38,58 34,54 32,46 Z" fill={L.hairColor} />}
      {L.beard === 'stubble' && <path d="M33,48 C34,62 42,67 50,67 C58,67 66,62 67,48 C64,57 58,60 50,60 C42,60 36,57 33,48 Z" fill={L.hairColor} opacity=".28" />}
      {/* face */}
      <ellipse cx="43" cy="46" rx="2.2" ry="2.6" fill="#2B211D" /><ellipse cx="57" cy="46" rx="2.2" ry="2.6" fill="#2B211D" />
      <circle cx="43.8" cy="45.2" r=".7" fill="#fff" /><circle cx="57.8" cy="45.2" r=".7" fill="#fff" />
      <path d="M39,40.5 Q43,38.5 46,40" stroke={L.hairColor} strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d="M54,40 Q57,38.5 61,40.5" stroke={L.hairColor} strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <ellipse cx="38" cy="53" rx="3.4" ry="2" fill="#F08A7A" opacity=".35" /><ellipse cx="62" cy="53" rx="3.4" ry="2" fill="#F08A7A" opacity=".35" />
      <path d="M44,55 Q50,60.5 56,55" stroke="#7A3B2E" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      {/* hair on top */}
      {L.hair === 'short' && <path d="M31,43 C29,25 41,18 52,19 C64,19 71,28 69,43 C66,34 61,30 51,30.5 C42,31 35,34 31,43 Z" fill={L.hairColor} />}
      {L.hair === 'quiff' && <path d="M31,42 C30,27 38,17 50,15 C60,14 70,21 69,42 C67,33 62,29 55,28 C58,25 56,22 50,23 C42,25 34,31 31,42 Z" fill={L.hairColor} />}
      {L.hair === 'buzz' && <path d="M32,40 C32,27 41,22 50,22 C59,22 68,27 68,40 C64,33 58,30 50,30 C42,30 36,33 32,40 Z" fill={L.hairColor} opacity=".85" />}
      {L.hair === 'curly' && <g fill={L.hairColor}>{[[34, 36], [38, 28], [45, 23], [53, 22], [61, 26], [66, 33], [68, 41], [31, 43], [42, 30], [57, 29]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="6.5" />)}</g>}
      {(L.hair === 'long' || L.hair === 'bob') && <path d="M31,45 C30,26 40,18 50,18 C61,18 70,26 69,45 C66,34 60,28 50,29 C44,30 37,35 31,45 Z" fill={L.hairColor} />}
      {(L.hair === 'ponytail' || L.hair === 'bun') && <path d="M31,44 C30,26 40,19 50,19 C61,19 70,26 69,44 C66,34 60,30 50,30 C42,30 36,35 31,44 Z" fill={L.hairColor} />}
      {L.hair === 'ponytail' && <path d="M66,28 C78,30 82,44 76,60 C74,50 71,42 64,36 Z" fill={L.hairColor} />}
      {L.hair === 'bun' && <circle cx="50" cy="15" r="7.5" fill={L.hairColor} />}
      {L.hair === 'hijab' && <path d="M29,46 C29,25 40,19 50,19 C60,19 71,25 71,46 C69,34 62,28 50,28 C38,28 31,34 29,46 Z" fill={L.hairColor} />}
      {L.kippah && <path d="M41,24 C44,19 56,19 59,24 C55,23 45,23 41,24 Z" fill={L.kippah} />}
      {L.cap && <><path d="M30,38 C30,22 40,17 50,17 C60,17 70,22 70,38 Z" fill={L.cap} /><path d="M50,35 C60,34 74,35 80,39 C72,40 60,40 50,39 Z" fill={L.cap} style={{ filter: 'brightness(.85)' }} /></>}
    </svg>
  );
}

function AvatarArt({ id }: { id: string }) {
  const a = AVATARS[id];
  if (!a) return null;
  if (a === 'alon' || a === 'noa') return <img src={`./coach/face-${a}.webp`} alt="" className="w-full h-full object-cover" />;
  if (a === 'cat') return <span className="w-full h-full grid place-items-center" style={{ background: '#1F2A52', color: '#F6C9B4' }}><NaimCat className="w-[78%] h-auto" /></span>;
  return <Face L={a} />;
}

export function Avatar({ profile, size = 44, ring }: { profile: Pick<Profile, 'name' | 'avatar'>; size?: number; ring?: string }) {
  const v = profile.avatar;
  const style = { width: size, height: size, border: ring ? `3px solid ${ring}` : undefined };
  return (
    <span className="rounded-full overflow-hidden grid place-items-center shrink-0 font-extrabold" style={{ ...style, background: '#F6C9B4', color: '#3a1c10', fontSize: size * 0.42 }} aria-hidden>
      {v?.startsWith('data:') ? <img src={v} alt="" className="w-full h-full object-cover" />
        : v?.startsWith('av:') ? <AvatarArt id={v.slice(3)} />
        : (profile.name.trim().charAt(0) || '💪')}
    </span>
  );
}

/** Sheet: photo from gallery / computer, camera, or a built-in avatar. Saves immediately. */
export function AvatarPicker({ open, onClose, profile, onSave }: { open: boolean; onClose: () => void; profile: Profile; onSave: (avatar: string | undefined) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const cam = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState('');
  const pick = async (f?: File) => {
    if (!f) return;
    try { setErr(''); onSave(await compressImage(f, 320, 0.82)); onClose(); }
    catch { setErr('לא הצלחנו לקרוא את התמונה. נסה תמונה אחרת (JPG או PNG).'); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="תמונת פרופיל">
      <div className="space-y-4">
        <div className="flex justify-center"><Avatar profile={profile} size={96} ring="var(--cream)" /></div>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn btn-primary !min-h-[48px]" onClick={() => file.current?.click()}><ImagePlus size={18} /> גלריה או מחשב</button>
          <button className="btn btn-ghost !min-h-[48px]" onClick={() => cam.current?.click()}><Camera size={18} /> צלם עכשיו</button>
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} aria-label="בחר תמונה" />
          <input ref={cam} type="file" accept="image/*" capture="user" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} aria-label="צלם תמונה" />
        </div>
        {err && <p className="text-sm text-red-300" role="alert">{err}</p>}
        <div>
          <div className="text-sm font-bold mb-2">או בחר אווטאר</div>
          <div className="grid grid-cols-5 gap-2" role="group" aria-label="אווטארים">
            {Object.keys(AVATARS).map((id) => {
              const on = profile.avatar === `av:${id}`;
              return (
                <button key={id} className={`aspect-square rounded-full overflow-hidden av-opt ${on ? 'av-on' : ''}`} aria-pressed={on}
                  aria-label={id === 'alon' ? 'אלון המאמן' : id === 'noa' ? 'נועה המאמנת' : id === 'cat' ? 'החתול של סטודיו נעים' : `אווטאר ${id}`}
                  onClick={() => { onSave(`av:${id}`); onClose(); }}>
                  <AvatarArt id={id} />
                </button>
              );
            })}
          </div>
        </div>
        {profile.avatar && <button className="btn btn-ghost w-full !min-h-[44px]" onClick={() => { onSave(undefined); onClose(); }}><Trash2 size={16} /> הסר תמונה וחזור לאות</button>}
        <p className="text-xs muted text-center">התמונה נשמרת רק בטלפון שלך (וכלולה בגיבוי).</p>
      </div>
    </Sheet>
  );
}
