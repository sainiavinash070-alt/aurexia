-- AUREXIA: staking applies only to gold the customer bought. Run ONCE, after the phase 2 file. It deletes no data.
begin;

-- Every purchase keeps the gold price at the moment of buying.
alter table public.buy_orders add column price_aed_per_gram numeric(20,4) check (price_aed_per_gram > 0);
alter table public.staking_positions add column buy_order_id uuid not null references public.buy_orders(id);
create index on public.staking_positions (buy_order_id);
create unique index staking_one_active_per_holding on public.staking_positions (buy_order_id) where status = 'active';

-- Gold a customer owns and has neither sold nor staked.
create function public.free_grams(owner uuid) returns numeric language sql stable set search_path = '' as $$
  select coalesce((select sum(grams) from public.buy_orders where user_id = owner and status = 'settled'), 0)
       - coalesce((select sum(grams) from public.sell_orders where user_id = owner and status not in ('cancelled','failed')), 0)
       - coalesce((select sum(grams) from public.staking_positions where user_id = owner and status = 'active'), 0);
$$;

create function public.buy_order_rules() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.price_aed_per_gram is null then raise exception 'violates rule: the gold price at purchase is required'; end if;
  else
    if old.price_aed_per_gram is not null and new.price_aed_per_gram is distinct from old.price_aed_per_gram then
      raise exception 'purchase price is immutable';
    end if;
    if old.status = 'settled' and (new.user_id, new.grams, new.status, new.created_at) is distinct from (old.user_id, old.grams, old.status, old.created_at) then
      raise exception 'a completed purchase is immutable';
    end if;
    if new.status = 'settled' and new.price_aed_per_gram is null then raise exception 'violates rule: the gold price at purchase is required'; end if;
  end if;
  return new;
end $$;
create trigger buy_order_rules before insert or update on public.buy_orders for each row execute function public.buy_order_rules();

-- Staked gold cannot be sold, and nobody can sell more than they own.
create function public.sell_order_rules() returns trigger language plpgsql set search_path = '' as $$
declare available numeric;
begin
  if new.status in ('cancelled','failed') then return new; end if;
  perform 1 from public.profiles where id = new.user_id for update;
  available := public.free_grams(new.user_id);
  if tg_op = 'UPDATE' and old.user_id = new.user_id and old.status not in ('cancelled','failed') then available := available + old.grams; end if;
  if new.grams > available then raise exception 'not allowed: this gold is staked or not owned'; end if;
  return new;
end $$;
create trigger sell_order_rules before insert or update on public.sell_orders for each row execute function public.sell_order_rules();

create or replace function public.staking_position_rules() returns trigger language plpgsql set search_path = '' as $$
declare p public.staking_plans; o public.buy_orders;
begin
  if tg_op = 'INSERT' then
    perform 1 from public.profiles where id = new.user_id for update;
    select * into o from public.buy_orders where id = new.buy_order_id;
    if not found or o.user_id <> new.user_id or o.status <> 'settled' or o.price_aed_per_gram is null then
      raise exception 'not allowed: only a completed purchase of your own can be staked';
    end if;
    select * into p from public.staking_plans where id = new.plan_id;
    if not found or not p.enabled then raise exception 'staking plan is not open'; end if;
    -- The whole purchase is staked; amount and price come from the purchase, never from the request.
    new.grams := o.grams;
    new.stake_price_aed_per_gram := o.price_aed_per_gram;
    if new.grams < p.min_grams or new.grams > p.max_grams then raise exception 'amount violates plan limits'; end if;
    if new.grams > public.free_grams(new.user_id) then raise exception 'not allowed: this gold has been sold or is already staked'; end if;
    new.lock_days := p.lock_days;
    new.reward_rate := p.reward_rate;
    new.status := 'active';
    new.created_at := now();
    new.matures_at := now() + make_interval(days => p.lock_days);
  else
    if (new.user_id, new.plan_id, new.buy_order_id, new.grams, new.created_at, new.matures_at, new.stake_price_aed_per_gram, new.lock_days, new.reward_rate)
       is distinct from (old.user_id, old.plan_id, old.buy_order_id, old.grams, old.created_at, old.matures_at, old.stake_price_aed_per_gram, old.lock_days, old.reward_rate)
    then raise exception 'staking terms are immutable'; end if;
    if new.status <> old.status and (old.status <> 'active' or now() < old.matures_at) then
      raise exception 'not allowed: locked until the maturity date';
    end if;
  end if;
  return new;
end $$;

revoke all on function public.free_grams(uuid), public.buy_order_rules(), public.sell_order_rules() from public, anon, authenticated;
grant execute on function public.free_grams(uuid), public.buy_order_rules(), public.sell_order_rules() to service_role;

commit;
