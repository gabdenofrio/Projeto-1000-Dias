-- Projeto 1000 — Escrita do livro
-- A área "Desenvolvimento intelectual" passa a acompanhar a escrita do livro:
--   1. nova tabela book_sources (bibliografia: o que está sendo lido/estudado para o livro);
--   2. ajuste dos dados de quem já usa o app (nome da área, hábitos e indicadores).
-- Pode ser colada no SQL Editor do Supabase mais de uma vez sem duplicar nada.
-- Nada é apagado: os indicadores antigos ficam desativados, com o histórico preservado.

-- ---------------------------------------------------------------------------
-- 1. Bibliografia e estudos do livro
-- ---------------------------------------------------------------------------

create table if not exists public.book_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  author text,
  kind text not null default 'livro' check (kind in ('livro', 'artigo', 'curso', 'video', 'podcast', 'outro')),
  status text not null default 'fila' check (status in ('estudando', 'fila', 'lido', 'pausado')),
  pages_total integer check (pages_total is null or pages_total > 0),
  current_page integer check (current_page is null or current_page >= 0),
  started_on date,
  finished_on date,
  book_part text,   -- para que capítulo/parte do livro esta fonte serve
  notes text,       -- o que tirei daqui, citações, ideias
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists book_sources_by_status on public.book_sources (user_id, status);

alter table public.book_sources enable row level security;
alter table public.book_sources force row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'book_sources') then
    create policy "book_sources: dono lê" on public.book_sources for select to authenticated using (user_id = auth.uid());
    create policy "book_sources: dono cria" on public.book_sources for insert to authenticated with check (user_id = auth.uid());
    create policy "book_sources: dono altera" on public.book_sources for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
    create policy "book_sources: dono exclui" on public.book_sources for delete to authenticated using (user_id = auth.uid());
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'book_sources_updated_at') then
    create trigger book_sources_updated_at before update on public.book_sources for each row execute function public.set_updated_at();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'book_sources_audit') then
    create trigger book_sources_audit after insert or update or delete on public.book_sources for each row execute function public.audit_row();
  end if;
end $$;

grant select, insert, update, delete on public.book_sources to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Dados de quem já usa o app
-- ---------------------------------------------------------------------------

-- Área
update public.life_areas
set name = 'Escrita do livro',
    objective = 'Escrever o livro com constância e registrar as leituras e estudos que o sustentam.'
where slug = 'intelectual' and name = 'Desenvolvimento intelectual';

-- Hábitos: o mesmo horário da rotina, agora dedicado ao livro
update public.habits h set name = 'Escrita do livro'
from public.life_areas a
where h.area_id = a.id and a.slug = 'intelectual' and h.name = 'Leitura ou estudo';

update public.habits h set name = 'Leitura e pesquisa para o livro (ou descanso)'
from public.life_areas a
where h.area_id = a.id and a.slug = 'intelectual' and h.name = 'Desenvolvimento intelectual leve ou descanso';

-- Indicadores antigos: desativados (o histórico continua guardado)
update public.metric_definitions m set active = false
from public.life_areas a
where m.area_id = a.id and a.slug = 'intelectual'
  and m.name in ('Páginas lidas', 'Minutos de estudo', 'Conhecimentos aplicados', 'Compreensão');

-- Indicadores novos (só cria se ainda não existir para a pessoa)
insert into public.metric_definitions
  (user_id, area_id, name, unit, kind, value_type, scale_labels, frequency, aggregation, target_direction, in_coherence_index, sort_order, active, weight)
select a.user_id, a.id, v.name, v.unit, v.kind, v.value_type, v.scale_labels::jsonb, v.frequency, v.aggregation, 'up', false, v.sort_order, true, 1
from public.life_areas a
cross join (values
  ('Páginas escritas',            'páginas', 'execution', 'number',   null, 'daily',  'sum', 17),
  ('Minutos de escrita',          'min',     'execution', 'duration', null, 'daily',  'sum', 18),
  ('Páginas lidas para o livro',  'páginas', 'execution', 'number',   null, 'daily',  'sum', 19),
  ('Fluidez da escrita',          null,      'quality',   'scale',
     '{"1":"Muito baixo","2":"Baixo","3":"Moderado","4":"Bom","5":"Muito bom"}', 'daily', 'avg', 20),
  ('Capítulos concluídos',        'capítulos', 'result',  'number',   null, 'weekly', 'sum', 21)
) as v(name, unit, kind, value_type, scale_labels, frequency, aggregation, sort_order)
where a.slug = 'intelectual'
  and not exists (select 1 from public.metric_definitions m where m.area_id = a.id and m.name = v.name);
