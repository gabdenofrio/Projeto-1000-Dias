import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar as RBar, BarChart, CartesianGrid, ComposedChart, Line, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Card, Coverage, Empty, Note, PageHeader, Segmented, Stat, cx, num, pct } from '@/components/ui';
import { Heatmap } from '@/components/Heatmap';
import { DayDetailSheet } from '@/components/DayDetail';
import { useDayResults, useGoals, useMetrics, useProfile, useTable } from '@/data/hooks';
import { computePeriod, isLowCoverage, type DayResult } from '@/lib/coherence';
import {
  addDays, diffDays, fmtShort, monthStart, PROJECT_DAYS, projectDay, projectEnd, todayISO, weekStart,
} from '@/lib/dates';
import type { MetricObservation } from '@/lib/types';

type Period = '7' | '30' | '90' | '365' | 'all';
type Grain = 'week' | 'month' | 'quarter' | 'year';

const AXIS = { fontSize: 11, fill: 'rgb(var(--muted))' };
const GRID = 'rgb(var(--line))';
const tooltipStyle = { background: 'rgb(var(--surface))', border: '1px solid rgb(var(--line))', borderRadius: 12, fontSize: 12, color: 'rgb(var(--ink))' };

export default function Dashboard() {
  const { profile } = useProfile();
  const start = profile?.start_date ?? '2026-11-29';
  const today = todayISO();
  const lastDay = today < start ? start : today > projectEnd(start) ? projectEnd(start) : today;
  const [period, setPeriod] = useState<Period>('30');
  const [areaFilter, setAreaFilter] = useState<string>('all');
  const [grain, setGrain] = useState<Grain>('week');
  const [selected, setSelected] = useState<string | null>(null);

  const { days, ctx, data, isLoading } = useDayResults(start, lastDay);
  const goals = useGoals();
  const metrics = useMetrics();
  const allObs = useTable<MetricObservation>('metric_observations', { order: ['local_date', true] });

  const threshold = Number(profile?.coverage_threshold ?? 60);
  const target = Number(profile?.consistency_target ?? 80);
  const dayN = Math.max(0, Math.min(PROJECT_DAYS, projectDay(start, today)));
  const from = period === 'all' ? start : maxDate(start, addDays(lastDay, -(Number(period) - 1)));

  // Filtro de área: recalcula considerando só a área escolhida (pesos renormalizados).
  const fctx = useMemo(() => (areaFilter === 'all' ? ctx : { ...ctx, areas: ctx.areas.map((a) => ({ ...a, in_index: a.id === areaFilter })) }), [ctx, areaFilter]);
  const fdays = useMemo<DayResult[]>(() => {
    if (areaFilter === 'all') return days;
    return days.map((d) => {
      const items = d.items.filter((i) => i.areaId === areaFilter);
      const p = computePeriod(fctx, [{ ...d, items }], d.date, d.date);
      return { ...d, items, areas: p.areas, consistency: p.consistency, index: p.index, coverage: p.coverage, applicable: p.applicable, logged: p.logged };
    });
  }, [days, fctx, areaFilter]);

  const todayR = fdays.find((d) => d.date === today);
  const week = computePeriod(fctx, fdays, weekStart(lastDay), lastDay);
  const month = computePeriod(fctx, fdays, monthStart(lastDay), lastDay);
  const per = computePeriod(fctx, fdays, from, lastDay);
  const all = computePeriod(fctx, fdays, start, lastDay);
  const periodDays = fdays.filter((d) => d.date >= from);

  const trend = periodDays.map((d, i) => {
    const win = periodDays.slice(Math.max(0, i - 6), i + 1).filter((x) => x.index != null);
    return { date: d.date, label: fmtShort(d.date), index: d.index == null ? null : Math.round(d.index), avg7: win.length ? Math.round(win.reduce((a, b) => a + b.index!, 0) / win.length) : null };
  });

  const radar = ctx.areas.filter((a) => a.active).map((a) => ({ area: shortName(a.name), value: Math.round(per.areas[a.id]?.consistency ?? 0), hasData: per.areas[a.id]?.consistency != null }));
  const plannedVsDone = ctx.areas.filter((a) => a.active && (areaFilter === 'all' || a.id === areaFilter)).map((a) => {
    const items = periodDays.flatMap((d) => d.items.filter((i) => i.areaId === a.id));
    return { area: shortName(a.name), planejado: items.length, realizado: Number(items.reduce((s, i) => s + (i.score ?? 0), 0).toFixed(1)) };
  }).filter((x) => x.planejado > 0);

  // Horas investidas por área: duração real dos hábitos concluídos/parciais.
  const hoursByArea = useMemo(() => {
    const habitArea = new Map(ctx.habits.map((h) => [h.id, h.area_id]));
    const acc: Record<string, number> = {};
    for (const l of data.logs) {
      if (l.local_date < from || (l.status !== 'done' && l.status !== 'partial') || l.actual_duration_min == null) continue;
      const a = habitArea.get(l.habit_id);
      if (!a || (areaFilter !== 'all' && a !== areaFilter)) continue;
      acc[a] = (acc[a] ?? 0) + l.actual_duration_min / 60;
    }
    return ctx.areas.filter((a) => acc[a.id]).map((a) => ({ area: shortName(a.name), horas: Number(acc[a.id].toFixed(1)) })).sort((a, b) => b.horas - a.horas);
  }, [ctx, data.logs, from, areaFilter]);

  const comparison = useMemo(() => {
    const keyOf = (d: string) => grain === 'week' ? weekStart(d) : grain === 'month' ? monthStart(d) : grain === 'quarter' ? `${d.slice(0, 4)}-T${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}` : d.slice(0, 4);
    const groups = new Map<string, DayResult[]>();
    for (const d of fdays) (groups.get(keyOf(d.date)) ?? groups.set(keyOf(d.date), []).get(keyOf(d.date))!).push(d);
    return [...groups.entries()].slice(-12).map(([k, ds]) => {
      const p = computePeriod(fctx, ds, ds[0].date, ds[ds.length - 1].date);
      const label = grain === 'week' ? fmtShort(k) : grain === 'month' ? new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' }).format(new Date(k + 'T00:00:00Z')).replace('.', '') : k;
      return { label, indice: p.index == null ? null : Math.round(p.index), cobertura: p.coverage == null ? null : Math.round(p.coverage * 100) };
    });
  }, [fdays, fctx, grain]);

  const checkinsInPeriod = data.checkins.filter((c) => c.local_date >= from);
  const avg = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null).map(Number); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const energy = avg(checkinsInPeriod.map((c) => c.energy));
  const sleep = avg(checkinsInPeriod.map((c) => c.sleep_hours));
  const recovery = avg(checkinsInPeriod.map((c) => c.recovery));
  const effortHours = (() => {
    const workAreas = new Set(ctx.areas.filter((a) => ['carreira', 'negocio', 'marca'].includes(a.slug)).map((a) => a.id));
    const habitArea = new Map(ctx.habits.map((h) => [h.id, h.area_id]));
    return data.logs.filter((l) => l.local_date >= from && workAreas.has(habitArea.get(l.habit_id) ?? '') && l.actual_duration_min).reduce((s, l) => s + (l.actual_duration_min ?? 0) / 60, 0);
  })();
  const restDays = periodDays.filter((d) => d.dayType !== 'normal').length;

  const activeGoals = goals.data.filter((g) => g.status === 'active');
  const achievedGoals = goals.data.filter((g) => g.status === 'achieved');
  const attention = ctx.areas.filter((a) => a.active && a.in_index).map((a) => ({ a, s: per.areas[a.id] }))
    .filter(({ s }) => s && s.applicable > 0 && ((s.consistency != null && s.consistency < target) || isLowCoverage(s.applicable ? s.logged / s.applicable : null, threshold)));

  // Correlação exploratória: energia × índice do dia (exige ≥ 14 pares).
  const pairs = fdays.filter((d) => d.date >= from && d.index != null).map((d) => ({ x: data.checkins.find((c) => c.local_date === d.date)?.energy, y: d.index! })).filter((p): p is { x: number; y: number } => p.x != null);
  const r = pearson(pairs.map((p) => p.x), pairs.map((p) => p.y));

  // Projeção simples: tendência linear das últimas 8 semanas, só com ≥ 30 dias pontuados.
  const scored = fdays.filter((d) => d.index != null);
  const projection = scored.length >= 30 ? linearTrend(scored.slice(-56).map((d) => [diffDays(d.date, start), d.index!] as [number, number])) : null;

  // Indicadores de resultado (separados do índice).
  const resultMetrics = metrics.data.filter((m) => m.kind === 'result' && (areaFilter === 'all' || m.area_id === areaFilter)).map((m) => {
    const obs = (allObs.data ?? []).filter((o) => o.metric_id === m.id && o.validation_status === 'valid');
    return { m, first: obs[0], last: obs[obs.length - 1], count: obs.length };
  });

  const selectedDay = selected ? fdays.find((d) => d.date === selected) ?? null : null;
  const hasAnyData = days.some((d) => d.logged > 0);

  return (
    <div>
      <PageHeader eyebrow="Visão executiva" title="Dashboard" subtitle="O quanto suas ações estão alinhadas à vida que você quer construir. Resultados externos aparecem separados do índice." />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Segmented value={period} onChange={setPeriod} options={[{ value: '7', label: '7 dias' }, { value: '30', label: '30 dias' }, { value: '90', label: '90 dias' }, { value: '365', label: '1 ano' }, { value: 'all', label: 'Tudo' }]} />
        <select className="input h-10 w-auto min-w-[180px]" value={areaFilter} onChange={(e) => setAreaFilter(e.target.value)} aria-label="Filtrar por área">
          <option value="all">Todas as áreas</option>
          {ctx.areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </div>

      {!isLoading && !hasAnyData && (
        <div className="mb-5"><Note tone="accent">Ainda não há registros. Os gráficos aparecem conforme você usa a tela Hoje; nenhum dado é estimado ou simulado.</Note></div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Dia do projeto" value={<span>{dayN || '—'}<span className="text-base text-faint"> /1000</span></span>} hint={`${Math.max(0, PROJECT_DAYS - dayN)} dias restantes`} />
        <Stat label="Jornada concluída" value={pct((dayN / PROJECT_DAYS) * 100, 1)} hint={<div className="h-1.5 overflow-hidden rounded-full bg-raised"><div className="h-full bg-accent" style={{ width: `${(dayN / PROJECT_DAYS) * 100}%` }} /></div>} />
        <Stat label="Coerência hoje" accent value={pct(todayR?.index ?? null)} hint={<Coverage coverage={todayR?.coverage ?? null} threshold={threshold} />} onClick={() => setSelected(today)} />
        <Stat label="Coerência semanal" value={pct(week.index)} hint={<Coverage coverage={week.coverage} threshold={threshold} />} />
        <Stat label="Coerência mensal" value={pct(month.index)} hint={<Coverage coverage={month.coverage} threshold={threshold} />} />
        <Stat label="Média acumulada" value={pct(all.consistency)} hint={`consistência · meta ${target}%`} />
        <Stat label="Ações realizadas" value={num(per.actionsDone)} hint={`no período · ${per.logged} registros`} />
        <Stat label="Metas" value={<span>{activeGoals.length}<span className="text-base text-faint"> em andamento</span></span>} hint={`${achievedGoals.length} atingidas`} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="Os 1.000 dias" className="lg:col-span-3" action={<span className="text-xs text-muted">toque em um dia para ver os registros</span>}>
          <Heatmap start={start} days={fdays} onSelect={setSelected} selected={selected} />
        </Card>

        <Card title="Evolução da coerência" className="lg:col-span-2">
          {trend.some((t) => t.index != null) ? (
            <div className="h-56">
              <ResponsiveContainer>
                <ComposedChart data={trend} margin={{ top: 8, right: 8, left: -20, bottom: 0 }} onClick={(e: any) => e?.activePayload?.[0] && setSelected(e.activePayload[0].payload.date)}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
                  <YAxis domain={[0, 100]} tick={AXIS} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: any, n: any) => [`${v}`, n === 'avg7' ? 'média 7 dias' : 'índice do dia']} />
                  <RBar maxBarSize={36} dataKey="index" fill="rgb(var(--accent))" fillOpacity={0.35} radius={[3, 3, 0, 0]} />
                  <Line dataKey="avg7" stroke="rgb(var(--ink))" strokeWidth={1.75} dot={false} connectNulls />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : <Empty title="Sem dados no período">O índice aparece a partir do primeiro registro.</Empty>}
        </Card>

        <Card title="Equilíbrio das áreas">
          {radar.some((r) => r.hasData) ? (
            <div className="h-56">
              <ResponsiveContainer>
                <RadarChart data={radar} outerRadius="72%">
                  <PolarGrid stroke={GRID} />
                  <PolarAngleAxis dataKey="area" tick={{ fontSize: 10, fill: 'rgb(var(--muted))' }} />
                  <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                  <Radar dataKey="value" stroke="rgb(var(--accent))" fill="rgb(var(--accent))" fillOpacity={0.25} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          ) : <Empty title="Sem dados no período" />}
        </Card>

        <Card title="Planejado vs. realizado" className="lg:col-span-2">
          {plannedVsDone.length ? (
            <div className="h-56">
              <ResponsiveContainer>
                <BarChart data={plannedVsDone} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis dataKey="area" tick={AXIS} tickLine={false} axisLine={false} interval={0} />
                  <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <RBar maxBarSize={36} dataKey="planejado" fill="rgb(var(--line))" radius={[4, 4, 0, 0]} />
                  <RBar maxBarSize={36} dataKey="realizado" fill="rgb(var(--accent))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <Empty title="Sem itens planejados no período" />}
          <p className="mt-2 text-xs text-muted">Itens aplicáveis (planejado) e soma das pontuações (realizado). Não aplicável, reprogramado e pausas não entram.</p>
        </Card>

        <Card title="Horas investidas por área">
          {hoursByArea.length ? (
            <ul className="space-y-2.5">
              {hoursByArea.map((h) => (
                <li key={h.area}>
                  <div className="mb-1 flex justify-between text-sm"><span>{h.area}</span><span className="tabular text-muted">{num(h.horas, 1)} h</span></div>
                  <div className="h-1.5 rounded-full bg-raised"><div className="h-full rounded-full bg-accent" style={{ width: `${(h.horas / hoursByArea[0].horas) * 100}%` }} /></div>
                </li>
              ))}
            </ul>
          ) : <Empty title="Sem durações registradas">Vem da duração real informada ao concluir hábitos.</Empty>}
        </Card>

        <Card title="Comparativo" className="lg:col-span-2" action={<Segmented size="sm" value={grain} onChange={setGrain} options={[{ value: 'week', label: 'Semana' }, { value: 'month', label: 'Mês' }, { value: 'quarter', label: 'Trimestre' }, { value: 'year', label: 'Ano' }]} />}>
          {comparison.some((c) => c.indice != null) ? (
            <div className="h-52">
              <ResponsiveContainer>
                <BarChart data={comparison} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} />
                  <YAxis domain={[0, 100]} tick={AXIS} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: any, n: any) => [n === 'cobertura' ? `${v}%` : v, n === 'cobertura' ? 'cobertura' : 'índice']} />
                  <RBar maxBarSize={36} dataKey="indice" fill="rgb(var(--accent))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <Empty title="Sem dados para comparar" />}
        </Card>

        <Card title="Pedem atenção">
          {attention.length === 0 ? (
            <p className="text-sm text-muted">{per.applicable ? `Nenhuma área abaixo da meta de ${target}% no período.` : 'Sem dados suficientes no período.'}</p>
          ) : (
            <ul className="space-y-2">
              {attention.map(({ a, s }) => (
                <li key={a.id}>
                  <Link to={`/area/${a.slug}`} className="flex items-center justify-between rounded-xl bg-raised px-3 py-2.5 text-sm">
                    <span>{a.name}</span>
                    <span className="text-right text-xs text-muted">{pct(s.consistency)}{isLowCoverage(s.logged / s.applicable, threshold) && ' · poucos dados'}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-muted">Sinal para olhar com curiosidade, não com culpa.</p>
        </Card>

        <Card title="Energia, esforço e recuperação">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-muted">Energia média</dt><dd className="text-xl font-semibold tabular">{energy == null ? '—' : `${num(energy, 1)}/5`}</dd></div>
            <div><dt className="text-muted">Sono médio</dt><dd className="text-xl font-semibold tabular">{sleep == null ? '—' : `${num(sleep, 1)} h`}</dd></div>
            <div><dt className="text-muted">Horas de trabalho e negócio</dt><dd className="text-xl font-semibold tabular">{num(effortHours, 1)} h</dd></div>
            <div><dt className="text-muted">Recuperação percebida</dt><dd className="text-xl font-semibold tabular">{recovery == null ? '—' : `${num(recovery, 1)}/5`}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-muted">{restDays} {restDays === 1 ? 'dia de pausa' : 'dias de pausa'} no período. Energia e sono vêm da revisão diária.</p>
        </Card>

        <Card title="Indicadores de resultado" className="lg:col-span-2" action={<span className="text-xs text-muted">fora do índice</span>}>
          {resultMetrics.filter((r) => r.count).length === 0 ? (
            <Empty title="Nenhum resultado registrado">Peso, seguidores, receita e outros resultados externos aparecem aqui conforme você registra.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-muted"><th className="pb-2 font-medium">Indicador</th><th className="pb-2 text-right font-medium">Primeiro</th><th className="pb-2 text-right font-medium">Último</th><th className="pb-2 text-right font-medium">Variação</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {resultMetrics.filter((r) => r.count).map(({ m, first, last, count }) => (
                    <tr key={m.id}>
                      <td className="py-2">{m.name}<div className="text-[11px] text-faint">{count} registros · último em {fmtShort(last!.local_date)}</div></td>
                      <td className="py-2 text-right tabular">{num(Number(first!.value), 1)}</td>
                      <td className="py-2 text-right tabular">{num(Number(last!.value), 1)} {m.unit}</td>
                      <td className={cx('py-2 text-right tabular', count < 2 && 'text-faint')}>{count < 2 ? '—' : signed(Number(last!.value) - Number(first!.value))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Exploratório">
          <div className="space-y-3 text-sm">
            <div>
              <div className="font-medium">Energia × coerência do dia</div>
              {pairs.length >= 14 && r != null ? (
                <p className="text-muted">Correlação de {num(r, 2)} em {pairs.length} dias ({describeR(r)}). Correlação não indica causa: sono, agenda e imprevistos podem explicar os dois.</p>
              ) : <p className="text-muted">Disponível com pelo menos 14 dias com energia e índice registrados ({pairs.length} até agora).</p>}
            </div>
            <div>
              <div className="font-medium">Projeção</div>
              {projection ? (
                <p className="text-muted">Nas últimas semanas o índice varia {signed(projection * 7)} pontos por semana. É uma tendência, não uma previsão.</p>
              ) : <p className="text-muted">Disponível após 30 dias com índice ({scored.length} até agora).</p>}
            </div>
          </div>
        </Card>
      </div>

      <DayDetailSheet day={selectedDay} areas={ctx.areas} onClose={() => setSelected(null)} threshold={threshold} />
    </div>
  );
}

function maxDate(a: string, b: string) { return a > b ? a : b; }
const SHORT: Record<string, string> = { 'Saúde e condicionamento': 'Saúde', 'Marca pessoal e conteúdo': 'Marca', 'Negócio digital e finanças': 'Negócio', 'Escrita do livro': 'Livro', 'Desenvolvimento intelectual': 'Intelecto', 'Imagem e autoestima': 'Imagem', 'Família e relacionamento': 'Família', 'Carreira': 'Carreira', 'Saúde emocional': 'Emocional', 'Gestão do tempo': 'Tempo' };
function shortName(n: string) { return SHORT[n] ?? n.split(' e ')[0]; }
function signed(v: number) { return `${v > 0 ? '+' : ''}${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}`; }
function pearson(x: number[], y: number[]): number | null {
  const n = x.length; if (n < 3) return null;
  const mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
}
function describeR(r: number) { const a = Math.abs(r); return a < 0.2 ? 'relação fraca ou inexistente' : a < 0.5 ? `relação ${r > 0 ? 'positiva' : 'negativa'} moderada` : `relação ${r > 0 ? 'positiva' : 'negativa'} forte`; }
function linearTrend(pts: [number, number][]): number | null {
  const n = pts.length; if (n < 2) return null;
  const mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
  let num = 0, den = 0;
  for (const [x, y] of pts) { num += (x - mx) * (y - my); den += (x - mx) ** 2; }
  return den ? num / den : null;
}
