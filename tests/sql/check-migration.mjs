// Aplica a migration num Postgres embutido (PGlite) com stubs do Supabase e testa o RLS.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
const db = new PGlite();
await db.exec(`
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role authenticated; create role anon;
  grant usage on schema public, auth to authenticated;
  grant execute on function auth.uid() to authenticated;
`);
const dir = 'supabase/migrations';
for (const f of fs.readdirSync(dir).sort()) await db.exec(fs.readFileSync(`${dir}/${f}`, 'utf8'));
await db.exec(`grant all on all tables in schema public to authenticated; grant all on all sequences in schema public to authenticated;`);
const A = '11111111-1111-1111-1111-111111111111', B = '22222222-2222-2222-2222-222222222222';
await db.exec(`insert into auth.users values ('${A}'), ('${B}');`);
const as = async (uid, sql) => { await db.exec(`set role authenticated; set request.jwt.claim.sub = '${uid}';`); try { return await db.query(sql); } finally { await db.exec('reset role;'); } };
await as(A, `insert into profiles (display_name) values ('A')`);
await as(A, `insert into life_areas (slug, name, weight) values ('saude', 'Saúde', 15)`);
await as(B, `insert into life_areas (slug, name, weight) values ('saude', 'Saúde', 15)`);
const seenByA = await as(A, `select count(*)::int n from life_areas`);
const seenByB = await as(B, `select count(*)::int n from profiles`);
let blocked = false;
try { await as(B, `insert into life_areas (user_id, slug, name) values ('${A}', 'x', 'x')`); } catch { blocked = true; }
await as(A, `update life_areas set weight = 20 where slug = 'saude'`);
const log = await as(A, `select op from change_log order by id`);
const upd = await as(B, `update life_areas set weight = 99 where user_id = '${A}' returning id`);
console.log({ areasVisibleToA: seenByA.rows[0].n, profilesVisibleToB: seenByB.rows[0].n, crossInsertBlocked: blocked, crossUpdateRows: upd.rows.length, auditOpsA: log.rows.map(r => r.op) });
if (seenByA.rows[0].n !== 1 || seenByB.rows[0].n !== 0 || !blocked || upd.rows.length !== 0) { console.error('FALHOU'); process.exit(1); }
console.log('Migration OK');
