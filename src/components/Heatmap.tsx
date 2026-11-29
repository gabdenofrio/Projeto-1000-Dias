import { useMemo } from 'react';
import type { DayResult } from '@/lib/coherence';
import { addDays, fmtFull, PROJECT_DAYS, todayISO } from '@/lib/dates';
import { cx } from './ui';

export function heatColor(d: DayResult | undefined, future: boolean): { bg: string; title: string } {
  if (future) return { bg: 'bg-transparent border border-line/70', title: 'futuro' };
  if (!d) return { bg: 'bg-raised', title: 'sem dados' };
  if (d.status === 'rest') return { bg: 'bg-transparent border border-dashed border-accent/60', title: 'pausa programada' };
  if (d.index == null) return { bg: 'bg-raised', title: 'sem registros' };
  const v = d.index;
  const cls = v >= 90 ? 'bg-accent' : v >= 75 ? 'bg-accent/75' : v >= 55 ? 'bg-accent/50' : v >= 30 ? 'bg-accent/30' : 'bg-accent/15';
  return { bg: cls, title: `${Math.round(v)}` };
}

export function Heatmap({ start, days, onSelect, selected }: { start: string; days: DayResult[]; onSelect?: (date: string) => void; selected?: string | null }) {
  const today = todayISO();
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const cells = Array.from({ length: PROJECT_DAYS }, (_, i) => addDays(start, i));
  return (
    <div>
      <div className="grid gap-[3px] [grid-template-columns:repeat(25,minmax(0,1fr))] md:[grid-template-columns:repeat(50,minmax(0,1fr))]">
        {cells.map((date, i) => {
          const future = date > today;
          const d = byDate.get(date);
          const { bg, title } = heatColor(d, future);
          return (
            <button key={date} type="button" disabled={future} onClick={() => onSelect?.(date)}
              title={`Dia ${i + 1} · ${fmtFull(date)} · ${title}${d?.coverage != null && !future ? ` · cobertura ${Math.round(d.coverage * 100)}%` : ''}`}
              aria-label={`Dia ${i + 1}, ${fmtFull(date)}: ${title}`}
              className={cx('aspect-square rounded-[3px] transition', bg, date === today && 'ring-2 ring-ink ring-offset-1 ring-offset-surface', selected === date && 'ring-2 ring-sky-400', !future && 'hover:opacity-80')} />
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted">
        <span className="flex items-center gap-1.5">menos<span className="h-2.5 w-2.5 rounded-[3px] bg-accent/15" /><span className="h-2.5 w-2.5 rounded-[3px] bg-accent/30" /><span className="h-2.5 w-2.5 rounded-[3px] bg-accent/50" /><span className="h-2.5 w-2.5 rounded-[3px] bg-accent/75" /><span className="h-2.5 w-2.5 rounded-[3px] bg-accent" />mais</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-raised" />sem registros</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] border border-dashed border-accent/60" />pausa programada</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] border border-line" />futuro</span>
      </div>
    </div>
  );
}
