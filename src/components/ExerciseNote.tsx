import { useState } from 'react';
import { useApp } from '../lib/store';

/** A personal note per exercise (seat height, pin, grip…). Shown in the workout and the exercise view. */
export function ExerciseNote({ exerciseId, compact }: { exerciseId: string; compact?: boolean }) {
  const { profile, saveProfile } = useApp();
  const note = profile?.notes?.[exerciseId] ?? '';
  const [edit, setEdit] = useState(false);
  const [text, setText] = useState(note);
  if (!profile) return null;

  const save = async () => {
    const notes = { ...(profile.notes ?? {}) };
    const t = text.trim().slice(0, 200);
    if (t) notes[exerciseId] = t; else delete notes[exerciseId];
    await saveProfile({ ...profile, notes });
    setEdit(false);
  };

  if (edit) {
    return (
      <div className="rounded-2xl bg-black/25 p-2 space-y-2">
        <textarea className="field !py-2 text-sm" rows={2} maxLength={200} autoFocus value={text} onChange={(e) => setText(e.target.value)}
          placeholder="למשל: מושב בגובה 4, פין על 30, אחיזה צרה" aria-label="הערה אישית לתרגיל" />
        <div className="flex gap-2">
          <button className="btn btn-primary flex-1 !min-h-[40px] !py-1" onClick={save}>שמור הערה</button>
          <button className="btn btn-ghost !min-h-[40px] !py-1" onClick={() => { setText(note); setEdit(false); }}>ביטול</button>
        </div>
      </div>
    );
  }
  return note
    ? <button className="w-full text-right text-sm rounded-xl bg-sky-500/15 border border-sky-400/40 px-3 py-2 min-h-[40px]" onClick={() => { setText(note); setEdit(true); }} aria-label={`ערוך הערה: ${note}`}>📝 {note}</button>
    : <button className={`text-sm muted underline min-h-[40px] ${compact ? '' : 'w-full text-right'}`} onClick={() => { setText(''); setEdit(true); }}>📝 הוסף הערה שלי (גובה מושב, אחיזה…)</button>;
}
