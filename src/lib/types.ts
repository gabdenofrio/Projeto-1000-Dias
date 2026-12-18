export type ID = string;

export interface Profile {
  id: ID;
  display_name: string | null;
  start_date: string;
  timezone: string;
  quality_weight: number;
  consistency_target: number;
  coverage_threshold: number;
  personal_values: string[];
  baseline: Record<string, unknown>;
  business_week: Record<string, string>;
  onboarding_completed_at: string | null;
}

export interface LifeArea {
  id: ID;
  slug: string;
  name: string;
  objective: string | null;
  weight: number;
  in_index: boolean;
  sort_order: number;
  active: boolean;
}

export type Horizon = 'short' | 'medium' | 'long';
export interface Goal {
  id: ID;
  area_id: ID | null;
  title: string;
  description: string | null;
  horizon: Horizon;
  kind: 'quantitative' | 'qualitative';
  metric_id: ID | null;
  baseline_value: number | null;
  target_value: number | null;
  unit: string | null;
  due_date: string | null;
  status: 'active' | 'achieved' | 'paused' | 'archived';
  version: number;
  achieved_at: string | null;
  created_at: string;
  updated_at: string;
}
export interface GoalVersion {
  id: ID;
  goal_id: ID;
  version: number;
  snapshot: Partial<Goal>;
  reason: string | null;
  created_at: string;
}

export type MetricKind = 'execution' | 'result' | 'quality';
export interface MetricDefinition {
  id: ID;
  area_id: ID | null;
  name: string;
  description: string | null;
  unit: string | null;
  kind: MetricKind;
  value_type: 'number' | 'scale' | 'boolean' | 'duration';
  scale_labels: Record<string, string> | null;
  frequency: 'daily' | 'weekly' | 'monthly' | 'occasional';
  aggregation: 'sum' | 'avg' | 'last' | 'max' | 'min';
  target_value: number | null;
  target_direction: 'up' | 'down';
  weight: number;
  in_coherence_index: boolean;
  sort_order: number;
  active: boolean;
}
export interface MetricObservation {
  id: ID;
  metric_id: ID;
  area_id: ID | null;
  observed_at: string;
  local_date: string;
  value: number;
  unit: string | null;
  source: string;
  external_id: string | null;
  synced_at: string | null;
  validation_status: 'valid' | 'pending' | 'rejected' | 'duplicate';
  notes: string | null;
  created_at: string;
}

export interface Habit {
  id: ID;
  area_id: ID | null;
  name: string;
  description: string | null;
  weight: number;
  is_essential: boolean;
  counts_in_index: boolean;
  sort_order: number;
  archived_at: string | null;
  created_at: string;
}
export interface HabitSchedule {
  id: ID;
  habit_id: ID;
  days_of_week: number[];
  planned_time: string | null;
  duration_min: number | null;
  valid_from: string;
  valid_to: string | null;
}
export type HabitStatus = 'planned' | 'done' | 'partial' | 'rescheduled' | 'skipped' | 'not_applicable';
export interface HabitLog {
  id: ID;
  habit_id: ID;
  local_date: string;
  status: HabitStatus;
  planned_time: string | null;
  actual_time: string | null;
  actual_duration_min: number | null;
  quality: number | null;
  skip_reason: string | null;
  rescheduled_to: string | null;
  notes: string | null;
  updated_at?: string;
}

export type DayType = 'normal' | 'rest' | 'vacation' | 'sick' | 'unexpected';
export interface Deliverable { text: string; done: boolean }
export interface DailyPlan {
  id: ID;
  local_date: string;
  day_type: DayType;
  essential_mode: boolean;
  main_priority: string | null;
  main_priority_done: boolean;
  deliverables: Deliverable[];
  business_mission: string | null;
  business_mission_done: boolean;
}
export interface DailyCheckin {
  id: ID;
  local_date: string;
  energy: number | null;
  mood: number | null;
  stress: number | null;
  anxiety: number | null;
  mental_clarity: number | null;
  recovery: number | null;
  sleep_hours: number | null;
  sleep_quality: number | null;
  day_satisfaction: number | null;
  presence: number | null;
  review_did_well: string | null;
  review_learned: string | null;
  review_memory: string | null;
  review_difficulty: string | null;
  review_adjust: string | null;
  review_coherent: string | null;
  reviewed_at: string | null;
}

export type JournalKind = 'personal' | 'family_memory' | 'career';
export interface JournalEntry {
  id: ID;
  kind: JournalKind;
  area_id: ID | null;
  local_date: string;
  title: string | null;
  body: string;
  tags: string[];
  created_at: string;
}

export interface WeeklyReview {
  id: ID;
  week_start: string;
  snapshot: Record<string, unknown>;
  week_quality: number | null;
  family_quality: number | null;
  wins: string | null;
  difficulties: string | null;
  learnings: string | null;
  next_priorities: string[];
  notes: string | null;
  completed_at: string | null;
}
export interface MonthlyReview {
  id: ID;
  month_start: string;
  snapshot: Record<string, unknown>;
  highlights: string | null;
  decisions: string | null;
  next_goals: string | null;
  notes: string | null;
  completed_at: string | null;
}

export type BookSourceKind = 'livro' | 'artigo' | 'curso' | 'video' | 'podcast' | 'outro';
export type BookSourceStatus = 'estudando' | 'fila' | 'lido' | 'pausado';
/** Bibliografia do livro: o que está sendo lido ou estudado para escrevê-lo. */
export interface BookSource {
  id: ID;
  title: string;
  author: string | null;
  kind: BookSourceKind;
  status: BookSourceStatus;
  pages_total: number | null;
  current_page: number | null;
  started_on: string | null;
  finished_on: string | null;
  book_part: string | null;
  notes: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}
