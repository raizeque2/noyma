-- Noyma: schema inicial. Rode no SQL Editor do Supabase (ou `supabase db push`).
-- Regra geral: cada linha tem org_id; só membros da empresa (ou da parceira da OS) enxergam.

create extension if not exists pgcrypto;
create extension if not exists pg_net; -- webhooks

-- ============ Tabelas ============
create table public.orgs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 2 and 120),
  type text not null default 'dealership' check (type in ('dealership','protection')),
  plan text not null default 'free' check (plan in ('free','pro','rede')),
  code text not null unique,
  wa_provider text not null default 'simulator' check (wa_provider in ('simulator','baileys','meta_cloud')),
  wa_number text not null default '',
  send_window jsonb not null default '{"start":"08:00","end":"18:00","days":[1,2,3,4,5,6],"tz":"America/Maceio"}',
  brand_color text not null default '#a3e635',
  webhook_url text not null default '' check (webhook_url = '' or webhook_url like 'https://%'),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('owner','admin','consultant','mechanic')),
  name text, email text,
  created_at timestamptz not null default now(), updated_at timestamptz,
  unique (org_id, user_id)
);

create table public.stages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs on delete cascade,
  key text not null, label text not null, color text not null default '#a1a1aa',
  visible boolean not null default true, auto boolean not null default false,
  template text not null default '', position int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz,
  unique (org_id, key)
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs on delete cascade,
  name text not null, phone text not null check (phone ~ '^55[0-9]{10,11}$'),
  consent text not null default 'pending' check (consent in ('pending','opted_in','opted_out')),
  consent_at timestamptz, consent_source text, consent_note text,
  awaiting text check (awaiting in ('optin','nps')), awaiting_order_id uuid,
  notes text,
  created_at timestamptz not null default now(), updated_at timestamptz,
  unique (org_id, phone)
);

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs on delete cascade,
  customer_id uuid references public.customers on delete set null,
  model text not null, plate text, km int,
  created_at timestamptz not null default now(), updated_at timestamptz
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs on delete cascade,
  number text not null,
  customer_id uuid not null references public.customers,
  vehicle_id uuid not null references public.vehicles,
  stage_key text not null,
  complaint text, consultant text, mechanic text, promised_at timestamptz,
  tracking_token text not null unique check (length(tracking_token) >= 32),
  token_expires_at timestamptz, token_revoked boolean not null default false,
  partner_org_id uuid references public.orgs on delete set null,
  contact_by text not null default 'self' check (contact_by in ('self','partner')),
  views int not null default 0, source text, closed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz
);
create index on public.orders (org_id); create index on public.orders (partner_org_id);

create table public.order_updates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs on delete cascade,
  order_id uuid not null references public.orders on delete cascade,
  stage_key text not null, note text, photos text[] not null default '{}',
  author text, author_role text, visible boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz
);
create index on public.order_updates (order_id);

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs on delete cascade,
  order_id uuid not null references public.orders on delete cascade,
  items jsonb not null default '[]',
  status text not null default 'draft' check (status in ('draft','sent','approved','partial','rejected')),
  sent_at timestamptz, decided_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs on delete cascade,
  order_id uuid references public.orders on delete set null,
  customer_id uuid references public.customers on delete set null,
  direction text not null check (direction in ('in','out')),
  kind text not null, body text not null, buttons jsonb,
  status text not null check (status in ('review','queued','sent','failed','blocked','discarded','received')),
  hold_reason text, to_phone text, provider_id text, sent_at timestamptz, read boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz
);
create index on public.messages (org_id, status);

create table public.nps (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs on delete cascade,
  order_id uuid references public.orders on delete set null,
  customer_id uuid references public.customers on delete set null,
  score int not null check (score between 0 and 10),
  created_at timestamptz not null default now()
);

create table public.org_links (
  id uuid primary key default gen_random_uuid(),
  from_org uuid not null references public.orgs on delete cascade,
  to_org uuid not null references public.orgs on delete cascade,
  status text not null default 'pending' check (status in ('pending','active')),
  created_at timestamptz not null default now(), updated_at timestamptz,
  unique (from_org, to_org), check (from_org <> to_org)
);

-- Escrita só pelo servidor do WhatsApp (service role).
create table public.wa_sessions (
  org_id uuid primary key references public.orgs on delete cascade,
  status text not null default 'starting', qr text, phone text,
  updated_at timestamptz not null default now()
);

-- updated_at automático
create function public.touch() returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
do $$ declare t text; begin
  foreach t in array array['orgs','members','stages','customers','vehicles','orders','order_updates','quotes','messages','org_links'] loop
    execute format('create trigger touch before update on public.%I for each row execute function public.touch()', t);
  end loop;
end $$;

-- ============ Funções de acesso ============
create function public.is_member(o uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from members where org_id = o and user_id = auth.uid()) $$;

create function public.is_admin(o uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from members where org_id = o and user_id = auth.uid() and role in ('owner','admin')) $$;

-- Empresa conectada (link ativo) a alguma empresa da qual sou membro.
create function public.is_linked(o uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from org_links l where l.status = 'active'
     and ((l.from_org = o and is_member(l.to_org)) or (l.to_org = o and is_member(l.from_org)))) $$;

-- Qualquer convite (pendente ou ativo): só para ver o nome da outra empresa.
create function public.has_link(o uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from org_links l where (l.from_org = o and is_member(l.to_org)) or (l.to_org = o and is_member(l.from_org))) $$;

create function public.can_see_order(oid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from orders where id = oid and (is_member(org_id) or is_member(partner_org_id))) $$;

-- ============ RLS ============
alter table public.orgs enable row level security;
alter table public.members enable row level security;
alter table public.stages enable row level security;
alter table public.customers enable row level security;
alter table public.vehicles enable row level security;
alter table public.orders enable row level security;
alter table public.order_updates enable row level security;
alter table public.quotes enable row level security;
alter table public.messages enable row level security;
alter table public.nps enable row level security;
alter table public.org_links enable row level security;
alter table public.wa_sessions enable row level security;

create policy orgs_read on public.orgs for select using (is_member(id) or has_link(id));
create policy orgs_write on public.orgs for update using (is_admin(id)) with check (is_admin(id));

create policy members_read on public.members for select using (is_member(org_id));
create policy members_write on public.members for update using (is_admin(org_id) and role <> 'owner') with check (is_admin(org_id) and role <> 'owner');
create policy members_delete on public.members for delete using (is_admin(org_id) and role <> 'owner' and user_id <> auth.uid());

create policy stages_read on public.stages for select using (is_member(org_id) or is_linked(org_id));
create policy stages_ins on public.stages for insert with check (is_admin(org_id));
create policy stages_upd on public.stages for update using (is_admin(org_id)) with check (is_admin(org_id));
create policy stages_del on public.stages for delete using (is_admin(org_id));

-- Cliente/moto de uma OS ficam visíveis para as duas empresas da OS (dona e parceira).
create policy customers_read on public.customers for select using (
  is_member(org_id) or exists (select 1 from orders o where o.customer_id = customers.id and (is_member(o.org_id) or is_member(o.partner_org_id))));
create policy customers_upd on public.customers for update using (is_member(org_id)) with check (is_member(org_id));

create policy vehicles_read on public.vehicles for select using (
  is_member(org_id) or exists (select 1 from orders o where o.vehicle_id = vehicles.id and (is_member(o.org_id) or is_member(o.partner_org_id))));
create policy vehicles_ins on public.vehicles for insert with check (is_member(org_id));
create policy vehicles_upd on public.vehicles for update using (is_member(org_id));

create policy orders_read on public.orders for select using (is_member(org_id) or is_member(partner_org_id));
create policy orders_ins on public.orders for insert with check (is_member(org_id));
create policy orders_upd on public.orders for update using (is_member(org_id) or is_member(partner_org_id))
  with check (is_member(org_id) or is_member(partner_org_id));

create policy updates_read on public.order_updates for select using (is_member(org_id) or can_see_order(order_id));
create policy updates_ins on public.order_updates for insert with check (is_member(org_id) and can_see_order(order_id));

create policy quotes_read on public.quotes for select using (is_member(org_id) or can_see_order(order_id));
create policy quotes_ins on public.quotes for insert with check (is_member(org_id));
create policy quotes_upd on public.quotes for update using (is_member(org_id));

create policy messages_read on public.messages for select using (is_member(org_id) or (order_id is not null and can_see_order(order_id)));
create policy messages_ins on public.messages for insert with check (is_member(org_id) or (order_id is not null and can_see_order(order_id)));
create policy messages_upd on public.messages for update using (is_member(org_id) or (order_id is not null and can_see_order(order_id)));

create policy nps_read on public.nps for select using (is_member(org_id));
create policy nps_ins on public.nps for insert with check (is_member(org_id));

create policy links_read on public.org_links for select using (is_member(from_org) or is_member(to_org));
create policy links_accept on public.org_links for update using (is_admin(to_org)) with check (is_admin(to_org));
create policy links_delete on public.org_links for delete using (is_admin(from_org) or is_admin(to_org));

create policy wa_read on public.wa_sessions for select using (is_member(org_id));

-- ============ RPCs do app ============
create function public.create_org(p_name text, p_type text) returns uuid
language plpgsql security definer set search_path = public as $$
declare o uuid; u record;
begin
  if auth.uid() is null then raise exception 'login necessário'; end if;
  select email, coalesce(raw_user_meta_data->>'name', email) as name into u from auth.users where id = auth.uid();
  insert into orgs (name, type, code)
    values (p_name, coalesce(p_type, 'dealership'), upper(substr(encode(extensions.gen_random_bytes(6), 'hex'), 1, 6)))
    returning id into o;
  insert into members (org_id, user_id, role, name, email) values (o, auth.uid(), 'owner', u.name, u.email);
  insert into stages (org_id, key, label, color, visible, auto, position, template) values
    (o,'received','Recebida','#94a3b8',true,true,0,'Olá, {nome}! Sua {moto} chegou na {empresa} (OS {os}). Acompanhe tudo por aqui: {link}'),
    (o,'diagnosing','Em diagnóstico','#60a5fa',true,true,1,'{nome}, nossa equipe começou o diagnóstico da sua {moto}. {nota}'),
    (o,'awaiting_approval','Aguardando aprovação','#f59e0b',true,false,2,'{nome}, o orçamento da sua {moto} está pronto. Você pode aprovar direto no link: {link}'),
    (o,'waiting_parts','Aguardando peça','#fb923c',true,false,3,'{nome}, estamos aguardando uma peça para a sua {moto}. Avisamos assim que chegar. {nota}'),
    (o,'in_repair','Em serviço','#a3e635',true,true,4,'{nome}, a sua {moto} está em serviço agora. {nota}'),
    (o,'testing','Teste e lavagem','#34d399',true,true,5,'{nome}, serviço concluído! A {moto} está em teste e lavagem.'),
    (o,'ready','Pronta para retirada','#22c55e',true,true,6,'Boa notícia, {nome}! Sua {moto} está pronta para retirada na {empresa}. {link}'),
    (o,'delivered','Entregue','#71717a',true,true,7,'Obrigado pela confiança, {nome}! Boa viagem com a sua {moto}.');
  return o;
end $$;

create function public.add_member_by_email(p_org uuid, p_email text, p_role text) returns void
language plpgsql security definer set search_path = public as $$
declare u record;
begin
  if not is_admin(p_org) then raise exception 'sem permissão'; end if;
  if p_role not in ('admin','consultant','mechanic') then raise exception 'papel inválido'; end if;
  select id, email, coalesce(raw_user_meta_data->>'name', email) as name into u from auth.users where lower(email) = lower(p_email);
  if u.id is null then raise exception 'user not found'; end if;
  insert into members (org_id, user_id, role, name, email) values (p_org, u.id, p_role, u.name, u.email);
end $$;

create function public.request_link(p_org uuid, p_code text) returns void
language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  if not is_admin(p_org) then raise exception 'sem permissão'; end if;
  select id into t from orgs where code = upper(p_code);
  if t is null then raise exception 'org not found'; end if;
  if t = p_org then raise exception 'Esse é o código da sua própria empresa'; end if;
  insert into org_links (from_org, to_org) values (p_org, t);
end $$;

-- Cria/acha o cliente numa empresa minha ou conectada (encaminhamento), sem abrir a base dela.
create function public.ensure_customer(p_org uuid, p_name text, p_phone text) returns public.customers
language plpgsql security definer set search_path = public as $$
declare c customers;
begin
  if not (is_member(p_org) or is_linked(p_org)) then raise exception 'sem permissão'; end if;
  insert into customers (org_id, name, phone) values (p_org, p_name, p_phone)
    on conflict (org_id, phone) do update set name = coalesce(nullif(customers.name, ''), excluded.name)
    returning * into c;
  return c;
end $$;

-- Criar cliente direto também é permitido para membros (usado só via ensure_customer hoje).
create policy customers_ins on public.customers for insert with check (is_member(org_id));

-- ============ Link público (anon) ============
create function public.public_tracking(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders; r jsonb;
begin
  select * into o from orders where tracking_token = p_token and not token_revoked;
  if o.id is null then return null; end if;
  if o.token_expires_at is not null and o.token_expires_at < now() then return jsonb_build_object('expired', true); end if;
  -- shortcut: só conta acessos; sem bloqueio por volume. Adicionar limite por IP (edge) se houver abuso.
  update orders set views = views + 1 where id = o.id;
  select jsonb_build_object(
    'org', (select jsonb_build_object('name', name, 'brand_color', brand_color, 'wa_number', wa_number) from orgs where id = o.org_id),
    'order', jsonb_build_object('number', o.number, 'stage_key', o.stage_key, 'promised_at', o.promised_at, 'mechanic', o.mechanic, 'created_at', o.created_at, 'closed_at', o.closed_at),
    'customer', (select jsonb_build_object('first_name', split_part(trim(name), ' ', 1)) from customers where id = o.customer_id),
    'vehicle', (select jsonb_build_object('model', model, 'plate', case when length(coalesce(plate,'')) < 4 then '***' else left(plate, 3) || '-***' || right(plate, 1) end) from vehicles where id = o.vehicle_id),
    'stages', coalesce((select jsonb_agg(jsonb_build_object('key', key, 'label', label, 'color', color) order by position) from stages where org_id = o.org_id and visible), '[]'),
    'updates', coalesce((select jsonb_agg(jsonb_build_object('stage_key', stage_key, 'note', note, 'photos', photos, 'created_at', created_at) order by created_at) from order_updates where order_id = o.id and visible), '[]'),
    'quote', (select jsonb_build_object('status', status, 'items', items, 'decided_at', decided_at) from quotes where order_id = o.id and status <> 'draft' order by created_at desc limit 1)
  ) into r;
  return r;
end $$;

create function public.public_decide_quote(p_token text, p_approved text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o orders; q quotes; v_items jsonb; n int; total int; st text;
begin
  select * into o from orders where tracking_token = p_token and not token_revoked;
  if o.id is null then raise exception 'Link inválido'; end if;
  select * into q from quotes where order_id = o.id order by created_at desc limit 1;
  if q.id is null or q.status <> 'sent' then raise exception 'Este orçamento não está aguardando aprovação'; end if;
  select jsonb_agg(i || jsonb_build_object('approved', (i->>'id') = any(p_approved))) into v_items from jsonb_array_elements(q.items) i;
  select count(*) filter (where (i->>'approved')::boolean), count(*) into n, total from jsonb_array_elements(v_items) i;
  st := case when n = 0 then 'rejected' when n = total then 'approved' else 'partial' end;
  update quotes set items = v_items, status = st, decided_at = now() where id = q.id;
  insert into order_updates (org_id, order_id, stage_key, note, author, visible)
    values (o.org_id, o.id, o.stage_key, 'Cliente ' || case st when 'approved' then 'aprovou o orçamento' when 'rejected' then 'recusou o orçamento' else 'aprovou ' || n || ' de ' || total || ' itens' end || ' pelo link', 'Cliente', true);
  return jsonb_build_object('status', st);
end $$;

revoke all on function public.public_tracking(text), public.public_decide_quote(text, text[]) from public;
grant execute on function public.public_tracking(text), public.public_decide_quote(text, text[]) to anon, authenticated;
grant execute on function public.create_org(text, text), public.add_member_by_email(uuid, text, text), public.request_link(uuid, text), public.ensure_customer(uuid, text, text) to authenticated;

-- ============ Fotos ============
-- shortcut: bucket público com caminho UUID; trocar por URL assinada se exigirem sigilo forte.
insert into storage.buckets (id, name, public) values ('photos', 'photos', true) on conflict do nothing;
create policy photos_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and public.is_member(((storage.foldername(name))[1])::uuid));

-- ============ Webhook de eventos (pg_net) ============
create function public.emit_webhook() returns trigger language plpgsql security definer set search_path = public as $$
declare url text;
begin
  select webhook_url into url from orgs where id = new.org_id;
  if coalesce(url, '') <> '' then
    perform net.http_post(url := url,
      body := jsonb_build_object('event', tg_table_name || '.' || lower(tg_op), 'data', to_jsonb(new) - 'tracking_token', 'at', now()),
      headers := '{"Content-Type":"application/json"}'::jsonb);
  end if;
  return new;
end $$;
create trigger webhook after insert or update on public.orders for each row execute function public.emit_webhook();
create trigger webhook after insert on public.order_updates for each row execute function public.emit_webhook();
create trigger webhook after insert or update of status on public.messages for each row execute function public.emit_webhook();
create trigger webhook after update of status on public.quotes for each row execute function public.emit_webhook();
create trigger webhook after insert on public.nps for each row execute function public.emit_webhook();

-- Tempo real para o painel
alter publication supabase_realtime add table public.orders, public.order_updates, public.messages, public.quotes, public.customers, public.wa_sessions;
