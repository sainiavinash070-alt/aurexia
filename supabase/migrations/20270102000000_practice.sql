-- AUREXIA: Practice mode (virtual money and virtual gold, no cash value). Run ONCE, after the earlier files.
-- Uses its own practice_ tables only; the real money tables are not touched. It deletes no data.
begin;

-- Lets the database read the gold price itself, so the browser never sets it.
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'http') then
    create schema if not exists extensions;
    create extension if not exists http with schema extensions;
  end if;
end $$;

create table public.practice_settings (
  id boolean primary key default true check (id),
  enabled boolean not null default true,
  start_balance_aed numeric(14,2) not null default 10000 check (start_balance_aed >= 0 and start_balance_aed <= 100000000),
  max_order_aed numeric(14,2) check (max_order_aed > 0)
);
insert into public.practice_settings default values;

create table public.practice_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 60),
  lock_days int not null check (lock_days between 1 and 3650),
  reward_rate numeric(7,4) check (reward_rate >= 0 and reward_rate <= 100),
  min_grams numeric(20,6) not null check (min_grams > 0),
  max_grams numeric(20,6) not null,
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  check (max_grams >= min_grams)
);
insert into public.practice_plans (name, lock_days, min_grams, max_grams, enabled)
values ('Practice 7 days', 7, 0.000001, 1000000, true), ('Practice 30 days', 30, 0.000001, 1000000, true);

create table public.practice_accounts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  balance_aed numeric(16,2) not null check (balance_aed >= 0),
  created_at timestamptz not null default now()
);
create table public.practice_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.practice_accounts(user_id) on delete cascade,
  side text not null check (side in ('buy','sell','reward')),
  lot_id uuid references public.practice_orders(id) on delete cascade,   -- a sale points at the purchase it came from
  grams numeric(20,6) not null check (grams > 0),
  unit_price numeric(20,4) not null check (unit_price > 0),
  fee numeric(16,2) not null default 0,
  tax numeric(16,2) not null default 0,
  total numeric(16,2) not null default 0,
  price_at timestamptz not null,
  request_id uuid not null,
  created_at timestamptz not null default now(),
  unique (user_id, request_id),
  check ((side = 'sell') = (lot_id is not null))
);
create table public.practice_stakes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.practice_accounts(user_id) on delete cascade,
  lot_id uuid not null references public.practice_orders(id) on delete cascade,
  plan_name text not null,
  grams numeric(20,6) not null check (grams > 0),
  unit_price numeric(20,4) not null,
  lock_days int not null,
  reward_rate numeric(7,4),
  created_at timestamptz not null default now(),
  unlocks_at timestamptz not null,
  released_at timestamptz,
  reward_grams numeric(20,6)
);
create unique index practice_one_stake_per_lot on public.practice_stakes (lot_id) where released_at is null;
create table public.practice_price (id boolean primary key default true check (id), price numeric(20,4) not null, price_at timestamptz not null, fetched_at timestamptz not null);

-- No direct access at all: everything goes through the functions below.
do $$ declare t text; begin
  foreach t in array array['practice_settings','practice_plans','practice_accounts','practice_orders','practice_stakes','practice_price'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

create function public.practice_fetch_gold() returns jsonb language plpgsql security definer set search_path = extensions, public, pg_temp as $$
declare r record;
begin
  select status, content into r from http_get('https://api.gold-api.com/price/XAU');
  if r.status <> 200 then raise exception 'bad status'; end if;
  return r.content::jsonb;
end $$;

-- AED per gram, read by the server and kept for 30 seconds.
create function public.practice_market(out price numeric, out price_at timestamptz) language plpgsql security definer set search_path = '' as $$
declare d jsonb;
begin
  select p.price, p.price_at into price, price_at from public.practice_price p where p.fetched_at > now() - interval '30 seconds';
  if price is not null then return; end if;
  begin
    d := public.practice_fetch_gold();
    if d ->> 'currency' <> 'USD' then raise exception 'bad currency'; end if;
    price := round((d ->> 'price')::numeric * 3.6725 / 31.1034768, 4);
    price_at := (d ->> 'updatedAt')::timestamptz;
  exception when others then
    raise exception 'The live gold price is unavailable right now. Please try again.';
  end;
  if price is null or price <= 0 or price_at is null or price_at < now() - interval '4 days' then
    raise exception 'The live gold price is unavailable right now. Please try again.';
  end if;
  insert into public.practice_price (price, price_at, fetched_at) values (price, price_at, now())
  on conflict (id) do update set price = excluded.price, price_at = excluded.price_at, fetched_at = excluded.fetched_at;
end $$;

-- The signed-in user's practice account, created on first use and locked for this transaction.
create function public.practice_me() returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null or not public.mfa_ok() or not exists (select 1 from public.profiles where id = me and account_status = 'active') then
    raise exception 'not allowed';
  end if;
  insert into public.practice_accounts (user_id, balance_aed) select me, start_balance_aed from public.practice_settings on conflict do nothing;
  perform 1 from public.practice_accounts where user_id = me for update;
  return me;
end $$;

create function public.practice_left(p_lot uuid) returns numeric language sql stable security definer set search_path = '' as $$
  select o.grams - coalesce((select sum(s.grams) from public.practice_orders s where s.lot_id = o.id), 0)
  from public.practice_orders o where o.id = p_lot;
$$;

create function public.practice_fees(p_kind text, p_amount numeric, p_price numeric) returns jsonb language plpgsql security definer set search_path = '' as $$
declare q jsonb;
begin
  if to_regprocedure('public.fee_quote(text,numeric,numeric)') is not null then q := public.fee_quote(p_kind, p_amount, p_price); end if;
  if q ->> 'too_small' = 'true' then raise exception 'This amount is too small to cover the charges.'; end if;
  return q;
end $$;

create function public.practice_buy(p_aed numeric, p_request uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid; m record; q jsonb; o public.practice_orders; s public.practice_settings; amount numeric := round(p_aed, 2);
begin
  me := public.practice_me();
  select * into o from public.practice_orders where user_id = me and request_id = p_request;
  if found then return to_jsonb(o); end if;
  select * into s from public.practice_settings;
  if not s.enabled then raise exception 'Practice trading is paused.'; end if;
  if amount is null or amount <= 0 then raise exception 'Enter an amount.'; end if;
  if s.max_order_aed is not null and amount > s.max_order_aed then raise exception 'The largest practice purchase is AED %.', s.max_order_aed; end if;
  if amount > (select balance_aed from public.practice_accounts where user_id = me) then raise exception 'Not enough virtual balance.'; end if;
  select * into m from public.practice_market();
  q := public.practice_fees('buy', amount, m.price);
  o.unit_price := coalesce((q ->> 'unit_price')::numeric, m.price);
  o.grams := coalesce((q ->> 'grams')::numeric, trunc(amount / m.price, 6));
  if o.grams <= 0 then raise exception 'This amount is too small.'; end if;
  insert into public.practice_orders (user_id, side, grams, unit_price, fee, tax, total, price_at, request_id)
  values (me, 'buy', o.grams, o.unit_price, coalesce((q ->> 'fee')::numeric, 0), coalesce((q ->> 'tax')::numeric, 0), amount, m.price_at, p_request)
  returning * into o;
  update public.practice_accounts set balance_aed = balance_aed - amount where user_id = me;
  return to_jsonb(o);
end $$;

create function public.practice_sell(p_lot uuid, p_grams numeric, p_request uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid; m record; q jsonb; o public.practice_orders; g numeric := trunc(p_grams, 6); money numeric;
begin
  me := public.practice_me();
  select * into o from public.practice_orders where user_id = me and request_id = p_request;
  if found then return to_jsonb(o); end if;
  if not (select enabled from public.practice_settings) then raise exception 'Practice trading is paused.'; end if;
  if not exists (select 1 from public.practice_orders where id = p_lot and user_id = me and side <> 'sell') then raise exception 'not allowed'; end if;
  if exists (select 1 from public.practice_stakes where lot_id = p_lot and released_at is null) then raise exception 'not allowed: this gold is staked and locked'; end if;
  if g is null or g <= 0 or g > public.practice_left(p_lot) then raise exception 'You do not have that much gold in this purchase.'; end if;
  select * into m from public.practice_market();
  q := public.practice_fees('sell', g, m.price);
  money := coalesce((q ->> 'total')::numeric, round(g * m.price, 2));
  insert into public.practice_orders (user_id, side, lot_id, grams, unit_price, fee, tax, total, price_at, request_id)
  values (me, 'sell', p_lot, g, coalesce((q ->> 'unit_price')::numeric, m.price), coalesce((q ->> 'fee')::numeric, 0), coalesce((q ->> 'tax')::numeric, 0), money, m.price_at, p_request)
  returning * into o;
  update public.practice_accounts set balance_aed = balance_aed + money where user_id = me;
  return to_jsonb(o);
end $$;

create function public.practice_stake(p_lot uuid, p_plan uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid; o public.practice_orders; p public.practice_plans; s public.practice_stakes; g numeric;
begin
  me := public.practice_me();
  if not (select enabled from public.practice_settings) then raise exception 'Practice trading is paused.'; end if;
  select * into o from public.practice_orders where id = p_lot and user_id = me and side <> 'sell';
  if not found then raise exception 'not allowed: only gold you bought in practice can be staked'; end if;
  if exists (select 1 from public.practice_stakes where lot_id = p_lot and released_at is null) then raise exception 'not allowed: this gold is already staked'; end if;
  select * into p from public.practice_plans where id = p_plan and enabled;
  if not found then raise exception 'This practice plan is not open.'; end if;
  g := public.practice_left(p_lot);
  if g <= 0 or g < p.min_grams or g > p.max_grams then raise exception 'This purchase does not fit the plan limits.'; end if;
  insert into public.practice_stakes (user_id, lot_id, plan_name, grams, unit_price, lock_days, reward_rate, unlocks_at)
  values (me, p_lot, p.name, g, o.unit_price, p.lock_days, p.reward_rate, now() + make_interval(days => p.lock_days))
  returning * into s;
  return to_jsonb(s);
end $$;

create function public.practice_release(p_stake uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid; s public.practice_stakes; m record; reward numeric;
begin
  me := public.practice_me();
  select * into s from public.practice_stakes where id = p_stake and user_id = me and released_at is null;
  if not found then raise exception 'not allowed'; end if;
  if now() < s.unlocks_at then raise exception 'not allowed: locked until the chosen days end'; end if;
  reward := trunc(s.grams * coalesce(s.reward_rate, 0) / 100 * s.lock_days / 365, 6);
  if reward > 0 then
    select * into m from public.practice_market();
    insert into public.practice_orders (user_id, side, grams, unit_price, price_at, request_id) values (me, 'reward', reward, m.price, m.price_at, s.id);
  end if;
  update public.practice_stakes set released_at = now(), reward_grams = reward where id = s.id returning * into s;
  return to_jsonb(s);
end $$;

create function public.practice_state() returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid;
begin
  me := public.practice_me();
  return (select jsonb_build_object(
    'enabled', s.enabled, 'max_order', s.max_order_aed,
    'balance', (select balance_aed from public.practice_accounts where user_id = me),
    'orders', coalesce((select jsonb_agg(to_jsonb(o) || case when o.side <> 'sell' then jsonb_build_object('left', public.practice_left(o.id)) else '{}'::jsonb end order by o.created_at) from public.practice_orders o where o.user_id = me), '[]'),
    'stakes', coalesce((select jsonb_agg(to_jsonb(k) order by k.created_at) from public.practice_stakes k where k.user_id = me), '[]'),
    'plans', coalesce((select jsonb_agg(to_jsonb(p) order by p.lock_days) from public.practice_plans p where p.enabled), '[]'))
  from public.practice_settings s);
end $$;

create function public.practice_admin() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('super_admin','finance_admin') then raise exception 'not allowed'; end if;
  return jsonb_build_object('settings', (select to_jsonb(s) from public.practice_settings s),
    'plans', coalesce((select jsonb_agg(to_jsonb(p) order by p.lock_days) from public.practice_plans p), '[]'));
end $$;

create function public.admin_practice_settings(p_enabled boolean, p_start numeric, p_max numeric) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('super_admin','finance_admin') then raise exception 'not allowed'; end if;
  update public.practice_settings set enabled = p_enabled, start_balance_aed = p_start, max_order_aed = p_max where id;
  insert into public.audit_logs (actor_id, action, target, details) values (auth.uid(), 'practice_settings', 'practice', jsonb_build_object('enabled', p_enabled, 'start', p_start, 'max', p_max));
end $$;

create function public.admin_practice_plan(p_id uuid, p_name text, p_lock_days int, p_rate numeric, p_min numeric, p_max numeric, p_enabled boolean) returns uuid language plpgsql security definer set search_path = '' as $$
declare saved uuid;
begin
  if not public.has_role('super_admin','finance_admin') then raise exception 'not allowed'; end if;
  if p_id is null then
    insert into public.practice_plans (name, lock_days, reward_rate, min_grams, max_grams, enabled) values (btrim(p_name), p_lock_days, p_rate, p_min, p_max, p_enabled) returning id into saved;
  else
    update public.practice_plans set name = btrim(p_name), lock_days = p_lock_days, reward_rate = p_rate, min_grams = p_min, max_grams = p_max, enabled = p_enabled where id = p_id returning id into saved;
    if saved is null then raise exception 'plan not found'; end if;
  end if;
  insert into public.audit_logs (actor_id, action, target, details) values (auth.uid(), 'practice_plan', saved::text, jsonb_build_object('name', p_name, 'days', p_lock_days, 'rate', p_rate, 'enabled', p_enabled));
  return saved;
end $$;

revoke all on function public.practice_fetch_gold(), public.practice_market(), public.practice_me(), public.practice_left(uuid), public.practice_fees(text,numeric,numeric),
  public.practice_buy(numeric,uuid), public.practice_sell(uuid,numeric,uuid), public.practice_stake(uuid,uuid), public.practice_release(uuid), public.practice_state(),
  public.practice_admin(), public.admin_practice_settings(boolean,numeric,numeric), public.admin_practice_plan(uuid,text,int,numeric,numeric,numeric,boolean) from public, anon, authenticated;
grant execute on function public.practice_buy(numeric,uuid), public.practice_sell(uuid,numeric,uuid), public.practice_stake(uuid,uuid), public.practice_release(uuid), public.practice_state(),
  public.practice_admin(), public.admin_practice_settings(boolean,numeric,numeric), public.admin_practice_plan(uuid,text,int,numeric,numeric,numeric,boolean) to authenticated;

commit;
