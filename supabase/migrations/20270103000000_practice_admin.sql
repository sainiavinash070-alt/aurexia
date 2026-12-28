-- AUREXIA: admin view of Practice activity (virtual only). Run after the practice file.
-- Adds two NEW practice_ tables and staff functions (role plus two-step verification, checked by the database).
-- It does not touch any real money table and deletes no data. Safe to run again.
begin;

create table if not exists public.practice_records (
  id uuid primary key default gen_random_uuid(),
  module text not null check (module in ('inventory','vault','reserve','token','funding','redemption','payment','check')),
  label text not null check (length(btrim(label)) between 1 and 80),
  grams numeric(20,6) check (grams >= 0 and grams <= 1000000000),
  note text check (length(note) <= 300),
  status text not null check (length(status) <= 20),
  user_id uuid references public.profiles(id) on delete cascade,
  ref uuid,
  created_at timestamptz not null default now(),
  -- A payment entry is a label and a status only: there is nowhere to type payment details or an amount.
  check (module <> 'payment' or (label in ('Virtual buy check','Virtual sell check','Virtual adjustment') and note is null and grams is null))
);
create unique index if not exists practice_one_check on public.practice_records (ref) where module = 'check';
create table if not exists public.practice_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,  -- empty means every user
  title text not null check (length(btrim(title)) between 1 and 80),
  body text not null check (length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
alter table public.practice_records enable row level security;
alter table public.practice_notes enable row level security;
revoke all on public.practice_records, public.practice_notes from anon, authenticated;

create or replace function public.practice_admin_overview() returns jsonb language plpgsql security definer set search_path = '' as $$
declare m record; price jsonb;
begin
  if not public.has_role('super_admin','finance_admin') then raise exception 'not allowed'; end if;
  begin
    select * into m from public.practice_market();
    price := jsonb_build_object('price', m.price, 'price_at', m.price_at);
  exception when others then price := null;
  end;
  return jsonb_build_object(
    'price', price,
    'records', coalesce((select jsonb_agg(z order by z.created_at desc) from (
        select r.*, p.full_name from public.practice_records r left join public.profiles p on p.id = r.user_id order by r.created_at desc limit 500) z), '[]'),
    'notes', coalesce((select jsonb_agg(w order by w.created_at desc) from (
        select n.*, p.full_name from public.practice_notes n left join public.profiles p on p.id = n.user_id order by n.created_at desc limit 100) w), '[]'),
    'rewards', (select coalesce(sum(grams), 0) from public.practice_orders where side = 'reward'),
    'totals', jsonb_build_object(
      'users', (select count(*) from public.practice_accounts),
      'balance', (select coalesce(sum(balance_aed), 0) from public.practice_accounts),
      'buys', (select count(*) from public.practice_orders where side = 'buy'),
      'buy_aed', (select coalesce(sum(total), 0) from public.practice_orders where side = 'buy'),
      'sells', (select count(*) from public.practice_orders where side = 'sell'),
      'sell_aed', (select coalesce(sum(total), 0) from public.practice_orders where side = 'sell'),
      'fees', (select coalesce(sum(fee + tax), 0) from public.practice_orders),
      'grams', (select coalesce(sum(case when side = 'sell' then -grams else grams end), 0) from public.practice_orders),
      'stakes', (select count(*) from public.practice_stakes where released_at is null),
      'staked_grams', (select coalesce(sum(grams), 0) from public.practice_stakes where released_at is null)),
    'users', coalesce((select jsonb_agg(u order by u.created_at desc) from (
        select a.user_id, p.full_name, a.balance_aed, a.created_at,
          (select count(*) from public.practice_orders o where o.user_id = a.user_id) as orders,
          (select coalesce(sum(case when o.side = 'sell' then -o.grams else o.grams end), 0) from public.practice_orders o where o.user_id = a.user_id) as grams,
          (select count(*) from public.practice_stakes k where k.user_id = a.user_id and k.released_at is null) as stakes
        from public.practice_accounts a join public.profiles p on p.id = a.user_id order by a.created_at desc limit 200) u), '[]'),
    'orders', coalesce((select jsonb_agg(x order by x.created_at desc) from (
        select o.id, o.user_id, p.full_name, o.side, o.grams, o.unit_price, o.total, o.created_at,
          exists (select 1 from public.practice_records c where c.module = 'check' and c.ref = o.id) as checked,
          o.side = 'buy' and public.practice_left(o.id) = o.grams
            and not exists (select 1 from public.practice_stakes t where t.lot_id = o.id and t.released_at is null) as can_undo
        from public.practice_orders o join public.profiles p on p.id = o.user_id order by o.created_at desc limit 200) x), '[]'),
    'stakes', coalesce((select jsonb_agg(y order by y.created_at desc) from (
        select k.id, k.user_id, p.full_name, k.plan_name, k.reward_rate, k.grams, k.created_at, k.unlocks_at, k.released_at, k.reward_grams
        from public.practice_stakes k join public.profiles p on p.id = k.user_id order by k.created_at desc limit 200) y), '[]'));
end $$;

-- Everything below changes virtual data only, for super_admin with two-step verification, and is audited.
create or replace function public.practice_admin_log(p_action text, p_target text, p_details jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('super_admin') then raise exception 'not allowed'; end if;
  insert into public.audit_logs (actor_id, action, target, details) values (auth.uid(), p_action, p_target, p_details);
end $$;

create or replace function public.admin_practice_record(p_module text, p_id uuid, p_label text, p_grams numeric, p_note text, p_status text, p_user uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare saved uuid;
begin
  if not public.has_role('super_admin') then raise exception 'not allowed'; end if;
  if p_module = 'check' then raise exception 'not allowed'; end if;
  if p_id is null then
    insert into public.practice_records (module, label, grams, note, status, user_id)
    values (p_module, btrim(p_label), p_grams, nullif(btrim(p_note), ''), p_status, p_user) returning id into saved;
  else
    update public.practice_records set label = btrim(p_label), grams = p_grams, note = nullif(btrim(p_note), ''), status = p_status, user_id = p_user
    where id = p_id and module = p_module returning id into saved;
    if saved is null then raise exception 'record not found'; end if;
  end if;
  perform public.practice_admin_log('practice_record', saved::text, jsonb_build_object('module', p_module, 'label', p_label, 'grams', p_grams, 'status', p_status));
  return saved;
end $$;

create or replace function public.admin_practice_check(p_order uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('super_admin') then raise exception 'not allowed'; end if;
  if not exists (select 1 from public.practice_orders where id = p_order) then raise exception 'order not found'; end if;
  insert into public.practice_records (module, label, status, ref) values ('check', 'Order checked', 'checked', p_order) on conflict do nothing;
  perform public.practice_admin_log('practice_order_checked', p_order::text, '{}');
end $$;

-- Refunds an untouched practice purchase in full. History is kept: it is written as a matching sale.
create or replace function public.admin_practice_undo_buy(p_order uuid) returns void language plpgsql security definer set search_path = '' as $$
declare o public.practice_orders;
begin
  if not public.has_role('super_admin') then raise exception 'not allowed'; end if;
  select * into o from public.practice_orders where id = p_order and side = 'buy';
  if not found then raise exception 'order not found'; end if;
  perform 1 from public.practice_accounts where user_id = o.user_id for update;
  if public.practice_left(o.id) <> o.grams or exists (select 1 from public.practice_stakes where lot_id = o.id and released_at is null) then
    raise exception 'not allowed: this purchase was already sold or is staked';
  end if;
  insert into public.practice_orders (user_id, side, lot_id, grams, unit_price, total, price_at, request_id)
  values (o.user_id, 'sell', o.id, o.grams, o.unit_price, o.total, o.price_at, o.id);
  update public.practice_accounts set balance_aed = balance_aed + o.total where user_id = o.user_id;
  perform public.practice_admin_log('practice_buy_undone', o.id::text, jsonb_build_object('user', o.user_id, 'refund', o.total));
end $$;

create or replace function public.admin_practice_balance(p_user uuid, p_change numeric, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare bal numeric; delta numeric := round(p_change, 2);
begin
  if not public.has_role('super_admin') then raise exception 'not allowed'; end if;
  if delta is null or delta = 0 or abs(delta) > 100000000 then raise exception 'Enter an amount.'; end if;
  if length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'Write a short reason.'; end if;
  select balance_aed into bal from public.practice_accounts where user_id = p_user for update;
  if bal is null then raise exception 'This user has not started practice yet.'; end if;
  if bal + delta < 0 then raise exception 'The virtual balance cannot go below zero.'; end if;
  update public.practice_accounts set balance_aed = bal + delta where user_id = p_user;
  perform public.practice_admin_log('practice_balance', p_user::text, jsonb_build_object('change', delta, 'reason', p_reason));
end $$;

-- Releases a stake that has reached its date and credits the virtual reward. The lock is never shortened.
create or replace function public.admin_practice_settle(p_stake uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s public.practice_stakes; m record; reward numeric;
begin
  if not public.has_role('super_admin') then raise exception 'not allowed'; end if;
  select * into s from public.practice_stakes where id = p_stake;
  if not found then raise exception 'stake not found'; end if;
  perform 1 from public.practice_accounts where user_id = s.user_id for update;
  select * into s from public.practice_stakes where id = p_stake and released_at is null;
  if not found then raise exception 'not allowed: already settled'; end if;
  if now() < s.unlocks_at then raise exception 'not allowed: locked until the chosen days end'; end if;
  reward := trunc(s.grams * coalesce(s.reward_rate, 0) / 100 * s.lock_days / 365, 6);
  if reward > 0 then
    select * into m from public.practice_market();
    insert into public.practice_orders (user_id, side, grams, unit_price, price_at, request_id) values (s.user_id, 'reward', reward, m.price, m.price_at, s.id);
  end if;
  update public.practice_stakes set released_at = now(), reward_grams = reward where id = s.id;
  perform public.practice_admin_log('practice_settle', s.id::text, jsonb_build_object('user', s.user_id, 'reward_grams', reward));
end $$;

create or replace function public.admin_practice_notify(p_user uuid, p_title text, p_body text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('super_admin') then raise exception 'not allowed'; end if;
  insert into public.practice_notes (user_id, title, body) values (p_user, btrim(p_title), btrim(p_body));
  perform public.practice_admin_log('practice_notify', coalesce(p_user::text, 'everyone'), jsonb_build_object('title', p_title));
end $$;

-- A signed-in user's own messages plus those sent to everyone.
create or replace function public.practice_notifications() returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.mfa_ok() then raise exception 'not allowed'; end if;
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select id, title, body, created_at from public.practice_notes where user_id is null or user_id = auth.uid() order by created_at desc limit 20) x), '[]');
end $$;

revoke all on function public.practice_admin_overview(), public.practice_admin_log(text,text,jsonb), public.admin_practice_record(text,uuid,text,numeric,text,text,uuid),
  public.admin_practice_check(uuid), public.admin_practice_undo_buy(uuid), public.admin_practice_balance(uuid,numeric,text), public.admin_practice_settle(uuid),
  public.admin_practice_notify(uuid,text,text), public.practice_notifications() from public, anon, authenticated;
grant execute on function public.practice_admin_overview(), public.admin_practice_record(text,uuid,text,numeric,text,text,uuid),
  public.admin_practice_check(uuid), public.admin_practice_undo_buy(uuid), public.admin_practice_balance(uuid,numeric,text), public.admin_practice_settle(uuid),
  public.admin_practice_notify(uuid,text,text), public.practice_notifications() to authenticated;

commit;
