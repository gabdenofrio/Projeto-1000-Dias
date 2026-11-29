import { useState } from 'react';
import { History, Plus } from 'lucide-react';
import { Bar, Card, Empty, Field, PageHeader, Segmented, Sheet, cx, num } from '@/components/ui';
import { useAreas, useGoals, useGoalVersions, useMetrics, useSave, useTable } from '@/data/hooks';
import { fmtFull } from '@/lib/dates';
import type { Goal, MetricObservation } from '@/lib/types';
import { aggregate } from '@/lib/coherence';

const HORIZON = { short: 'Curto prazo', medium: 'Médio prazo', long: 'Longo prazo' } as const;
const STATUS = { active: 'Em andamento', achieved: 'Atingida', paused: 'Pausada', archived: 'Arquivada' } as const;
type Draft = Partial<Goal> & { reason?: string };

export default function Goals() {
  const goals = useGoals();
  const areas = useAreas();
  const metrics = useMetrics();
  const versions = useGoalVersions();
  const obs = useTable<MetricObservation>('metric_observations', { order: ['local_date', true] });
  const save = useSave('goals');
  const saveVersion = useSave('goal_versions');
  const [filter, setFilter] = useState<'active' | 'achieved' | 'all'>('active');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [history, setHistory] = useState<Goal | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const list = goals.data.filter((g) => (filter === 'all' ? g.status !== 'archived' : filter === 'active' ? g.status === 'active' || g.status === 'paused' : g.status === 'achieved'));

  function progress(g: Goal): { value: number | null; pct: number | null } {
    if (!g.metric_id || g.target_value == null) return { value: null, pct: null };
    const m = metrics.data.find((x) => x.id === g.metric_id);
    const vals = (obs.data ?? []).filter((o) => o.metric_id === g.metric_id && o.validation_status === 'valid');
    if (!m || !vals.length) return { value: null, pct: null };
    const value = m.kind === 'result' || m.aggregation === 'last' ? Number(vals[vals.length - 1].value) : aggregate(vals.map((v) => Number(v.value)), m.aggregation);
    if (value == null) return { value: null, pct: null };
    const base = g.baseline_value ?? 0;
    const span = g.target_value - base;
    return { value, pct: span === 0 ? 100 : Math.max(0, Math.min(100, ((value - base) / span) * 100)) };
  }

  async function submit() {
    if (!draft?.title?.trim()) { setErr('Dê um título para a meta.'); return; }
    setErr(null);
    const row = {
      title: draft.title.trim(), description: draft.description || null, area_id: draft.area_id || null, horizon: draft.horizon ?? 'medium',
      kind: draft.target_value != null ? 'quantitative' : 'qualitative', metric_id: draft.metric_id || null,
      baseline_value: draft.baseline_value ?? null, target_value: draft.target_value ?? null, unit: draft.unit || null, due_date: draft.due_date || null,
    };
    if (draft.id) {
      const nextVersion = (draft.version ?? 1) + 1;
      const updated = await save.update.mutateAsync({ id: draft.id, patch: { ...row, version: nextVersion } });
      await saveVersion.insert.mutateAsync({ goal_id: draft.id, version: nextVersion, snapshot: updated, reason: draft.reason || null });
    } else {
      const [created] = await save.insert.mutateAsync({ ...row, status: 'active' }) as any[];
      await saveVersion.insert.mutateAsync({ goal_id: created.id, version: 1, snapshot: created, reason: 'Meta criada' });
    }
    setDraft(null);
  }

  const setStatus = (g: Goal, status: Goal['status']) => save.update.mutate({ id: g.id, patch: { status, achieved_at: status === 'achieved' ? new Date().toISOString() : null } });
  const numOr = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')));

  return (
    <div>
      <PageHeader eyebrow="Planejamento" title="Metas" subtitle="Revisar uma meta cria uma nova versão; a original fica no histórico." actions={<button className="btn-primary" onClick={() => setDraft({ horizon: 'medium' })}><Plus size={16} /> Nova meta</button>} />
      <div className="mb-4"><Segmented value={filter} onChange={setFilter} options={[{ value: 'active', label: 'Em andamento' }, { value: 'achieved', label: 'Atingidas' }, { value: 'all', label: 'Todas' }]} /></div>
      {list.length === 0 ? <Empty title="Nenhuma meta aqui" action={<button className="btn-outline" onClick={() => setDraft({ horizon: 'medium' })}>Criar meta</button>} /> : (
        <div className="space-y-6">
          {(['short', 'medium', 'long'] as const).map((h) => {
            const gs = list.filter((g) => g.horizon === h);
            if (!gs.length) return null;
            return (
              <div key={h}>
                <div className="eyebrow mb-2">{HORIZON[h]}</div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {gs.map((g) => {
                    const pr = progress(g);
                    const area = areas.data.find((a) => a.id === g.area_id);
                    return (
                      <Card key={g.id}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-medium">{g.title}</div>
                            <div className="mt-0.5 text-xs text-muted">{area?.name ?? 'Sem área'} · {STATUS[g.status]}{g.due_date ? ` · até ${fmtFull(g.due_date)}` : ''}{g.version > 1 ? ` · versão ${g.version}` : ''}</div>
                          </div>
                          <button className="btn-ghost h-8 px-2 text-faint" aria-label="Histórico" onClick={() => setHistory(g)}><History size={15} /></button>
                        </div>
                        {g.description && <p className="mt-2 text-sm text-muted">{g.description}</p>}
                        {g.target_value != null && (
                          <div className="mt-3">
                            <div className="mb-1 flex justify-between text-xs text-muted"><span>{pr.value != null ? `atual ${num(pr.value, 1)}` : 'sem registro vinculado'}{g.baseline_value != null ? ` · início ${num(g.baseline_value, 1)}` : ''}</span><span>meta {num(g.target_value, 1)} {g.unit}</span></div>
                            <Bar value={pr.pct} />
                          </div>
                        )}
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          <button className="btn-outline h-8 text-xs" onClick={() => setDraft({ ...g })}>Revisar</button>
                          {g.status !== 'achieved' && <button className="btn-outline h-8 text-xs" onClick={() => setStatus(g, 'achieved')}>Marcar como atingida</button>}
                          {g.status === 'active' && <button className="btn-ghost h-8 text-xs" onClick={() => setStatus(g, 'paused')}>Pausar</button>}
                          {g.status !== 'active' && <button className="btn-ghost h-8 text-xs" onClick={() => setStatus(g, 'active')}>Reativar</button>}
                          <button className="btn-ghost h-8 text-xs text-muted" onClick={() => setStatus(g, 'archived')}>Arquivar</button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Sheet open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? 'Revisar meta' : 'Nova meta'}>
        {draft && (
          <div className="space-y-3">
            <Field label="Título"><input className="input" value={draft.title ?? ''} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Área"><select className="input" value={draft.area_id ?? ''} onChange={(e) => setDraft({ ...draft, area_id: e.target.value || null })}><option value="">Sem área</option>{areas.data.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
              <Field label="Horizonte"><select className="input" value={draft.horizon} onChange={(e) => setDraft({ ...draft, horizon: e.target.value as Goal['horizon'] })}>{Object.entries(HORIZON).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            </div>
            <Field label="Descrição"><textarea className="textarea" value={draft.description ?? ''} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder="Por que essa meta importa? (opcional)" /></Field>
            <Field label="Indicador vinculado" hint="Para medir o progresso automaticamente a partir dos registros.">
              <select className="input" value={draft.metric_id ?? ''} onChange={(e) => { const m = metrics.data.find((x) => x.id === e.target.value); setDraft({ ...draft, metric_id: e.target.value || null, unit: draft.unit || m?.unit || null }); }}>
                <option value="">Nenhum (meta qualitativa ou acompanhamento manual)</option>
                {metrics.data.filter((m) => !draft.area_id || m.area_id === draft.area_id).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </Field>
            <div className="grid grid-cols-3 gap-2">
              <Field label="Início"><input className="input" inputMode="decimal" value={draft.baseline_value ?? ''} onChange={(e) => setDraft({ ...draft, baseline_value: numOr(e.target.value) })} /></Field>
              <Field label="Meta"><input className="input" inputMode="decimal" value={draft.target_value ?? ''} onChange={(e) => setDraft({ ...draft, target_value: numOr(e.target.value) })} /></Field>
              <Field label="Unidade"><input className="input" value={draft.unit ?? ''} onChange={(e) => setDraft({ ...draft, unit: e.target.value })} /></Field>
            </div>
            <Field label="Prazo"><input className="input" type="date" value={draft.due_date ?? ''} onChange={(e) => setDraft({ ...draft, due_date: e.target.value || null })} /></Field>
            {draft.id && <Field label="Motivo da revisão"><input className="input" value={draft.reason ?? ''} onChange={(e) => setDraft({ ...draft, reason: e.target.value })} placeholder="Ex.: ajustei após férias" /></Field>}
            {err && <p className="text-sm text-red-500">{err}</p>}
            <button className="btn-primary h-11 w-full" onClick={submit}>{draft.id ? 'Salvar nova versão' : 'Criar meta'}</button>
          </div>
        )}
      </Sheet>

      <Sheet open={!!history} onClose={() => setHistory(null)} title="Histórico da meta">
        <ul className="space-y-2">
          {(versions.data ?? []).filter((v) => v.goal_id === history?.id).sort((a, b) => b.version - a.version).map((v) => (
            <li key={v.id} className={cx('rounded-xl bg-raised p-3 text-sm')}>
              <div className="flex justify-between"><span className="font-medium">Versão {v.version}</span><span className="text-xs text-muted">{fmtFull(v.created_at.slice(0, 10))}</span></div>
              <div className="mt-1">{v.snapshot.title}</div>
              {v.snapshot.target_value != null && <div className="text-xs text-muted">meta {v.snapshot.target_value} {v.snapshot.unit ?? ''}{v.snapshot.due_date ? ` até ${fmtFull(v.snapshot.due_date)}` : ''}</div>}
              {v.reason && <div className="mt-1 text-xs text-muted">Motivo: {v.reason}</div>}
            </li>
          ))}
        </ul>
      </Sheet>
    </div>
  );
}
