import { describe, expect, it } from 'vitest';
import { computeDay, computePeriod, type IndexContext } from '../../src/lib/coherence';
import type { Habit, HabitLog, HabitSchedule, LifeArea, MetricDefinition, MetricObservation } from '../../src/lib/types';
import { addDays, projectDay, projectEnd, weekStart } from '../../src/lib/dates';

const area = (id: string, weight: number): LifeArea => ({ id, slug: id, name: id, objective: null, weight, in_index: true, sort_order: 0, active: true });
const habit = (id: string, areaId: string, extra: Partial<Habit> = {}): Habit => ({
  id, area_id: areaId, name: id, description: null, weight: 1, is_essential: false, counts_in_index: true, sort_order: 0, archived_at: null, created_at: '2026-11-29', ...extra,
});
const sched = (habitId: string, days = [0, 1, 2, 3, 4, 5, 6], duration = 60): HabitSchedule => ({
  id: 's' + habitId, habit_id: habitId, days_of_week: days, planned_time: '05:00', duration_min: duration, valid_from: '2026-11-29', valid_to: null,
});
const log = (habitId: string, date: string, status: HabitLog['status'], extra: Partial<HabitLog> = {}): HabitLog => ({
  id: habitId + date, habit_id: habitId, local_date: date, status, planned_time: null, actual_time: null, actual_duration_min: null, quality: null, skip_reason: null, rescheduled_to: null, notes: null, ...extra,
});

const D = '2026-11-30'; // segunda-feira
const ctx: IndexContext = {
  areas: [area('saude', 15), area('familia', 20)],
  habits: [habit('treino', 'saude'), habit('agua', 'saude'), habit('familia', 'familia', { is_essential: true })],
  schedules: [sched('treino'), sched('agua'), sched('familia')],
  metrics: [],
  qualityWeight: 0.15,
};

describe('Índice de Coerência — dia', () => {
  it('tudo concluído = 100', () => {
    const r = computeDay(ctx, { date: D, logs: ['treino', 'agua', 'familia'].map((h) => log(h, D, 'done')), observations: [] });
    expect(r.consistency).toBe(100);
    expect(r.index).toBe(100);
    expect(r.coverage).toBe(1);
  });

  it('sem registro não é zero: sai da pontuação e reduz a cobertura', () => {
    const r = computeDay(ctx, { date: D, logs: [log('treino', D, 'done')], observations: [] });
    expect(r.consistency).toBe(100); // só saúde tem dado
    expect(r.coverage).toBeCloseTo(1 / 3);
    expect(r.areas.familia.consistency).toBeNull();
  });

  it('nenhum registro = sem dados, índice nulo (não zero)', () => {
    const r = computeDay(ctx, { date: D, logs: [], observations: [] });
    expect(r.index).toBeNull();
    expect(r.status).toBe('no_data');
  });

  it('não aplicável e reprogramado saem do denominador', () => {
    const r = computeDay(ctx, {
      date: D,
      logs: [log('treino', D, 'not_applicable'), log('agua', D, 'rescheduled', { rescheduled_to: addDays(D, 1) }), log('familia', D, 'done')],
      observations: [],
    });
    expect(r.applicable).toBe(1);
    expect(r.consistency).toBe(100);
  });

  it('reprogramado conta no dia de destino', () => {
    const next = addDays(D, 1);
    const r = computeDay({ ...ctx, schedules: [sched('treino', [1])] , habits: [habit('treino', 'saude')] }, {
      date: next, logs: [log('treino', next, 'done')], observations: [],
    });
    expect(r.applicable).toBe(1);
    expect(r.consistency).toBe(100);
  });

  it('dia de descanso não penaliza', () => {
    const r = computeDay(ctx, { date: D, plan: { day_type: 'rest', essential_mode: false }, logs: [], observations: [] });
    expect(r.status).toBe('rest');
    expect(r.index).toBeNull();
  });

  it('em dia de descanso, o que foi feito conta e o resto não pesa', () => {
    const r = computeDay(ctx, { date: D, plan: { day_type: 'sick', essential_mode: false }, logs: [log('familia', D, 'done'), log('treino', D, 'skipped')], observations: [] });
    expect(r.applicable).toBe(1);
    expect(r.consistency).toBe(100);
  });

  it('Dia Essencial considera só hábitos essenciais', () => {
    const r = computeDay(ctx, { date: D, plan: { day_type: 'normal', essential_mode: true }, logs: [log('familia', D, 'done'), log('treino', D, 'skipped')], observations: [] });
    expect(r.applicable).toBe(1);
    expect(r.consistency).toBe(100);
  });

  it('parcial usa duração real limitada a 100%', () => {
    const one = { ...ctx, habits: [habit('treino', 'saude')], schedules: [sched('treino', undefined, 60)] };
    const half = computeDay(one, { date: D, logs: [log('treino', D, 'partial', { actual_duration_min: 30 })], observations: [] });
    expect(half.consistency).toBe(50);
    const over = computeDay(one, { date: D, logs: [log('treino', D, 'partial', { actual_duration_min: 120 })], observations: [] });
    expect(over.consistency).toBe(100);
  });

  it('pesos das áreas são renormalizados entre as áreas com dados', () => {
    const r = computeDay(ctx, { date: D, logs: [log('treino', D, 'done'), log('agua', D, 'skipped'), log('familia', D, 'skipped')], observations: [] });
    // saúde 50%, família 0% → (15*50 + 20*0)/35
    expect(r.consistency).toBeCloseTo((15 * 50) / 35);
  });

  it('qualidade entra com 15% e não entra quando não há notas', () => {
    const logs = ['treino', 'agua', 'familia'].map((h) => log(h, D, 'done', { quality: 1 }));
    const r = computeDay(ctx, { date: D, logs, observations: [] });
    expect(r.quality).toBe(0);
    expect(r.index).toBeCloseTo(85);
  });

  it('indicador de execução limitado a 100% da meta', () => {
    const m: MetricDefinition = { id: 'pub', area_id: 'saude', name: 'Publicações', description: null, unit: 'un', kind: 'execution', value_type: 'number', scale_labels: null, frequency: 'daily', aggregation: 'sum', target_value: 2, target_direction: 'up', weight: 1, in_coherence_index: true, sort_order: 0, active: true };
    const obs = (v: number): MetricObservation => ({ id: 'o' + v, metric_id: 'pub', area_id: 'saude', observed_at: '', local_date: D, value: v, unit: 'un', source: 'manual', external_id: null, synced_at: null, validation_status: 'valid', notes: null, created_at: '' });
    const c = { ...ctx, habits: [], schedules: [], metrics: [m] };
    expect(computeDay(c, { date: D, logs: [], observations: [obs(1)] }).consistency).toBe(50);
    expect(computeDay(c, { date: D, logs: [], observations: [obs(5)] }).consistency).toBe(100);
    expect(computeDay(c, { date: D, logs: [], observations: [] }).index).toBeNull();
  });
});

describe('Índice de Coerência — período', () => {
  it('soma itens dos dias (não é média de médias) e não permite compensação', () => {
    const d2 = addDays(D, 1);
    const day1 = computeDay(ctx, { date: D, logs: ['treino', 'agua', 'familia'].map((h) => log(h, D, 'skipped')), observations: [] });
    const day2 = computeDay(ctx, { date: d2, logs: ['treino', 'agua', 'familia'].map((h) => log(h, d2, 'done')), observations: [] });
    const p = computePeriod(ctx, [day1, day2], D, d2);
    expect(p.consistency).toBeCloseTo(50);
    expect(p.applicable).toBe(6);
  });
});

describe('Datas do projeto', () => {
  it('29/11/2026 é o dia 1 e 24/08/2029 é o dia 1000', () => {
    expect(projectDay('2026-11-29', '2026-11-29')).toBe(1);
    expect(projectEnd('2026-11-29')).toBe('2029-08-24');
    expect(projectDay('2026-11-29', '2029-08-24')).toBe(1000);
  });
  it('semana começa na segunda', () => {
    expect(weekStart('2026-11-29')).toBe('2026-11-23'); // domingo → segunda anterior
    expect(weekStart('2026-11-30')).toBe('2026-11-30');
  });
});
