'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft, Bookmark, Check, Maximize2, RotateCcw, Undo2, Volume2, VolumeX, Vibrate } from 'lucide-react';
import { beginDhikrSession, saveDhikrSessionCount } from '@/app/actions';
import {
  activeDhikrBead,
  dhikrProgressPercent,
  incrementDhikrCount,
  isDhikrTargetReached,
  resetDhikrCount,
  tasbihBeadPositions,
  undoDhikrCount,
} from '@/lib/dhikr-tasbih';
import { Button, EmptyState, Input, useToast } from '@/components/ui';

export type DhikrLibraryItem = {
  id: string;
  title: string;
  shortDescription: string;
  arabicText: string;
  transliteration: string | null;
  translation: string;
  repetitionCount: number | null;
  timing: string;
  categorySlug: string;
  categoryName: string;
  instructions: string | null;
  reference: string | null;
  sourceUrl: string | null;
  grading: string | null;
  virtue: string | null;
  virtueReference: string | null;
  audioUrl: string | null;
  reciter: string | null;
};

type Props = {
  items: DhikrLibraryItem[];
  bookmarks: Set<string>;
  loading: boolean;
  onToggleBookmark: (id: string) => void;
  fullScreen?: boolean;
  initialDhikrId?: string | null;
};

type DhikrTasbihSession = {
  id: string;
  entry_id: string;
  current_count: number;
  target_count: number | null;
  completed: boolean;
  session_date: string;
  completed_at: string | null;
};

type DhikrGroup = 'morning' | 'evening' | 'shared' | 'other';
type GroupFilter = 'all' | 'morning' | 'evening';

const beads = tasbihBeadPositions(33);
const selectedDhikrStorageKey = 'momin-selected-dhikr';
const groupTitles: Record<DhikrGroup, string> = {
  morning: 'Morning Adhkar',
  evening: 'Evening Adhkar',
  shared: 'Morning & Evening Adhkar',
  other: 'Other Dhikr',
};

function dhikrGroup(item: DhikrLibraryItem): DhikrGroup {
  const timing = `${item.categorySlug} ${item.categoryName} ${item.timing}`.toLocaleLowerCase();
  const morning = /morning|fajr|subh/.test(timing);
  const evening = /evening|maghrib|isha/.test(timing);
  if (morning && evening) return 'shared';
  if (morning) return 'morning';
  if (evening) return 'evening';
  return 'other';
}

function playCountTone() {
  const audio = new window.AudioContext();
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.value = 660;
  gain.gain.setValueAtTime(0.0001, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.06, audio.currentTime + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.12);
  oscillator.connect(gain);
  gain.connect(audio.destination);
  oscillator.addEventListener('ended', () => { void audio.close(); }, { once: true });
  oscillator.start();
  oscillator.stop(audio.currentTime + 0.13);
}

function ControlButton({
  label,
  pressed,
  disabled,
  onClick,
  children,
  night = false,
}: {
  label: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
  night?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center border transition focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-40 ${
        night
          ? 'h-14 w-[4.25rem] flex-col gap-1 rounded-xl border-amber-100/25 bg-amber-100/[0.07] text-amber-100/85 shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_4px_14px_rgb(0_0_0/0.2)] hover:border-amber-100/60 hover:bg-amber-100/[0.13] hover:text-amber-50'
          : 'h-10 w-10 rounded-full border-line/15 bg-elevated text-muted hover:border-accent/40 hover:text-fg'
      }`}
    >
      {children}
    </button>
  );
}

function TasbihBeadStrand({ count, fullScreen = false }: { count: number; fullScreen?: boolean }) {
  const active = activeDhikrBead(count, beads.length);
  return (
    <div className={`relative mx-auto flex w-1/2 flex-col items-center justify-evenly overflow-hidden rounded-2xl border px-2 py-1 ${
      fullScreen
        ? 'border-emerald-100/10 bg-slate-950/25 px-2 py-1 shadow-[inset_0_0_35px_rgb(0_0_0/0.28)]'
        : 'border-line/10 bg-bg/60'
    }`}>
      <p className={`text-center text-[10px] uppercase tracking-[0.18em] ${fullScreen ? 'text-emerald-100/50' : 'text-muted'}`}>Tasbih beads</p>
      <svg viewBox="0 0 360 80" className="block h-auto w-full" role="img" aria-label={`${count % beads.length + 1} of ${beads.length} beads highlighted`}>
        <defs>
          <radialGradient id="tasbih-emerald" cx="30%" cy="25%">
            <stop offset="0%" stopColor="#83d1a7" />
            <stop offset="46%" stopColor="#247653" />
            <stop offset="100%" stopColor="#0b3025" />
          </radialGradient>
          <radialGradient id="tasbih-gold" cx="30%" cy="25%">
            <stop offset="0%" stopColor="#fff5da" />
            <stop offset="45%" stopColor="#e2c68f" />
            <stop offset="100%" stopColor="#876a3b" />
          </radialGradient>
          <filter id="tasbih-bead-shadow" x="-60%" y="-60%" width="220%" height="220%">
            <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#000000" floodOpacity="0.7" />
          </filter>
        </defs>
        <path d="M39 16 C68 40 108 61 180 61 C252 61 292 40 321 16" fill="none" stroke="#1b6447" strokeOpacity="0.62" strokeWidth="3" />
        {beads.map((bead, index) => {
          const highlighted = index === active;
          const beadY = 16 + (bead.y - 59) * 0.45;
          return (
            <g key={index} filter="url(#tasbih-bead-shadow)">
              <circle
                cx={bead.x}
                cy={beadY}
                r={highlighted ? 6.5 : 5.5}
                fill={highlighted ? 'url(#tasbih-gold)' : 'url(#tasbih-emerald)'}
                stroke={highlighted ? '#fff0c8' : '#7bc99c'}
                strokeOpacity={highlighted ? 0.85 : 0.35}
                strokeWidth="1.2"
                className="transition-all duration-300"
              />
              <circle cx={bead.x - 2.4} cy={beadY - 2.5} r={highlighted ? 2 : 1.7} fill="#ffffff" opacity={highlighted ? 0.72 : 0.3} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function TasbihCountButton({
  count,
  target,
  progress,
  disabled,
  loading,
  fullScreen,
  pulseKey,
  onCount,
}: {
  count: number;
  target: number | null;
  progress: number;
  disabled: boolean;
  loading: boolean;
  fullScreen: boolean;
  pulseKey: number;
  onCount: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onCount}
      disabled={disabled}
      aria-label={target === null ? `Count Dhikr, ${count} so far` : `Count Dhikr, ${count} of ${target}`}
      className={`group relative grid place-items-center rounded-full transition-transform duration-200 hover:scale-[1.02] active:scale-[0.97] focus-visible:outline-offset-4 disabled:cursor-not-allowed disabled:opacity-60 ${
        fullScreen ? 'aspect-square h-40 w-40 shrink-0 sm:h-48 sm:w-48' : 'aspect-square h-48 w-48 shrink-0 sm:h-52 sm:w-52'
      }`}
    >
      {pulseKey > 0 && (
        <span
          key={pulseKey}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 rounded-full border border-amber-100/80 shadow-[0_0_26px_8px_rgb(232_213_189/0.5)] animate-ping"
        />
      )}
      <svg viewBox="0 0 220 220" className={`absolute inset-0 h-full w-full -rotate-90 ${fullScreen ? 'drop-shadow-[0_0_16px_rgb(232_213_189/0.42)]' : ''}`} aria-hidden="true">
        <circle cx="110" cy="110" r="98" fill="none" stroke="rgb(var(--line) / 0.18)" strokeWidth="5" />
        <circle
          cx="110"
          cy="110"
          r="98"
          fill="none"
          stroke="rgb(var(--accent-strong))"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={2 * Math.PI * 98}
          strokeDashoffset={(2 * Math.PI * 98) * (1 - progress / 100)}
          className="transition-[stroke-dashoffset] duration-500 ease-out"
        />
      </svg>
      <span className={`absolute inset-3 rounded-full border bg-[radial-gradient(circle_at_35%_25%,rgb(30_87_65/0.65),rgb(16_43_34/0.85)_55%,rgb(11_25_21/0.95))] shadow-[inset_0_6px_18px_rgb(0_0_0/0.35),0_8px_24px_rgb(0_0_0/0.3)] transition-colors group-hover:border-accent/35 ${
        fullScreen ? 'border-emerald-200/20 shadow-[inset_0_6px_18px_rgb(0_0_0/0.35),0_0_32px_rgb(232_213_189/0.1)]' : 'border-emerald-400/10'
      }`} />
      <span className="relative flex flex-col items-center">
        <span className={`serif tabular-nums text-accent-strong ${fullScreen ? 'text-6xl' : 'text-4xl'}`}>{count}</span>
        <span className="mt-1 text-xs tabular-nums text-muted">{target === null ? 'no target set' : `/ ${target}`}</span>
        <span className="mt-2 text-[10px] uppercase tracking-[0.18em] text-muted">{loading ? 'Loading' : 'Tap to count'}</span>
      </span>
    </button>
  );
}

export function DhikrTasbihExperience({ items, bookmarks, loading, onToggleBookmark, fullScreen = false, initialDhikrId = null }: Props) {
  const toast = useToast();
  const toastRef = useRef(toast);
  const [selectedId, setSelectedId] = useState<string | null>(initialDhikrId);
  const selectionRestored = useRef(false);
  const [query, setQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all');
  const [session, setSession] = useState<DhikrTasbihSession | null>(null);
  const [count, setCount] = useState(0);
  const [countPulseKey, setCountPulseKey] = useState(0);
  const [target, setTarget] = useState<number | null>(null);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [vibrationEnabled, setVibrationEnabled] = useState(false);
  const [vibrationSupported, setVibrationSupported] = useState(false);
  const countRef = useRef(0);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const selected = useMemo(() => items.find((item) => item.id === selectedId), [items, selectedId]);
  const progress = { count, target };
  const complete = isDhikrTargetReached(progress);
  const ringProgress = dhikrProgressPercent(progress);
  const sessionReady = Boolean(selected && session?.entry_id === selected.id && !sessionLoading);

  useEffect(() => { toastRef.current = toast; }, [toast]);

  useEffect(() => {
    setVibrationSupported(typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function');
  }, []);

  useEffect(() => {
    if (selectionRestored.current || loading || items.length === 0) return;
    selectionRestored.current = true;
    try {
      const savedId = initialDhikrId ?? window.localStorage.getItem(selectedDhikrStorageKey);
      if (savedId && items.some((item) => item.id === savedId)) setSelectedId(savedId);
      else if (savedId) {
        setSelectedId(null);
        window.localStorage.removeItem(selectedDhikrStorageKey);
      }
    } catch (error) {
      console.error('[dhikr-selected-storage]', error);
    }
  }, [initialDhikrId, items, loading]);

  useEffect(() => {
    if (!selectedId) return;
    try {
      window.localStorage.setItem(selectedDhikrStorageKey, selectedId);
    } catch (error) {
      console.error('[dhikr-selected-storage]', error);
    }
  }, [selectedId]);

  useEffect(() => {
    if (!selected) {
      setSession(null);
      countRef.current = 0;
      setCount(0);
      setTarget(null);
      setSessionLoading(false);
      return;
    }

    let cancelled = false;
    setSession(null);
    countRef.current = 0;
    setCount(0);
    setTarget(selected.repetitionCount);
    setSessionLoading(true);
    void (async () => {
      try {
        await saveQueue.current;
        if (cancelled) return;
        const result = await beginDhikrSession(selected.id);
        if (cancelled) return;
        if (!result.ok) {
          toastRef.current('error', result.error);
          setSessionLoading(false);
          return;
        }
        const savedSession = result.data as DhikrTasbihSession;
        setSession(savedSession);
        countRef.current = savedSession.current_count;
        setCount(savedSession.current_count);
        setTarget(savedSession.target_count);
        setSessionLoading(false);
      } catch (error: unknown) {
        if (cancelled) return;
        console.error('[dhikr-session-load]', error);
        toastRef.current('error', 'Could not load this Dhikr session. Please try again.');
        setSessionLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [selected?.id, selected?.repetitionCount]);

  const persistCount = (sessionId: string, nextCount: number) => {
    saveQueue.current = saveQueue.current.then(async () => {
      const result = await saveDhikrSessionCount(sessionId, nextCount);
      if (!result.ok) throw new Error(result.error);
    }).catch((error: unknown) => {
      console.error('[dhikr-session-save]', error);
      toastRef.current('error', error instanceof Error ? error.message : 'Could not save your Dhikr progress.');
    });
  };

  const updateCount = (nextCount: number) => {
    countRef.current = nextCount;
    setCount(nextCount);
    if (session) persistCount(session.id, nextCount);
  };

  const startFreshSession = async () => {
    if (!selected) return;
    setSessionLoading(true);
    try {
      await saveQueue.current;
      const result = await beginDhikrSession(selected.id, true);
      if (!result.ok) {
        toastRef.current('error', result.error);
        setSessionLoading(false);
        return;
      }
      const freshSession = result.data as DhikrTasbihSession;
      setSession(freshSession);
      countRef.current = freshSession.current_count;
      setCount(freshSession.current_count);
      setTarget(freshSession.target_count);
      setSessionLoading(false);
    } catch (error) {
      console.error('[dhikr-session-restart]', error);
      toastRef.current('error', 'Could not restart this Dhikr session. Please try again.');
      setSessionLoading(false);
    }
  };

  const handleCount = () => {
    if (!session || !sessionReady) return;
    const next = incrementDhikrCount({ count: countRef.current, target }).count;
    updateCount(next);
    setCountPulseKey((key) => key + 1);
    if (vibrationEnabled && vibrationSupported) navigator.vibrate(12);
    if (soundEnabled) {
      try {
        playCountTone();
      } catch (error) {
        console.error('[dhikr-count-sound]', error);
        setSoundEnabled(false);
        toastRef.current('error', 'Count sound is unavailable in this browser.');
      }
    }
  };

  const handleUndo = () => {
    if (!session || !sessionReady) return;
    updateCount(undoDhikrCount({ count: countRef.current, target }).count);
  };

  const handleReset = () => {
    if (!session || !sessionReady) return;
    if (isDhikrTargetReached({ count: countRef.current, target })) {
      void startFreshSession();
      return;
    }
    updateCount(resetDhikrCount({ count: countRef.current, target }).count);
  };

  const visibleItems = useMemo(() => items.filter((item) => {
    const group = dhikrGroup(item);
    if (groupFilter === 'morning' && group !== 'morning' && group !== 'shared') return false;
    if (groupFilter === 'evening' && group !== 'evening' && group !== 'shared') return false;
    const searchable = [
      item.title,
      item.arabicText,
      item.transliteration,
      item.translation,
      item.categoryName,
      item.reference,
      item.virtue,
    ].filter(Boolean).join(' ').toLocaleLowerCase();
    if (query.trim() && !searchable.includes(query.trim().toLocaleLowerCase())) return false;
    return true;
  }), [groupFilter, items, query]);

  const groupedItems = useMemo(() => {
    const groups: Record<DhikrGroup, DhikrLibraryItem[]> = {
      morning: [],
      evening: [],
      shared: [],
      other: [],
    };
    for (const item of visibleItems) groups[dhikrGroup(item)].push(item);
    return groups;
  }, [visibleItems]);

  const groupOrder: DhikrGroup[] = groupFilter === 'morning'
    ? ['morning', 'shared']
    : groupFilter === 'evening'
      ? ['evening', 'shared']
      : ['morning', 'evening', 'shared', 'other'];

  const countButton = (
    <TasbihCountButton
      count={count}
      target={target}
      progress={ringProgress}
      disabled={!sessionReady}
      loading={sessionLoading}
      fullScreen={fullScreen}
      pulseKey={countPulseKey}
      onCount={handleCount}
    />
  );
  const renderControls = (night = false) => (
    <div className={`flex items-center justify-center ${night ? 'gap-2 sm:gap-3' : 'gap-2 border-t border-line/10 pt-4'}`}>
      <ControlButton night={night} label={complete ? 'Start a new session' : 'Reset counter'} disabled={!sessionReady || (!complete && count === 0)} onClick={handleReset}>
        <RotateCcw className="h-4 w-4" />
        {night && <span className="text-[9px] uppercase tracking-wide">Reset</span>}
      </ControlButton>
      <ControlButton night={night} label="Undo last count" disabled={!sessionReady || count === 0} onClick={handleUndo}>
        <Undo2 className="h-4 w-4" />
        {night && <span className="text-[9px] uppercase tracking-wide">Undo</span>}
      </ControlButton>
      <ControlButton night={night} label={vibrationSupported ? (vibrationEnabled ? 'Turn vibration off' : 'Turn vibration on') : 'Vibration unavailable in this browser'} pressed={vibrationEnabled} disabled={!vibrationSupported || !sessionReady} onClick={() => setVibrationEnabled((enabled) => !enabled)}>
        <Vibrate className="h-4 w-4" />
        {night && <span className="text-[9px] uppercase tracking-wide">Vibrate</span>}
      </ControlButton>
      <ControlButton night={night} label={soundEnabled ? 'Turn sound off' : 'Turn sound on'} pressed={soundEnabled} disabled={!sessionReady} onClick={() => setSoundEnabled((enabled) => !enabled)}>
        {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
        {night && <span className="text-[9px] uppercase tracking-wide">Sound</span>}
      </ControlButton>
    </div>
  );
  const completionMessage = complete && (
    <div role="status" className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm ${
      fullScreen ? 'border-amber-100/25 bg-amber-100/5 text-amber-100' : 'border-accent-strong/25 bg-accent-strong/5 text-accent-strong'
    }`}>
      <Check aria-hidden className="h-4 w-4" />
      <span>Alhamdulillah – Dhikr Completed</span>
    </div>
  );
  const fullScreenHref = selectedId ? `/tasbih?dhikr=${encodeURIComponent(selectedId)}` : '/tasbih';

  if (fullScreen) {
    return (
      <main className="fixed inset-0 z-[100] h-[100svh] overflow-hidden bg-[#020307]/95 text-[#f3eee3] backdrop-blur-xl">
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute inset-0 bg-cover bg-center opacity-90" style={{ backgroundImage: "url('/tasbih-night-sky.svg')" }} />
          <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-black/10 to-black/65" />
        </div>
        <div className="relative mx-auto flex h-full w-full max-w-5xl flex-col px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-8">
          <header className="flex shrink-0 items-center justify-between gap-2">
            <Link href="/deen/dhikr" className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs text-white/75 transition hover:border-amber-100/35 hover:text-amber-100 sm:px-4 sm:text-sm">
              <ArrowLeft aria-hidden className="h-4 w-4" />
              Back to Dhikr
            </Link>
          </header>

          <div className="mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col items-center justify-center gap-3 py-2 sm:gap-4">
            <section className="w-full shrink-0 text-center">
              {selected ? (
                <>
                  <p className="eyebrow text-emerald-100/65">{selected.title}</p>
                  <p dir="rtl" lang="ar" className="arabic-text mt-1 text-3xl leading-[1.65] text-amber-50 sm:mt-2 sm:text-4xl">{selected.arabicText}</p>
                  {selected.transliteration && <p className="mt-1 text-sm leading-5 text-emerald-50/90 sm:text-base sm:leading-6">{selected.transliteration}</p>}
                  <p className="mt-1 text-xs text-amber-100/75">
                    {target === null ? 'No recommended target' : `Recommended target: ${target} repetitions`}
                  </p>
                </>
              ) : (
                <div className="mx-auto flex w-full flex-col items-center justify-center rounded-3xl border border-white/10 bg-slate-950/25 px-5 py-5 text-center backdrop-blur-sm">
                  <p className="serif text-lg sm:text-xl">Select a Dhikr to begin.</p>
                  <p className="mt-1 text-xs text-white/60">Choose an administrator-published Dhikr from the library.</p>
                  <Link href="/deen/dhikr" className="mt-2 inline-flex rounded-full border border-amber-100/25 px-3 py-1.5 text-xs text-amber-100 hover:bg-amber-100/5">
                    Browse Dhikr
                  </Link>
                </div>
              )}
            </section>

            <TasbihBeadStrand count={count} fullScreen />
            {countButton}
            <p aria-live="polite" className={`shrink-0 text-center text-xs ${complete ? 'animate-pulse text-amber-100' : 'text-white/55'}`}>
              {complete ? 'Recommended target reached. Continue if you wish.' : selected ? 'Tap once for each repetition.' : 'The counter will be ready when you choose a Dhikr.'}
            </p>
            {renderControls(true)}
            {completionMessage}
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
      <section aria-label="Dhikr content library" className="order-2 min-w-0 space-y-5 lg:order-1">
        <div className="card space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by time">
            {([
              ['all', 'All Dhikr'],
              ['morning', 'Morning'],
              ['evening', 'Evening'],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={groupFilter === value}
                onClick={() => setGroupFilter(value)}
                className={`rounded-full border px-3 py-2 text-sm transition ${groupFilter === value ? 'border-accent-strong/50 bg-accent-strong/10 text-accent-strong' : 'border-line/15 text-muted hover:text-fg'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Input
              aria-label="Search Dhikr"
              placeholder="Search title, Arabic, translation or source"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <p className="flex shrink-0 items-center text-xs text-muted">{visibleItems.length} entries</p>
          </div>
        </div>

        {loading ? <p className="text-sm text-muted">Loading the Dhikr library…</p> : visibleItems.length === 0
          ? <EmptyState title="No Dhikr entries match this selection">Published administrator content will appear here with its source details.</EmptyState>
          : <div className="space-y-7">
            {groupOrder.filter((group) => groupedItems[group].length > 0).map((group) => (
              <section key={group} aria-labelledby={`dhikr-group-${group}`} className="space-y-3">
                <header className="flex items-center justify-between gap-3">
                  <h2 id={`dhikr-group-${group}`} className="eyebrow">{groupTitles[group]}</h2>
                  <span className="text-xs text-muted">{groupedItems[group].length}</span>
                </header>
                <ul className="min-w-0 space-y-3">
                  {groupedItems[group].map((item) => {
                    const isSelected = selectedId === item.id;
                    return (
                      <li key={item.id} className="min-w-0">
                        <article className={`rounded-2xl border bg-surface p-4 transition sm:p-5 ${isSelected ? 'border-accent-strong/60 shadow-soft' : 'border-line/15 hover:border-accent/35'}`}>
                          <div className="flex items-start gap-3">
                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => setSelectedId(item.id)}
                                aria-pressed={isSelected}
                                className="block w-full text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-strong"
                              >
                                <span className="flex items-center gap-2">
                                  <span className="eyebrow">{item.timing || item.categoryName || 'Dhikr'}</span>
                                  {isSelected && <span className="rounded-full bg-accent-strong/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-accent-strong">Selected</span>}
                                </span>
                                <span className="serif mt-1 block text-xl">{item.title}</span>
                                {item.shortDescription && <span className="mt-1 block text-sm leading-6 text-muted">{item.shortDescription}</span>}
                              </button>
                              <details className="mt-3 border-t border-line/10 pt-3">
                                <summary className="cursor-pointer text-xs font-medium text-accent-strong">Show Dhikr details</summary>
                                <div className="pt-4">
                                  <p dir="rtl" lang="ar" className="arabic-text rounded-xl border border-accent/15 bg-elevated px-4 py-4 text-right text-3xl leading-[2.05]">{item.arabicText}</p>
                                  {item.transliteration && <section className="mt-4"><h4 className="eyebrow">Transliteration</h4><p className="mt-2 text-sm leading-6">{item.transliteration}</p></section>}
                                  {item.translation && <section className="mt-3"><h4 className="eyebrow">Meaning</h4><p className="mt-2 text-sm leading-6 text-muted">{item.translation}</p></section>}
                                  <div className="mt-4 flex flex-wrap gap-2 text-xs">
                                    <span className="rounded-full border border-line/15 px-2.5 py-1 text-muted">{item.repetitionCount === null ? 'No recommended target' : `${item.repetitionCount} repetitions`}</span>
                                    {item.categoryName && <span className="rounded-full border border-line/15 px-2.5 py-1 text-muted">{item.categoryName}</span>}
                                  </div>
                                  {item.virtue && <p className="mt-4 text-sm leading-6">{item.virtue}{item.virtueReference ? ` (${item.virtueReference})` : ''}</p>}
                                  {item.instructions && <p className="mt-3 whitespace-pre-line text-sm leading-6 text-muted">{item.instructions}</p>}
                                  {(item.reference || item.grading || item.sourceUrl) && (
                                    <div className="mt-4 border-t border-line/10 pt-3 text-xs leading-5 text-muted">
                                      {item.reference && <p>Source: {item.reference}</p>}
                                      {item.grading && <p className="mt-1">Grading: {item.grading}</p>}
                                      {item.sourceUrl && <a className="mt-1 inline-block text-accent-strong underline underline-offset-2" href={item.sourceUrl} target="_blank" rel="noreferrer">Check source reference</a>}
                                    </div>
                                  )}
                                  {item.audioUrl && <div className="mt-4 border-t border-line/10 pt-4"><audio className="w-full" controls preload="none" src={item.audioUrl} aria-label={`Audio recitation of ${item.title}`} />{item.reciter && <p className="mt-2 text-xs text-muted">Reciter: {item.reciter}</p>}</div>}
                                </div>
                              </details>
                            </div>
                            <Button size="sm" aria-label={`${bookmarks.has(item.id) ? 'Remove' : 'Save'} ${item.title}`} onClick={() => onToggleBookmark(item.id)}>
                              <Bookmark className={`h-4 w-4 ${bookmarks.has(item.id) ? 'fill-current' : ''}`} />
                            </Button>
                          </div>
                        </article>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>}
        <p className="text-xs leading-5 text-muted">Translations are presented separately from the Arabic text. Confirm religious questions with qualified scholars and check each cited source.</p>
      </section>

      <aside aria-label="Digital Tasbih counter" className="order-1 min-w-0 lg:sticky lg:top-24 lg:order-2 lg:self-start">
        <div className="relative overflow-hidden rounded-3xl border border-accent/25 bg-surface p-5 shadow-soft sm:p-6">
          <div aria-hidden className="islamic-pattern pointer-events-none absolute inset-0 opacity-[0.08]" />
          <div className="relative space-y-5">
            <header className="flex items-center justify-between gap-3">
              <p className="eyebrow text-accent-strong">Digital Tasbih</p>
              <Link href={fullScreenHref} aria-label="Open full-screen Tasbih" title="Open full-screen Tasbih" className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-line/15 bg-elevated text-muted transition hover:border-accent/40 hover:text-accent-strong">
                <Maximize2 aria-hidden className="h-4 w-4" />
              </Link>
            </header>
            <div className="text-center">
              {selected ? (
                <>
                  <p dir="rtl" lang="ar" className="arabic-text mt-3 text-3xl leading-[2.05] sm:text-4xl">{selected.arabicText}</p>
                  {selected.transliteration && <p className="mt-3 text-sm font-medium leading-6">{selected.transliteration}</p>}
                  <p className="mt-3 text-xs text-accent-strong">
                    {target === null ? 'No recommended target' : `Recommended target: ${target} repetitions`}
                  </p>
                </>
              ) : (
                <div className="mx-auto mt-5 flex w-full flex-col items-center justify-center rounded-2xl border border-accent/15 bg-elevated px-4 py-5 text-center">
                  <p className="serif text-xl">Select a Dhikr to begin.</p>
                  <p className="mt-2 text-sm leading-6 text-muted">Your selected remembrance and progress will stay here while you browse.</p>
                </div>
              )}
            </div>

            <div className="flex flex-col items-center">
              {countButton}
              <p aria-live="polite" className={`mt-4 min-h-6 text-center text-sm ${complete ? 'animate-pulse text-accent-strong' : 'text-muted'}`}>
                {complete ? 'Recommended target reached. You may continue counting.' : selected ? 'Tap once for each repetition.' : 'Choose a Dhikr from the library to activate the counter.'}
              </p>
            </div>

            {renderControls()}
            {completionMessage}
          </div>
        </div>
        {selected?.reference && <p className="mt-3 text-center text-xs leading-5 text-muted">Source: {selected.reference}</p>}
      </aside>
    </div>
  );
}
