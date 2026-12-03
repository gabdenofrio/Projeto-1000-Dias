# Projeto 1000

Sistema operacional pessoal para 1.000 dias (29/11/2026 a 24/08/2029). PWA mobile-first em React + TypeScript, com Supabase como backend.

> Usar dados para construir uma vida melhor, e não transformar a vida em uma obrigação de performar.

## Fase 1 (esta versão)

- Login por e-mail e senha ou link mágico (Supabase Auth)
- Onboarding com baseline (toda pergunta pode ser pulada; nada é inventado)
- **Check-in do dia**: um formulário único (como foi o dia, rotina, números de cada área e fechamento) que abre ao entrar no app e alimenta todos os dashboards
- Tela **Hoje**: dia do projeto, prioridade, 3 entregas, missão do negócio, checklist da rotina com todos os status, energia, Dia Essencial, tipo de dia, tempo livre, conflitos e sugestões
- **Índice de Coerência** (consistência + qualidade; resultados externos fora), com cobertura de dados
- **Dashboard** com heatmap dos 1.000 dias, radar das áreas, evolução, planejado × realizado, horas por área, comparativos, filtros e drill-down
- Páginas das 9 áreas da vida com hábitos, indicadores (execução, resultado, qualidade) e metas
- Metas com versões (revisar nunca apaga a original)
- Diário pessoal, memórias da família e career journal
- Revisões diária, semanal, mensal e de marcos (com CSV e impressão em PDF)
- Configurações: data inicial, pesos, rotina, indicadores, semana do negócio, integrações (status real), exportação integral, importação CSV e exclusão da conta
- PWA instalável no iPhone

Integrações externas, notificações, agenda do Google, IA e módulos de conteúdo/finanças entram nas fases 2 a 5 e aparecem no app como “planejadas”, nunca como prontas.

## Como colocar no ar

### 1. Banco de dados (Supabase)

1. No painel do Supabase, abra **SQL Editor → New query**.
2. Cole o conteúdo de [`supabase/migrations/20261129000001_fase1_nucleo.sql`](supabase/migrations/20261129000001_fase1_nucleo.sql) e clique em **Run**.
3. Em **Authentication → URL Configuration**, coloque a URL do app (ex.: `https://projeto-1000.vercel.app`) em *Site URL* e em *Redirect URLs*.

A migration cria todas as tabelas com Row Level Security (cada pessoa só enxerga os próprios dados), gatilhos de histórico de alterações e a função de exclusão da conta. Ela falha de propósito se alguma tabela ficar sem RLS.

### 2. Hospedagem (Vercel)

1. Em vercel.com, **Add New → Project** e importe este repositório.
2. Em *Environment Variables*, adicione:
   - `VITE_SUPABASE_URL` = `https://<id-do-projeto>.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = a chave **anon / publishable** (Supabase → Project Settings → API). Ela é pública por design; o RLS protege os dados. **Nunca** use a `service_role`.
3. Deploy. Cada push na `main` publica uma nova versão.

### 3. Instalar no iPhone

Abra a URL no Safari → botão Compartilhar → **Adicionar à Tela de Início**.

## Desenvolvimento

```bash
npm install
cp .env.example .env.local   # preencha a anon key; sem ela o app roda em "modo local"
npm run dev
```

Sem as variáveis do Supabase o app roda em **modo local** (dados só no navegador, com aviso visível), útil para testar.

### Testes

```bash
npm test            # Índice de Coerência e datas (Vitest)
npm run test:sql    # aplica a migration num Postgres embutido e verifica o RLS
npm run build && npx vite preview --port 4173 &
npm run test:e2e    # fluxo principal em viewport de iPhone (Playwright)
```

## Arquitetura

- `src/lib/coherence.ts`: cálculo do índice (puro e testado)
- `src/lib/dates.ts`: datas sempre em America/Sao_Paulo
- `src/data/store.ts`: camada de dados (Supabase ou modo local)
- `src/data/seed.ts`: áreas, pesos, rotina padrão e indicadores sugeridos (só definições, sem valores)
- `supabase/migrations/`: esquema do banco
