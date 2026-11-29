import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, Trash2 } from 'lucide-react';
import { Empty, Field, PageHeader, Segmented, Sheet } from '@/components/ui';
import { useJournal, useSave } from '@/data/hooks';
import { fmtLong, todayISO } from '@/lib/dates';
import type { JournalEntry, JournalKind } from '@/lib/types';

const KINDS: { value: JournalKind; label: string; hint: string }[] = [
  { value: 'personal', label: 'Diário', hint: 'Pensamentos, aprendizados e o que importa hoje.' },
  { value: 'family_memory', label: 'Memórias da família', hint: 'Acontecimentos, pequenas conquistas, frases e momentos especiais.' },
  { value: 'career', label: 'Career Journal', hint: 'Projetos, conquistas, resultados, feedbacks e cases.' },
];

export default function Journal() {
  const [params, setParams] = useSearchParams();
  const kind = (KINDS.find((k) => k.value === params.get('tipo'))?.value ?? 'personal') as JournalKind;
  const setKind = (k: JournalKind) => setParams({ tipo: k });
  const journal = useJournal();
  const save = useSave('journal_entries');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Partial<JournalEntry> | null>(null);

  const entries = useMemo(() => (journal.data ?? []).filter((e) => e.kind === kind && (!q || `${e.title ?? ''} ${e.body} ${e.tags.join(' ')}`.toLowerCase().includes(q.toLowerCase()))), [journal.data, kind, q]);
  const meta = KINDS.find((k) => k.value === kind)!;

  async function submit() {
    if (!editing) return;
    const row = { kind, local_date: editing.local_date || todayISO(), title: editing.title || null, body: editing.body ?? '', tags: (editing.tags ?? []).filter(Boolean) };
    if (editing.id) await save.update.mutateAsync({ id: editing.id, patch: row });
    else await save.insert.mutateAsync(row);
    setEditing(null);
  }

  return (
    <div>
      <PageHeader eyebrow="Privado" title="Diário" subtitle={meta.hint} actions={<button className="btn-primary" onClick={() => setEditing({ local_date: todayISO(), body: '', tags: [] })}><Plus size={16} /> Nova entrada</button>} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k.value, label: k.label }))} />
        <div className="relative min-w-[200px] flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <input className="input h-10 pl-9" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      {entries.length === 0 ? (
        <Empty title={q ? 'Nada encontrado' : 'Nenhuma entrada ainda'} action={!q && <button className="btn-outline" onClick={() => setEditing({ local_date: todayISO(), body: '', tags: [] })}>Escrever a primeira</button>}>{meta.hint}</Empty>
      ) : (
        <ul className="space-y-3">
          {entries.map((e) => (
            <li key={e.id}>
              <button className="card w-full p-4 text-left transition hover:border-ink/30" onClick={() => setEditing(e)}>
                <div className="eyebrow mb-1">{fmtLong(e.local_date)}</div>
                {e.title && <div className="mb-1 font-medium">{e.title}</div>}
                <p className="line-clamp-3 whitespace-pre-line text-sm text-muted">{e.body}</p>
                {e.tags.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{e.tags.map((t) => <span key={t} className="chip h-6">{t}</span>)}</div>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Editar entrada' : `Nova entrada · ${meta.label}`}>
        {editing && (
          <div className="space-y-3">
            <Field label="Data"><input className="input" type="date" value={editing.local_date ?? todayISO()} onChange={(e) => setEditing({ ...editing, local_date: e.target.value })} /></Field>
            <Field label="Título"><input className="input" value={editing.title ?? ''} onChange={(e) => setEditing({ ...editing, title: e.target.value })} placeholder="Opcional" /></Field>
            <Field label="Texto"><textarea className="textarea min-h-[180px]" value={editing.body ?? ''} onChange={(e) => setEditing({ ...editing, body: e.target.value })} autoFocus /></Field>
            <Field label="Marcadores" hint="Separe por vírgulas."><input className="input" value={(editing.tags ?? []).join(', ')} onChange={(e) => setEditing({ ...editing, tags: e.target.value.split(',').map((t) => t.trim()) })} /></Field>
            <div className="flex gap-2">
              {editing.id && <button className="btn-outline text-red-500" onClick={async () => { if (confirm('Excluir esta entrada?')) { await save.remove.mutateAsync(editing.id!); setEditing(null); } }}><Trash2 size={15} /></button>}
              <button className="btn-primary h-11 flex-1" onClick={submit} disabled={!editing.body?.trim()}>Salvar</button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
