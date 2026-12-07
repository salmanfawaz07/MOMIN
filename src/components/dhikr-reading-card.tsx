'use client';

import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui';

export type DhikrReading = {
  id: string;
  title: string;
  arabicText: string;
  transliteration: string | null;
  translation: string | null;
  repetitionCount: number | null;
  timing: string | null;
  instructions: string | null;
  reference: string | null;
  sourceUrl: string | null;
  audioUrl: string | null;
  reciter: string | null;
};

export function DhikrReadingCard({ entry }: { entry: DhikrReading }) {
  const [count, setCount] = useState(0);
  const target = entry.repetitionCount;
  const complete = target !== null && count === target;

  return (
    <article className="card manuscript-content-frame space-y-5 p-5 sm:p-7">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">{entry.timing || 'Dhikr'}</p>
          <h2 className="serif mt-1 text-2xl">{entry.title}</h2>
        </div>
        {target !== null && (
          <Button size="sm" onClick={() => setCount(0)} disabled={count === 0} aria-label={`Reset ${entry.title} counter`}>
            <RotateCcw className="h-4 w-4" />Reset
          </Button>
        )}
      </header>
      <section className="rounded-xl border border-accent/20 bg-elevated p-5 sm:p-6">
        <p className="eyebrow">Arabic</p>
        <p dir="rtl" lang="ar" className="arabic-text mt-3 text-right text-3xl leading-[2.1] sm:text-4xl">{entry.arabicText}</p>
      </section>
      {entry.transliteration && (
        <section>
          <h3 className="eyebrow">Transliteration</h3>
          <p className="mt-2 text-sm leading-7">{entry.transliteration}</p>
        </section>
      )}
      {entry.translation && (
        <section>
          <h3 className="eyebrow">Translation</h3>
          <p className="mt-2 text-sm leading-7 text-muted">{entry.translation}</p>
        </section>
      )}
      {entry.instructions && <p className="text-sm leading-6 text-muted">{entry.instructions}</p>}
      {target !== null && (
        <div className="flex flex-col items-center gap-3 border-t border-line/10 pt-5">
          <button
            type="button"
            className="flex h-28 w-28 flex-col items-center justify-center rounded-full border-2 border-accent-strong bg-bg text-accent-strong transition hover:bg-accent-strong/10 focus-visible:outline-offset-4 disabled:cursor-default disabled:border-accent/40 disabled:text-accent"
            onClick={() => setCount((current) => Math.min(current + 1, target))}
            disabled={complete}
            aria-label={complete ? `${entry.title} complete` : `Count ${entry.title}`}
          >
            <span className="serif text-3xl tabular-nums">{count}</span>
            <span className="mt-0.5 text-xs tabular-nums">of {target}</span>
          </button>
          <p aria-live="polite" className="min-h-5 text-xs text-muted">
            {complete ? 'Completed for this reading.' : 'Tap the counter as you recite.'}
          </p>
        </div>
      )}
      {(entry.reference || entry.sourceUrl) && (
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line/10 pt-4 text-xs text-muted">
          {entry.reference && <span>Source: {entry.reference}</span>}
          {entry.sourceUrl && <a className="text-accent-strong underline underline-offset-2" href={entry.sourceUrl} target="_blank" rel="noreferrer">Check reference</a>}
        </footer>
      )}
      {entry.audioUrl && (
        <div className="border-t border-line/10 pt-4">
          <audio className="w-full" controls preload="none" src={entry.audioUrl} aria-label={`Audio recitation of ${entry.title}`}>
            Your browser does not support audio playback.
          </audio>
          {entry.reciter && <p className="mt-2 text-xs text-muted">Reciter: {entry.reciter}</p>}
        </div>
      )}
    </article>
  );
}
