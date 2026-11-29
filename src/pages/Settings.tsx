import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Archive, Download, Pencil, Plus, Upload } from 'lucide-react';
import { Card, Field, Note, PageHeader, Segmented, Sheet, Toggle, cx, num } from '@/components/ui';
import { useTheme } from '@/components/Layout';
import { useAreas, useHabits, useMetrics, useProfile, useSave } from '@/data/hooks';
import { useAuth } from '@/data/auth';
import { clearLocalData, supabase } from '@/data/store';
import { addDays, fmtFull, hhmm, projectEnd, todayISO, WEEKDAYS_LONG, WEEKDAYS_SHORT } from '@/lib/dates';
import { downloadFile, exportAll, parseCSV, toCSV } from '@/lib/export';
import type { Habit, HabitSchedule, MetricDefinition } from '@/lib/types';

type Tab = 'geral' | 'areas' | 'habitos' | 'indicadores' | 'negocio' | 'integracoes' | 'dados';

export default function Settings() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('aba') as Tab) || 'geral';
  return (
    <div>
      <PageHeader eyebrow="Configurações" title="Integrações e configurações" />
      <div className="mb-5">
        <Segmented value={tab} onChange={(t) => setParams({ aba: t })} options={[
          { value: 'geral', label: 'Geral' }, { value: 'areas', label: 'Áreas e pesos' }, { value: 'habitos', label: 'Rotina' },
          { value: 'indicadores', label: 'Indicadores' }, { value: 'negocio', label: 'Semana do negócio' }, { value: 'integracoes', label: 'Integrações' }, { value: 'dados', label: 'Dados' },
        ]} />
      </div>
      {tab === 'geral' && <General />}
      {tab === 'areas' && <Areas />}
      {tab === 'habitos' && <Habits />}
      {tab === 'indicadores' && <Metrics />}
      {tab === 'negocio' && <BusinessWeek />}
      {tab === 'integracoes' && <Integrations />}
      {tab === 'dados' && <DataTab />}
    </div>
  );
}

function General() {
  const { profile, save } = useProfile();
  const { dark, toggle } = useTheme();
  const { email, mode, signOut } = useAuth();
  const [f, setF] = useState({ display_name: '', start_date: '', quality_weight: 15, consistency_target: 80, coverage_threshold: 60 });
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (profile) setF({ display_name: profile.display_name ?? '', start_date: profile.start_date, quality_weight: Math.round(Number(profile.quality_weight) * 100), consistency_target: Number(profile.consistency_target), coverage_threshold: Number(profile.coverage_threshold) });
  }, [profile]);
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card title="Jornada">
        <div className="space-y-3">
          <Field label="Nome"><input className="input" value={f.display_name} onChange={(e) => setF({ ...f, display_name: e.target.value })} /></Field>
          <Field label="Data inicial (dia 1)" hint={f.start_date ? `Dia 1.000: ${fmtFull(projectEnd(f.start_date))}` : undefined}><input className="input" type="date" value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} /></Field>
          <Field label="Meta de consistência (%)"><input className="input" inputMode="numeric" value={f.consistency_target} onChange={(e) => setF({ ...f, consistency_target: Number(e.target.value.replace(/\D/g, '')) || 0 })} /></Field>
          <Field label="Peso da qualidade percebida no índice (%)" hint="O restante é consistência. Resultados externos nunca entram."><input className="input" inputMode="numeric" value={f.quality_weight} onChange={(e) => setF({ ...f, quality_weight: Math.min(100, Number(e.target.value.replace(/\D/g, '')) || 0) })} /></Field>
          <Field label="Cobertura mínima para confiar no número (%)"><input className="input" inputMode="numeric" value={f.coverage_threshold} onChange={(e) => setF({ ...f, coverage_threshold: Math.min(100, Number(e.target.value.replace(/\D/g, '')) || 0) })} /></Field>
          <button className="btn-primary w-full" onClick={async () => {
            await save.mutateAsync({ display_name: f.display_name || null, start_date: f.start_date, quality_weight: f.quality_weight / 100, consistency_target: f.consistency_target, coverage_threshold: f.coverage_threshold });
            setOk(true); setTimeout(() => setOk(false), 2000);
          }}>{ok ? 'Salvo' : 'Salvar'}</button>
        </div>
      </Card>
      <Card title="Aparência e conta">
        <div className="space-y-4">
          <Toggle checked={dark} onChange={toggle} label="Modo escuro" />
          <div className="text-sm text-muted">{mode === 'local' ? 'Modo local: sem conta. Configure o Supabase para sincronizar entre dispositivos.' : `Conectada como ${email}`}</div>
          {mode === 'supabase' && <button className="btn-outline" onClick={signOut}>Sair</button>}
        </div>
      </Card>
    </div>
  );
}

function Areas() {
  const areas = useAreas();
  const save = useSave('life_areas');
  const [w, setW] = useState<Record<string, { weight: number; in_index: boolean; objective: string }>>({});
  useEffect(() => { setW(Object.fromEntries(areas.data.map((a) => [a.id, { weight: Number(a.weight), in_index: a.in_index, objective: a.objective ?? '' }]))); }, [areas.data]);
  const sum = areas.data.filter((a) => w[a.id]?.in_index).reduce((s, a) => s + (w[a.id]?.weight ?? 0), 0);
  const [ok, setOk] = useState(false);
  return (
    <Card title="Pesos do Índice de Coerência" action={<span className={cx('text-sm tabular', Math.round(sum) === 100 ? 'text-muted' : 'text-amber-600 dark:text-amber-400')}>soma {num(sum)}%</span>}>
      <ul className="divide-y divide-line">
        {areas.data.map((a) => (
          <li key={a.id} className="py-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="min-w-0 flex-1 font-medium">{a.name}</span>
              <Toggle checked={!!w[a.id]?.in_index} onChange={(v) => setW({ ...w, [a.id]: { ...w[a.id], in_index: v } })} label={<span className="text-xs text-muted">no índice</span>} />
              <input className="input h-9 w-16 text-right tabular" inputMode="numeric" value={w[a.id]?.weight ?? 0} onChange={(e) => setW({ ...w, [a.id]: { ...w[a.id], weight: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 } })} />
            </div>
            <textarea className="textarea mt-2 min-h-[56px] text-sm" value={w[a.id]?.objective ?? ''} onChange={(e) => setW({ ...w, [a.id]: { ...w[a.id], objective: e.target.value } })} placeholder="Objetivo da área" />
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">Se a soma não for 100%, o índice renormaliza automaticamente. Áreas sem dados no dia também saem do cálculo.</p>
      <button className="btn-primary mt-3 w-full" onClick={async () => {
        for (const a of areas.data) {
          const v = w[a.id];
          if (v && (v.weight !== Number(a.weight) || v.in_index !== a.in_index || v.objective !== (a.objective ?? ''))) await save.update.mutateAsync({ id: a.id, patch: { weight: v.weight, in_index: v.in_index, objective: v.objective } });
        }
        setOk(true); setTimeout(() => setOk(false), 2000);
      }}>{ok ? 'Salvo' : 'Salvar pesos'}</button>
    </Card>
  );
}

interface HabitDraft { id?: string; name: string; area_id: string; weight: number; is_essential: boolean; counts_in_index: boolean; description: string; days: number[]; time: string; duration: string }

function Habits() {
  const { habits, schedules } = useHabits();
  const areas = useAreas();
  const hSave = useSave('habits');
  const sSave = useSave('habit_schedules');
  const qc = useQueryClient();
  const [d, setD] = useState<HabitDraft | null>(null);
  const today = todayISO();
  const active = habits.filter((h) => !h.archived_at);

  const currentSchedule = (h: Habit): HabitSchedule | undefined =>
    schedules.filter((s) => s.habit_id === h.id && (!s.valid_to || s.valid_to >= today)).sort((a, b) => (a.valid_from < b.valid_from ? 1 : -1))[0];

  function open(h?: Habit) {
    if (!h) { setD({ name: '', area_id: areas.data[0]?.id ?? '', weight: 1, is_essential: false, counts_in_index: true, description: '', days: [1, 2, 3, 4, 5], time: '', duration: '' }); return; }
    const s = currentSchedule(h);
    setD({ id: h.id, name: h.name, area_id: h.area_id ?? '', weight: Number(h.weight), is_essential: h.is_essential, counts_in_index: h.counts_in_index, description: h.description ?? '', days: s?.days_of_week ?? [], time: hhmm(s?.planned_time), duration: s?.duration_min != null ? String(s.duration_min) : '' });
  }

  async function submit() {
    if (!d || !d.name.trim()) return;
    const row = { name: d.name.trim(), area_id: d.area_id || null, weight: d.weight, is_essential: d.is_essential, counts_in_index: d.counts_in_index, description: d.description || null };
    const sched = { days_of_week: [...d.days].sort(), planned_time: d.time || null, duration_min: d.duration ? Number(d.duration) : null };
    if (!d.id) {
      const [h] = (await hSave.insert.mutateAsync({ ...row, sort_order: habits.length })) as any[];
      await sSave.insert.mutateAsync({ habit_id: h.id, ...sched, valid_from: today });
    } else {
      await hSave.update.mutateAsync({ id: d.id, patch: row });
      const cur = currentSchedule(habits.find((h) => h.id === d.id)!);
      const changed = !cur || cur.planned_time?.slice(0, 5) !== (sched.planned_time ?? null)?.slice(0, 5) || cur.duration_min !== sched.duration_min || cur.days_of_week.join() !== sched.days_of_week.join();
      if (changed) {
        // Preserva o histórico: o horário antigo vale até ontem; o novo vale a partir de hoje.
        if (cur && cur.valid_from < today) await sSave.update.mutateAsync({ id: cur.id, patch: { valid_to: addDays(today, -1) } });
        else if (cur) await sSave.remove.mutateAsync(cur.id);
        await sSave.insert.mutateAsync({ habit_id: d.id, ...sched, valid_from: today });
      }
    }
    await qc.invalidateQueries({ queryKey: ['habit_schedules'] });
    setD(null);
  }

  async function archive(h: Habit) {
    if (!confirm(`Arquivar “${h.name}”? O histórico é mantido; ele só deixa de aparecer a partir de hoje.`)) return;
    await hSave.update.mutateAsync({ id: h.id, patch: { archived_at: new Date().toISOString() } });
  }

  return (
    <div>
      <Card title="Rotina e hábitos" action={<button className="btn-primary h-9" onClick={() => open()}><Plus size={15} /> Novo</button>} pad={false}>
        <ul className="divide-y divide-line border-t border-line">
          {active.map((h) => {
            const s = currentSchedule(h);
            const area = areas.data.find((a) => a.id === h.area_id);
            return (
              <li key={h.id} className="flex items-center gap-3 px-4 py-3">
                <span className="w-12 shrink-0 text-sm tabular text-muted">{hhmm(s?.planned_time) || '—'}</span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px]">{h.name}</div>
                  <div className="text-[11px] text-faint">{area?.name} · {s ? (s.days_of_week.length === 7 ? 'todos os dias' : s.days_of_week.map((x) => WEEKDAYS_SHORT[x]).join(' ')) : 'sem horário'}{s?.duration_min ? ` · ${s.duration_min} min` : ''} · peso {num(Number(h.weight), 1)}{h.is_essential ? ' · essencial' : ''}{!h.counts_in_index ? ' · fora do índice' : ''}</div>
                </div>
                <button className="btn-ghost h-8 px-2 text-muted" onClick={() => open(h)} aria-label="Editar"><Pencil size={15} /></button>
                <button className="btn-ghost h-8 px-2 text-muted" onClick={() => archive(h)} aria-label="Arquivar"><Archive size={15} /></button>
              </li>
            );
          })}
          {!active.length && <li className="p-4 text-sm text-muted">Nenhum hábito cadastrado.</li>}
        </ul>
      </Card>
      <p className="mt-3 text-xs text-muted">Mudar horário ou dias cria uma nova vigência a partir de hoje, sem alterar os dias anteriores. Para horários diferentes no fim de semana, crie um hábito separado só com sábado e domingo.</p>

      <Sheet open={!!d} onClose={() => setD(null)} title={d?.id ? 'Editar hábito' : 'Novo hábito'}>
        {d && (
          <div className="space-y-3">
            <Field label="Nome"><input className="input" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></Field>
            <Field label="Área"><select className="input" value={d.area_id} onChange={(e) => setD({ ...d, area_id: e.target.value })}>{areas.data.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
            <Field label="Dias">
              <div className="grid grid-cols-7 gap-1">
                {WEEKDAYS_SHORT.map((w, i) => (
                  <button key={w} type="button" title={WEEKDAYS_LONG[i]} onClick={() => setD({ ...d, days: d.days.includes(i) ? d.days.filter((x) => x !== i) : [...d.days, i] })}
                    className={cx('h-9 rounded-lg border text-xs', d.days.includes(i) ? 'border-accent bg-accent text-accent-ink' : 'border-line text-muted')}>{w}</button>
                ))}
              </div>
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Horário"><input className="input" type="time" value={d.time} onChange={(e) => setD({ ...d, time: e.target.value })} /></Field>
              <Field label="Duração (min)"><input className="input" inputMode="numeric" value={d.duration} onChange={(e) => setD({ ...d, duration: e.target.value.replace(/\D/g, '') })} /></Field>
            </div>
            <Field label="Peso dentro da área" hint="1 = normal. Use 0,5 para itens leves ou opcionais."><input className="input" inputMode="decimal" value={d.weight} onChange={(e) => setD({ ...d, weight: Number(e.target.value.replace(',', '.')) || 0 })} /></Field>
            <div className="flex flex-col gap-2.5 pt-1">
              <Toggle checked={d.is_essential} onChange={(v) => setD({ ...d, is_essential: v })} label="Essencial (permanece no Dia Essencial)" />
              <Toggle checked={d.counts_in_index} onChange={(v) => setD({ ...d, counts_in_index: v })} label="Conta no Índice de Coerência" />
            </div>
            <Field label="Descrição"><textarea className="textarea" value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} /></Field>
            <button className="btn-primary h-11 w-full" onClick={submit} disabled={!d.name.trim() || !d.days.length}>Salvar</button>
          </div>
        )}
      </Sheet>
    </div>
  );
}

const EMPTY_METRIC: Partial<MetricDefinition> = { name: '', unit: '', kind: 'execution', value_type: 'number', frequency: 'daily', aggregation: 'sum', target_value: null, target_direction: 'up', weight: 1, in_coherence_index: false };

function Metrics() {
  const metrics = useMetrics();
  const areas = useAreas();
  const save = useSave('metric_definitions');
  const [d, setD] = useState<Partial<MetricDefinition> | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    if (!d?.name?.trim()) return;
    if (d.in_coherence_index && (d.kind !== 'execution' || d.frequency !== 'daily' || !d.target_value)) { setErr('Para entrar no índice, o indicador precisa ser de execução, diário e ter meta.'); return; }
    setErr(null);
    const row = {
      area_id: d.area_id || null, name: d.name.trim(), unit: d.unit || null, kind: d.kind, value_type: d.value_type, frequency: d.frequency, aggregation: d.aggregation,
      target_value: d.target_value ?? null, target_direction: d.target_direction, weight: d.weight ?? 1, in_coherence_index: !!d.in_coherence_index,
      scale_labels: d.value_type === 'scale' ? d.scale_labels ?? { '1': 'Muito baixo', '2': 'Baixo', '3': 'Moderado', '4': 'Bom', '5': 'Muito bom' } : null,
    };
    if (d.id) await save.update.mutateAsync({ id: d.id, patch: row });
    else await save.insert.mutateAsync({ ...row, active: true, sort_order: metrics.data.length });
    setD(null);
  }

  return (
    <div className="space-y-4">
      <Note>Execução: comportamentos sob seu controle (podem entrar no índice). Resultado: efeitos externos como peso, seguidores e receita (nunca entram no índice). Qualidade: percepção em escala de 1 a 5.</Note>
      <Card title="Indicadores por área" action={<button className="btn-primary h-9" onClick={() => setD({ ...EMPTY_METRIC, area_id: areas.data[0]?.id })}><Plus size={15} /> Novo</button>}>
        <div className="space-y-5">
          {areas.data.map((a) => {
            const ms = metrics.data.filter((m) => m.area_id === a.id);
            if (!ms.length) return null;
            return (
              <div key={a.id}>
                <div className="eyebrow mb-1.5">{a.name}</div>
                <ul className="divide-y divide-line">
                  {ms.map((m) => (
                    <li key={m.id} className={cx('flex items-center gap-3 py-2', !m.active && 'opacity-50')}>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm">{m.name}</div>
                        <div className="text-[11px] text-faint">{{ execution: 'Execução', result: 'Resultado', quality: 'Qualidade' }[m.kind]} · {{ daily: 'diário', weekly: 'semanal', monthly: 'mensal', occasional: 'ocasional' }[m.frequency]}{m.unit ? ` · ${m.unit}` : ''}{m.target_value != null ? ` · meta ${m.target_value}` : ''}{m.in_coherence_index ? ' · no índice' : ''}</div>
                      </div>
                      <button className="btn-ghost h-8 px-2 text-muted" onClick={() => setD(m)} aria-label="Editar"><Pencil size={15} /></button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </Card>
      <Sheet open={!!d} onClose={() => setD(null)} title={d?.id ? 'Editar indicador' : 'Novo indicador'}>
        {d && (
          <div className="space-y-3">
            <Field label="Nome"><input className="input" value={d.name ?? ''} onChange={(e) => setD({ ...d, name: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Área"><select className="input" value={d.area_id ?? ''} onChange={(e) => setD({ ...d, area_id: e.target.value })}>{areas.data.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
              <Field label="Tipo"><select className="input" value={d.kind} onChange={(e) => setD({ ...d, kind: e.target.value as any, in_coherence_index: e.target.value === 'execution' ? d.in_coherence_index : false, value_type: e.target.value === 'quality' ? 'scale' : d.value_type })}><option value="execution">Execução</option><option value="result">Resultado</option><option value="quality">Qualidade</option></select></Field>
              <Field label="Valor"><select className="input" value={d.value_type} onChange={(e) => setD({ ...d, value_type: e.target.value as any })}><option value="number">Número</option><option value="duration">Duração (min)</option><option value="scale">Escala 1–5</option></select></Field>
              <Field label="Unidade"><input className="input" value={d.unit ?? ''} onChange={(e) => setD({ ...d, unit: e.target.value })} /></Field>
              <Field label="Frequência"><select className="input" value={d.frequency} onChange={(e) => setD({ ...d, frequency: e.target.value as any })}><option value="daily">Diária</option><option value="weekly">Semanal</option><option value="monthly">Mensal</option><option value="occasional">Ocasional</option></select></Field>
              <Field label="Agregação no dia"><select className="input" value={d.aggregation} onChange={(e) => setD({ ...d, aggregation: e.target.value as any })}><option value="sum">Soma</option><option value="avg">Média</option><option value="last">Último valor</option><option value="max">Máximo</option><option value="min">Mínimo</option></select></Field>
              <Field label="Meta"><input className="input" inputMode="decimal" value={d.target_value ?? ''} onChange={(e) => setD({ ...d, target_value: e.target.value === '' ? null : Number(e.target.value.replace(',', '.')) })} /></Field>
              <Field label="Direção"><select className="input" value={d.target_direction} onChange={(e) => setD({ ...d, target_direction: e.target.value as any })}><option value="up">Quanto mais, melhor (até a meta)</option><option value="down">Quanto menos, melhor</option></select></Field>
              <Field label="Peso na área"><input className="input" inputMode="decimal" value={d.weight ?? 1} onChange={(e) => setD({ ...d, weight: Number(e.target.value.replace(',', '.')) || 0 })} /></Field>
            </div>
            {d.kind === 'execution' && <Toggle checked={!!d.in_coherence_index} onChange={(v) => setD({ ...d, in_coherence_index: v })} label="Conta no Índice de Coerência (diário, com meta, limitado a 100%)" />}
            {d.id && <Toggle checked={d.active !== false} onChange={(v) => setD({ ...d, active: v })} label="Ativo" />}
            {err && <p className="text-sm text-red-500">{err}</p>}
            <button className="btn-primary h-11 w-full" onClick={async () => { if (d.id && d.active === false) await save.update.mutateAsync({ id: d.id, patch: { active: false } }); await submit(); }}>Salvar</button>
          </div>
        )}
      </Sheet>
    </div>
  );
}

function BusinessWeek() {
  const { profile, save } = useProfile();
  const [w, setW] = useState<Record<string, string>>({});
  const [ok, setOk] = useState(false);
  useEffect(() => { setW(profile?.business_week ?? {}); }, [profile]);
  return (
    <Card title="Planejamento semanal do negócio">
      <p className="mb-4 text-sm text-muted">A missão do dia aparece na tela Hoje e na Agenda.</p>
      <div className="space-y-3">
        {[1, 2, 3, 4, 5, 6, 0].map((i) => (
          <Field key={i} label={WEEKDAYS_LONG[i]}><input className="input" value={w[String(i)] ?? ''} onChange={(e) => setW({ ...w, [String(i)]: e.target.value })} /></Field>
        ))}
      </div>
      <button className="btn-primary mt-4 w-full" onClick={async () => { await save.mutateAsync({ business_week: w }); setOk(true); setTimeout(() => setOk(false), 2000); }}>{ok ? 'Salvo' : 'Salvar'}</button>
    </Card>
  );
}

type IntegrationStatus = 'planned' | 'unsupported' | 'manual';
const INTEGRATIONS: { name: string; phase: number | null; status: IntegrationStatus; data: string; path: string }[] = [
  { name: 'Registro manual e CSV', phase: 1, status: 'manual', data: 'Qualquer indicador', path: 'Disponível agora: registre na tela Hoje ou importe CSV na aba Dados.' },
  { name: 'Google Calendar', phase: 2, status: 'planned', data: 'Compromissos, blocos de tempo', path: 'OAuth com sincronização bidirecional; nada é alterado sem sua aprovação.' },
  { name: 'Microsoft Outlook', phase: 2, status: 'planned', data: 'Compromissos de trabalho', path: 'Microsoft Graph via OAuth, se a empresa permitir.' },
  { name: 'Apple Calendar', phase: 2, status: 'planned', data: 'Compromissos (somente leitura)', path: 'Link ICS do iCloud ou compartilhamento com o Google.' },
  { name: 'Notificações web push', phase: 2, status: 'planned', data: 'Lembretes e revisões', path: 'iPhone com iOS 16.4+ e app instalado na tela inicial.' },
  { name: 'Instagram', phase: 3, status: 'planned', data: 'Publicações, alcance, seguidores', path: 'Instagram Graph API com conta profissional.' },
  { name: 'Meta Ads', phase: 3, status: 'planned', data: 'Campanhas, criativos, investimento', path: 'Marketing API, somente leitura.' },
  { name: 'Hotmart, Kiwify, Stripe, Mercado Pago', phase: 3, status: 'planned', data: 'Vendas e reembolsos', path: 'Webhooks com reconciliação para evitar duplicidade.' },
  { name: 'Google Analytics 4 e Search Console', phase: 3, status: 'planned', data: 'Tráfego e conversões', path: 'APIs Google via OAuth.' },
  { name: 'YouTube e TikTok', phase: 3, status: 'planned', data: 'Métricas de vídeo', path: 'YouTube Data API; TikTok depende de aprovação (alternativa: CSV).' },
  { name: 'Apple Health e Apple Watch', phase: 4, status: 'planned', data: 'Passos, sono, treinos, FC de repouso', path: 'Sem API web: Atalho do iOS que envia os dados, ou importação do export do app Saúde.' },
  { name: 'Strava', phase: 4, status: 'planned', data: 'Atividades', path: 'OAuth + webhooks.' },
  { name: 'Garmin', phase: 4, status: 'planned', data: 'Atividades e sono', path: 'Indireto, via Apple Health ou Strava (API oficial exige aprovação comercial).' },
  { name: 'Fitbit', phase: 4, status: 'planned', data: 'Atividade e sono', path: 'Web API (sujeita à migração do Fitbit para a conta Google).' },
  { name: 'RescueTime, Toggl, Clockify', phase: 4, status: 'planned', data: 'Tempo por atividade', path: 'Token pessoal.' },
  { name: 'Readwise, Notion, Todoist', phase: 4, status: 'planned', data: 'Leituras e tarefas', path: 'Token ou OAuth.' },
  { name: 'Open Finance', phase: 4, status: 'planned', data: 'Extratos', path: 'Somente via agregador autorizado (pago). Nunca pedimos senha bancária.' },
  { name: 'Apple Screen Time', phase: null, status: 'unsupported', data: 'Tempo de tela', path: 'O iOS não disponibiliza esses dados para apps web. Alternativa: registro manual semanal do indicador “Tempo total de tela”.' },
];

function Integrations() {
  const label = (s: IntegrationStatus, phase: number | null) => (s === 'manual' ? 'Disponível' : s === 'unsupported' ? 'Não suportada' : `Planejada · Fase ${phase}`);
  return (
    <div className="space-y-4">
      <Note>Nenhuma integração externa está conectada nesta versão. Cada uma será ativada na sua fase, mostrando permissões, frequência de atualização, última sincronização e erros.</Note>
      <Card pad={false}>
        <ul className="divide-y divide-line">
          {INTEGRATIONS.map((i) => (
            <li key={i.name} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-medium">{i.name}</div>
                <div className="text-xs text-muted">{i.data}</div>
                <div className="mt-1 text-xs text-faint">{i.path}</div>
              </div>
              <span className={cx('chip shrink-0', i.status === 'manual' && 'border-accent text-accent-strong', i.status === 'unsupported' && 'border-dashed')}>{label(i.status, i.phase)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function DataTab() {
  const { mode } = useAuth();
  const metrics = useMetrics();
  const obsSave = useSave('metric_observations');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function exportJSON() {
    setBusy(true);
    const data = await exportAll();
    downloadFile(`projeto1000-backup-${todayISO()}.json`, JSON.stringify({ exported_at: new Date().toISOString(), ...data }, null, 2), 'application/json');
    setBusy(false);
  }
  async function exportCSVs() {
    setBusy(true);
    const data = await exportAll();
    for (const [t, rows] of Object.entries(data)) if (rows.length) downloadFile(`projeto1000-${t}-${todayISO()}.csv`, toCSV(rows as any), 'text/csv');
    setBusy(false);
  }
  async function importCSV(file: File) {
    setMsg(null);
    const rows = parseCSV(await file.text());
    const byName = new Map(metrics.data.map((m) => [m.name.toLowerCase(), m]));
    const ok: any[] = [], bad: string[] = [];
    rows.forEach((r, i) => {
      const m = byName.get((r.indicador ?? '').toLowerCase());
      const v = Number(String(r.valor ?? '').replace(',', '.'));
      const date = r.data && /^\d{4}-\d{2}-\d{2}$/.test(r.data) ? r.data : r.data && /^\d{2}\/\d{2}\/\d{4}$/.test(r.data) ? r.data.split('/').reverse().join('-') : null;
      if (!m || Number.isNaN(v) || !date) { bad.push(`linha ${i + 2}`); return; }
      ok.push({ metric_id: m.id, area_id: m.area_id, value: v, unit: m.unit, local_date: date, observed_at: `${date}T12:00:00-03:00`, source: 'csv', external_id: r.id_externo || `csv:${m.id}:${date}:${v}`, notes: r.observacoes || null });
    });
    if (ok.length) await obsSave.upsert.mutateAsync({ rows: ok, onConflict: 'user_id,source,external_id' });
    setMsg(`${ok.length} registros importados${bad.length ? `; ${bad.length} ignorados (${bad.slice(0, 5).join(', ')}${bad.length > 5 ? '…' : ''})` : ''}. Linhas repetidas não são duplicadas.`);
  }
  async function deleteAll() {
    if (!confirm('Excluir TODOS os seus dados e a conta? Esta ação não pode ser desfeita. Exporte um backup antes.')) return;
    if (prompt('Para confirmar, digite EXCLUIR') !== 'EXCLUIR') return;
    if (mode === 'local') { clearLocalData(); location.reload(); return; }
    const { error } = await supabase!.rpc('delete_my_account');
    if (error) { setMsg(`Não foi possível excluir: ${error.message}`); return; }
    await supabase!.auth.signOut();
    location.reload();
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card title="Exportar">
        <p className="mb-3 text-sm text-muted">Todos os seus dados, incluindo o histórico de alterações.</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn-outline" onClick={exportJSON} disabled={busy}><Download size={15} /> Backup completo (JSON)</button>
          <button className="btn-outline" onClick={exportCSVs} disabled={busy}><Download size={15} /> Planilhas (CSV por tabela)</button>
        </div>
      </Card>
      <Card title="Importar indicadores (CSV)">
        <p className="mb-2 text-sm text-muted">Colunas: <code className="text-xs">data, indicador, valor</code> e, opcionalmente, <code className="text-xs">observacoes, id_externo</code>. O nome do indicador deve ser igual ao cadastrado.</p>
        <label className="btn-outline cursor-pointer"><Upload size={15} /> Escolher arquivo<input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && importCSV(e.target.files[0])} /></label>
        <button className="btn-ghost ml-1 text-xs" onClick={() => downloadFile('modelo-importacao.csv', 'data,indicador,valor,observacoes\n2026-11-29,Passos,8500,\n', 'text/csv')}>Baixar modelo</button>
        {msg && <p className="mt-3 text-sm text-muted">{msg}</p>}
      </Card>
      <Card title="Excluir dados" className="lg:col-span-2">
        <p className="mb-3 text-sm text-muted">{mode === 'local' ? 'Apaga todos os dados deste navegador.' : 'Apaga sua conta e todos os registros no banco (LGPD). Não é possível desfazer.'}</p>
        <button className="btn-outline text-red-500" onClick={deleteAll}>Excluir tudo</button>
      </Card>
    </div>
  );
}

