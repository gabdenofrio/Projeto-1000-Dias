import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { Card, Field, Note, PageHeader, Scale, Segmented, cx } from '@/components/ui';
import { DayTypePicker } from '@/components/logging';
import { BOOK_AREA, progressOf, useBookSources } from '@/components/Book';
import { useAreas, useHabits, useMetrics, useProfile, useTable } from '@/data/hooks';
import { store } from '@/data/store';
import { aggregate, scheduleFor } from '@/lib/coherence';
import { addDays, fmtLong, PROJECT_DAYS, projectDay, todayISO, weekday } from '@/lib/dates';
import type { DailyCheckin, DailyPlan, Habit, HabitLog, HabitSchedule, JournalEntry, MetricDefinition, MetricObservation } from '@/lib/types';

/** Origem das observações lançadas pelo check-in: assim o formulário reabre com os valores e edita em vez de duplicar. */
export const CHECKIN_SOURCE = 'checkin';
const JOURNAL_TAG = 'check-in';

type Answer = 'done' | 'partial' | 'skipped' | 'not_applicable';
const ANSWERS: { v: Answer; label: string }[] = [
  { v: 'done', label: 'Fiz' },
  { v: 'partial', label: 'Em parte' },
  { v: 'skipped', label: 'Não fiz' },
  { v: 'not_applicable', label: 'Não se aplicava' },
];

const DAY_SCALES: [keyof DailyCheckin, string, string, string][] = [
  ['energy', 'Energia', 'Esgotada', 'Muito disposta'],
  ['mood', 'Humor', 'Muito baixo', 'Muito bom'],
  ['stress', 'Estresse', 'Nenhum', 'Muito alto'],
  ['sleep_quality', 'Qualidade do sono', 'Muito ruim', 'Excelente'],
];
const CLOSING: [keyof DailyCheckin, string][] = [
  ['review_did_well', 'O que fiz bem hoje?'],
  ['review_memory', 'Qual momento quero lembrar?'],
  ['review_adjust', 'O que posso ajustar amanhã?'],
];

/** Métricas que entram no check-in: diárias sempre; semanais aos domingos; mensais no último dia do mês. */
export function checkinMetrics(metrics: MetricDefinition[], date: string) {
  const sunday = weekday(date) === 0;
  const lastOfMonth = addDays(date, 1).slice(8) === '01';
  return metrics.filter((m) => m.active && (m.frequency === 'daily' || (m.frequency === 'weekly' && sunday) || (m.frequency === 'monthly' && lastOfMonth)));
}

export function useCheckinDone(date: string) {
  const q = useTable<DailyCheckin>('daily_checkins', { eq: { local_date: date } });
  return { done: !!q.data?.[0]?.reviewed_at, loading: q.isLoading };
}

export default function Checkin() {
  const [params] = useSearchParams();
  const today = todayISO();
  const initial = /^\d{4}-\d{2}-\d{2}$/.test(params.get('data') ?? '') ? params.get('data')! : today;
  const [date, setDate] = useState(initial);
  const nav = useNavigate();
  const qc = useQueryClient();
  const { profile } = useProfile();
  const areas = useAreas();
  const metrics = useMetrics();
  const { habits, schedules } = useHabits();
  const plans = useTable<DailyPlan>('daily_plans', { eq: { local_date: date } });
  const checkins = useTable<DailyCheckin>('daily_checkins', { eq: { local_date: date } });
  const logsQ = useTable<HabitLog>('habit_logs', { eq: { local_date: date } });
  const obsQ = useTable<MetricObservation>('metric_observations', { eq: { local_date: date } });
  const journalQ = useTable<JournalEntry>('journal_entries', { eq: { local_date: date } });
  const book = useBookSources();
  const reading = useMemo(() => book.sources.filter((b) => b.status === 'estudando'), [book.sources]);

  const loading = plans.isLoading || checkins.isLoading || logsQ.isLoading || obsQ.isLoading || journalQ.isLoading || areas.isLoading || metrics.isLoading || book.loading;
  const plan = plans.data?.[0];
  const checkin = checkins.data?.[0];
  const logs = logsQ.data ?? [];
  const obs = obsQ.data ?? [];
  const journal = (journalQ.data ?? []).find((j) => j.tags?.includes(JOURNAL_TAG));

  // Rascunho do formulário
  const [dayType, setDayType] = useState<string>('normal');
  const [day, setDay] = useState<Partial<DailyCheckin>>({});
  const [answers, setAnswers] = useState<Record<string, Answer | undefined>>({});
  const [values, setValues] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [pages, setPages] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const scheduled = useMemo(() => {
    const byHabit = new Map(logs.map((l) => [l.habit_id, l]));
    return habits
      .filter((h) => !h.archived_at || h.archived_at.slice(0, 10) > date)
      .map((h) => ({ habit: h, schedule: scheduleFor(h.id, date, schedules), log: byHabit.get(h.id) }))
      .filter((x) => x.schedule || x.log) as { habit: Habit; schedule: HabitSchedule | null; log?: HabitLog }[];
  }, [habits, schedules, logs, date]);

  const shownMetrics = useMemo(() => checkinMetrics(metrics.data, date), [metrics.data, date]);
  const fromCheckin = (metricId: string) => obs.find((o) => o.metric_id === metricId && o.source === CHECKIN_SOURCE);
  const elsewhere = (m: MetricDefinition) =>
    aggregate(obs.filter((o) => o.metric_id === m.id && o.source !== CHECKIN_SOURCE).map((o) => Number(o.value)), m.aggregation);

  // Preenche o formulário com o que já existe para o dia (reabrir = editar).
  useEffect(() => {
    if (loading) return;
    setDayType(plan?.day_type ?? 'normal');
    setDay(checkin ? { ...checkin } : {});
    setAnswers(Object.fromEntries(scheduled.map((s) => [s.habit.id, s.log && s.log.status !== 'planned' && s.log.status !== 'rescheduled' ? (s.log.status as Answer) : undefined])));
    setValues(Object.fromEntries(shownMetrics.map((m) => { const o = fromCheckin(m.id); return [m.id, o ? String(o.value) : '']; })));
    setNotes(journal?.body ?? '');
    setPages(Object.fromEntries(reading.map((b) => [b.id, b.current_page == null ? '' : String(b.current_page)])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, date, plans.dataUpdatedAt, checkins.dataUpdatedAt, logsQ.dataUpdatedAt, obsQ.dataUpdatedAt, journalQ.dataUpdatedAt, scheduled.length, shownMetrics.length, reading]);

  useEffect(() => { setSaved(false); setErr(null); }, [date]);

  const sections = useMemo(() => areas.data
    .map((a) => ({
      area: a,
      habits: scheduled.filter((s) => s.habit.area_id === a.id),
      metrics: shownMetrics.filter((m) => m.area_id === a.id),
    }))
    .filter((s) => s.habits.length || s.metrics.length), [areas.data, scheduled, shownMetrics]);
  const orphanHabits = scheduled.filter((s) => !areas.data.some((a) => a.id === s.habit.area_id));

  const answered = Object.values(answers).filter(Boolean).length;
  const dayN = projectDay(profile?.start_date ?? '2026-11-29', date);
  const special = dayType !== 'normal';

  function setNum(id: string, v: string) { setValues((x) => ({ ...x, [id]: v.replace(/[^\d.,-]/g, '') })); }

  async function save() {
    setBusy(true); setErr(null);
    try {
      const jobs: Promise<unknown>[] = [];
      // 1. Tipo de dia (preserva o resto do plano do dia)
      if ((plan?.day_type ?? 'normal') !== dayType) {
        jobs.push(store.upsert('daily_plans', { local_date: date, day_type: dayType }, 'user_id,local_date'));
      }
      // 2. Como foi o dia + fechamento
      const { id: _id, local_date: _d, reviewed_at: _r, ...fields } = day as DailyCheckin;
      const cleanFields: Record<string, unknown> = Object.fromEntries(Object.entries(fields).filter(([k]) => !['user_id', 'created_at', 'updated_at'].includes(k)));
      if (cleanFields.sleep_hours != null) {
        const h = Number(String(cleanFields.sleep_hours).replace(',', '.'));
        if (Number.isNaN(h) || h < 0 || h > 24) throw new Error('Horas de sono: use um número entre 0 e 24.');
        cleanFields.sleep_hours = h;
      }
      jobs.push(store.upsert('daily_checkins', { ...cleanFields, local_date: date, reviewed_at: new Date().toISOString() }, 'user_id,local_date'));
      // 3. Rotina: só o que mudou
      for (const s of scheduled) {
        const a = answers[s.habit.id];
        const prev = s.log?.status;
        if (!a) {
          if (prev && prev !== 'planned' && prev !== 'rescheduled') jobs.push(store.upsert('habit_logs', { habit_id: s.habit.id, local_date: date, status: 'planned' }, 'user_id,habit_id,local_date'));
          continue;
        }
        if (a === prev) continue;
        const row: Record<string, unknown> = { habit_id: s.habit.id, local_date: date, status: a, planned_time: s.schedule?.planned_time ?? s.log?.planned_time ?? null };
        if (a === 'done' && s.log?.actual_duration_min == null && s.schedule?.duration_min) row.actual_duration_min = s.schedule.duration_min;
        jobs.push(store.upsert('habit_logs', row, 'user_id,habit_id,local_date'));
      }
      // 4. Números do dia (uma observação por indicador vinda do check-in; editar substitui)
      for (const m of shownMetrics) {
        const raw = (values[m.id] ?? '').trim();
        const existing = fromCheckin(m.id);
        const v = raw === '' ? null : Number(raw.replace(',', '.'));
        if (v != null && Number.isNaN(v)) throw new Error(`Valor inválido em “${m.name}”.`);
        if (v == null) { if (existing) jobs.push(store.remove('metric_observations', existing.id)); continue; }
        if (existing) { if (Number(existing.value) !== v) jobs.push(store.update('metric_observations', existing.id, { value: v })); continue; }
        jobs.push(store.insert('metric_observations', {
          metric_id: m.id, area_id: m.area_id, value: v, unit: m.unit, local_date: date,
          observed_at: new Date().toISOString(), source: CHECKIN_SOURCE,
        }));
      }
      // 5. Onde parou em cada leitura do livro
      for (const b of reading) {
        const raw = (pages[b.id] ?? '').trim();
        const v = raw === '' ? null : Number(raw);
        if (v != null && (!Number.isInteger(v) || v < 0)) throw new Error(`Página inválida em “${b.title}”.`);
        if (v !== b.current_page) jobs.push(store.update('book_sources', b.id, { current_page: v }));
      }
      // 6. Diário livre
      const body = notes.trim();
      if (journal) {
        if (!body) jobs.push(store.remove('journal_entries', journal.id));
        else if (body !== journal.body) jobs.push(store.update('journal_entries', journal.id, { body }));
      } else if (body) {
        jobs.push(store.insert('journal_entries', { kind: 'personal', local_date: date, title: 'Check-in', body, tags: [JOURNAL_TAG] }));
      }
      await Promise.all(jobs);
      await Promise.all(['daily_plans', 'daily_checkins', 'habit_logs', 'metric_observations', 'journal_entries', 'book_sources'].map((t) => qc.invalidateQueries({ queryKey: [t] })));
      setSaved(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pb-4">
      <PageHeader
        eyebrow={<span className="tabular">Dia {dayN > 0 && dayN <= PROJECT_DAYS ? dayN : '—'} de {PROJECT_DAYS}</span>}
        title="Check-in do dia"
        subtitle={fmtLong(date)}
        actions={
          <Segmented size="sm" value={date === today ? 'hoje' : date === addDays(today, -1) ? 'ontem' : 'outro'}
            onChange={(v) => v !== 'outro' && setDate(v === 'hoje' ? today : addDays(today, -1))}
            options={[{ value: 'ontem', label: 'Ontem' }, { value: 'hoje', label: 'Hoje' }, ...(date !== today && date !== addDays(today, -1) ? [{ value: 'outro' as const, label: 'Outro dia' }] : [])]} />
        }
      />

      {saved && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-accent/15 p-4 text-sm">
          <Check size={18} className="text-accent-strong" />
          <span className="flex-1">Check-in salvo. Os dashboards já foram atualizados.</span>
          <button className="btn-outline h-9" onClick={() => nav('/dashboard')}>Ver dashboard</button>
        </div>
      )}

      {loading ? <p className="text-sm text-muted">Carregando…</p> : (
        <div className="mx-auto max-w-2xl space-y-4">
          <Card title="Como foi o dia">
            <div className="space-y-5">
              <Field label="Tipo de dia"><DayTypePicker value={dayType} onChange={setDayType} /></Field>
              {special && <Note>Em dias de pausa, só conta o que você fez. Nada é penalizado.</Note>}
              {DAY_SCALES.map(([k, label, lo, hi]) => (
                <Field key={k} label={label}><Scale value={day[k] as number | null} onChange={(v) => setDay({ ...day, [k]: v })} low={lo} high={hi} /></Field>
              ))}
              <Field label="Horas de sono (noite anterior)">
                <input className="input" inputMode="decimal" placeholder="ex.: 7,5" value={day.sleep_hours ?? ''}
                  onChange={(e) => { const t = e.target.value.replace(',', '.'); setDay({ ...day, sleep_hours: t === '' ? null : (t as unknown as number) }); }}
                  onBlur={() => day.sleep_hours != null && setDay({ ...day, sleep_hours: Number(day.sleep_hours) || null })} />
              </Field>
            </div>
          </Card>

          {sections.map(({ area, habits: hs, metrics: ms }) => (
            <Card key={area.id} title={area.name}>
              <div className="space-y-4">
                {hs.map((s) => <HabitQuestion key={s.habit.id} habit={s.habit} value={answers[s.habit.id]} onChange={(v) => setAnswers({ ...answers, [s.habit.id]: v })} />)}
                {ms.map((m) => (
                  <MetricQuestion key={m.id} m={m} value={values[m.id] ?? ''} other={elsewhere(m)} weekly={m.frequency !== 'daily'}
                    onText={(v) => setNum(m.id, v)} onScale={(v) => setValues({ ...values, [m.id]: v == null ? '' : String(v) })} />
                ))}
                {area.slug === BOOK_AREA && reading.length > 0 && (
                  <div className="space-y-3 border-t border-line pt-4">
                    <div className="text-[15px]">Onde você parou nas leituras <span className="text-faint">· estudando agora</span></div>
                    {reading.map((b) => {
                      const p = progressOf({ pages_total: b.pages_total, current_page: pages[b.id] === '' || pages[b.id] == null ? null : Number(pages[b.id]) });
                      return (
                        <label key={b.id} className="flex items-center gap-3">
                          <span className="min-w-0 flex-1 text-sm">
                            <span className="block truncate">{b.title}</span>
                            <span className="block text-xs text-faint">{b.pages_total ? `de ${b.pages_total} páginas${p != null ? ` · ${Math.round(p)}%` : ''}` : 'página atual'}</span>
                          </span>
                          <input className="input h-10 w-24 text-right tabular" inputMode="numeric" placeholder="p." value={pages[b.id] ?? ''}
                            onChange={(e) => setPages({ ...pages, [b.id]: e.target.value.replace(/\D/g, '') })} />
                        </label>
                      );
                    })}
                    <p className="text-xs text-faint">Para adicionar ou concluir leituras, use a <Link className="underline" to={`/area/${BOOK_AREA}`}>página do livro</Link>.</p>
                  </div>
                )}
              </div>
            </Card>
          ))}
          {orphanHabits.length > 0 && (
            <Card title="Outras atividades">
              <div className="space-y-4">
                {orphanHabits.map((s) => <HabitQuestion key={s.habit.id} habit={s.habit} value={answers[s.habit.id]} onChange={(v) => setAnswers({ ...answers, [s.habit.id]: v })} />)}
              </div>
            </Card>
          )}

          <Card title="Fechamento">
            <div className="space-y-4">
              <Field label="Satisfação com o dia"><Scale value={day.day_satisfaction} onChange={(v) => setDay({ ...day, day_satisfaction: v })} low="Nada satisfeita" high="Muito satisfeita" /></Field>
              <Field label="Presença com a família"><Scale value={day.presence} onChange={(v) => setDay({ ...day, presence: v })} low="Ausente" high="Muito presente" /></Field>
              {CLOSING.map(([k, label]) => (
                <Field key={k} label={label}>
                  <textarea className="textarea min-h-[64px]" placeholder="Opcional" value={(day[k] as string) ?? ''} onChange={(e) => setDay({ ...day, [k]: e.target.value || null })} />
                </Field>
              ))}
              <Field label="Diário livre" hint="Vai para o Diário pessoal.">
                <textarea className="textarea" placeholder="Opcional" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </Field>
            </div>
          </Card>

          <p className="px-1 text-xs text-faint">
            Tudo é opcional: o que ficar em branco conta como “sem registro”, nunca como zero. Para tirar um indicador do check-in, desative-o em <Link className="underline" to="/configuracoes">Configurações</Link>.
          </p>
        </div>
      )}

      <div className="sticky bottom-[calc(76px+env(safe-area-inset-bottom))] z-20 mt-4 md:bottom-4">
        <div className="mx-auto max-w-2xl">
          {err && <p className="mb-2 rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{err}</p>}
          <div className="rounded-xl bg-bg shadow-lg">
          <button className="btn-primary h-12 w-full text-base" onClick={save} disabled={busy || loading}>
            {busy ? 'Salvando…' : `Salvar check-in${scheduled.length ? ` · ${answered}/${scheduled.length} atividades` : ''}`}
          </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function HabitQuestion({ habit, value, onChange }: { habit: Habit; value?: Answer; onChange: (v: Answer | undefined) => void }) {
  return (
    <div role="group" aria-label={habit.name}>
      <div className="mb-1.5 text-[15px]">{habit.name}{habit.is_essential && <span className="ml-1.5 text-[11px] text-accent-strong">essencial</span>}</div>
      <div className="grid grid-cols-4 gap-1.5">
        {ANSWERS.map((a) => (
          <button key={a.v} type="button" aria-pressed={value === a.v} onClick={() => onChange(value === a.v ? undefined : a.v)}
            className={cx('h-10 rounded-xl border px-1 text-[13px] leading-tight transition',
              value === a.v
                ? a.v === 'done' ? 'border-accent bg-accent font-medium text-accent-ink'
                  : a.v === 'partial' ? 'border-accent/60 bg-accent-soft font-medium text-ink'
                    : 'border-ink/40 bg-raised font-medium text-ink'
                : 'border-line text-muted')}>
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function MetricQuestion({ m, value, other, weekly, onText, onScale }: {
  m: MetricDefinition; value: string; other: number | null; weekly: boolean; onText: (v: string) => void; onScale: (v: number | null) => void;
}) {
  const label = <span>{m.name}{weekly && <span className="text-faint"> · {m.frequency === 'weekly' ? 'da semana' : 'do mês'}</span>}</span>;
  const hint = other != null ? `Já registrado em outro lugar hoje: ${other} ${m.unit ?? ''}. ${m.aggregation === 'sum' ? 'O valor daqui soma a esse.' : 'Os dois entram no cálculo.'}` : m.target_value != null ? `Meta: ${m.target_value} ${m.unit ?? ''}` : undefined;
  if (m.value_type === 'scale') {
    return <Field label={label} hint={hint}><Scale value={value === '' ? null : Number(value)} onChange={onScale} labels={m.scale_labels} /></Field>;
  }
  return (
    <label className="flex items-center gap-3">
      <span className="min-w-0 flex-1 text-[15px]">{label}{hint && <span className="mt-0.5 block text-xs text-faint">{hint}</span>}</span>
      <span className="flex shrink-0 items-center gap-1.5">
        <input className="input h-10 w-24 text-right tabular" inputMode="decimal" placeholder="—" value={value} onChange={(e) => onText(e.target.value)} />
        <span className="w-14 truncate text-xs text-muted">{m.unit ?? ''}</span>
      </span>
    </label>
  );
}
