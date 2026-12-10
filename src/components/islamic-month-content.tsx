import type { IslamicMonthContent } from '@/lib/islamic-months';

function ContentBlock({ title, text }: { title: string; text: string }) {
  if (!text.trim()) return null;
  return (
    <section className="space-y-2">
      <h3 className="font-sans text-sm font-semibold text-accent-strong">{title}</h3>
      <p className="whitespace-pre-line text-sm leading-6 text-fg/90">{text}</p>
    </section>
  );
}

export type IslamicMonthDisplayContent = Pick<IslamicMonthContent,
  'month_name' | 'introduction' | 'significance' | 'focus' | 'recommended_practices'
  | 'quran_verses' | 'reminders' | 'preparation_guidance'
> & {
  hadiths: Array<Pick<IslamicMonthContent['hadiths'][number], 'text' | 'source' | 'reference' | 'grading_authority' | 'source_url'> & { grading: string }>;
};

export function IslamicMonthContent({ content }: { content: IslamicMonthDisplayContent }) {
  return (
    <article className="card space-y-6 p-5 sm:p-7">
      <header className="border-b border-line/10 pb-4">
        <p className="eyebrow">The Islamic Month</p>
        <h2 className="serif mt-1 text-3xl">{content.month_name}</h2>
        <p className="mt-2 whitespace-pre-line text-sm leading-6 text-muted">{content.introduction}</p>
      </header>
      <div className="grid gap-6 md:grid-cols-2">
        <ContentBlock title="Significance" text={content.significance} />
        <ContentBlock title="What to focus on" text={content.focus} />
        <ContentBlock title="Recommended good deeds and practices" text={content.recommended_practices} />
        <ContentBlock title="Monthly reminders" text={content.reminders} />
        <ContentBlock title="Spiritual preparation" text={content.preparation_guidance} />
      </div>
      {content.quran_verses.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-sans text-sm font-semibold text-accent-strong">Quran verses</h3>
          <ul className="space-y-3">
            {content.quran_verses.map((verse, index) => (
              <li key={`${verse.reference}-${index}`} className="rounded-xl border border-line/10 bg-elevated/50 p-4">
                <blockquote className="whitespace-pre-line text-sm leading-6 text-fg/90">{verse.text}</blockquote>
                <p className="mt-2 text-xs font-medium text-muted">{verse.reference}</p>
                {verse.source_url && <a href={verse.source_url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs text-accent-strong underline underline-offset-4">Source</a>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {content.hadiths.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-sans text-sm font-semibold text-accent-strong">Hadith with source and grading</h3>
          <ul className="space-y-3">
            {content.hadiths.map((hadith, index) => (
              <li key={`${hadith.reference}-${index}`} className="rounded-xl border border-line/10 bg-elevated/50 p-4">
                <blockquote className="whitespace-pre-line text-sm leading-6 text-fg/90">{hadith.text}</blockquote>
                <p className="mt-2 text-xs text-muted">
                  {hadith.source} · {hadith.reference} · Graded {hadith.grading} by {hadith.grading_authority}
                </p>
                {hadith.source_url && <a href={hadith.source_url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs text-accent-strong underline underline-offset-4">Source</a>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
