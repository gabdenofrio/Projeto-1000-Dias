-- Projeto 1000 — Fase 1: núcleo do banco de dados
-- Aplicar uma única vez no SQL Editor do Supabase (ou via `supabase db push`).
-- Todas as tabelas pessoais têm RLS: cada linha pertence a um usuário (user_id = auth.uid()).


-- ---------------------------------------------------------------------------
-- Funções utilitárias
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Perfil e configuração
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  user_id uuid generated always as (id) stored,
  display_name text,
  start_date date not null default date '2026-11-29',
  timezone text not null default 'America/Sao_Paulo',
  quality_weight numeric(4,3) not null default 0.15 check (quality_weight between 0 and 1),
  consistency_target numeric(5,2) not null default 80 check (consistency_target between 0 and 100),
  coverage_threshold numeric(5,2) not null default 60,
  personal_values text[] not null default '{}',
  baseline jsonb not null default '{}'::jsonb,
  business_week jsonb not null default '{}'::jsonb,
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.life_areas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slug text not null,
  name text not null,
  objective text,
  weight numeric(6,3) not null default 0 check (weight >= 0),
  in_index boolean not null default true,
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, slug)
);

-- ---------------------------------------------------------------------------
-- Metas (com versões: revisar nunca apaga a original)
-- ---------------------------------------------------------------------------

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  area_id uuid references public.life_areas (id) on delete set null,
  title text not null,
  description text,
  horizon text not null default 'medium' check (horizon in ('short', 'medium', 'long')),
  kind text not null default 'quantitative' check (kind in ('quantitative', 'qualitative')),
  metric_id uuid,
  baseline_value numeric,
  target_value numeric,
  unit text,
  due_date date,
  status text not null default 'active' check (status in ('active', 'achieved', 'paused', 'archived')),
  version int not null default 1,
  achieved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.goal_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null references public.goals (id) on delete cascade,
  version int not null,
  snapshot jsonb not null,
  reason text,
  created_at timestamptz not null default now(),
  unique (goal_id, version)
);

-- ---------------------------------------------------------------------------
-- Indicadores
-- ---------------------------------------------------------------------------

create table public.metric_definitions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  area_id uuid references public.life_areas (id) on delete set null,
  name text not null,
  description text,
  unit text,
  kind text not null default 'execution' check (kind in ('execution', 'result', 'quality')),
  value_type text not null default 'number' check (value_type in ('number', 'scale', 'boolean', 'duration')),
  scale_labels jsonb,                       -- {"1": "…", …, "5": "…"} para escalas 1–5
  frequency text not null default 'daily' check (frequency in ('daily', 'weekly', 'monthly', 'occasional')),
  aggregation text not null default 'sum' check (aggregation in ('sum', 'avg', 'last', 'max', 'min')),
  target_value numeric,
  target_direction text not null default 'up' check (target_direction in ('up', 'down')),
  weight numeric(6,3) not null default 1 check (weight >= 0),
  in_coherence_index boolean not null default false,
  sort_order int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.goals
  add constraint goals_metric_fk foreign key (metric_id) references public.metric_definitions (id) on delete set null;

create table public.metric_observations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  metric_id uuid not null references public.metric_definitions (id) on delete cascade,
  area_id uuid references public.life_areas (id) on delete set null,
  observed_at timestamptz not null default now(),
  local_date date not null,
  value numeric not null,
  unit text,
  source text not null default 'manual',
  external_id text,
  synced_at timestamptz,
  validation_status text not null default 'valid' check (validation_status in ('valid', 'pending', 'rejected', 'duplicate')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index metric_observations_dedup on public.metric_observations (user_id, source, external_id) where external_id is not null;
create index metric_observations_by_date on public.metric_observations (user_id, local_date);

-- ---------------------------------------------------------------------------
-- Rotina e hábitos
-- ---------------------------------------------------------------------------

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  area_id uuid references public.life_areas (id) on delete set null,
  name text not null,
  description text,
  weight numeric(6,3) not null default 1 check (weight >= 0),
  is_essential boolean not null default false,
  counts_in_index boolean not null default true,
  sort_order int not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Um hábito pode ter vários horários ao longo do tempo (ex.: dias úteis vs. fim de semana).
-- Mudanças fecham a vigência antiga (valid_to) e criam uma nova, preservando o histórico do índice.
create table public.habit_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id uuid not null references public.habits (id) on delete cascade,
  days_of_week int[] not null default '{0,1,2,3,4,5,6}',   -- 0 = domingo … 6 = sábado
  planned_time time,
  duration_min int check (duration_min is null or duration_min >= 0),
  valid_from date not null default date '2026-11-29',
  valid_to date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id uuid not null references public.habits (id) on delete cascade,
  local_date date not null,
  status text not null check (status in ('planned', 'done', 'partial', 'rescheduled', 'skipped', 'not_applicable')),
  planned_time time,
  actual_time time,
  actual_duration_min int check (actual_duration_min is null or actual_duration_min >= 0),
  quality smallint check (quality between 1 and 5),
  skip_reason text,
  rescheduled_to date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, habit_id, local_date)
);
create index habit_logs_by_date on public.habit_logs (user_id, local_date);

-- ---------------------------------------------------------------------------
-- O dia: plano, check-in e revisão diária
-- ---------------------------------------------------------------------------

create table public.daily_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  local_date date not null,
  day_type text not null default 'normal' check (day_type in ('normal', 'rest', 'vacation', 'sick', 'unexpected')),
  essential_mode boolean not null default false,
  main_priority text,
  main_priority_done boolean not null default false,
  deliverables jsonb not null default '[]'::jsonb,   -- [{ "text": "…", "done": false }]
  business_mission text,
  business_mission_done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, local_date)
);

create table public.daily_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  local_date date not null,
  energy smallint check (energy between 1 and 5),
  mood smallint check (mood between 1 and 5),
  stress smallint check (stress between 1 and 5),
  anxiety smallint check (anxiety between 1 and 5),
  mental_clarity smallint check (mental_clarity between 1 and 5),
  recovery smallint check (recovery between 1 and 5),
  sleep_hours numeric(4,2) check (sleep_hours is null or sleep_hours between 0 and 24),
  sleep_quality smallint check (sleep_quality between 1 and 5),
  day_satisfaction smallint check (day_satisfaction between 1 and 5),
  presence smallint check (presence between 1 and 5),
  review_did_well text,
  review_learned text,
  review_memory text,
  review_difficulty text,
  review_adjust text,
  review_coherent text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, local_date)
);

-- ---------------------------------------------------------------------------
-- Diário, memórias, career journal e revisões
-- ---------------------------------------------------------------------------

create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'personal' check (kind in ('personal', 'family_memory', 'career')),
  area_id uuid references public.life_areas (id) on delete set null,
  local_date date not null,
  title text,
  body text not null default '',
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index journal_entries_by_date on public.journal_entries (user_id, local_date desc);

create table public.weekly_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start date not null,
  snapshot jsonb not null default '{}'::jsonb,
  week_quality smallint check (week_quality between 1 and 5),
  family_quality smallint check (family_quality between 1 and 5),
  wins text,
  difficulties text,
  learnings text,
  next_priorities jsonb not null default '[]'::jsonb,
  notes text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, week_start)
);

create table public.monthly_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month_start date not null,
  snapshot jsonb not null default '{}'::jsonb,
  highlights text,
  decisions text,
  next_goals text,
  notes text,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, month_start)
);

-- ---------------------------------------------------------------------------
-- Histórico de alterações (auditoria)
-- ---------------------------------------------------------------------------

create table public.change_log (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  table_name text not null,
  record_id uuid,
  op text not null check (op in ('INSERT', 'UPDATE', 'DELETE')),
  old_data jsonb,
  new_data jsonb,
  changed_at timestamptz not null default now()
);
create index change_log_by_record on public.change_log (user_id, table_name, record_id);

create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  owner uuid;
  rid uuid;
begin
  if tg_op = 'DELETE' then
    owner := old.user_id; rid := old.id;
    insert into public.change_log (user_id, table_name, record_id, op, old_data)
      values (owner, tg_table_name, rid, tg_op, to_jsonb(old));
    return old;
  elsif tg_op = 'UPDATE' then
    if to_jsonb(new) - 'updated_at' = to_jsonb(old) - 'updated_at' then
      return new;
    end if;
    owner := new.user_id; rid := new.id;
    insert into public.change_log (user_id, table_name, record_id, op, old_data, new_data)
      values (owner, tg_table_name, rid, tg_op, to_jsonb(old), to_jsonb(new));
    return new;
  else
    owner := new.user_id; rid := new.id;
    insert into public.change_log (user_id, table_name, record_id, op, new_data)
      values (owner, tg_table_name, rid, tg_op, to_jsonb(new));
    return new;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Gatilhos, RLS e políticas para todas as tabelas pessoais
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
  personal_tables text[] := array[
    'profiles', 'life_areas', 'goals', 'goal_versions', 'metric_definitions', 'metric_observations',
    'habits', 'habit_schedules', 'habit_logs', 'daily_plans', 'daily_checkins',
    'journal_entries', 'weekly_reviews', 'monthly_reviews'
  ];
begin
  foreach t in array personal_tables loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format(
      'create policy "%1$s: dono lê" on public.%1$I for select to authenticated using (user_id = auth.uid())', t);
    execute format(
      'create policy "%1$s: dono cria" on public.%1$I for insert to authenticated with check (user_id = auth.uid())', t);
    execute format(
      'create policy "%1$s: dono altera" on public.%1$I for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format(
      'create policy "%1$s: dono exclui" on public.%1$I for delete to authenticated using (user_id = auth.uid())', t);
    if t <> 'goal_versions' then
      execute format(
        'create trigger %1$s_updated_at before update on public.%1$I for each row execute function public.set_updated_at()', t);
    end if;
    execute format(
      'create trigger %1$s_audit after insert or update or delete on public.%1$I for each row execute function public.audit_row()', t);
  end loop;
end $$;

-- O histórico é só leitura para o usuário; escrita apenas pelos gatilhos.
alter table public.change_log enable row level security;
alter table public.change_log force row level security;
create policy "change_log: dono lê" on public.change_log for select to authenticated using (user_id = auth.uid());

-- Exclusão integral da conta (LGPD): apaga o usuário e, em cascata, todos os dados.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'não autenticado';
  end if;
  delete from public.change_log where user_id = uid;
  delete from auth.users where id = uid;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Verificação: nenhuma tabela do schema public pode ficar sem RLS.
do $$
declare
  missing text;
begin
  select string_agg(c.relname, ', ') into missing
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;
  if missing is not null then
    raise exception 'Tabelas sem RLS: %', missing;
  end if;
end $$;
