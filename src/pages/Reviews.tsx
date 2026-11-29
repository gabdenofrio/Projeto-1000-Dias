import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Printer } from 'lucide-react';
import { Card, Coverage, Empty, Field, Note, PageHeader, Scale, Segmented, Stat, cx, num, pct } from '@/components/ui';
import { useDayResults, useGoals, useMonthlyReviews, useProfile, useSave, useTable, useWeeklyReviews } from '@/data/hooks';
import { computePeriod, type IndexContext, type DayResult } from '@/lib/coherence';
import { addDays, fmtFull, fmtLong, fmtMonth, fmtShort, monthEnd, monthStart, projectDay, todayISO, weekStart } from '@/lib/dates';
import type { DailyCheckin, HabitLog } from '@/lib/types';
import { downloadFile, toCSV } from '@/lib/export';

type Tab = 'dia' | 'semana' | 'mes' | 'marcos';

export default function Reviews() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('aba') as Tab) || (params.get('dia') ? 'dia' : 'dia');
  return (
    <div>
      <PageHeader eyebrow="Revisões e planejamento" title="Revisões" subtitle="Momentos curtos para olhar os dados com curiosidade e ajustar o caminho." />
      <div className="mb-5 print:hidden">
        <Segmented value={tab} onChange={(t) => setParams({ aba: t })} options={[{ value: 'dia', label: 'Diária' }, { value: 'semana', label: 'Semanal' }, { value: 'mes', label: 'Mensal' }, { value: 'marcos', label: 'Marcos' }]} />
      </div>
      {tab === 'dia' && <DailyReview initialDate={params.get('dia') ?? todayISO()} />}
      {tab === 'semana' && <WeeklyReviewView />}
      {tab === 'mes' && <MonthlyReviewView />}
      {tab === 'marcos' && <Milestones />}
    </div>
  );
}

const QUESTIONS: [keyof DailyCheckin, string][] = [
  ['review_did_well', 'O que fiz bem hoje?'],
  ['review_learned', 'O que aprendi?'],
  ['review_memory', 'Qual momento quero lembrar?'],
  ['review_difficulty', 'O que dificultou meu dia?'],
  ['review_adjust', 'O que posso ajustar amanhã?'],
  ['review_coherent', 'Minhas escolhas foram coerentes com a vida que quero construir?'],
];
const SCALES: [keyof DailyCheckin, string, string, string][] = [
  ['energy', 'Energia', 'Esgotada', 'Muito disposta'],
  ['mood', 'Humor', 'Muito baixo', 'Muito bom'],
  ['stress', 'Estresse percebido', 'Nenhum', 'Muito alto'],
  ['anxiety', 'Ansiedade percebida', 'Nenhuma', 'Muito alta'],
  ['mental_clarity', 'Clareza mental', 'Confusa', 'Muito clara'],
  ['recovery', 'Sensação de recuperação', 'Nenhuma', 'Totalmente recuperada'],
  ['sleep_quality', 'Qualidade do sono', 'Muito ruim', 'Excelente'],
  ['presence', 'Presença', 'Distante', 'Muito presente'],
  ['day_satisfaction', 'Satisfação com o dia', 'Muito baixa', 'Muito alta'],
];

function DailyReview({ initialDate }: { initialDate: string }) {
  const [date, setDate] = useState(initialDate);
  const { profile } = useProfile();
  const { days, ctx, data } = useDayResults(date, date);
  const r = days[0];
  const checkinQ = useTable<DailyCheckin>('daily_checkins', { eq: { local_date: date } });
  const save = useSave('daily_checkins');
  const [form, setForm] = useState<Partial<DailyCheckin>>({});
  const [saved, setSaved] = useState(false);
  useEffect(() => { setForm(checkinQ.data?.[0] ?? {}); setSaved(false); }, [checkinQ.data, date]);

  const plan = data.plans[0];
  const done = data.logs.filter((l) => l.status === 'done' || l.status === 'partial');
  const moved = data.logs.filter((l) => l.status === 'rescheduled');
  const priorities = plan ? [plan.main_priority_done && plan.main_priority, ...(plan.deliverables ?? []).filter((d) => d.done).map((d) => d.text)].filter(Boolean) : [];
  const time = timeByArea(ctx, data.logs);

  async function submit() {
    const { id: _id, ...rest } = form as any;
    delete rest.user_id; delete rest.created_at; delete rest.updated_at;
    await save.upsert.mutateAsync({ rows: { ...rest, local_date: date, reviewed_at: new Date().toISOString() }, onConflict: 'user_id,local_date' });
    setSaved(true);
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div className="space-y-4">
        <Card title={<span>{fmtLong(date)}</span>} action={<input type="date" className="input h-9 w-auto" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />}>
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Coerência" accent value={pct(r?.index ?? null)} hint={<Coverage coverage={r?.coverage ?? null} threshold={Number(profile?.coverage_threshold ?? 60)} />} />
            <Stat label="Hábitos feitos" value={`${done.length}`} hint={`${r?.applicable ?? 0} aplicáveis`} />
          </div>
          <dl className="mt-4 space-y-2 text-sm">
            <div><dt className="text-muted">Prioridades concluídas</dt><dd>{priorities.length ? priorities.join(' · ') : '—'}</dd></div>
            <div><dt className="text-muted">Reprogramadas</dt><dd>{moved.length ? moved.map((l) => ctx.habits.find((h) => h.id === l.habit_id)?.name).join(' · ') : '—'}</dd></div>
            <div><dt className="text-muted">Tempo por área</dt><dd>{time.length ? time.map((t) => `${t.area} ${num(t.hours, 1)}h`).join(' · ') : '—'}</dd></div>
          </dl>
        </Card>
      </div>
      <div className="space-y-4 lg:col-span-2">
        <Card title="Como foi o dia">
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
            {SCALES.map(([k, label, lo, hi]) => (
              <Field key={k} label={label}><Scale value={form[k] as number | null} onChange={(v) => setForm({ ...form, [k]: v })} low={lo} high={hi} /></Field>
            ))}
            <Field label="Horas de sono (noite anterior)"><input className="input" inputMode="decimal" value={form.sleep_hours ?? ''} onChange={(e) => setForm({ ...form, sleep_hours: e.target.value === '' ? null : Number(e.target.value.replace(',', '.')) })} /></Field>
          </div>
        </Card>
        <Card title="Reflexão">
          <div className="space-y-4">
            {QUESTIONS.map(([k, q]) => (
              <Field key={k} label={q}><textarea className="textarea min-h-[72px]" value={(form[k] as string) ?? ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></Field>
            ))}
          </div>
          <button className="btn-primary mt-4 h-11 w-full" onClick={submit} disabled={save.upsert.isPending}>{saved ? 'Revisão salva' : 'Salvar revisão'}</button>
          <p className="mt-2 text-center text-xs text-muted">Responda só o que fizer sentido hoje. Tudo é opcional.</p>
        </Card>
      </div>
    </div>
  );
}

function timeByArea(ctx: IndexContext, logs: HabitLog[]) {
  const acc: Record<string, number> = {};
  for (const l of logs) {
    if ((l.status !== 'done' && l.status !== 'partial') || !l.actual_duration_min) continue;
    const a = ctx.habits.find((h) => h.id === l.habit_id)?.area_id;
    if (a) acc[a] = (acc[a] ?? 0) + l.actual_duration_min / 60;
  }
  return ctx.areas.filter((a) => acc[a.id]).map((a) => ({ area: a.name.split(' e ')[0], hours: acc[a.id] })).sort((a, b) => b.hours - a.hours);
}

function AreaDelta({ ctx, cur, prev }: { ctx: IndexContext; cur: ReturnType<typeof computePeriod>; prev: ReturnType<typeof computePeriod> }) {
  return (
    <table className="w-full text-sm">
      <thead><tr className="text-left text-xs text-muted"><th className="pb-2 font-medium">Área</th><th className="pb-2 text-right font-medium">Período</th><th className="pb-2 text-right font-medium">Anterior</th><th className="pb-2 text-right font-medium">Variação</th></tr></thead>
      <tbody className="divide-y divide-line">
        {ctx.areas.filter((a) => a.active).map((a) => {
          const c = cur.areas[a.id]?.consistency ?? null, p = prev.areas[a.id]?.consistency ?? null;
          return (
            <tr key={a.id}>
              <td className="py-2">{a.name}</td>
              <td className="py-2 text-right tabular">{pct(c)}</td>
              <td className="py-2 text-right tabular text-muted">{pct(p)}</td>
              <td className={cx('py-2 text-right tabular', c != null && p != null ? (c >= p ? 'text-accent-strong' : 'text-muted') : 'text-faint')}>{c != null && p != null ? `${c - p >= 0 ? '+' : ''}${(c - p).toFixed(0)}` : '—'}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function signals(ctx: IndexContext, days: DayResult[], logs: HabitLog[], cur: ReturnType<typeof computePeriod>) {
  const out: { obs: string; evidence: string }[] = [];
  const weakest = ctx.areas.filter((a) => a.in_index && cur.areas[a.id]?.consistency != null).sort((a, b) => cur.areas[a.id].consistency! - cur.areas[b.id].consistency!)[0];
  if (weakest) out.push({ obs: `${weakest.name} teve a menor consistência do período.`, evidence: `${pct(cur.areas[weakest.id].consistency)} em ${cur.areas[weakest.id].logged} registros.` });
  const skips = new Map<string, number>();
  for (const l of logs) if (l.status === 'skipped') skips.set(l.habit_id, (skips.get(l.habit_id) ?? 0) + 1);
  const top = [...skips.entries()].sort((a, b) => b[1] - a[1])[0];
  if (top && top[1] >= 2) out.push({ obs: `“${ctx.habits.find((h) => h.id === top[0])?.name}” foi o hábito mais difícil de executar.`, evidence: `Não realizado em ${top[1]} dias.` });
  const reasons = new Map<string, number>();
  for (const l of logs) if (l.skip_reason) reasons.set(l.skip_reason, (reasons.get(l.skip_reason) ?? 0) + 1);
  const r = [...reasons.entries()].sort((a, b) => b[1] - a[1])[0];
  if (r && r[1] >= 2) out.push({ obs: `Motivo mais citado para não realizar: ${r[0].toLowerCase()}.`, evidence: `${r[1]} ocorrências.` });
  const lowCov = cur.coverage != null && cur.coverage < 0.6;
  if (lowCov) out.push({ obs: 'Poucos registros no período: os números podem não representar bem a semana.', evidence: `Cobertura de ${Math.round(cur.coverage! * 100)}%.` });
  if (!out.length && days.some((d) => d.logged)) out.push({ obs: 'Nenhum padrão de atenção nos dados do período.', evidence: `${cur.logged} registros analisados.` });
  return out;
}

function WeeklyReviewView() {
  const today = todayISO();
  const [ws, setWs] = useState(weekStart(today));
  const we = addDays(ws, 6);
  const prevWs = addDays(ws, -7);
  const { days, ctx, data } = useDayResults(prevWs, we);
  const goals = useGoals();
  const reviews = useWeeklyReviews();
  const save = useSave('weekly_reviews');
  const existing = reviews.data?.find((r) => r.week_start === ws);
  const [form, setForm] = useState({ week_quality: null as number | null, family_quality: null as number | null, wins: '', difficulties: '', learnings: '', p1: '', p2: '', p3: '' });
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    setSaved(false);
    setForm({ week_quality: existing?.week_quality ?? null, family_quality: existing?.family_quality ?? null, wins: existing?.wins ?? '', difficulties: existing?.difficulties ?? '', learnings: existing?.learnings ?? '', p1: existing?.next_priorities?.[0] ?? '', p2: existing?.next_priorities?.[1] ?? '', p3: existing?.next_priorities?.[2] ?? '' });
  }, [existing?.id, ws]); // eslint-disable-line react-hooks/exhaustive-deps

  const cur = computePeriod(ctx, days, ws, we);
  const prev = computePeriod(ctx, days, prevWs, addDays(ws, -1));
  const weekLogs = data.logs.filter((l) => l.local_date >= ws && l.local_date <= we);
  const weekCheckins = data.checkins.filter((c) => c.local_date >= ws && c.local_date <= we);
  const avg = (k: keyof DailyCheckin) => { const v = weekCheckins.map((c) => c[k]).filter((x) => x != null).map(Number); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const achieved = goals.data.filter((g) => g.achieved_at && g.achieved_at.slice(0, 10) >= ws && g.achieved_at.slice(0, 10) <= we);
  const memories = weekCheckins.filter((c) => c.review_memory).map((c) => ({ d: c.local_date, t: c.review_memory! }));
  const sig = signals(ctx, days.filter((d) => d.date >= ws), weekLogs, cur);
  const time = timeByArea(ctx, weekLogs);

  async function submit() {
    await save.upsert.mutateAsync({
      rows: {
        week_start: ws, week_quality: form.week_quality, family_quality: form.family_quality, wins: form.wins || null, difficulties: form.difficulties || null,
        learnings: form.learnings || null, next_priorities: [form.p1, form.p2, form.p3].filter(Boolean), completed_at: new Date().toISOString(),
        snapshot: { index: cur.index, consistency: cur.consistency, quality: cur.quality, coverage: cur.coverage, previous_index: prev.index, areas: Object.fromEntries(Object.entries(cur.areas).map(([k, v]) => [k, v.consistency])) },
      },
      onConflict: 'user_id,week_start',
    });
    setSaved(true);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm text-muted">Semana de {fmtFull(ws)} a {fmtFull(we)}{existing?.completed_at && ' · revisão feita'}</div>
        <div className="flex gap-1 print:hidden"><button className="btn-outline h-9 px-3" onClick={() => setWs(addDays(ws, -7))}>‹</button><button className="btn-outline h-9 px-3 text-xs" onClick={() => setWs(weekStart(today))}>Atual</button><button className="btn-outline h-9 px-3" onClick={() => setWs(addDays(ws, 7))}>›</button><button className="btn-outline h-9 px-3" onClick={() => window.print()} aria-label="Imprimir ou salvar PDF"><Printer size={15} /></button></div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Coerência da semana" accent value={pct(cur.index)} hint={<Coverage coverage={cur.coverage} threshold={60} />} />
        <Stat label="Semana anterior" value={pct(prev.index)} hint={cur.index != null && prev.index != null ? `${cur.index - prev.index >= 0 ? '+' : ''}${(cur.index - prev.index).toFixed(0)} pontos` : 'sem comparação'} />
        <Stat label="Energia média" value={avg('energy') == null ? '—' : `${num(avg('energy'), 1)}/5`} hint={`sono ${avg('sleep_hours') == null ? '—' : num(avg('sleep_hours'), 1) + ' h'} · recuperação ${avg('recovery') == null ? '—' : num(avg('recovery'), 1)}`} />
        <Stat label="Metas atingidas" value={achieved.length} hint={`${cur.restDays} dias de pausa`} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Evolução por área"><AreaDelta ctx={ctx} cur={cur} prev={prev} /></Card>
        <div className="space-y-4">
          <Card title="Sinais dos dados">
            {sig.length === 0 ? <p className="text-sm text-muted">Sem registros nesta semana.</p> : (
              <ul className="space-y-2.5 text-sm">{sig.map((s) => <li key={s.obs}><div>{s.obs}</div><div className="text-xs text-muted">Evidência: {s.evidence} Período: {fmtShort(ws)}–{fmtShort(we)}.</div></li>)}</ul>
            )}
          </Card>
          <Card title="Distribuição do tempo">
            {time.length ? <ul className="space-y-1 text-sm">{time.map((t) => <li key={t.area} className="flex justify-between"><span>{t.area}</span><span className="tabular text-muted">{num(t.hours, 1)} h</span></li>)}</ul> : <p className="text-sm text-muted">Sem durações registradas.</p>}
          </Card>
          {memories.length > 0 && (
            <Card title="Momentos da semana"><ul className="space-y-2 text-sm">{memories.map((m) => <li key={m.d}><span className="text-xs text-muted">{fmtShort(m.d)} · </span>{m.t}</li>)}</ul></Card>
          )}
        </div>
      </div>
      <Note>Performance de conteúdo, performance financeira e aprendizados de experimentos entram neste relatório na Fase 3.</Note>
      <Card title="Sua revisão">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="Qualidade percebida da semana"><Scale value={form.week_quality} onChange={(v) => setForm({ ...form, week_quality: v })} /></Field>
          <Field label="Qualidade percebida da vida familiar"><Scale value={form.family_quality} onChange={(v) => setForm({ ...form, family_quality: v })} /></Field>
          <Field label="Conquistas"><textarea className="textarea" value={form.wins} onChange={(e) => setForm({ ...form, wins: e.target.value })} /></Field>
          <Field label="Principais dificuldades"><textarea className="textarea" value={form.difficulties} onChange={(e) => setForm({ ...form, difficulties: e.target.value })} /></Field>
          <Field label="Aprendizados"><textarea className="textarea" value={form.learnings} onChange={(e) => setForm({ ...form, learnings: e.target.value })} /></Field>
          <div className="space-y-2">
            <span className="label">Três prioridades para a próxima semana</span>
            {(['p1', 'p2', 'p3'] as const).map((k, i) => <input key={k} className="input" placeholder={`Prioridade ${i + 1}`} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />)}
          </div>
        </div>
        <button className="btn-primary mt-4 h-11 w-full print:hidden" onClick={submit}>{saved ? 'Revisão semanal salva' : 'Salvar revisão semanal'}</button>
      </Card>
    </div>
  );
}

function MonthlyReviewView() {
  const today = todayISO();
  const [ms, setMs] = useState(monthStart(today));
  const me = monthEnd(ms);
  const prevMs = monthStart(addDays(ms, -1));
  const { days, ctx, data } = useDayResults(prevMs, me);
  const reviews = useMonthlyReviews();
  const save = useSave('monthly_reviews');
  const goals = useGoals();
  const existing = reviews.data?.find((r) => r.month_start === ms);
  const [form, setForm] = useState({ highlights: '', decisions: '', next_goals: '' });
  const [saved, setSaved] = useState(false);
  useEffect(() => { setSaved(false); setForm({ highlights: existing?.highlights ?? '', decisions: existing?.decisions ?? '', next_goals: existing?.next_goals ?? '' }); }, [existing?.id, ms]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = computePeriod(ctx, days, ms, me);
  const prev = computePeriod(ctx, days, prevMs, addDays(ms, -1));
  const time = timeByArea(ctx, data.logs.filter((l) => l.local_date >= ms));
  const achieved = goals.data.filter((g) => g.achieved_at && g.achieved_at.slice(0, 10) >= ms && g.achieved_at.slice(0, 10) <= me);

  async function submit() {
    await save.upsert.mutateAsync({ rows: { month_start: ms, ...form, completed_at: new Date().toISOString(), snapshot: { index: cur.index, coverage: cur.coverage, previous_index: prev.index } }, onConflict: 'user_id,month_start' });
    setSaved(true);
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm text-muted">{fmtMonth(ms)}{existing?.completed_at && ' · revisão feita'}</div>
        <div className="flex gap-1 print:hidden"><button className="btn-outline h-9 px-3" onClick={() => setMs(monthStart(addDays(ms, -1)))}>‹</button><button className="btn-outline h-9 px-3" onClick={() => setMs(monthStart(addDays(me, 1)))}>›</button><button className="btn-outline h-9 px-3" onClick={() => window.print()} aria-label="Imprimir ou salvar PDF"><Printer size={15} /></button></div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Coerência do mês" accent value={pct(cur.index)} hint={<Coverage coverage={cur.coverage} threshold={60} />} />
        <Stat label="Mês anterior" value={pct(prev.index)} />
        <Stat label="Dias com registro" value={cur.scoredDays} hint={`${cur.restDays} de pausa`} />
        <Stat label="Metas atingidas" value={achieved.length} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Evolução de todas as áreas"><AreaDelta ctx={ctx} cur={cur} prev={prev} /></Card>
        <Card title="Investimento de tempo">{time.length ? <ul className="space-y-1 text-sm">{time.map((t) => <li key={t.area} className="flex justify-between"><span>{t.area}</span><span className="tabular text-muted">{num(t.hours, 1)} h</span></li>)}</ul> : <p className="text-sm text-muted">Sem durações registradas.</p>}</Card>
      </div>
      <Note>Retorno financeiro, evolução da audiência e da saúde com dados integrados entram nas fases 3 e 4. Os indicadores registrados manualmente já aparecem em cada área.</Note>
      <Card title="Relatório executivo">
        <div className="space-y-4">
          <Field label="Destaques e qualidade de vida"><textarea className="textarea" value={form.highlights} onChange={(e) => setForm({ ...form, highlights: e.target.value })} /></Field>
          <Field label="Decisões estratégicas"><textarea className="textarea" value={form.decisions} onChange={(e) => setForm({ ...form, decisions: e.target.value })} /></Field>
          <Field label="Metas para o próximo mês"><textarea className="textarea" value={form.next_goals} onChange={(e) => setForm({ ...form, next_goals: e.target.value })} /></Field>
        </div>
        <button className="btn-primary mt-4 h-11 w-full print:hidden" onClick={submit}>{saved ? 'Revisão mensal salva' : 'Salvar revisão mensal'}</button>
      </Card>
    </div>
  );
}

const MILESTONES = [30, 100, 250, 365, 500, 750, 1000];
const BASELINE_LABELS: Record<string, string> = { life_quality: 'Qualidade de vida (1–5)', energy: 'Energia (1–5)', sleep_hours: 'Horas de sono', weight_kg: 'Peso (kg)', net_revenue: 'Receita líquida mensal (R$)', expenses: 'Despesas pessoais (R$)', followers: 'Seguidores', exercise_days_per_week: 'Treinos desejados/semana' };

function Milestones() {
  const { profile } = useProfile();
  const start = profile?.start_date ?? '2026-11-29';
  const today = todayISO();
  const dayN = projectDay(start, today);
  const [open, setOpen] = useState<number | null>(null);
  const end = open ? addDays(start, open - 1) : today;
  const { days, ctx } = useDayResults(start, end < today ? end : today, open != null);
  const p = useMemo(() => (open ? computePeriod(ctx, days, start, end) : null), [open, ctx, days, start, end]);
  const first30 = useMemo(() => (open ? computePeriod(ctx, days, start, addDays(start, 29)) : null), [open, ctx, days, start]);
  const last30 = useMemo(() => (open ? computePeriod(ctx, days, addDays(end, -29), end) : null), [open, ctx, days, end]);
  const baseline = Object.entries(profile?.baseline ?? {}).filter(([k]) => BASELINE_LABELS[k]);

  function exportCSV() {
    const rows = days.map((d) => ({ data: d.date, dia: projectDay(start, d.date), tipo: d.dayType, indice: d.index?.toFixed(1) ?? '', consistencia: d.consistency?.toFixed(1) ?? '', qualidade: d.quality?.toFixed(1) ?? '', cobertura: d.coverage == null ? '' : (d.coverage * 100).toFixed(0), aplicaveis: d.applicable, registrados: d.logged }));
    downloadFile(`projeto1000-marco-${open}.csv`, toCSV(rows), 'text/csv');
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {MILESTONES.map((m) => {
          const reached = dayN >= m;
          return (
            <button key={m} disabled={!reached} onClick={() => setOpen(m)} className={cx('card p-4 text-left transition', reached ? 'hover:border-ink/30' : 'opacity-60', open === m && 'border-accent')}>
              <div className="eyebrow">Dia {m}</div>
              <div className="mt-1 text-lg font-semibold">{fmtFull(addDays(start, m - 1))}</div>
              <div className="mt-1 text-xs text-muted">{reached ? 'Relatório disponível' : `faltam ${m - Math.max(0, dayN)} dias`}</div>
            </button>
          );
        })}
      </div>
      {open && p && (
        <Card title={`Relatório do dia ${open}`} action={<div className="flex gap-1 print:hidden"><button className="btn-outline h-8 text-xs" onClick={exportCSV}><Download size={14} /> CSV</button><button className="btn-outline h-8 text-xs" onClick={() => window.print()}><Printer size={14} /> PDF</button></div>}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Coerência acumulada" accent value={pct(p.index)} hint={<Coverage coverage={p.coverage} threshold={60} />} />
            <Stat label="Primeiros 30 dias" value={pct(first30?.index ?? null)} />
            <Stat label="Últimos 30 dias" value={pct(last30?.index ?? null)} />
            <Stat label="Ações realizadas" value={num(p.actionsDone)} />
          </div>
          <h3 className="mb-2 mt-5 text-sm font-semibold">Ponto de partida registrado</h3>
          {baseline.length ? (
            <ul className="grid grid-cols-1 gap-1 text-sm md:grid-cols-2">{baseline.map(([k, v]) => <li key={k} className="flex justify-between rounded-lg bg-raised px-3 py-2"><span className="text-muted">{BASELINE_LABELS[k]}</span><span className="tabular">{String(v)}</span></li>)}</ul>
          ) : <Empty title="Nenhum baseline registrado no onboarding" />}
          <p className="mt-3 text-xs text-muted">Compare com os valores atuais em cada área. A comparação automática com dados integrados chega com as fases seguintes.</p>
        </Card>
      )}
      {!open && <p className="text-sm text-muted">Os relatórios de marco ficam disponíveis quando o dia é alcançado.</p>}
    </div>
  );
}
