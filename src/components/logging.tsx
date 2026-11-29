import { useEffect, useState } from 'react';
import { Field, Scale, Segmented, Sheet, cx } from './ui';
import { useSave } from '@/data/hooks';
import type { Habit, HabitLog, HabitSchedule, HabitStatus, LifeArea, MetricDefinition } from '@/lib/types';
import { addDays, hhmm, nowTimeHM, todayISO } from '@/lib/dates';

export const STATUS_LABEL: Record<HabitStatus, string> = {
  planned: 'Planejada',
  done: 'Concluída',
  partial: 'Parcial',
  rescheduled: 'Reprogramada',
  skipped: 'Não realizada',
  not_applicable: 'Não aplicável',
};
export const STATUS_STYLE: Record<HabitStatus, string> = {
  planned: 'border-line text-muted',
  done: 'border-accent bg-accent text-accent-ink',
  partial: 'border-accent/60 bg-accent-soft text-ink',
  rescheduled: 'border-sky-400/50 bg-sky-400/10 text-ink',
  skipped: 'border-line bg-raised text-muted',
  not_applicable: 'border-dashed border-line text-faint',
};

export const SKIP_REASONS = ['Falta de tempo', 'Baixa energia', 'Imprevisto', 'Saúde', 'Prioridade familiar', 'Esqueci', 'Escolhi descansar', 'Outro'];

export function useLogHabit() {
  const logs = useSave('habit_logs');
  return async (habitId: string, date: string, patch: Partial<HabitLog>) => {
    await logs.upsert.mutateAsync({ rows: { habit_id: habitId, local_date: date, ...patch }, onConflict: 'user_id,habit_id,local_date' });
  };
}

export function HabitLogSheet({ open, onClose, habit, schedule, log, date }: {
  open: boolean; onClose: () => void; habit: Habit | null; schedule: HabitSchedule | null; log: HabitLog | undefined; date: string;
}) {
  const save = useLogHabit();
  const [status, setStatus] = useState<HabitStatus>('done');
  const [actualTime, setActualTime] = useState('');
  const [duration, setDuration] = useState('');
  const [quality, setQuality] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [moveTo, setMoveTo] = useState(addDays(date, 1));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStatus(log?.status && log.status !== 'planned' ? log.status : 'done');
    setActualTime(hhmm(log?.actual_time) || (date === todayISO() ? nowTimeHM() : hhmm(schedule?.planned_time)));
    setDuration(log?.actual_duration_min != null ? String(log.actual_duration_min) : schedule?.duration_min ? String(schedule.duration_min) : '');
    setQuality(log?.quality ?? null);
    setReason(log?.skip_reason ?? '');
    setNotes(log?.notes ?? '');
    setMoveTo(log?.rescheduled_to ?? addDays(date, 1));
  }, [open, log, schedule, date]);

  if (!habit) return null;
  const showExec = status === 'done' || status === 'partial';

  async function submit() {
    setBusy(true);
    try {
      await save(habit!.id, date, {
        status,
        planned_time: schedule?.planned_time ?? log?.planned_time ?? null,
        actual_time: showExec && actualTime ? actualTime : null,
        actual_duration_min: showExec && duration ? Number(duration) : null,
        quality: showExec ? quality : null,
        skip_reason: status === 'skipped' || status === 'rescheduled' ? reason || null : null,
        rescheduled_to: status === 'rescheduled' ? moveTo : null,
        notes: notes || null,
      });
      if (status === 'rescheduled' && moveTo) {
        await save(habit!.id, moveTo, { status: 'planned', planned_time: schedule?.planned_time ?? null, notes: `Reprogramado de ${date}` });
      }
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={habit.name}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {(['done', 'partial', 'skipped', 'rescheduled', 'not_applicable', 'planned'] as HabitStatus[]).map((s) => (
            <button key={s} type="button" onClick={() => setStatus(s)}
              className={cx('h-9 rounded-full border px-3.5 text-sm transition', status === s ? STATUS_STYLE[s] + ' font-medium' : 'border-line text-muted')}>
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>
        {showExec && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Horário realizado"><input className="input" type="time" value={actualTime} onChange={(e) => setActualTime(e.target.value)} /></Field>
              <Field label={`Duração real (min)${schedule?.duration_min ? ` · plano ${schedule.duration_min}` : ''}`}>
                <input className="input" inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value.replace(/\D/g, ''))} />
              </Field>
            </div>
            <Field label="Qualidade percebida"><Scale value={quality} onChange={setQuality} labels={{ '1': 'Muito ruim', '2': 'Ruim', '3': 'Ok', '4': 'Boa', '5': 'Excelente' }} /></Field>
          </>
        )}
        {(status === 'skipped' || status === 'rescheduled') && (
          <Field label="Motivo (opcional)">
            <div className="flex flex-wrap gap-1.5">
              {SKIP_REASONS.map((r) => (
                <button key={r} type="button" onClick={() => setReason(reason === r ? '' : r)} className={cx('h-8 rounded-full border px-3 text-xs', reason === r ? 'border-ink bg-ink text-bg' : 'border-line text-muted')}>{r}</button>
              ))}
            </div>
          </Field>
        )}
        {status === 'rescheduled' && (
          <Field label="Reprogramar para"><input className="input" type="date" value={moveTo} onChange={(e) => setMoveTo(e.target.value)} /></Field>
        )}
        <Field label="Observações"><textarea className="textarea" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Opcional" /></Field>
        <button className="btn-primary h-11 w-full" onClick={submit} disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button>
      </div>
    </Sheet>
  );
}

export function MetricLogSheet({ open, onClose, metrics, areas, date, initialMetricId }: {
  open: boolean; onClose: () => void; metrics: MetricDefinition[]; areas: LifeArea[]; date: string; initialMetricId?: string | null;
}) {
  const obs = useSave('metric_observations');
  const [metricId, setMetricId] = useState('');
  const [value, setValue] = useState('');
  const [scale, setScale] = useState<number | null>(null);
  const [day, setDay] = useState(date);
  const [notes, setNotes] = useState('');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (open) { setMetricId(initialMetricId ?? metrics[0]?.id ?? ''); setValue(''); setScale(null); setDay(date); setNotes(''); setErr(null); }
  }, [open, initialMetricId, metrics, date]);

  const m = metrics.find((x) => x.id === metricId);
  const isScale = m?.value_type === 'scale';

  async function submit() {
    if (!m) return;
    const v = isScale ? scale : value.trim() === '' ? null : Number(value.replace(',', '.'));
    if (v == null || Number.isNaN(v)) { setErr('Informe um valor.'); return; }
    await obs.insert.mutateAsync({
      metric_id: m.id, area_id: m.area_id, value: v, unit: m.unit, local_date: day,
      observed_at: new Date().toISOString(), source: 'manual', notes: notes || null,
    });
    onClose();
  }

  const grouped = areas.map((a) => ({ a, ms: metrics.filter((x) => x.area_id === a.id && x.active) })).filter((g) => g.ms.length);

  return (
    <Sheet open={open} onClose={onClose} title="Registrar indicador">
      <div className="space-y-4">
        <Field label="Indicador">
          <select className="input" value={metricId} onChange={(e) => { setMetricId(e.target.value); setValue(''); setScale(null); }}>
            {grouped.map((g) => (
              <optgroup key={g.a.id} label={g.a.name}>
                {g.ms.map((x) => <option key={x.id} value={x.id}>{x.name}{x.unit ? ` (${x.unit})` : ''}</option>)}
              </optgroup>
            ))}
          </select>
        </Field>
        {m && (
          <>
            <div className="flex flex-wrap gap-1.5 text-xs">
              <span className="chip">{m.kind === 'execution' ? 'Execução' : m.kind === 'result' ? 'Resultado' : 'Qualidade'}</span>
              {m.target_value != null && <span className="chip">meta {m.target_value} {m.unit}</span>}
              {m.in_coherence_index && <span className="chip">entra no índice</span>}
            </div>
            {isScale ? (
              <Field label="Valor"><Scale value={scale} onChange={setScale} labels={m.scale_labels} /></Field>
            ) : (
              <Field label={`Valor${m.unit ? ` (${m.unit})` : ''}`}><input className="input" inputMode="decimal" autoFocus value={value} onChange={(e) => setValue(e.target.value)} /></Field>
            )}
          </>
        )}
        <Field label="Data"><input className="input" type="date" value={day} onChange={(e) => setDay(e.target.value)} /></Field>
        <Field label="Observações"><input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Opcional" /></Field>
        {err && <p className="text-sm text-red-500">{err}</p>}
        <button className="btn-primary h-11 w-full" onClick={submit} disabled={!m || obs.insert.isPending}>Salvar registro</button>
      </div>
    </Sheet>
  );
}

export function DayTypePicker({ value, onChange }: { value: string; onChange: (v: any) => void }) {
  return (
    <Segmented size="sm" value={value} onChange={onChange} options={[
      { value: 'normal', label: 'Normal' }, { value: 'rest', label: 'Descanso' }, { value: 'vacation', label: 'Férias' },
      { value: 'sick', label: 'Doença' }, { value: 'unexpected', label: 'Imprevisto' },
    ]} />
  );
}
