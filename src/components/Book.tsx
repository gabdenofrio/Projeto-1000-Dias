// Escrita do livro: progresso da escrita e bibliografia (o que está sendo lido/estudado para o livro).
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Bar, Card, Empty, Field, Note, Segmented, Sheet, Stat, cx, num } from '@/components/ui';
import { useSave, useTable } from '@/data/hooks';
import { addDays, fmtShort, todayISO } from '@/lib/dates';
import type { BookSource, BookSourceKind, BookSourceStatus, MetricDefinition, MetricObservation } from '@/lib/types';

export const BOOK_AREA = 'intelectual';
export const PAGES_WRITTEN = 'Páginas escritas';
export const PAGES_READ = 'Páginas lidas para o livro';

export const STATUS: { v: BookSourceStatus; label: string; group: string }[] = [
  { v: 'estudando', label: 'Estudando', group: 'Estudando agora' },
  { v: 'fila', label: 'Na fila', group: 'Na fila' },
  { v: 'pausado', label: 'Pausado', group: 'Pausados' },
  { v: 'lido', label: 'Concluído', group: 'Já lidos e estudados' },
];
export const KINDS: { v: BookSourceKind; label: string }[] = [
  { v: 'livro', label: 'Livro' }, { v: 'artigo', label: 'Artigo' }, { v: 'curso', label: 'Curso' },
  { v: 'video', label: 'Vídeo' }, { v: 'podcast', label: 'Podcast' }, { v: 'outro', label: 'Outro' },
];
const kindLabel = (k: BookSourceKind) => KINDS.find((x) => x.v === k)?.label ?? k;

export function useBookSources() {
  const q = useTable<BookSource>('book_sources', { order: ['sort_order', true] });
  return { sources: q.data ?? [], loading: q.isLoading, missing: !!q.error, error: q.error as Error | null };
}

export function progressOf(s: Pick<BookSource, 'pages_total' | 'current_page'>): number | null {
  if (!s.pages_total || s.current_page == null) return null;
  return Math.min(100, (s.current_page / s.pages_total) * 100);
}

/** Números da escrita: total, últimos 7 dias, dias escritos no mês corrente. */
export function WritingProgress({ metrics, observations, sources }: { metrics: MetricDefinition[]; observations: MetricObservation[]; sources: BookSource[] }) {
  const today = todayISO();
  const written = metrics.find((m) => m.name === PAGES_WRITTEN);
  const read = metrics.find((m) => m.name === PAGES_READ);
  const valid = (id?: string) => observations.filter((o) => o.metric_id === id && (o.validation_status ?? 'valid') === 'valid');
  const w = valid(written?.id);
  const total = w.reduce((a, o) => a + Number(o.value), 0);
  const week = w.filter((o) => o.local_date > addDays(today, -7)).reduce((a, o) => a + Number(o.value), 0);
  const writingDays = new Set(w.filter((o) => o.local_date > addDays(today, -30) && Number(o.value) > 0).map((o) => o.local_date)).size;
  const readTotal = valid(read?.id).reduce((a, o) => a + Number(o.value), 0);
  const studying = sources.filter((s) => s.status === 'estudando').length;
  const done = sources.filter((s) => s.status === 'lido').length;

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <Stat label="Páginas escritas (total)" accent value={written ? num(total, 1) : '—'} hint={written ? 'desde o início do projeto' : 'indicador não encontrado'} />
      <Stat label="Escritas nos últimos 7 dias" value={num(week, 1)} hint={`${writingDays} ${writingDays === 1 ? 'dia' : 'dias'} com escrita em 30`} />
      <Stat label="Páginas lidas para o livro" value={num(readTotal, 1)} hint="total registrado" />
      <Stat label="Bibliografia" value={`${studying} estudando`} hint={`${done} ${done === 1 ? 'concluído' : 'concluídos'} · ${sources.length} no total`} />
    </div>
  );
}

const EMPTY_FORM: Partial<BookSource> = { title: '', author: '', kind: 'livro', status: 'estudando', pages_total: null, current_page: null, book_part: '', notes: '' };

export function Bibliography() {
  const { sources, loading, missing, error } = useBookSources();
  const save = useSave('book_sources');
  const [edit, setEdit] = useState<Partial<BookSource> | null>(null);
  const [err, setErr] = useState<string | null>(null);

  if (missing) {
    return (
      <Card title="Bibliografia e estudos">
        <Note tone="warn">
          Falta criar a tabela da bibliografia no banco. Cole o arquivo <code>supabase/migrations/20261218000001_escrita_do_livro.sql</code> no SQL Editor do Supabase e rode uma vez.
          {error?.message && <span className="mt-1 block text-xs text-faint">{error.message}</span>}
        </Note>
      </Card>
    );
  }

  async function submit() {
    if (!edit) return;
    setErr(null);
    const title = (edit.title ?? '').trim();
    if (!title) { setErr('Dê um título.'); return; }
    const toInt = (v: unknown) => { if (v === '' || v == null) return null; const n = Math.round(Number(String(v).replace(',', '.'))); return Number.isFinite(n) && n >= 0 ? n : NaN; };
    const pagesTotal = toInt(edit.pages_total), current = toInt(edit.current_page);
    if (Number.isNaN(pagesTotal) || Number.isNaN(current) || pagesTotal === 0) { setErr('Use números inteiros nas páginas.'); return; }
    const status = edit.status ?? 'fila';
    const prev = sources.find((s) => s.id === edit.id);
    const today = todayISO();
    const row: Record<string, unknown> = {
      title, author: edit.author?.trim() || null, kind: edit.kind ?? 'livro', status,
      pages_total: pagesTotal, current_page: status === 'lido' && pagesTotal && current == null ? pagesTotal : current,
      book_part: edit.book_part?.trim() || null, notes: edit.notes?.trim() || null,
      started_on: edit.started_on ?? (status === 'estudando' || status === 'lido' ? today : null),
      finished_on: status === 'lido' ? (prev?.status === 'lido' ? prev.finished_on : today) : null,
    };
    try {
      if (edit.id) await save.update.mutateAsync({ id: edit.id, patch: row });
      else await save.insert.mutateAsync({ ...row, sort_order: sources.length });
      setEdit(null);
    } catch (e) { setErr((e as Error).message); }
  }

  return (
    <Card title="Bibliografia e estudos" action={<button className="btn-ghost h-8 px-2 text-xs" onClick={() => { setErr(null); setEdit({ ...EMPTY_FORM }); }}><Plus size={14} /> Adicionar</button>}>
      {loading ? <p className="text-sm text-muted">Carregando…</p> : sources.length === 0 ? (
        <Empty title="Nenhuma leitura cadastrada" action={<button className="btn-outline" onClick={() => setEdit({ ...EMPTY_FORM })}>Adicionar a primeira</button>}>
          Livros, artigos e cursos que você está lendo ou estudando para escrever o livro.
        </Empty>
      ) : (
        <div className="space-y-5">
          {STATUS.map(({ v, group }) => {
            const items = sources.filter((s) => s.status === v);
            if (!items.length) return null;
            return (
              <section key={v}>
                <div className="eyebrow mb-2">{group} · {items.length}</div>
                <ul className="space-y-2">
                  {items.map((s) => {
                    const p = progressOf(s);
                    return (
                      <li key={s.id}>
                        <button onClick={() => { setErr(null); setEdit({ ...s }); }} className="w-full rounded-xl border border-line p-3 text-left transition hover:border-ink/30">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="truncate text-sm font-medium">{s.title}</div>
                              <div className="truncate text-[11px] text-faint">
                                {[kindLabel(s.kind), s.author, s.book_part && `para: ${s.book_part}`].filter(Boolean).join(' · ')}
                              </div>
                            </div>
                            <div className="shrink-0 text-right text-[11px] text-muted tabular">
                              {s.status === 'lido' && s.finished_on ? `concluído ${fmtShort(s.finished_on)}`
                                : s.pages_total ? `p. ${s.current_page ?? 0} de ${s.pages_total}` : s.started_on ? `desde ${fmtShort(s.started_on)}` : ''}
                            </div>
                          </div>
                          {p != null && s.status !== 'lido' && <Bar value={p} className="mt-2" />}
                          {s.notes && <p className="mt-1.5 line-clamp-2 text-xs text-muted">{s.notes}</p>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Editar leitura' : 'Nova leitura'}>
        {edit && (
          <div className="space-y-4">
            <Field label="Título"><input className="input" value={edit.title ?? ''} onChange={(e) => setEdit({ ...edit, title: e.target.value })} autoFocus /></Field>
            <Field label="Autor(a)"><input className="input" value={edit.author ?? ''} onChange={(e) => setEdit({ ...edit, author: e.target.value })} /></Field>
            <Field label="Tipo">
              <select className="input" value={edit.kind ?? 'livro'} onChange={(e) => setEdit({ ...edit, kind: e.target.value as BookSourceKind })}>
                {KINDS.map((k) => <option key={k.v} value={k.v}>{k.label}</option>)}
              </select>
            </Field>
            <Field label="Situação">
              <Segmented size="sm" value={edit.status ?? 'fila'} onChange={(v) => setEdit({ ...edit, status: v })} options={STATUS.map((s) => ({ value: s.v, label: s.label }))} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Página atual"><input className="input tabular" inputMode="numeric" placeholder="—" value={edit.current_page ?? ''} onChange={(e) => setEdit({ ...edit, current_page: e.target.value.replace(/\D/g, '') as unknown as number })} /></Field>
              <Field label="Total de páginas"><input className="input tabular" inputMode="numeric" placeholder="—" value={edit.pages_total ?? ''} onChange={(e) => setEdit({ ...edit, pages_total: e.target.value.replace(/\D/g, '') as unknown as number })} /></Field>
            </div>
            <Field label="Para qual parte do livro" hint="Capítulo, tema ou argumento que esta leitura sustenta."><input className="input" value={edit.book_part ?? ''} onChange={(e) => setEdit({ ...edit, book_part: e.target.value })} /></Field>
            <Field label="Anotações" hint="O que você tirou daqui: ideias, citações, onde usar."><textarea className="textarea" value={edit.notes ?? ''} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} /></Field>
            {err && <p className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{err}</p>}
            <div className={cx('flex gap-2', edit.id ? 'justify-between' : 'justify-end')}>
              {edit.id && (
                <button className="btn-ghost text-danger" onClick={async () => { if (confirm('Excluir esta leitura?')) { await save.remove.mutateAsync(edit.id!); setEdit(null); } }}>
                  <Trash2 size={15} /> Excluir
                </button>
              )}
              <button className="btn-primary" onClick={submit} disabled={save.insert.isPending || save.update.isPending}>Salvar</button>
            </div>
          </div>
        )}
      </Sheet>
    </Card>
  );
}
