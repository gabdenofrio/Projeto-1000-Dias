import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Line, LineChart, ResponsiveContainer, Tooltip, YAxis } from 'recharts';
import { Plus, Trash2 } from 'lucide-react';
import { Bar, Card, Coverage, Empty, Note, PageHeader, Sheet, Stat, num, pct } from '@/components/ui';
import { MetricLogSheet } from '@/components/logging';
import { BOOK_AREA, Bibliography, WritingProgress, useBookSources } from '@/components/Book';
import { useDayResults, useGoals, useMetrics, useProfile, useSave, useTable } from '@/data/hooks';
import { aggregate, computePeriod, scheduleFor } from '@/lib/coherence';
import { addDays, fmtFull, fmtShort, monthStart, rangeDays, todayISO } from '@/lib/dates';
import type { MetricDefinition, MetricObservation } from '@/lib/types';

const UPCOMING: Record<string, { phase: number; text: string }[]> = {
  saude: [{ phase: 4, text: 'Registro de treinos com cargas e repetições, e importação de Apple Health (via Atalhos), Strava e Fitbit.' }],
  marca: [{ phase: 3, text: 'Biblioteca de conteúdos, calendário editorial, matriz tema × formato e métricas do Instagram.' }],
  negocio: [{ phase: 3, text: 'Dashboard financeiro, produtos, vendas por webhook (Hotmart, Kiwify, Stripe, Mercado Pago), Meta Ads e reconciliação.' }],
  intelectual: [],
  imagem: [{ phase: 4, text: 'Diário visual privado de looks, com fotos em armazenamento privado.' }],
  familia: [],
  carreira: [{ phase: 2, text: 'Integração com Google Calendar e Outlook para entregas e horas de trabalho.' }],
  emocional: [{ phase: 2, text: 'Alertas gentis por notificação quando houver padrões persistentes de sono curto ou sobrecarga.' }],
  tempo: [{ phase: 2, text: 'Cronômetro interno, time blocking e visão das 168 horas da semana.' }, { phase: 4, text: 'Importação de RescueTime, Toggl e Clockify.' }],
};
const KIND: Record<string, string> = { execution: 'Execução', result: 'Resultado', quality: 'Qualidade' };

export default function AreaPage() {
  const { slug = '' } = useParams();
  const { profile } = useProfile();
  const today = todayISO();
  const from = addDays(today, -29);
  const { days, ctx, data } = useDayResults(from, today);
  const metrics = useMetrics();
  const goals = useGoals();
  const obsAll = useTable<MetricObservation>('metric_observations', { order: ['local_date', true] });
  const obsSave = useSave('metric_observations');
  const [logFor, setLogFor] = useState<string | null | false>(false);
  const [drill, setDrill] = useState<MetricDefinition | null>(null);
  const book = useBookSources();

  const area = ctx.areas.find((a) => a.slug === slug);
  const p = useMemo(() => (area ? computePeriod(ctx, days, from, today) : null), [ctx, days, area, from, today]);
  if (!area) return <PageHeader title="Área" subtitle={ctx.areas.length ? 'Área não encontrada.' : 'Carregando…'} />;

  const s = p?.areas[area.id];
  const habits = ctx.habits.filter((h) => h.area_id === area.id && !h.archived_at);
  const areaMetrics = metrics.data.filter((m) => m.area_id === area.id && m.active);
  const areaGoals = goals.data.filter((g) => g.area_id === area.id && g.status !== 'archived');
  const obsFor = (id: string) => (obsAll.data ?? []).filter((o) => o.metric_id === id && o.validation_status === 'valid');
  const threshold = Number(profile?.coverage_threshold ?? 60);

  const habitStats = habits.map((h) => {
    const dates = rangeDays(from, today).filter((d) => scheduleFor(h.id, d, ctx.schedules));
    const logs = data.logs.filter((l) => l.habit_id === h.id);
    const done = logs.filter((l) => l.status === 'done').length + logs.filter((l) => l.status === 'partial').length * 0.5;
    const counted = logs.filter((l) => ['done', 'partial', 'skipped'].includes(l.status)).length;
    const minutes = logs.reduce((a, l) => a + (l.actual_duration_min ?? 0), 0);
    return { h, planned: dates.length, counted, rate: counted ? (done / counted) * 100 : null, minutes };
  });

  // Indicador de independência financeira (negócio): receita líquida pessoal ÷ despesas pessoais, último mês com os dois.
  let independence: { value: number; month: string } | null = null;
  if (slug === 'negocio') {
    const rev = metrics.data.find((m) => m.name === 'Receita líquida pessoal do negócio');
    const exp = metrics.data.find((m) => m.name === 'Despesas pessoais mensais');
    if (rev && exp) {
      const byMonth = (id: string) => { const m = new Map<string, number>(); for (const o of obsFor(id)) m.set(monthStart(o.local_date), Number(o.value)); return m; };
      const r = byMonth(rev.id), e = byMonth(exp.id);
      const months = [...r.keys()].filter((k) => e.get(k)).sort();
      const last = months[months.length - 1];
      if (last) independence = { value: (r.get(last)! / e.get(last)!) * 100, month: last };
    }
  }

  return (
    <div>
      <PageHeader eyebrow={`Peso no índice: ${area.in_index ? `${num(area.weight)}%` : 'fora do índice'}`} title={area.name} subtitle={area.objective} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Consistência (30 dias)" accent value={pct(s?.consistency ?? null)} hint={<Coverage coverage={s && s.applicable ? s.logged / s.applicable : null} threshold={threshold} />} />
        <Stat label="Hábitos ativos" value={habits.length} />
        <Stat label="Indicadores" value={areaMetrics.length} />
        {independence ? (
          <Stat label="Independência financeira" value={pct(independence.value)} hint={`receita líquida ÷ despesas · ${fmtShort(independence.month)}`} />
        ) : (
          <Stat label="Metas ativas" value={areaGoals.filter((g) => g.status === 'active').length} />
        )}
      </div>

      {slug === BOOK_AREA && (
        <div className="mt-4 space-y-4">
          <WritingProgress metrics={areaMetrics} observations={obsAll.data ?? []} sources={book.sources} />
          <Bibliography />
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Hábitos (últimos 30 dias)">
          {habits.length === 0 ? <Empty title="Nenhum hábito nesta área" action={<Link className="btn-outline" to="/configuracoes">Cadastrar hábito</Link>} /> : (
            <ul className="space-y-3.5">
              {habitStats.map(({ h, planned, counted, rate, minutes }) => (
                <li key={h.id}>
                  <div className="mb-1 flex justify-between gap-3 text-sm">
                    <span className="truncate">{h.name}</span>
                    <span className="shrink-0 tabular text-muted">{rate == null ? 'sem registros' : pct(rate)}</span>
                  </div>
                  <Bar value={rate} />
                  <div className="mt-1 text-[11px] text-faint">{counted} de {planned} dias registrados{minutes ? ` · ${num(minutes / 60, 1)} h` : ''}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Metas" action={<Link to="/metas" className="text-xs text-muted hover:text-ink">Gerenciar</Link>}>
          {areaGoals.length === 0 ? <Empty title="Nenhuma meta nesta área" action={<Link className="btn-outline" to="/metas">Criar meta</Link>} /> : (
            <ul className="space-y-2">
              {areaGoals.map((g) => (
                <li key={g.id} className="rounded-xl bg-raised px-3.5 py-2.5 text-sm">
                  <div className="flex justify-between gap-2"><span className="font-medium">{g.title}</span><span className="text-xs text-muted">{g.status === 'achieved' ? 'atingida' : { short: 'curto', medium: 'médio', long: 'longo' }[g.horizon] + ' prazo'}</span></div>
                  {g.target_value != null && <div className="text-xs text-muted">meta {num(g.target_value)} {g.unit}{g.due_date ? ` até ${fmtFull(g.due_date)}` : ''}</div>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Indicadores" className="mt-4" action={<button className="btn-ghost h-8 px-2 text-xs" onClick={() => setLogFor(null)}><Plus size={14} /> Registrar</button>}>
        {areaMetrics.length === 0 ? <Empty title="Nenhum indicador nesta área" action={<Link className="btn-outline" to="/configuracoes">Configurar indicadores</Link>} /> : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {areaMetrics.map((m) => {
              const obs = obsFor(m.id);
              const byDay = new Map<string, number[]>();
              for (const o of obs) (byDay.get(o.local_date) ?? byDay.set(o.local_date, []).get(o.local_date)!).push(Number(o.value));
              const series = [...byDay.entries()].sort().slice(-60).map(([d, vs]) => ({ d, v: aggregate(vs, m.aggregation) }));
              const last = series[series.length - 1];
              return (
                <button key={m.id} onClick={() => setDrill(m)} className="rounded-xl border border-line p-3.5 text-left transition hover:border-ink/30">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0"><div className="truncate text-sm font-medium">{m.name}</div><div className="text-[11px] text-faint">{KIND[m.kind]}{m.in_coherence_index ? ' · no índice' : ''}{m.target_value != null ? ` · meta ${m.target_value}` : ''}</div></div>
                    <div className="shrink-0 text-right"><div className="text-lg font-semibold tabular">{last ? num(last.v, 1) : '—'}</div><div className="text-[11px] text-faint">{m.unit ?? (m.value_type === 'scale' ? 'de 5' : '')}</div></div>
                  </div>
                  <div className="mt-2 h-10">
                    {series.length > 1 ? (
                      <ResponsiveContainer><LineChart data={series}><YAxis hide domain={['auto', 'auto']} /><Line dataKey="v" stroke="rgb(var(--accent))" strokeWidth={1.75} dot={false} isAnimationActive={false} /><Tooltip contentStyle={{ display: 'none' }} /></LineChart></ResponsiveContainer>
                    ) : <div className="pt-3 text-[11px] text-faint">{obs.length ? '1 registro' : 'sem registros'}</div>}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {(slug === 'familia' || slug === 'carreira') && (
        <Card className="mt-4" title={slug === 'familia' ? 'Memórias da família' : 'Career Journal'}>
          <p className="text-sm text-muted">{slug === 'familia' ? 'Acontecimentos, pequenas conquistas, frases e momentos especiais, só para você.' : 'Projetos, conquistas, resultados, feedbacks e cases para avaliações, currículo e entrevistas.'}</p>
          <Link className="btn-outline mt-3" to={`/diario?tipo=${slug === 'familia' ? 'family_memory' : 'career'}`}>Abrir</Link>
          {slug === 'familia' && <div className="mt-3"><Note>Os indicadores desta área apoiam reflexão e não medem o valor das relações. Nada é coletado sobre Isabel ou Henrique além do que você escreve.</Note></div>}
        </Card>
      )}

      {(UPCOMING[slug] ?? []).length > 0 && (
        <Card className="mt-4" title="Próximas fases">
          <ul className="space-y-1.5 text-sm text-muted">
            {UPCOMING[slug].map((u) => <li key={u.text}><span className="chip mr-2">Fase {u.phase}</span>{u.text}</li>)}
          </ul>
          <p className="mt-2 text-xs text-faint">Ainda não disponível. Enquanto isso, o registro manual de indicadores funciona para tudo.</p>
        </Card>
      )}

      <MetricLogSheet open={logFor !== false} onClose={() => setLogFor(false)} metrics={areaMetrics} areas={[area]} date={today} initialMetricId={logFor || null} />
      <Sheet open={!!drill} onClose={() => setDrill(null)} title={drill?.name ?? ''}>
        {drill && (
          <div>
            <button className="btn-primary mb-4 w-full" onClick={() => { setLogFor(drill.id); setDrill(null); }}><Plus size={16} /> Novo registro</button>
            {obsFor(drill.id).length === 0 ? <p className="text-sm text-muted">Nenhum registro ainda.</p> : (
              <ul className="divide-y divide-line">
                {[...obsFor(drill.id)].reverse().map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div><div className="tabular">{num(Number(o.value), 2)} {o.unit ?? ''}</div><div className="text-[11px] text-faint">{fmtFull(o.local_date)} · {o.source === 'baseline' ? 'ponto de partida' : o.source === 'checkin' ? 'check-in' : o.source}{o.notes ? ` · ${o.notes}` : ''}</div></div>
                    <button className="btn-ghost h-8 px-2 text-faint" aria-label="Excluir registro" onClick={() => confirm('Excluir este registro?') && obsSave.remove.mutate(o.id)}><Trash2 size={15} /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Sheet>
    </div>
  );
}
