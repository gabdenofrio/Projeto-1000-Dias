// Índice de Coerência — lógica pura e testável.
// Regras (ver doc de arquitetura):
// - Só ações sob controle entram (hábitos e indicadores de execução marcados para o índice).
// - Cada item vale no máximo 1,0 (100%) no dia: excesso não é recompensado.
// - Não aplicável, reprogramado (no dia de origem) e dias de descanso/férias/doença não penalizam.
// - Sem registro ≠ zero: o item sai da pontuação, mas reduz a cobertura.
// - Semana/mês somam os itens do período (não é média de médias).
import type {
  DailyCheckin, DailyPlan, DayType, Habit, HabitLog, HabitSchedule, LifeArea, MetricDefinition, MetricObservation,
} from './types';
import { weekday } from './dates';

export interface IndexItem {
  key: string;
  kind: 'habit' | 'metric';
  refId: string;
  areaId: string;
  label: string;
  weight: number;
  /** 0..1, ou null quando não há registro (não conta como zero). */
  score: number | null;
}

export interface AreaScore {
  areaId: string;
  consistency: number | null; // 0..100
  weightSum: number;
  scoredWeight: number;
  applicable: number;
  logged: number;
}

export type DayStatus = 'scored' | 'rest' | 'no_plan' | 'no_data';

export interface DayResult {
  date: string;
  dayType: DayType;
  essentialMode: boolean;
  items: IndexItem[];
  qualityNotes: number[];
  areas: Record<string, AreaScore>;
  consistency: number | null;
  quality: number | null;
  index: number | null;
  coverage: number | null; // 0..1
  applicable: number;
  logged: number;
  status: DayStatus;
}

export interface IndexContext {
  areas: LifeArea[];
  habits: Habit[];
  schedules: HabitSchedule[];
  metrics: MetricDefinition[];
  qualityWeight: number; // 0..1
}

export interface DayData {
  date: string;
  plan?: Pick<DailyPlan, 'day_type' | 'essential_mode'> | null;
  logs: HabitLog[];
  observations: MetricObservation[];
  checkin?: Pick<DailyCheckin, 'day_satisfaction'> | null;
}

export function scheduleFor(habitId: string, date: string, schedules: HabitSchedule[]): HabitSchedule | null {
  const wd = weekday(date);
  return (
    schedules.find(
      (s) =>
        s.habit_id === habitId &&
        s.valid_from <= date &&
        (!s.valid_to || s.valid_to >= date) &&
        s.days_of_week.includes(wd),
    ) ?? null
  );
}

function archivedBefore(h: Habit, date: string): boolean {
  return !!h.archived_at && h.archived_at.slice(0, 10) <= date;
}

/** Pontuação 0..1 de um registro de hábito. null = sem pontuação (pendente). undefined = fora do denominador. */
export function habitLogScore(log: HabitLog | undefined, plannedDuration: number | null): number | null | undefined {
  if (!log || log.status === 'planned') return null;
  switch (log.status) {
    case 'done':
      return 1;
    case 'partial':
      if (log.actual_duration_min != null && plannedDuration && plannedDuration > 0) {
        return Math.min(1, Math.max(0, log.actual_duration_min / plannedDuration));
      }
      return 0.5;
    case 'skipped':
      return 0;
    case 'rescheduled':
    case 'not_applicable':
      return undefined;
  }
}

export function aggregate(values: number[], how: MetricDefinition['aggregation']): number | null {
  if (!values.length) return null;
  switch (how) {
    case 'sum': return values.reduce((a, b) => a + b, 0);
    case 'avg': return values.reduce((a, b) => a + b, 0) / values.length;
    case 'last': return values[values.length - 1];
    case 'max': return Math.max(...values);
    case 'min': return Math.min(...values);
  }
}

export function metricScore(value: number, def: Pick<MetricDefinition, 'target_value' | 'target_direction'>): number {
  const target = def.target_value ?? 0;
  if (target <= 0) return value > 0 ? 1 : 0;
  if (def.target_direction === 'down') return value <= target ? 1 : Math.max(0, target / value);
  return Math.min(1, Math.max(0, value / target));
}

export function isIndexMetric(m: MetricDefinition): boolean {
  return m.active && m.in_coherence_index && m.kind === 'execution' && m.frequency === 'daily' && (m.target_value ?? 0) > 0;
}

export function dayItems(ctx: IndexContext, day: DayData): IndexItem[] {
  const dayType: DayType = day.plan?.day_type ?? 'normal';
  const essential = !!day.plan?.essential_mode;
  const special = dayType !== 'normal';
  const logsByHabit = new Map(day.logs.filter((l) => l.local_date === day.date).map((l) => [l.habit_id, l]));
  const items: IndexItem[] = [];

  for (const h of ctx.habits) {
    if (!h.counts_in_index || !h.area_id || archivedBefore(h, day.date)) continue;
    const sched = scheduleFor(h.id, day.date, ctx.schedules);
    const log = logsByHabit.get(h.id);
    // Um hábito entra no dia se estiver programado, ou se foi reprogramado/registrado para este dia.
    if (!sched && !log) continue;
    if (log?.status === 'rescheduled' || log?.status === 'not_applicable') continue;
    const score = habitLogScore(log, sched?.duration_min ?? null);
    if (score === undefined) continue;
    const executed = log && (log.status === 'done' || log.status === 'partial');
    // Dias de descanso, férias, doença e imprevisto: só contam itens que você manteve.
    if (special && !executed) continue;
    // Dia Essencial: só os hábitos essenciais contam.
    if (essential && !h.is_essential) continue;
    items.push({ key: `h:${h.id}`, kind: 'habit', refId: h.id, areaId: h.area_id, label: h.name, weight: h.weight, score });
  }

  for (const m of ctx.metrics) {
    if (!isIndexMetric(m) || !m.area_id) continue;
    const values = day.observations
      .filter((o) => o.metric_id === m.id && o.local_date === day.date && o.validation_status === 'valid')
      .map((o) => Number(o.value));
    const v = aggregate(values, m.aggregation);
    if (v == null && (special || essential)) continue;
    items.push({
      key: `m:${m.id}`, kind: 'metric', refId: m.id, areaId: m.area_id, label: m.name, weight: m.weight,
      score: v == null ? null : metricScore(v, m),
    });
  }
  return items;
}

function scoreAreas(ctx: IndexContext, items: IndexItem[]) {
  const areas: Record<string, AreaScore> = {};
  for (const a of ctx.areas) {
    areas[a.id] = { areaId: a.id, consistency: null, weightSum: 0, scoredWeight: 0, applicable: 0, logged: 0 };
  }
  const acc: Record<string, { num: number; den: number }> = {};
  for (const it of items) {
    const a = areas[it.areaId];
    if (!a) continue;
    a.applicable += 1;
    a.weightSum += it.weight;
    if (it.score != null) {
      a.logged += 1;
      a.scoredWeight += it.weight;
      acc[it.areaId] ??= { num: 0, den: 0 };
      acc[it.areaId].num += it.weight * Math.min(1, it.score);
      acc[it.areaId].den += it.weight;
    }
  }
  for (const id of Object.keys(acc)) {
    if (acc[id].den > 0) areas[id].consistency = (acc[id].num / acc[id].den) * 100;
  }
  let num = 0, den = 0;
  for (const a of ctx.areas) {
    if (!a.active || !a.in_index || a.weight <= 0) continue;
    const c = areas[a.id]?.consistency;
    if (c == null) continue;
    num += a.weight * c;
    den += a.weight;
  }
  return { areas, consistency: den > 0 ? num / den : null };
}

export function qualityFromNotes(notes: number[]): number | null {
  const valid = notes.filter((n) => n >= 1 && n <= 5);
  if (!valid.length) return null;
  const avg = valid.reduce((a, b) => a + b, 0) / valid.length;
  return ((avg - 1) / 4) * 100;
}

export function combineIndex(consistency: number | null, quality: number | null, qualityWeight: number): number | null {
  if (consistency == null) return null;
  if (quality == null) return consistency;
  const qw = Math.min(1, Math.max(0, qualityWeight));
  return (1 - qw) * consistency + qw * quality;
}

export function computeDay(ctx: IndexContext, day: DayData): DayResult {
  const items = dayItems(ctx, day);
  const qualityNotes = [
    ...day.logs.filter((l) => l.local_date === day.date && l.quality != null).map((l) => Number(l.quality)),
    ...(day.checkin?.day_satisfaction != null ? [Number(day.checkin.day_satisfaction)] : []),
  ];
  const { areas, consistency } = scoreAreas(ctx, items);
  const quality = qualityFromNotes(qualityNotes);
  const applicable = items.length;
  const logged = items.filter((i) => i.score != null).length;
  const dayType = day.plan?.day_type ?? 'normal';
  let status: DayStatus = 'scored';
  if (applicable === 0) status = dayType !== 'normal' ? 'rest' : 'no_plan';
  else if (logged === 0) status = 'no_data';
  return {
    date: day.date,
    dayType,
    essentialMode: !!day.plan?.essential_mode,
    items,
    qualityNotes,
    areas,
    consistency,
    quality,
    index: combineIndex(consistency, quality, ctx.qualityWeight),
    coverage: applicable ? logged / applicable : null,
    applicable,
    logged,
    status,
  };
}

export interface PeriodResult {
  from: string;
  to: string;
  days: number;
  scoredDays: number;
  restDays: number;
  areas: Record<string, AreaScore>;
  consistency: number | null;
  quality: number | null;
  index: number | null;
  coverage: number | null;
  applicable: number;
  logged: number;
  actionsDone: number;
}

/** Agrega dias somando os itens (dias com mais itens pesam mais), nunca média de médias. */
export function computePeriod(ctx: IndexContext, days: DayResult[], from: string, to: string): PeriodResult {
  const inRange = days.filter((d) => d.date >= from && d.date <= to);
  const items = inRange.flatMap((d) => d.items);
  const { areas, consistency } = scoreAreas(ctx, items);
  const quality = qualityFromNotes(inRange.flatMap((d) => d.qualityNotes));
  const applicable = items.length;
  const logged = items.filter((i) => i.score != null).length;
  return {
    from, to,
    days: inRange.length,
    scoredDays: inRange.filter((d) => d.status === 'scored').length,
    restDays: inRange.filter((d) => d.status === 'rest' || d.dayType !== 'normal').length,
    areas,
    consistency,
    quality,
    index: combineIndex(consistency, quality, ctx.qualityWeight),
    coverage: applicable ? logged / applicable : null,
    applicable,
    logged,
    actionsDone: items.filter((i) => (i.score ?? 0) > 0).length,
  };
}

export function isLowCoverage(coverage: number | null, thresholdPct: number): boolean {
  return coverage != null && coverage * 100 < thresholdPct;
}
