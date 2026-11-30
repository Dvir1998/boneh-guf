import { Apple, BookOpen, Dumbbell, Home, LineChart } from 'lucide-react';
import { ExerciseView, Library } from './screens/Library';
import { Onboarding } from './screens/Onboarding';
import { Progress } from './screens/Progress';
import { Settings } from './screens/Settings';
import { Today } from './screens/Today';
import { Workout } from './screens/Workout';
import { useApp, type Tab } from './lib/store';

const NAV: { t: Tab; l: string; I: typeof Home }[] = [
  { t: 'today', l: 'היום', I: Home },
  { t: 'workout', l: 'אימון', I: Dumbbell },
  { t: 'library', l: 'תרגילים', I: BookOpen },
  { t: 'nutrition', l: 'תזונה', I: Apple },
  { t: 'progress', l: 'התקדמות', I: LineChart },
];

function Nutrition() {
  return (
    <div className="card p-6 text-center mt-6">
      <div className="text-5xl mb-3">🍽️</div>
      <h1 className="text-xl font-extrabold mb-2">תזונה — בשלב הבא</h1>
      <p className="muted">יומן אכילה, ברקוד, חלבון, קריאטין ומשקל גוף עם יעדים שמתעדכנים לבד.</p>
    </div>
  );
}

export default function App() {
  const { ready, profile, tab, setTab, active } = useApp();
  if (!ready) return <div className="min-h-screen grid place-items-center text-4xl">💪</div>;
  if (!profile) return <Onboarding />;

  const screen = { today: <Today />, workout: <Workout />, library: <Library />, nutrition: <Nutrition />, progress: <Progress />, settings: <Settings /> }[tab];

  return (
    <div className="min-h-screen">
      <main className="max-w-lg mx-auto px-4 pt-4" style={{ paddingBottom: 'calc(96px + var(--safe-b))' }}>{screen}</main>
      <nav className="fixed bottom-0 inset-x-0 z-30" style={{ background: 'rgba(8,14,40,.94)', borderTop: '1px solid var(--border)', paddingBottom: 'var(--safe-b)', backdropFilter: 'blur(10px)' }} aria-label="ניווט ראשי">
        <ul className="max-w-lg mx-auto grid grid-cols-5">
          {NAV.map(({ t, l, I }) => {
            const on = tab === t || (t === 'today' && tab === 'settings');
            return (
              <li key={t}>
                <button className="w-full flex flex-col items-center gap-0.5 py-2.5 relative" onClick={() => setTab(t)} aria-current={on ? 'page' : undefined}
                  style={{ color: on ? '#ffc44d' : 'var(--muted)' }}>
                  <I size={24} strokeWidth={on ? 2.6 : 2} />
                  <span className="text-[11px] font-semibold">{l}</span>
                  {t === 'workout' && active && <span className="absolute top-1.5 right-[30%] w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" aria-label="אימון פעיל" />}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
      <ExerciseView />
    </div>
  );
}
