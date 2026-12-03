import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Check, ChevronRight, Clock, Plus, Sparkles } from 'lucide-react';
import { useCheckinDone } from './Checkin';
import { Card, Coverage, Field, Note, PageHeader, Ring, Scale, Toggle, cx } from '@/components/ui';
import { DayTypePicker, HabitLogSheet, MetricLogSheet, STATUS_LABEL, STATUS_STYLE, useLogHabit } from '@/components/logging';
import { useAreas, useDayResults, useHabits, useMetrics, useProfile, useSave, useTable } from '@/data/hooks';
import { scheduleFor, isIndexMetric, aggregate } from '@/lib/coherence';
import { addDays, fmtLong, minToTime, nowTimeHM, PROJECT_DAYS, projectDay, timeToMin, todayISO, weekday } from '@/lib/dates';
import type { DailyCheckin, DailyPlan, Deliverable, Habit, HabitLog, HabitSchedule } from '@/lib/types';

interface Slot { habit: Habit; schedule: HabitSchedule | null; log?: HabitLog; start: number | null; end: number | null }

export default function Today() {
  const [params] = useSearchParams();
  const [date, setDate] = useState(() => (/^\d{4}-\d{2}-\d{2}$/.test(params.get('data') ?? '') ? params.get('data')! : todayISO()));
  const isToday = date === todayISO();
  const { profile } = useProfile();
  const areas = useAreas();
  const metrics = useMetrics();
  const { habits, schedules } = useHabits();
  const { days } = useDayResults(date, date);
  const result = days[0];
  const plans = useTable<DailyPlan>('daily_plans', { eq: { local_date: date } });
  const checkins = useTable<DailyCheckin>('daily_checkins', { eq: { local_date: date } });
  const logsQ = useTable<HabitLog>('habit_logs', { eq: { local_date: date } });
  const obsQ = useTable<any>('metric_observations', { eq: { local_date: date } });
  const planSave = useSave('daily_plans');
  const checkinSave = useSave('daily_checkins');
  const logHabit = useLogHabit();
  const [sheet, setSheet] = useState<Slot | null>(null);
  const [metricSheet, setMetricSheet] = useState<string | null | false>(false);

  const plan = plans.data?.[0];
  const checkin = checkins.data?.[0];
  const logs = logsQ.data ?? [];
  const start = profile?.start_date ?? '2026-11-29';
  const dayN = projectDay(start, date);
  const mission = profile?.business_week?.[String(weekday(date))] ?? '';

  const savePlan = (patch: Partial<DailyPlan>) =>
    planSave.upsert.mutate({ rows: { local_date: date, ...pickPlan(plan), ...patch }, onConflict: 'user_id,local_date' });
  const saveCheckin = (patch: Partial<DailyCheckin>) =>
    checkinSave.upsert.mutate({ rows: { local_date: date, ...patch }, onConflict: 'user_id,local_date' });

  const slots: Slot[] = useMemo(() => {
    const byHabit = new Map(logs.map((l) => [l.habit_id, l]));
    return habits
      .filter((h) => !h.archived_at || h.archived_at.slice(0, 10) > date)
      .map((h) => {
        const schedule = scheduleFor(h.id, date, schedules);
        const log = byHabit.get(h.id);
        if (!schedule && !log) return null;
        const start = timeToMin(schedule?.planned_time ?? log?.planned_time ?? null);
        return { habit: h, schedule, log, start, end: start != null && schedule?.duration_min ? start + schedule.duration_min : start };
      })
      .filter(Boolean)
      .sort((a, b) => (a!.start ?? 9999) - (b!.start ?? 9999)) as Slot[];
  }, [habits, schedules, logs, date]);

  const essential = !!plan?.essential_mode;
  const dayType = plan?.day_type ?? 'normal';
  const now = timeToMin(nowTimeHM())!;
  const visible = essential ? slots.filter((s) => s.habit.is_essential) : slots;
  const nextSlot = isToday ? visible.find((s) => !s.log && s.start != null && s.start >= now - 5) : undefined;
  const overdue = isToday ? visible.filter((s) => !s.log && s.end != null && s.end < now) : [];

  // Conflitos: blocos que se sobrepõem (exceto o sono, que atravessa a noite).
  const conflicts: [Slot, Slot][] = [];
  const timed = visible.filter((s) => s.start != null && s.end != null && s.end - s.start! < 300);
  for (let i = 0; i < timed.length - 1; i++) {
    const a = timed[i], b = timed[i + 1];
    if (a.end! > b.start!) conflicts.push([a, b]);
  }
  // Tempo livre entre 05:00 e 22:00, fora dos blocos planejados.
  const freeMin = useMemo(() => {
    const dayStart = 5 * 60, dayEnd = 22 * 60;
    const blocks = visible.filter((s) => s.start != null && s.end != null && s.start! < dayEnd).map((s) => [Math.max(dayStart, s.start!), Math.min(dayEnd, s.end!)] as [number, number]).sort((a, b) => a[0] - b[0]);
    let cursor = isToday ? Math.max(dayStart, now) : dayStart, free = 0;
    for (const [s, e] of blocks) { if (s > cursor) free += s - cursor; cursor = Math.max(cursor, e); }
    if (dayEnd > cursor) free += dayEnd - cursor;
    return free;
  }, [visible, isToday, now]);

  const indexMetrics = metrics.data.filter(isIndexMetric);
  const deliverables: Deliverable[] = plan?.deliverables?.length ? plan.deliverables : [{ text: '', done: false }, { text: '', done: false }, { text: '', done: false }];
  const lowEnergy = checkin?.energy != null && checkin.energy <= 2;
  const threshold = Number(profile?.coverage_threshold ?? 60);
  const checkinDone = useCheckinDone(date);

  return (
    <div>
      <PageHeader
        eyebrow={<span className="tabular">Dia {dayN > 0 && dayN <= PROJECT_DAYS ? dayN : '—'} de {PROJECT_DAYS}</span>}
        title={<span>{isToday ? 'Hoje' : fmtLong(date)}</span>}
        subtitle={isToday ? <span>{fmtLong(date)}</span> : undefined}
        actions={
          <div className="flex items-center gap-1">
            <button className="btn-outline h-9 px-3" onClick={() => setDate(addDays(date, -1))} aria-label="Dia anterior">‹</button>
            {!isToday && <button className="btn-outline h-9 px-3 text-xs" onClick={() => setDate(todayISO())}>Hoje</button>}
            <button className="btn-outline h-9 px-3" onClick={() => setDate(addDays(date, 1))} aria-label="Próximo dia">›</button>
          </div>
        }
      />

      {!checkinDone.loading && (
        <Link to={`/checkin?data=${date}`} className={cx('mb-4 flex items-center gap-3 rounded-2xl p-4', checkinDone.done ? 'card' : 'bg-accent text-accent-ink')}>
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{checkinDone.done ? 'Check-in feito' : 'Fazer o check-in do dia'}</div>
            <div className={cx('text-sm', checkinDone.done ? 'text-muted' : 'opacity-80')}>{checkinDone.done ? 'Toque para revisar ou completar.' : 'Um formulário só, com tudo do dia. Uns 3 minutos.'}</div>
          </div>
          <ChevronRight size={18} />
        </Link>
      )}

      {dayN < 1 && <div className="mb-4"><Note>A jornada começa em {start.split('-').reverse().join('/')}. Você já pode registrar, mas os dias anteriores não entram nos 1.000.</Note></div>}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1 lg:self-start">
          <div className="flex items-center gap-5">
            <Ring value={result?.index ?? null} sub="coerência" />
            <div className="min-w-0 flex-1 space-y-1.5 text-sm">
              <div><span className="text-muted">Registrados </span><span className="font-semibold tabular">{result?.logged ?? 0}/{result?.applicable ?? 0}</span></div>
              <Coverage coverage={result?.coverage ?? null} threshold={threshold} />
              {result?.status === 'rest' && <div className="text-xs text-muted">Dia de pausa: nada é penalizado.</div>}
              {result?.status === 'no_data' && <div className="text-xs text-muted">Sem registros ainda. Ausência de dado não é nota zero.</div>}
              <div className="text-xs text-muted">Tempo livre {isToday ? 'restante' : 'planejado'}: <span className="font-medium text-ink tabular">{Math.floor(freeMin / 60)}h{String(freeMin % 60).padStart(2, '0')}</span></div>
            </div>
          </div>
          <div className="mt-5 space-y-3 border-t border-line pt-4">
            <div className="eyebrow">Tipo de dia</div>
            <DayTypePicker value={dayType} onChange={(v) => savePlan({ day_type: v })} />
            <Toggle checked={essential} onChange={(v) => savePlan({ essential_mode: v })} label={<span>Dia Essencial <span className="text-muted">· só o essencial conta</span></span>} />
          </div>
          <div className="mt-5 border-t border-line pt-4">
            <Field label="Energia percebida agora"><Scale value={checkin?.energy} onChange={(v) => saveCheckin({ energy: v })} low="Esgotada" high="Muito disposta" /></Field>
          </div>
        </Card>

        <div className="space-y-4 lg:col-span-2">
          {isToday && nextSlot && (
            <div className="card flex items-center gap-3 p-4">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-strong"><Clock size={18} /></div>
              <div className="min-w-0 flex-1">
                <div className="eyebrow">Próximo</div>
                <div className="truncate font-medium">{minToTime(nextSlot.start!)} · {nextSlot.habit.name}</div>
              </div>
              <button className="btn-outline h-9" onClick={() => setSheet(nextSlot)}>Registrar</button>
            </div>
          )}

          {(conflicts.length > 0 || overdue.length > 0 || lowEnergy) && (
            <Card title="Ajustes sugeridos">
              <ul className="space-y-2.5 text-sm">
                {conflicts.map(([a, b]) => (
                  <li key={a.habit.id + b.habit.id} className="flex gap-2"><AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-500" />
                    <span>“{a.habit.name}” termina às {minToTime(a.end!)}, depois do início de “{b.habit.name}” ({minToTime(b.start!)}). Ajuste os horários em Configurações se for recorrente.</span></li>
                ))}
                {overdue.length > 0 && (
                  <li className="flex gap-2"><Sparkles size={16} className="mt-0.5 shrink-0 text-accent-strong" />
                    <span>{overdue.length} {overdue.length === 1 ? 'atividade passou' : 'atividades passaram'} do horário sem registro. Registre o que aconteceu, ou reprograme sem culpa: não é preciso compensar amanhã.</span></li>
                )}
                {lowEnergy && !essential && (
                  <li className="flex flex-wrap items-center gap-2"><Sparkles size={16} className="shrink-0 text-accent-strong" />
                    <span className="flex-1">Energia baixa hoje. Que tal ativar o Dia Essencial e proteger só o que importa?</span>
                    <button className="btn-outline h-8 text-xs" onClick={() => savePlan({ essential_mode: true })}>Ativar</button></li>
                )}
              </ul>
            </Card>
          )}

          <Card title="Foco do dia">
            <div className="space-y-3">
              <PlanLine label="Prioridade principal" value={plan?.main_priority ?? ''} done={!!plan?.main_priority_done}
                onText={(t) => savePlan({ main_priority: t })} onDone={(d) => savePlan({ main_priority_done: d })} big />
              <div className="eyebrow pt-1">Três entregas importantes</div>
              {deliverables.slice(0, 3).map((d, i) => (
                <PlanLine key={i} label={`Entrega ${i + 1}`} value={d.text} done={d.done}
                  onText={(t) => savePlan({ deliverables: deliverables.map((x, j) => (j === i ? { ...x, text: t } : x)) })}
                  onDone={(v) => savePlan({ deliverables: deliverables.map((x, j) => (j === i ? { ...x, done: v } : x)) })} />
              ))}
              <div className="eyebrow pt-1">Missão do negócio digital</div>
              <PlanLine label="Missão" value={plan?.business_mission ?? mission} done={!!plan?.business_mission_done}
                onText={(t) => savePlan({ business_mission: t })} onDone={(v) => savePlan({ business_mission_done: v, business_mission: plan?.business_mission ?? mission })} />
            </div>
          </Card>

          <Card title="Rotina e hábitos" action={<Link to="/agenda" className="text-xs text-muted hover:text-ink">Ver semana</Link>} pad={false}>
            {visible.length === 0 ? (
              <div className="p-4"><p className="text-sm text-muted">Nenhuma atividade programada para este dia. Cadastre hábitos em <Link className="underline" to="/configuracoes">Configurações</Link>.</p></div>
            ) : (
              <ul className="divide-y divide-line border-t border-line">
                {visible.map((s) => {
                  const area = areas.data.find((a) => a.id === s.habit.area_id);
                  const st = s.log?.status;
                  const isNext = nextSlot?.habit.id === s.habit.id;
                  return (
                    <li key={s.habit.id} className={cx('flex items-center gap-3 px-4 py-3', isNext && 'bg-accent/10')}>
                      <div className="w-11 shrink-0 text-sm font-medium tabular text-muted">{s.start != null ? minToTime(s.start) : '—'}</div>
                      <button className="min-w-0 flex-1 text-left" onClick={() => setSheet(s)}>
                        <div className={cx('truncate text-[15px]', st === 'done' && 'text-muted line-through decoration-line')}>{s.habit.name}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-faint">
                          <span>{area?.name ?? 'Sem área'}</span>
                          {s.schedule?.duration_min ? <span>· {s.schedule.duration_min} min</span> : null}
                          {s.habit.is_essential && <span className="text-accent-strong">· essencial</span>}
                          {s.log?.quality && <span>· qualidade {s.log.quality}/5</span>}
                          {st && st !== 'done' && <span className={cx('rounded-full border px-1.5', STATUS_STYLE[st])}>{STATUS_LABEL[st]}</span>}
                        </div>
                      </button>
                      <button aria-label={st === 'done' ? 'Desmarcar' : 'Concluir'}
                        onClick={() => logHabit(s.habit.id, date, st === 'done'
                          ? { status: 'planned', actual_time: null, actual_duration_min: null }
                          : { status: 'done', planned_time: s.schedule?.planned_time ?? null, actual_time: isToday ? nowTimeHM() : null, actual_duration_min: s.schedule?.duration_min ?? null })}
                        className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-full border transition', st === 'done' ? 'border-accent bg-accent text-accent-ink' : 'border-line text-transparent hover:text-faint')}>
                        <Check size={17} strokeWidth={2.5} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {essential && slots.length > visible.length && (
              <div className="border-t border-line px-4 py-2.5 text-xs text-muted">{slots.length - visible.length} atividades não essenciais ocultas no Dia Essencial.</div>
            )}
          </Card>

          <Card title="Indicadores de hoje" action={<button className="btn-ghost h-8 px-2 text-xs" onClick={() => setMetricSheet(null)}><Plus size={14} /> Registrar</button>}>
            {indexMetrics.length === 0 && (obsQ.data ?? []).length === 0 ? (
              <p className="text-sm text-muted">Nenhum registro hoje. Use “Registrar” para lançar qualquer indicador, como passos, páginas lidas ou publicações.</p>
            ) : (
              <ul className="space-y-2">
                {indexMetrics.map((m) => {
                  const v = aggregate((obsQ.data ?? []).filter((o: any) => o.metric_id === m.id).map((o: any) => Number(o.value)), m.aggregation);
                  return (
                    <li key={m.id}>
                      <button className="flex w-full items-center justify-between rounded-xl bg-raised px-3.5 py-2.5 text-left text-sm" onClick={() => setMetricSheet(m.id)}>
                        <span>{m.name}</span>
                        <span className="tabular text-muted">{v == null ? 'sem registro' : `${v} / ${m.target_value} ${m.unit ?? ''}`}</span>
                      </button>
                    </li>
                  );
                })}
                {(obsQ.data ?? []).filter((o: any) => !indexMetrics.some((m) => m.id === o.metric_id)).map((o: any) => {
                  const m = metrics.data.find((x) => x.id === o.metric_id);
                  return <li key={o.id} className="flex justify-between px-1 text-sm"><span className="text-muted">{m?.name}</span><span className="tabular">{o.value} {o.unit ?? ''}</span></li>;
                })}
              </ul>
            )}
          </Card>

          <Card>
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-medium">Revisão do dia</div>
                <div className="text-sm text-muted">{checkin?.reviewed_at ? 'Feita. Você pode editar quando quiser.' : 'Sugerida às 21h30: 2 minutos para fechar o dia com gentileza.'}</div>
              </div>
              <Link to={`/revisoes?dia=${date}`} className="btn-outline h-9 shrink-0">Abrir <ChevronRight size={15} /></Link>
            </div>
          </Card>
        </div>
      </div>

      <HabitLogSheet open={!!sheet} onClose={() => setSheet(null)} habit={sheet?.habit ?? null} schedule={sheet?.schedule ?? null} log={sheet?.log} date={date} />
      <MetricLogSheet open={metricSheet !== false} onClose={() => setMetricSheet(false)} metrics={metrics.data} areas={areas.data} date={date} initialMetricId={metricSheet || null} />
    </div>
  );
}

function pickPlan(p?: DailyPlan) {
  if (!p) return {};
  const { day_type, essential_mode, main_priority, main_priority_done, deliverables, business_mission, business_mission_done } = p;
  return { day_type, essential_mode, main_priority, main_priority_done, deliverables, business_mission, business_mission_done };
}

function PlanLine({ label, value, done, onText, onDone, big }: { label: string; value: string; done: boolean; onText: (t: string) => void; onDone: (d: boolean) => void; big?: boolean }) {
  const [text, setText] = useState(value);
  const [focused, setFocused] = useState(false);
  const shown = focused ? text : value;
  return (
    <div className="flex items-center gap-2.5">
      <button aria-label={done ? 'Desmarcar' : 'Marcar como feito'} onClick={() => onDone(!done)} disabled={!value}
        className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-full border transition disabled:opacity-40', done ? 'border-accent bg-accent text-accent-ink' : 'border-line text-transparent')}>
        <Check size={14} strokeWidth={3} />
      </button>
      <input className={cx('input h-10 border-transparent bg-raised', big && 'h-11 font-medium', done && 'text-muted line-through')} placeholder={label}
        value={shown} onFocus={() => { setText(value); setFocused(true); }}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => { setFocused(false); if (text !== value) onText(text); }}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
    </div>
  );
}
