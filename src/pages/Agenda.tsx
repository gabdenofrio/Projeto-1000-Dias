import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, Note, PageHeader, cx } from '@/components/ui';
import { useAreas, useHabits, useProfile } from '@/data/hooks';
import { scheduleFor } from '@/lib/coherence';
import { addDays, fmtShort, hhmm, minToTime, timeToMin, todayISO, weekStart, WEEKDAYS_LONG, weekday } from '@/lib/dates';

export default function Agenda() {
  const [ws, setWs] = useState(weekStart(todayISO()));
  const { habits, schedules } = useHabits();
  const areas = useAreas();
  const { profile } = useProfile();
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const today = todayISO();

  return (
    <div>
      <PageHeader eyebrow="Planejamento" title="Agenda" subtitle="Sua rotina planejada por dia. Um bloco planejado não significa atividade concluída: o registro acontece na tela Hoje."
        actions={<div className="flex gap-1"><button className="btn-outline h-9 px-3" onClick={() => setWs(addDays(ws, -7))}>‹</button><button className="btn-outline h-9 px-3 text-xs" onClick={() => setWs(weekStart(today))}>Esta semana</button><button className="btn-outline h-9 px-3" onClick={() => setWs(addDays(ws, 7))}>›</button></div>} />
      <div className="mb-4"><Note>Google Calendar, time blocking, cronômetro e o “Planejar meu dia” chegam na Fase 2. Nenhum calendário externo está conectado agora.</Note></div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {days.map((d) => {
          const items = habits
            .filter((h) => !h.archived_at)
            .map((h) => ({ h, s: scheduleFor(h.id, d, schedules) }))
            .filter((x) => x.s)
            .sort((a, b) => (timeToMin(a.s!.planned_time) ?? 0) - (timeToMin(b.s!.planned_time) ?? 0));
          const mission = profile?.business_week?.[String(weekday(d))];
          return (
            <Card key={d} className={cx(d === today && 'border-accent')} title={<span>{WEEKDAYS_LONG[weekday(d)]} <span className="font-normal text-muted">· {fmtShort(d)}</span></span>}
              action={<Link to={`/?data=${d}`} className="text-xs text-muted hover:text-ink">Abrir</Link>}>
              {mission && <div className="mb-3 rounded-lg bg-accent-soft px-3 py-2 text-xs"><span className="font-medium">Negócio:</span> {mission}</div>}
              <ul className="space-y-1.5">
                {items.map(({ h, s }) => {
                  const st = timeToMin(s!.planned_time);
                  const area = areas.data.find((a) => a.id === h.area_id);
                  return (
                    <li key={h.id} className="flex gap-2.5 text-sm">
                      <span className="w-[86px] shrink-0 tabular text-muted">{hhmm(s!.planned_time)}{st != null && s!.duration_min ? `–${minToTime(st + s!.duration_min)}` : ''}</span>
                      <span className="min-w-0"><span className="block truncate">{h.name}</span><span className="text-[11px] text-faint">{area?.name}</span></span>
                    </li>
                  );
                })}
                {!items.length && <li className="text-sm text-muted">Nada planejado.</li>}
              </ul>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
