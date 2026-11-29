import { Link } from 'react-router-dom';
import type { DayResult } from '@/lib/coherence';
import type { LifeArea } from '@/lib/types';
import { fmtLong } from '@/lib/dates';
import { Coverage, Sheet, cx, pct } from './ui';

const DAY_TYPE: Record<string, string> = { normal: 'Dia normal', rest: 'Descanso', vacation: 'Férias', sick: 'Doença', unexpected: 'Imprevisto' };

/** Drill-down: mostra os registros que compõem o índice de um dia. */
export function DayDetailSheet({ day, areas, onClose, threshold }: { day: DayResult | null; areas: LifeArea[]; onClose: () => void; threshold: number }) {
  if (!day) return null;
  const byArea = areas.map((a) => ({ a, items: day.items.filter((i) => i.areaId === a.id), s: day.areas[a.id] })).filter((x) => x.items.length);
  return (
    <Sheet open={!!day} onClose={onClose} title={<span>{fmtLong(day.date)}</span>}>
      <div className="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <div className="text-3xl font-semibold tabular">{day.index == null ? '—' : Math.round(day.index)}</div>
        <div className="text-sm text-muted">consistência {pct(day.consistency)} · qualidade {pct(day.quality)}</div>
        <Coverage coverage={day.coverage} threshold={threshold} />
      </div>
      <div className="mb-4 flex gap-2 text-xs">
        <span className="chip">{DAY_TYPE[day.dayType]}</span>
        {day.essentialMode && <span className="chip">Dia Essencial</span>}
      </div>
      {byArea.length === 0 ? (
        <p className="text-sm text-muted">Nenhum item aplicável neste dia.</p>
      ) : (
        <div className="space-y-4">
          {byArea.map(({ a, items, s }) => (
            <div key={a.id}>
              <div className="mb-1.5 flex justify-between text-sm"><span className="font-medium">{a.name}</span><span className="tabular text-muted">{pct(s?.consistency ?? null)}</span></div>
              <ul className="space-y-1">
                {items.map((it) => (
                  <li key={it.key} className="flex justify-between gap-3 rounded-lg bg-raised px-3 py-2 text-sm">
                    <span className="truncate">{it.label}</span>
                    <span className={cx('shrink-0 tabular', it.score == null ? 'text-faint' : 'text-ink')}>{it.score == null ? 'sem registro' : `${Math.round(it.score * 100)}%`}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      <Link to={`/?data=${day.date}`} className="btn-outline mt-5 w-full" onClick={onClose}>Abrir o dia para editar registros</Link>
    </Sheet>
  );
}
