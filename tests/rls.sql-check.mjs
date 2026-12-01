import { PGlite } from '@electric-sql/pglite'
// Valida a migração + RLS num Postgres em memória (PGlite), com stubs das partes do Supabase.
// Rodar: npm run test:sql
import { readFileSync } from 'node:fs'
import { readdirSync } from 'node:fs'
const dir = new URL('../supabase/migrations/', import.meta.url)
const mig = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort().map((f) => readFileSync(new URL(f, dir), 'utf8')).join(String.fromCharCode(10)).replace(/^create extension.*$/gm, '')
const db = new PGlite()
const q = async (sql, label) => { try { const r = await db.query(sql); return r.rows } catch (e) { console.log('FAIL', label || sql.slice(0, 80), '→', e.message); process.exitCode = 1; return null } }
await db.exec(`
create schema auth; create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true),'')::uuid $$;
create schema extensions; create function extensions.gen_random_bytes(n int) returns bytea language sql as $$ select decode(substr(md5(random()::text)||md5(random()::text),1,n*2),'hex') $$;
create schema storage; create table storage.buckets(id text primary key, name text, public bool);
create table storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name,'/') $$;
create schema net; create function net.http_post(url text, body jsonb, headers jsonb) returns bigint language sql as $$ select 1::bigint $$;
create publication supabase_realtime;
create role anon; create role authenticated;`)
await db.exec(mig).then(() => console.log('migração OK')).catch((e) => { console.log('MIGRAÇÃO FALHOU:', e.message); process.exit(1) })
await db.exec(`grant usage on schema public to anon, authenticated; grant all on all tables in schema public to authenticated;
insert into auth.users values ('00000000-0000-0000-0000-000000000001','a@x.com','{"name":"Ana"}'),('00000000-0000-0000-0000-000000000002','b@x.com','{"name":"Bia"}');`)
const as = (uid) => db.exec(`reset role; select set_config('request.uid','${uid}',false); select set_config('request.jwt.claims','{"role":"authenticated"}',false); set role authenticated;`)
const U1 = '00000000-0000-0000-0000-000000000001', U2 = '00000000-0000-0000-0000-000000000002'
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) process.exitCode = 1 }

await as(U1)
const [{ create_org: org1 }] = await q(`select create_org('Alagoas Motos','dealership')`)
ok((await q(`select * from stages where org_id='${org1}'`)).length === 8, 'create_org cria 8 etapas')
const [c] = await q(`select * from ensure_customer('${org1}','Marcos Lima','5582991110001')`)
const [v] = await q(`insert into vehicles (org_id, customer_id, model, plate) values ('${org1}','${c.id}','CG 160','QLE5D42') returning id`)
const tok = 'T'.repeat(32)
const [o] = await q(`insert into orders (org_id, number, customer_id, vehicle_id, stage_key, tracking_token) values ('${org1}','1','${c.id}','${v.id}','received','${tok}') returning id`)
await q(`insert into quotes (org_id, order_id, status, items) values ('${org1}','${o.id}','sent','[{"id":"a","desc":"Kit","qty":1,"price":100},{"id":"b","desc":"MO","qty":1,"price":50}]')`)
await q(`update orders set stage_key='in_repair' where id='${o.id}'`, 'membro atualiza etapa')
ok((await q(`select * from orders where id='${o.id}'`))[0].updated_at != null, 'trigger updated_at')

await as(U2)
const [{ create_org: org2 }] = await q(`select create_org('Protege Mais','protection')`)
ok((await q(`select * from orders`)).length === 0, 'outra empresa NÃO vê OS (RLS)')
ok((await q(`select * from customers`)).length === 0, 'outra empresa NÃO vê clientes (RLS)')
await q(`update orders set stage_key='ready' where id='${o.id}'`)
await as(U1); ok((await q(`select stage_key from orders where id='${o.id}'`))[0].stage_key === 'in_repair', 'outra empresa NÃO altera OS')
await as(U2)
await as(U1); const [{ code }] = await q(`select code from orgs where id='${org1}'`); await as(U2)
await q(`select request_link('${org2}','${code}')`, 'request_link')
ok((await q(`select * from orgs where id='${org1}'`)).length === 1, 'convite pendente mostra o nome da outra empresa')
ok((await q(`select * from stages where org_id='${org1}'`)).length === 0, 'sem aceite não vê etapas')
await as(U1); await q(`update org_links set status='active'`, 'aceitar link')
await q(`update orders set org_id='${org2}', partner_org_id='${org1}' where id='${o.id}'`, 'encaminhar OS')
await as(U2)
ok((await q(`select * from orders`)).length === 1, 'parceira vê a OS encaminhada')
ok((await q(`select * from customers where id='${c.id}'`)).length === 1, 'parceira vê o cliente da OS encaminhada')
const pc = await q(`select * from ensure_customer('${org2}','Marcos Lima','5582991110001')`, 'cliente na empresa parceira')
ok(pc && pc[0].org_id === org2, 'ensure_customer na parceira')
ok(await db.query(`insert into members (org_id,user_id,role) values ('${org1}','${U2}','owner')`).then(() => false, () => true), 'RLS recusa entrar como dono de outra empresa')
await as(U1); ok((await q(`select * from members where org_id='${org1}'`)).length === 1, 'não dá para se colocar como dono de outra empresa')

await as(U1)
ok(await db.query(`update orgs set plan='rede' where id='${org1}'`).then(() => false, () => true), 'dono NÃO consegue se dar plano pago')
ok(await db.query(`update orgs set trial_ends_at=now()+interval '90 days' where id='${org1}'`).then(() => false, () => true), 'dono NÃO consegue esticar o teste')
await q(`update orgs set name='Alagoas Motos LTDA' where id='${org1}'`, 'dono edita o nome normalmente')
ok((await q(`select trial_ends_at > now() + interval '6 days' as t from orgs where id='${org1}'`))[0].t, 'empresa nova nasce com 7 dias de teste')
ok((await q(`select * from billing_config`)).length === 0, 'usuário NÃO lê o segredo do webhook')
await db.exec(`reset role; select set_config('request.uid','',false); select set_config('request.jwt.claims','{"role":"anon"}',false); set role anon;`)
const [{ public_tracking: t }] = await q(`select public_tracking('${tok}')`)
ok(t.customer.first_name === 'Marcos' && t.vehicle.plate === 'QLE-***2', 'link público: primeiro nome e placa mascarada')
ok(!JSON.stringify(t).includes('5582'), 'link público não expõe telefone')
ok((await q(`select public_tracking('${'x'.repeat(32)}') r`))[0].r === null, 'token errado → nada')
const [{ public_decide_quote: d }] = await q(`select public_decide_quote('${tok}', array['a'])`)
ok(d.status === 'partial', 'aprovação parcial pelo link')
const denied = await db.query(`select * from customers`).then(() => false).catch(() => true)
ok(denied, 'anon não lê tabelas direto')
