import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { store, type Query, type Row } from './store';
import { useAuth } from './auth';
import type {
  DailyCheckin, DailyPlan, Goal, GoalVersion, Habit, HabitLog, HabitSchedule, JournalEntry, LifeArea, MetricDefinition,
  MetricObservation, MonthlyReview, Profile, WeeklyReview,
} from '@/lib/types';
import { computeDay, type DayResult, type IndexContext } from '@/lib/coherence';
import { rangeDays } from '@/lib/dates';

export function useTable<T>(table: string, q?: Query, enabled = true) {
  const { userId } = useAuth();
  return useQuery<T[]>({
    queryKey: [table, userId, q ?? {}],
    queryFn: () => store.list<T>(table, q),
    enabled: enabled && !!userId,
  });
}

export function useSave(table: string) {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: [table] });
  return {
    insert: useMutation({ mutationFn: (rows: Row | Row[]) => store.insert(table, rows), onSuccess: invalidate }),
    update: useMutation({ mutationFn: ({ id, patch }: { id: string; patch: Row }) => store.update(table, id, patch), onSuccess: invalidate }),
    upsert: useMutation({ mutationFn: ({ rows, onConflict }: { rows: Row | Row[]; onConflict: string }) => store.upsert(table, rows, onConflict), onSuccess: invalidate }),
    remove: useMutation({ mutationFn: (id: string) => store.remove(table, id), onSuccess: invalidate }),
  };
}

export function useProfile() {
  const { userId, mode } = useAuth();
  const q = useTable<Profile>('profiles');
  const profile = q.data?.[0] ?? null;
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: (patch: Partial<Profile>) =>
      store.upsert('profiles', { ...patch, id: mode === 'local' ? 'local' : userId }, 'id'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['profiles'] }),
  });
  return { profile, loading: q.isLoading, error: q.error, save };
}

export const useAreas = () => {
  const q = useTable<LifeArea>('life_areas', { order: ['sort_order', true] });
  return { ...q, data: q.data ?? EMPTY };
};
const EMPTY: never[] = [];
export const useHabits = () => {
  const h = useTable<Habit>('habits', { order: ['sort_order', true] });
  const s = useTable<HabitSchedule>('habit_schedules', { order: ['valid_from', true] });
  return { habits: h.data ?? EMPTY, schedules: s.data ?? EMPTY, isLoading: h.isLoading || s.isLoading };
};
export const useMetrics = () => {
  const q = useTable<MetricDefinition>('metric_definitions', { order: ['sort_order', true] });
  return { ...q, data: q.data ?? EMPTY };
};
export const useGoals = () => {
  const q = useTable<Goal>('goals', { order: ['created_at', true] });
  return { ...q, data: q.data ?? EMPTY };
};
export const useGoalVersions = () => useTable<GoalVersion>('goal_versions', { order: ['version', true] });

export function useRangeData(from: string, to: string, enabled = true) {
  const logs = useTable<HabitLog>('habit_logs', { gte: ['local_date', from], lte: ['local_date', to], order: ['local_date', true] }, enabled);
  const obs = useTable<MetricObservation>('metric_observations', { gte: ['local_date', from], lte: ['local_date', to], order: ['observed_at', true] }, enabled);
  const plans = useTable<DailyPlan>('daily_plans', { gte: ['local_date', from], lte: ['local_date', to], order: ['local_date', true] }, enabled);
  const checkins = useTable<DailyCheckin>('daily_checkins', { gte: ['local_date', from], lte: ['local_date', to], order: ['local_date', true] }, enabled);
  return {
    logs: logs.data ?? EMPTY, observations: obs.data ?? EMPTY, plans: plans.data ?? EMPTY, checkins: checkins.data ?? EMPTY,
    isLoading: logs.isLoading || obs.isLoading || plans.isLoading || checkins.isLoading,
  };
}

export function useIndexContext(): IndexContext & { ready: boolean } {
  const { profile, loading } = useProfile();
  const areas = useAreas();
  const { habits, schedules, isLoading } = useHabits();
  const metrics = useMetrics();
  const qualityWeight = Number(profile?.quality_weight ?? 0.15);
  const ready = !loading && !areas.isLoading && !isLoading && !metrics.isLoading;
  return useMemo(
    () => ({ areas: areas.data, habits, schedules, metrics: metrics.data, qualityWeight, ready }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [areas.dataUpdatedAt, habits, schedules, metrics.dataUpdatedAt, qualityWeight, ready],
  );
}

/** Resultado do índice para cada dia do intervalo. */
export function useDayResults(from: string, to: string, enabled = true) {
  const ctx = useIndexContext();
  const data = useRangeData(from, to, enabled);
  const days = useMemo<DayResult[]>(() => {
    if (!ctx.ready || data.isLoading || from > to) return [];
    const byDate = <T extends { local_date: string }>(rows: T[]) => {
      const m = new Map<string, T[]>();
      for (const r of rows) (m.get(r.local_date) ?? m.set(r.local_date, []).get(r.local_date)!).push(r);
      return m;
    };
    const logs = byDate(data.logs), obs = byDate(data.observations);
    const plans = new Map(data.plans.map((p) => [p.local_date, p]));
    const checkins = new Map(data.checkins.map((c) => [c.local_date, c]));
    return rangeDays(from, to).map((date) =>
      computeDay(ctx, { date, plan: plans.get(date), checkin: checkins.get(date), logs: logs.get(date) ?? [], observations: obs.get(date) ?? [] }),
    );
  }, [ctx, data.logs, data.observations, data.plans, data.checkins, data.isLoading, from, to]);
  return { days, ctx, data, isLoading: !ctx.ready || data.isLoading };
}

export const useJournal = () => useTable<JournalEntry>('journal_entries', { order: ['local_date', false] });
export const useWeeklyReviews = () => useTable<WeeklyReview>('weekly_reviews', { order: ['week_start', false] });
export const useMonthlyReviews = () => useTable<MonthlyReview>('monthly_reviews', { order: ['month_start', false] });
