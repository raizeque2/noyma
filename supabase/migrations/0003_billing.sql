-- Assinatura (Cakto) + teste grátis de 7 dias do Pro.
alter table public.orgs
  add column trial_ends_at timestamptz default (now() + interval '7 days'),
  add column subscription_status text not null default 'none' check (subscription_status in ('none','active','late','canceled')),
  add column subscription_ref text;
create index on public.orgs (subscription_ref);

-- Plano, teste e assinatura só mudam pelo servidor (webhook com service role). Nem o dono se dá plano pelo app.
create function public.protect_billing() returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('request.jwt.claims', true)::jsonb->>'role', '') in ('anon', 'authenticated')
     and (new.plan, new.trial_ends_at, new.subscription_status, new.subscription_ref)
         is distinct from (old.plan, old.trial_ends_at, old.subscription_status, old.subscription_ref) then
    raise exception 'O plano só muda pelo pagamento';
  end if;
  return new;
end $$;
create trigger protect_billing before update on public.orgs for each row execute function public.protect_billing();
revoke execute on function public.protect_billing() from anon, authenticated, public;

-- Ofertas da Cakto por plano (públicas: o link de checkout não é segredo).
create table public.billing_offers (
  plan text primary key check (plan in ('pro','rede')),
  offer_id text not null,
  checkout_url text not null,
  price numeric(10,2) not null
);
alter table public.billing_offers enable row level security;
create policy billing_offers_read on public.billing_offers for select using (true);

-- Só o servidor lê/escreve (RLS ligado e sem políticas).
create table public.billing_config (key text primary key, value text not null);
alter table public.billing_config enable row level security;

create table public.billing_events (
  id text primary key, -- evento:pedido, para não processar duas vezes
  event text not null, org_id uuid, payload jsonb,
  created_at timestamptz not null default now()
);
alter table public.billing_events enable row level security;

-- Permissões explícitas para quem está logado (não depender do padrão do Supabase).
grant execute on function public.is_member(uuid), public.is_admin(uuid), public.is_linked(uuid), public.has_link(uuid),
  public.can_see_order(uuid), public.create_org(text, text), public.add_member_by_email(uuid, text, text),
  public.request_link(uuid, text), public.ensure_customer(uuid, text, text),
  public.public_tracking(text), public.public_decide_quote(text, text[]) to authenticated;
grant select on public.billing_offers to anon, authenticated;
