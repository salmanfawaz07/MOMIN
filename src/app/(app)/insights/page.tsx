'use client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';
import { useApp } from '@/components/data';
import { EmptyState, ErrorState, Input, Segmented, Skeleton } from '@/components/ui';
import { addDays, dow, eachDay, isValidYMD, shortDay, shortMonth, startOfMonth, startOfWeek, WEEKDAY_SHORT, addMonths } from '@/lib/dates.ts';
import { bucketDays, categoryStats, habitStats, heatLevel, mostConsistent, needsAttention, rateOf, summarize, weekdayVsWeekend } from '@/lib/analytics.ts';
import { cn, pct } from '@/lib/utils';

const PAL = {
  accent: 'rgb(var(--chart-completed))',
  info: 'rgb(var(--chart-completed))',
  partial: 'rgb(var(--chart-trend))',
  missed: 'rgb(var(--chart-trend))',
  grid: 'rgb(var(--line) / 0.08)',
  tick: 'rgb(var(--muted))',
  bg: 'rgb(var(--elevated))',
  line: 'rgb(var(--line) / 0.14)',
  fg: 'rgb(var(--fg))',
};
const Card = ({ title, children, className, note }: { title: string; children: ReactNode; className?: string; note?: string }) => (
  <section aria-label={title} className={cn('card min-w-0 p-5', className)}><h2 className="eyebrow mb-4">{title}</h2>{children}{note && <p className="mt-3 text-xs text-muted">{note}</p>}</section>
);

function ChartFrame({ height, label, children }: { height: number; label: string; children: (width: number, height: number) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = (nextWidth: number) => setWidth(Math.max(0, Math.round(nextWidth)));
    measure(element.getBoundingClientRect().width);
    const observer = new ResizeObserver((entries) => {
      const nextWidth = entries[0]?.contentRect.width;
      if (nextWidth !== undefined) measure(nextWidth);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return <div ref={ref} className="w-full min-w-0" style={{ height }} role="img" aria-label={label}>{width > 0 ? children(width, height) : null}</div>;
}

export default function InsightsPage() {
  const { habits, categories, history, overall, today, profile, loading, error, reload, fmtDate } = useApp();
  const p = PAL;
  const [range, setRange] = useState<'7' | '30' | '90' | 'custom'>('30');
  const [cFrom, setCFrom] = useState(addDays(today, -59));
  const [cTo, setCTo] = useState(today);

  const customErr = range !== 'custom' ? null : !isValidYMD(cFrom) || !isValidYMD(cTo) ? 'Enter a valid date range.' : cFrom > cTo ? 'The start date must be before the end date.' : cTo > today ? 'The end date cannot be in the future.' : eachDay(cFrom, cTo).length > 731 ? 'Choose a range of two years or less.' : null;
  const { from, to } = useMemo(() => (range === 'custom' ? (customErr ? { from: addDays(today, -29), to: today } : { from: cFrom, to: cTo }) : { from: addDays(today, -(Number(range) - 1)), to: today }), [range, cFrom, cTo, customErr, today]);

  const byDate = useMemo(() => new Map(history.days.map((d) => [d.date, d])), [history]);
  const zero = (date: string) => byDate.get(date) ?? { date, scheduled: 0, completed: 0, partial: 0, missed: 0, pending: 0 };
  const days = useMemo(() => eachDay(from, to).map(zero), [from, to, byDate]); // eslint-disable-line react-hooks/exhaustive-deps
  const summary = summarize(days);
  const wk = summarize(eachDay(startOfWeek(today, profile.week_start), today).map(zero));
  const mo = summarize(eachDay(startOfMonth(today), today).map(zero));

  const daily = useMemo(() => days.filter((d) => d.scheduled > 0 && d.completed + d.partial + d.missed > 0).map((d) => ({ date: d.date, label: shortDay(d.date), completed: d.completed, partial: d.partial, missed: d.missed, rate: rateOf(d) })), [days]);
  const weekly = useMemo(() => bucketDays(days, 'week', profile.week_start).filter((b) => b.rate !== null).map((b) => ({ label: shortDay(b.start), rate: Math.round(b.rate! * 100), n: b.completed + b.partial + b.missed })), [days, profile.week_start]);
  const monthly = useMemo(() => { const m0 = addMonths(today, -11); return bucketDays(eachDay(m0, today).map(zero), 'month', profile.week_start).filter((b) => b.rate !== null).map((b) => ({ label: shortMonth(b.start), rate: Math.round(b.rate! * 100) })); }, [today, byDate, profile.week_start]); // eslint-disable-line react-hooks/exhaustive-deps
  const stats = useMemo(() => habitStats(habits, history.byHabit, from, to), [habits, history, from, to]);
  const nameOf = (id: string) => habits.find((h) => h.id === id)?.name ?? '';
  const consistency = useMemo(() => stats.filter((s) => s.resolved > 0).sort((a, b) => b.rate! - a.rate!).slice(0, 20).map((s) => ({ name: nameOf(s.habitId), rate: Math.round(s.rate! * 100), n: s.resolved })), [stats, habits]); // eslint-disable-line react-hooks/exhaustive-deps
  const cats = useMemo(() => categoryStats(stats, habits).map((c) => ({ name: categories.find((x) => x.id === c.categoryId)?.name ?? 'Uncategorised', rate: Math.round(c.rate! * 100), n: c.completed + c.partial + c.missed })).sort((a, b) => b.rate - a.rate), [stats, habits, categories]);
  const wvw = weekdayVsWeekend(days);
  const best = mostConsistent(stats), attention = needsAttention(stats);

  // Year heatmap
  const heat = useMemo(() => {
    const start = startOfWeek(addDays(today, -364), profile.week_start);
    const cols = Array.from({ length: 53 }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)));
    return cols;
  }, [today, profile.week_start]);

  const tip = { contentStyle: { background: p.bg, border: `1px solid ${p.line}`, borderRadius: 8, fontSize: 12, color: p.fg }, labelStyle: { color: p.fg }, itemStyle: { color: p.fg }, cursor: { fill: p.grid } };
  const axis = { stroke: p.tick, fontSize: 11, tickLine: false, axisLine: false } as const;
  const hasData = summary.resolved > 0;

  if (error) return <ErrorState message={error} onRetry={() => reload('all')} />;
  return (
    <div className="animate-rise space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="eyebrow">Personal progress</p><h1 className="serif mt-1.5 text-4xl sm:text-5xl">Insights</h1><p className="mt-2 text-sm text-muted">Calculated from your saved habit schedules and completion history. Insights never add sample activity.</p></div>
        <Segmented label="Date range" value={range} onChange={setRange} options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }, { value: 'custom', label: 'Custom' }]} />
      </div>
      {range === 'custom' && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-[13px]">From<Input type="date" value={cFrom} max={today} onChange={(e) => setCFrom(e.target.value)} className="mt-1.5 w-44" /></label>
          <label className="text-[13px]">To<Input type="date" value={cTo} max={today} onChange={(e) => setCTo(e.target.value)} className="mt-1.5 w-44" /></label>
          {customErr && <p role="alert" className="pb-2.5 text-sm text-danger">{customErr}</p>}
        </div>
      )}

      {loading ? <div className="grid gap-4 md:grid-cols-5">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-24" />)}<Skeleton className="h-64 md:col-span-5" /></div> : habits.length === 0 ? <EmptyState title="No habits to analyze">Create a habit and record progress to see personal insights here.</EmptyState> : (
        <>
          <dl className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {[['Completion rate', pct(summary.rate), `${fmtDate(from)} – ${fmtDate(to)}`], ['Current streak', `${overall.current}`, `${overall.current === 1 ? 'day' : 'days'} · up to 5 years`], ['Longest streak', `${overall.longest}`, `${overall.longest === 1 ? 'day' : 'days'} · up to 5 years`], ['This week', pct(wk.rate), `${wk.completed} of ${wk.resolved}`], ['This month', pct(mo.rate), `${mo.completed} of ${mo.resolved}`]].map(([k, v, s]) => (
              <div key={k} className="card p-4"><dt className="eyebrow">{k}</dt><dd className={cn('serif mt-2 text-4xl tabular-nums', k === 'Current streak' ? 'text-accent-strong' : k === 'Longest streak' ? 'text-violet-strong' : '')}>{v}</dd><p className="mt-1 truncate text-xs text-muted">{s}</p></div>
            ))}
          </dl>
          {!hasData ? <EmptyState title="No completed or missed habits in this range" /> : (
            <div className="grid gap-4 lg:grid-cols-2">
              <Card title="Daily completion" className="lg:col-span-2" note="Counts scheduled habits by outcome. Past scheduled habits without a saved completion count as missed; open habits and days with nothing scheduled are excluded.">
                <ChartFrame height={240} label="Daily completion chart">{(width, height) => <BarChart width={width} height={height} data={daily} margin={{ left: -20, right: 4 }}><CartesianGrid vertical={false} stroke={p.grid} /><XAxis dataKey="label" {...axis} minTickGap={18} /><YAxis allowDecimals={false} {...axis} /><Tooltip {...tip} formatter={(v, n) => [v ?? 0, n ?? '']} labelFormatter={(_, pl) => { const d = pl?.[0]?.payload; return d ? `${fmtDate(d.date)} · ${pct(d.rate)}` : ''; }} /><Legend wrapperStyle={{ fontSize: 12, color: p.tick }} /><Bar dataKey="completed" name="Completed" stackId="a" fill={p.accent} minPointSize={0} stroke={p.fg} strokeWidth={0.75} /><Bar dataKey="partial" name="Partial" stackId="a" fill={p.partial} minPointSize={0} stroke={p.fg} strokeWidth={0.75} /><Bar dataKey="missed" name="Missed" stackId="a" fill={p.missed} minPointSize={0} stroke={p.fg} strokeWidth={0.75} radius={[3, 3, 0, 0]} /></BarChart>}</ChartFrame>
              </Card>
              <Card title="Weekly completion"><ChartFrame height={224} label="Weekly completion chart">{(width, height) => <LineChart width={width} height={height} data={weekly} margin={{ left: -20, right: 12 }}><CartesianGrid vertical={false} stroke={p.grid} /><XAxis dataKey="label" {...axis} /><YAxis domain={[0, 100]} unit="%" {...axis} /><Tooltip {...tip} formatter={(v) => [`${v ?? 0}%`, 'Completion']} /><Line type="monotone" dataKey="rate" stroke={p.info} strokeWidth={3} dot={{ r: 4, fill: p.info, stroke: p.fg, strokeWidth: 1.5 }} /></LineChart>}</ChartFrame></Card>
              <Card title="Monthly completion" note="Last 12 months"><ChartFrame height={224} label="Monthly completion chart">{(width, height) => <BarChart width={width} height={height} data={monthly} margin={{ left: -20, right: 4 }}><CartesianGrid vertical={false} stroke={p.grid} /><XAxis dataKey="label" {...axis} /><YAxis domain={[0, 100]} unit="%" {...axis} /><Tooltip {...tip} formatter={(v) => [`${v ?? 0}%`, 'Completion']} /><Bar dataKey="rate" fill={p.info} minPointSize={0} stroke={p.fg} strokeWidth={0.75} radius={[3, 3, 0, 0]} /></BarChart>}</ChartFrame></Card>
              <Card title="Habit consistency"><ChartFrame height={Math.max(150, consistency.length * 34 + 30)} label="Habit consistency chart">{(width, height) => <BarChart width={width} height={height} data={consistency} layout="vertical" margin={{ left: 0, right: 16 }}><CartesianGrid horizontal={false} stroke={p.grid} /><XAxis type="number" domain={[0, 100]} unit="%" {...axis} /><YAxis type="category" dataKey="name" width={96} {...axis} tickFormatter={(s: string) => (s.length > 14 ? s.slice(0, 13) + '…' : s)} /><Tooltip {...tip} formatter={(v, _n, e) => [`${v ?? 0}% of ${e.payload.n}`, 'Completed']} /><Bar dataKey="rate" minPointSize={0} fill={p.accent} stroke={p.fg} strokeWidth={0.75} radius={[0, 3, 3, 0]} /></BarChart>}</ChartFrame></Card>
              <Card title="Category performance">{cats.length === 0 ? <p className="text-sm text-muted">No data.</p> : <ChartFrame height={Math.max(150, cats.length * 40 + 30)} label="Category performance chart">{(width, height) => <BarChart width={width} height={height} data={cats} layout="vertical" margin={{ left: 0, right: 16 }}><CartesianGrid horizontal={false} stroke={p.grid} /><XAxis type="number" domain={[0, 100]} unit="%" {...axis} /><YAxis type="category" dataKey="name" width={96} {...axis} tickFormatter={(s: string) => (s.length > 14 ? s.slice(0, 13) + '…' : s)} /><Tooltip {...tip} formatter={(v, _n, e) => [`${v ?? 0}% of ${e.payload.n}`, 'Completed']} /><Bar dataKey="rate" minPointSize={0} fill={p.accent} stroke={p.fg} strokeWidth={0.75} radius={[3, 3, 3, 0]} /></BarChart>}</ChartFrame>}</Card>
              <Card title="Weekday and weekend">
                <div className="grid grid-cols-2 gap-4">{([['Weekdays', wvw.weekday], ['Weekends', wvw.weekend]] as const).map(([k, v]) => (
                  <div key={k}><p className="text-sm text-muted">{k}</p><p className="serif mt-1 text-4xl tabular-nums">{pct(v.rate)}</p><div className="mt-3 h-1.5 overflow-hidden rounded bg-line/10"><div className="h-full" style={{ width: `${(v.rate ?? 0) * 100}%`, backgroundColor: p.info }} /></div><p className="mt-2 text-xs text-muted">{v.completed} of {v.completed + v.partial + v.missed}</p></div>
                ))}</div>
              </Card>
              <Card title="Most consistent">{best.length === 0 ? <p className="text-sm text-muted">Needs at least 3 recorded occurrences per habit.</p> : <ul className="divide-y divide-line/10">{best.map((s) => <li key={s.habitId} className="flex justify-between py-2 text-sm"><span className="truncate pr-3">{nameOf(s.habitId)}</span><span className="tabular-nums text-accent-strong">{pct(s.rate)}</span></li>)}</ul>}</Card>
              <Card title="Needs attention">{attention.length === 0 ? <p className="text-sm text-muted">No habits need attention in this range.</p> : <ul className="divide-y divide-line/10">{attention.map((s) => <li key={s.habitId} className="flex justify-between py-2 text-sm"><span className="truncate pr-3">{nameOf(s.habitId)}</span><span className="shrink-0 tabular-nums text-amber-strong">{pct(s.rate)}{s.recentMisses >= 3 ? ` · ${s.recentMisses} missed in a row` : ''}</span></li>)}</ul>}</Card>
            </div>
          )}
          <Card title="Activity" note="Each square is a day. Stronger shading means a higher completion share among resolved habits. Open habits have a neutral shade; an empty outline means nothing was scheduled.">
            <div className="scroll-x pb-2">
              <svg role="img" aria-label="Activity heatmap for the past year" width={53 * 15 + 28} height={7 * 15 + 22}>
                {heat.map((col, w) => { const first = col.find((d) => d.slice(8) <= '07'); return first && first.slice(8) <= '07' && (w === 0 || col[0].slice(5, 7) !== heat[w - 1][0].slice(5, 7)) ? <text key={w} x={28 + w * 15} y={10} fontSize="10" style={{ fill: 'rgb(var(--muted))' }}>{shortMonth(first)}</text> : null; })}
                {[1, 3, 5].map((i) => { const d = heat[0][i]; return <text key={i} x={0} y={22 + i * 15 + 10} fontSize="10" style={{ fill: 'rgb(var(--muted))' }}>{WEEKDAY_SHORT[dow(d)].slice(0, 3)}</text>; })}
                {heat.map((col, w) => col.map((date, d) => {
                  if (date > today) return null;
                  const a = byDate.get(date);
                  const scheduled = a?.scheduled ?? 0;
                  const resolved = (a?.completed ?? 0) + (a?.partial ?? 0) + (a?.missed ?? 0);
                  const pending = a?.pending ?? 0;
                  const lv = heatLevel(a);
                  const fill = scheduled === 0
                    ? 'transparent'
                    : resolved === 0
                      ? 'rgb(var(--line) / 0.08)'
                      : lv === 0
                        ? 'rgb(var(--line) / 0.16)'
                        : `rgb(var(--chart-completed) / ${[0, 0.28, 0.5, 0.75, 1][lv]})`;
                  const r = a ? rateOf(a) : null;
                  const label = scheduled === 0
                    ? 'nothing scheduled'
                    : resolved === 0
                      ? `${pending} scheduled, none resolved yet`
                      : `${Math.round((r ?? 0) * 100)}% completed of ${resolved} resolved${pending ? `, ${pending} still open` : ''}`;
                  return <rect key={date} x={28 + w * 15} y={18 + d * 15} width={12} height={12} rx={2} style={{ fill, stroke: scheduled === 0 ? 'rgb(var(--line) / 0.12)' : 'none' }}><title>{`${fmtDate(date)}: ${label}`}</title></rect>;
                }))}
              </svg>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
