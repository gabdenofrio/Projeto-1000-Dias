// Camada de dados genérica. Em produção usa o Supabase (com RLS);
// sem as variáveis de ambiente, roda em "modo local" (dados só neste navegador), sempre sinalizado na interface.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type Row = Record<string, any>;
export interface Query {
  eq?: Record<string, string | number | boolean | null>;
  gte?: [string, string | number];
  lte?: [string, string | number];
  order?: [string, boolean]; // [coluna, ascendente]
}
export interface Store {
  mode: 'supabase' | 'local';
  list<T = Row>(table: string, q?: Query): Promise<T[]>;
  insert<T = Row>(table: string, rows: Row | Row[]): Promise<T[]>;
  update<T = Row>(table: string, id: string, patch: Row): Promise<T>;
  upsert<T = Row>(table: string, rows: Row | Row[], onConflict: string): Promise<T[]>;
  remove(table: string, id: string): Promise<void>;
}

// Normaliza o que foi colado na Vercel: espaços, aspas, falta de https://, barra ou /rest/v1 no fim.
function normalizeUrl(raw: string | undefined): string {
  let u = (raw ?? '').trim().replace(/^["']|["']$/g, '').trim();
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  return u.replace(/\/rest\/v1\/?$/i, '').replace(/\/+$/, '');
}
const url = normalizeUrl(import.meta.env.VITE_SUPABASE_URL as string | undefined);
const anon = ((import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ?? '').trim().replace(/^["']|["']$/g, '').trim();

/** Erro de configuração visível na tela (nunca cai em modo local escondido quando a pessoa tentou configurar o Supabase). */
export let configError: string | null = null;

/** Tempo máximo de espera por uma resposta do Supabase antes de desistir e mostrar um erro. */
export const SUPABASE_TIMEOUT_MS = 15_000;

// Sem isso, se o Supabase não responder (por exemplo, projeto pausado), a requisição fica pendurada e o app trava em "Carregando…".
function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), SUPABASE_TIMEOUT_MS);
  init?.signal?.addEventListener('abort', () => ctrl.abort());
  return fetch(input, { ...init, signal: ctrl.signal })
    .catch((e) => {
      if (ctrl.signal.aborted && !init?.signal?.aborted) throw new Error('O servidor de dados (Supabase) não respondeu a tempo.');
      throw e;
    })
    .finally(() => clearTimeout(timer));
}

function makeClient(): SupabaseClient | null {
  if (!url && !anon) return null;
  if (!url) { configError = 'A variável VITE_SUPABASE_URL está vazia.'; return null; }
  if (!anon) { configError = 'A variável VITE_SUPABASE_ANON_KEY está vazia.'; return null; }
  try {
    new URL(url);
    return createClient(url, anon, {
      auth: { persistSession: true, autoRefreshToken: true },
      global: { fetch: fetchWithTimeout },
    });
  } catch (e) {
    configError = `O endereço em VITE_SUPABASE_URL não é válido (${url}). Ele deve ser https://<id>.supabase.co`;
    return null;
  }
}
export const supabase: SupabaseClient | null = makeClient();

const PAGE = 1000;

function supabaseStore(sb: SupabaseClient): Store {
  const fail = (table: string, error: { message: string } | null) => {
    if (error) throw new Error(`${table}: ${error.message}`);
  };
  return {
    mode: 'supabase',
    async list(table, q = {}) {
      const out: any[] = [];
      for (let from = 0; ; from += PAGE) {
        let req = sb.from(table).select('*');
        for (const [k, v] of Object.entries(q.eq ?? {})) req = v === null ? req.is(k, null) : req.eq(k, v);
        if (q.gte) req = req.gte(q.gte[0], q.gte[1]);
        if (q.lte) req = req.lte(q.lte[0], q.lte[1]);
        req = req.order(q.order?.[0] ?? 'created_at', { ascending: q.order?.[1] ?? true }).order('id');
        const { data, error } = await req.range(from, from + PAGE - 1);
        fail(table, error);
        out.push(...(data ?? []));
        if (!data || data.length < PAGE) break;
      }
      return out;
    },
    async insert(table, rows) {
      const { data, error } = await sb.from(table).insert(rows as any).select('*');
      fail(table, error);
      return data as any[];
    },
    async update(table, id, patch) {
      const { data, error } = await sb.from(table).update(patch).eq('id', id).select('*').single();
      fail(table, error);
      return data as any;
    },
    async upsert(table, rows, onConflict) {
      const { data, error } = await sb.from(table).upsert(rows as any, { onConflict }).select('*');
      fail(table, error);
      return data as any[];
    },
    async remove(table, id) {
      const { error } = await sb.from(table).delete().eq('id', id);
      fail(table, error);
    },
  };
}

// ---------------------------------------------------------------------------
// Modo local (localStorage) — mesma interface, para usar o app antes do Supabase estar configurado.
// ---------------------------------------------------------------------------
const LS = 'p1000:';
const uuid = () => (crypto as any).randomUUID?.() ?? 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => ((Math.random() * 16) | 0).toString(16));
function read(table: string): Row[] {
  try { return JSON.parse(localStorage.getItem(LS + table) || '[]'); } catch { return []; }
}
function write(table: string, rows: Row[]) {
  localStorage.setItem(LS + table, JSON.stringify(rows));
}
function match(r: Row, q: Query) {
  for (const [k, v] of Object.entries(q.eq ?? {})) if ((r[k] ?? null) !== v) return false;
  if (q.gte && !(r[q.gte[0]] >= q.gte[1])) return false;
  if (q.lte && !(r[q.lte[0]] <= q.lte[1])) return false;
  return true;
}
function stamp(row: Row, existing?: Row): Row {
  const now = new Date().toISOString();
  return { ...existing, ...row, id: row.id ?? existing?.id ?? uuid(), user_id: 'local', created_at: existing?.created_at ?? row.created_at ?? now, updated_at: now };
}
function audit(table: string, op: string, oldRow: Row | null, newRow: Row | null) {
  const log = read('change_log');
  log.push({ id: log.length + 1, table_name: table, record_id: (newRow ?? oldRow)?.id, op, old_data: oldRow, new_data: newRow, changed_at: new Date().toISOString() });
  write('change_log', log.slice(-5000));
}

export const localStore: Store = {
  mode: 'local',
  async list(table, q = {}) {
    const [col, asc] = q.order ?? ['created_at', true];
    return read(table).filter((r) => match(r, q)).sort((a, b) => (a[col] > b[col] ? 1 : a[col] < b[col] ? -1 : 0) * (asc ? 1 : -1)) as any[];
  },
  async insert(table, rows) {
    const all = read(table);
    const added = (Array.isArray(rows) ? rows : [rows]).map((r) => stamp(r));
    write(table, [...all, ...added]);
    added.forEach((r) => audit(table, 'INSERT', null, r));
    return added as any[];
  },
  async update(table, id, patch) {
    const all = read(table);
    const i = all.findIndex((r) => r.id === id);
    if (i < 0) throw new Error(`${table}: registro não encontrado`);
    const next = stamp({ ...patch, id }, all[i]);
    audit(table, 'UPDATE', all[i], next);
    all[i] = next;
    write(table, all);
    return next as any;
  },
  async upsert(table, rows, onConflict) {
    const keys = onConflict.split(',').map((s) => s.trim()).filter((k) => k !== 'user_id');
    const all = read(table);
    const out: Row[] = [];
    for (const r of Array.isArray(rows) ? rows : [rows]) {
      const i = all.findIndex((x) => keys.every((k) => x[k] === r[k]));
      const next = stamp(r, i >= 0 ? all[i] : undefined);
      audit(table, i >= 0 ? 'UPDATE' : 'INSERT', i >= 0 ? all[i] : null, next);
      if (i >= 0) all[i] = next; else all.push(next);
      out.push(next);
    }
    write(table, all);
    return out as any[];
  },
  async remove(table, id) {
    const all = read(table);
    const old = all.find((r) => r.id === id) ?? null;
    write(table, all.filter((r) => r.id !== id));
    audit(table, 'DELETE', old, null);
  },
};

export const store: Store = supabase ? supabaseStore(supabase) : localStore;

export const ALL_TABLES = [
  'profiles', 'life_areas', 'goals', 'goal_versions', 'metric_definitions', 'metric_observations', 'habits', 'habit_schedules',
  'habit_logs', 'daily_plans', 'daily_checkins', 'journal_entries', 'weekly_reviews', 'monthly_reviews', 'book_sources', 'change_log',
] as const;

export function clearLocalData() {
  for (const t of ALL_TABLES) localStorage.removeItem(LS + t);
}
