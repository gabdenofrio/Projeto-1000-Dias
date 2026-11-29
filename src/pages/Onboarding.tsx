import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { store } from '@/data/store';
import { AREA_SEEDS, BUSINESS_WEEK, DEFAULT_START, ROUTINE_SEEDS, seedDefaults } from '@/data/seed';
import { Field, Note, Scale, Toggle, cx } from '@/components/ui';
import { fmtFull, projectEnd, todayISO, WEEKDAYS_SHORT } from '@/lib/dates';
import type { MetricDefinition } from '@/lib/types';
import { useAuth } from '@/data/auth';

const VALUE_OPTIONS = ['Família', 'Saúde', 'Autonomia', 'Liberdade financeira', 'Aprendizado', 'Criatividade', 'Excelência', 'Autenticidade', 'Presença', 'Parceria', 'Contribuição', 'Equilíbrio'];

interface GoalDraft { title: string; area: string; horizon: 'short' | 'medium' | 'long'; target: string; unit: string }

const STEPS = ['Início', 'Valores', 'Áreas', 'Rotina', 'Ponto de partida', 'Metas'];

export default function Onboarding() {
  const qc = useQueryClient();
  const { mode, userId } = useAuth();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState(DEFAULT_START);
  const [values, setValues] = useState<string[]>([]);
  const [customValue, setCustomValue] = useState('');
  const [lifeQuality, setLifeQuality] = useState<number | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);
  const [weights, setWeights] = useState<Record<string, number>>(Object.fromEntries(AREA_SEEDS.map((a) => [a.slug, a.weight])));
  const [objectives, setObjectives] = useState<Record<string, string>>(Object.fromEntries(AREA_SEEDS.map((a) => [a.slug, a.objective])));
  const [useRoutine, setUseRoutine] = useState(true);
  const [work, setWork] = useState({ start: '09:00', end: '18:00', commute: '' });
  const [exerciseDays, setExerciseDays] = useState('');
  const [baseline, setBaseline] = useState({ weight: '', revenue: '', expenses: '', followers: '', sleep: '', business: '', library: '', availability: '' });
  const [goals, setGoals] = useState<GoalDraft[]>([{ title: '', area: 'saude', horizon: 'short', target: '', unit: '' }]);

  const weightSum = Object.values(weights).reduce((a, b) => a + (Number(b) || 0), 0);
  const numOrNull = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')));

  async function finish() {
    setBusy(true); setErr(null);
    try {
      const existing = await store.list('life_areas');
      let areaId: Record<string, string>;
      if (existing.length === 0) {
        areaId = await seedDefaults({ startDate, areaWeights: weights, objectives, includeRoutine: useRoutine });
      } else {
        areaId = Object.fromEntries(existing.map((a: any) => [a.slug, a.id]));
      }

      // Baseline: só o que foi informado. Campos vazios ficam vazios.
      const metrics = await store.list<MetricDefinition>('metric_definitions');
      const byName = (n: string) => metrics.find((m) => m.name === n);
      const today = todayISO();
      const obs = [
        ['Peso corporal', baseline.weight],
        ['Receita líquida pessoal do negócio', baseline.revenue],
        ['Despesas pessoais mensais', baseline.expenses],
        ['Seguidores (Instagram)', baseline.followers],
      ]
        .map(([n, v]) => ({ m: byName(n), v: numOrNull(v) }))
        .filter((x) => x.m && x.v != null && !Number.isNaN(x.v))
        .map((x) => ({
          metric_id: x.m!.id, area_id: x.m!.area_id, value: x.v, unit: x.m!.unit, local_date: today,
          observed_at: new Date().toISOString(), source: 'baseline', notes: 'Registrado no onboarding (ponto de partida)',
        }));
      if (obs.length) await store.insert('metric_observations', obs);

      const goalRows = goals.filter((g) => g.title.trim()).map((g) => ({
        title: g.title.trim(), area_id: areaId[g.area] ?? null, horizon: g.horizon,
        kind: g.target.trim() ? 'quantitative' : 'qualitative', target_value: numOrNull(g.target), unit: g.unit || null,
      }));
      if (goalRows.length) {
        const created = await store.insert<any>('goals', goalRows);
        await store.insert('goal_versions', created.map((g) => ({ goal_id: g.id, version: 1, snapshot: g, reason: 'Meta criada no onboarding' })));
      }

      const allValues = [...values, ...customValue.split(',').map((s) => s.trim()).filter(Boolean)];
      const baselineJson: Record<string, unknown> = { recorded_on: today };
      const put = (k: string, v: unknown) => { if (v !== null && v !== '' && v !== undefined) baselineJson[k] = v; };
      put('life_quality', lifeQuality); put('energy', energy);
      put('sleep_hours', numOrNull(baseline.sleep)); put('business_situation', baseline.business.trim());
      put('library', baseline.library.trim()); put('availability', baseline.availability.trim());
      put('exercise_days_per_week', numOrNull(exerciseDays));
      put('work_start', work.start); put('work_end', work.end); put('commute', work.commute.trim());
      for (const [k, v] of Object.entries({ weight_kg: baseline.weight, net_revenue: baseline.revenue, expenses: baseline.expenses, followers: baseline.followers })) put(k, numOrNull(v));

      await store.upsert('profiles', {
        id: mode === 'local' ? 'local' : userId,
        display_name: name.trim() || null,
        start_date: startDate,
        personal_values: allValues,
        baseline: baselineJson,
        business_week: BUSINESS_WEEK,
        onboarding_completed_at: new Date().toISOString(),
      }, 'id');
      await qc.invalidateQueries();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const next = () => setStep((s) => Math.min(STEPS.length - 1, s + 1));
  const back = () => setStep((s) => Math.max(0, s - 1));

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-xl flex-col px-5 pb-10 pt-8 safe-top">
      <div className="mb-8 flex gap-1.5">
        {STEPS.map((s, i) => <div key={s} className={cx('h-1 flex-1 rounded-full', i <= step ? 'bg-accent' : 'bg-line')} />)}
      </div>
      <div className="eyebrow mb-2">Passo {step + 1} de {STEPS.length} · {STEPS[step]}</div>

      <div className="flex-1 space-y-5">
        {step === 0 && (
          <>
            <h1 className="font-display text-[38px] leading-[1.05] tracking-tight">Seu ponto de partida para os próximos 1.000 dias</h1>
            <p className="text-[15px] text-muted">Vamos registrar onde você está hoje. Toda pergunta pode ser pulada: o que ficar em branco continua em branco, nunca é preenchido com valor estimado.</p>
            <Field label="Como quer ser chamada?"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Opcional" /></Field>
            <Field label="Data inicial (dia 1)" hint={`Com essa data, o dia 1.000 será ${fmtFull(projectEnd(startDate))}. Dá para alterar depois nas configurações.`}>
              <input className="input" type="date" value={startDate} onChange={(e) => e.target.value && setStartDate(e.target.value)} />
            </Field>
            <Note tone="accent">Princípio do Projeto 1000: usar dados para construir uma vida melhor, e não transformar a vida em uma obrigação de performar.</Note>
          </>
        )}

        {step === 1 && (
          <>
            <h2 className="text-2xl font-semibold tracking-tight">Valores e prioridades</h2>
            <p className="text-sm text-muted">Escolha os valores que devem orientar suas escolhas. Eles aparecem na revisão diária.</p>
            <div className="flex flex-wrap gap-2">
              {VALUE_OPTIONS.map((v) => (
                <button key={v} type="button" onClick={() => setValues((xs) => (xs.includes(v) ? xs.filter((x) => x !== v) : [...xs, v]))}
                  className={cx('h-9 rounded-full border px-3.5 text-sm transition', values.includes(v) ? 'border-accent bg-accent text-accent-ink' : 'border-line text-muted')}>
                  {v}
                </button>
              ))}
            </div>
            <Field label="Outros valores" hint="Separe por vírgulas."><input className="input" value={customValue} onChange={(e) => setCustomValue(e.target.value)} /></Field>
            <Field label="Como você percebe sua qualidade de vida hoje?"><Scale value={lifeQuality} onChange={setLifeQuality} low="Muito baixa" high="Muito boa" /></Field>
            <Field label="Seu nível de energia nas últimas semanas"><Scale value={energy} onChange={setEnergy} low="Muito baixo" high="Muito alto" /></Field>
          </>
        )}

        {step === 2 && (
          <>
            <h2 className="text-2xl font-semibold tracking-tight">Áreas da vida e pesos</h2>
            <p className="text-sm text-muted">Os pesos definem quanto cada área conta no Índice de Coerência. Você pode ajustá-los a qualquer momento.</p>
            <div className={cx('text-sm', Math.round(weightSum) === 100 ? 'text-muted' : 'text-amber-600 dark:text-amber-400')}>
              Soma dos pesos: <strong className="tabular">{weightSum}%</strong>{Math.round(weightSum) !== 100 && ' (o índice renormaliza, mas o ideal é somar 100%)'}
            </div>
            <div className="space-y-3">
              {AREA_SEEDS.map((a) => (
                <div key={a.slug} className="card p-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-[15px] font-medium">{a.name}</div>
                    <div className="flex items-center gap-1">
                      <input className="input h-9 w-16 px-2 text-right tabular" inputMode="numeric" value={weights[a.slug]}
                        onChange={(e) => setWeights({ ...weights, [a.slug]: Number(e.target.value.replace(/\D/g, '')) || 0 })} />
                      <span className="text-sm text-muted">%</span>
                    </div>
                  </div>
                  <textarea className="textarea mt-2 min-h-[64px] text-sm" value={objectives[a.slug]} onChange={(e) => setObjectives({ ...objectives, [a.slug]: e.target.value })} />
                </div>
              ))}
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h2 className="text-2xl font-semibold tracking-tight">Rotina e disponibilidade</h2>
            <Toggle checked={useRoutine} onChange={setUseRoutine} label="Começar com a minha rotina padrão" />
            {useRoutine && (
              <div className="card divide-y divide-line">
                {ROUTINE_SEEDS.map((h) => (
                  <div key={h.name} className="flex items-start gap-3 px-3.5 py-2.5 text-sm">
                    <span className="w-12 shrink-0 font-medium tabular">{h.time}</span>
                    <span className="flex-1">{h.name}{h.essential && <span className="ml-1.5 text-[11px] text-accent-strong">essencial</span>}</span>
                    <span className="shrink-0 text-xs text-faint">{h.days.length === 7 ? 'todos os dias' : h.days.map((d) => WEEKDAYS_SHORT[d]).join(' ')}</span>
                  </div>
                ))}
              </div>
            )}
            <p className="text-xs text-muted">Horários, dias e durações podem ser editados depois em Configurações. Os marcados como essenciais formam o Dia Essencial.</p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Início do trabalho"><input className="input" type="time" value={work.start} onChange={(e) => setWork({ ...work, start: e.target.value })} /></Field>
              <Field label="Fim do expediente"><input className="input" type="time" value={work.end} onChange={(e) => setWork({ ...work, end: e.target.value })} /></Field>
            </div>
            <Field label="Deslocamentos" hint="Ex.: 30 min às terças e quintas"><input className="input" value={work.commute} onChange={(e) => setWork({ ...work, commute: e.target.value })} /></Field>
            <Field label="Treinos desejados por semana"><input className="input" inputMode="numeric" value={exerciseDays} onChange={(e) => setExerciseDays(e.target.value)} placeholder="Opcional" /></Field>
            <Field label="Disponibilidade de tempo e horários familiares"><textarea className="textarea" value={baseline.availability} onChange={(e) => setBaseline({ ...baseline, availability: e.target.value })} placeholder="Opcional" /></Field>
          </>
        )}

        {step === 4 && (
          <>
            <h2 className="text-2xl font-semibold tracking-tight">Ponto de partida</h2>
            <p className="text-sm text-muted">Esses números viram o baseline para comparar sua evolução nos marcos. Deixe em branco o que você não sabe agora.</p>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Peso (kg)"><input className="input" inputMode="decimal" value={baseline.weight} onChange={(e) => setBaseline({ ...baseline, weight: e.target.value })} /></Field>
              <Field label="Horas de sono (média)"><input className="input" inputMode="decimal" value={baseline.sleep} onChange={(e) => setBaseline({ ...baseline, sleep: e.target.value })} /></Field>
              <Field label="Receita líquida mensal do negócio (R$)"><input className="input" inputMode="decimal" value={baseline.revenue} onChange={(e) => setBaseline({ ...baseline, revenue: e.target.value })} /></Field>
              <Field label="Despesas pessoais mensais (R$)"><input className="input" inputMode="decimal" value={baseline.expenses} onChange={(e) => setBaseline({ ...baseline, expenses: e.target.value })} /></Field>
              <Field label="Seguidores no Instagram"><input className="input" inputMode="numeric" value={baseline.followers} onChange={(e) => setBaseline({ ...baseline, followers: e.target.value })} /></Field>
            </div>
            <Field label="Situação atual do negócio"><textarea className="textarea" value={baseline.business} onChange={(e) => setBaseline({ ...baseline, business: e.target.value })} placeholder="Produtos, estágio, principais desafios" /></Field>
            <Field label="Cursos e livros que você já tem"><textarea className="textarea" value={baseline.library} onChange={(e) => setBaseline({ ...baseline, library: e.target.value })} placeholder="A biblioteca completa chega na Fase 4; por ora, uma lista livre" /></Field>
          </>
        )}

        {step === 5 && (
          <>
            <h2 className="text-2xl font-semibold tracking-tight">Primeiras metas</h2>
            <p className="text-sm text-muted">Curto prazo (até 3 meses), médio (até 1 ano) e longo prazo (até o dia 1.000). Pode pular e criar depois.</p>
            {goals.map((g, i) => (
              <div key={i} className="card space-y-2.5 p-3.5">
                <input className="input" placeholder="Ex.: Treinar musculação 4x por semana" value={g.title} onChange={(e) => setGoals(goals.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
                <div className="grid grid-cols-2 gap-2">
                  <select className="input" value={g.area} onChange={(e) => setGoals(goals.map((x, j) => (j === i ? { ...x, area: e.target.value } : x)))}>
                    {AREA_SEEDS.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}
                  </select>
                  <select className="input" value={g.horizon} onChange={(e) => setGoals(goals.map((x, j) => (j === i ? { ...x, horizon: e.target.value as GoalDraft['horizon'] } : x)))}>
                    <option value="short">Curto prazo</option><option value="medium">Médio prazo</option><option value="long">Longo prazo</option>
                  </select>
                  <input className="input" inputMode="decimal" placeholder="Meta numérica (opcional)" value={g.target} onChange={(e) => setGoals(goals.map((x, j) => (j === i ? { ...x, target: e.target.value } : x)))} />
                  <input className="input" placeholder="Unidade" value={g.unit} onChange={(e) => setGoals(goals.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)))} />
                </div>
              </div>
            ))}
            <button className="btn-outline" onClick={() => setGoals([...goals, { title: '', area: 'saude', horizon: 'medium', target: '', unit: '' }])}>Adicionar meta</button>
            {err && <p className="text-sm text-red-500">Não foi possível salvar: {err}</p>}
          </>
        )}
      </div>

      <div className="sticky bottom-0 mt-8 flex gap-2 bg-bg pb-2 pt-3 safe-bottom">
        {step > 0 && <button className="btn-outline h-11" onClick={back}><ArrowLeft size={16} /> Voltar</button>}
        <div className="flex-1" />
        {step < STEPS.length - 1 && <button className="btn-ghost h-11 text-muted" onClick={next}>Pular</button>}
        {step < STEPS.length - 1 ? (
          <button className="btn-primary h-11" onClick={next}>Continuar <ArrowRight size={16} /></button>
        ) : (
          <button className="btn-primary h-11" onClick={finish} disabled={busy}>{busy ? 'Preparando…' : <>Começar <Check size={16} /></>}</button>
        )}
      </div>
    </div>
  );
}
