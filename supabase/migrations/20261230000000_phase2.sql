-- AUREXIA phase 2. Run ONCE, after 20261229000000_init.sql. It deletes no data.
-- Nothing here lets a browser move money: money tables still have no write access.
begin;

-- Staking lock: terms are fixed when a position is opened and nobody can exit early.
alter table public.staking_positions
  add column stake_price_aed_per_gram numeric(20,4),
  add column lock_days integer,
  add column reward_rate numeric(8,4);

create function public.staking_position_rules() returns trigger language plpgsql set search_path = '' as $$
declare p public.staking_plans;
begin
  if tg_op = 'INSERT' then
    select * into p from public.staking_plans where id = new.plan_id;
    if not found or not p.enabled then raise exception 'staking plan is not open'; end if;
    if new.grams < p.min_grams or new.grams > p.max_grams then raise exception 'amount violates plan limits'; end if;
    if new.stake_price_aed_per_gram is null or new.stake_price_aed_per_gram <= 0 then raise exception 'violates rule: gold price at staking is required'; end if;
    new.lock_days := p.lock_days;
    new.reward_rate := p.reward_rate;
    new.status := 'active';
    new.created_at := now();
    new.matures_at := now() + make_interval(days => p.lock_days);
  else
    if (new.user_id, new.plan_id, new.grams, new.created_at, new.matures_at, new.stake_price_aed_per_gram, new.lock_days, new.reward_rate)
       is distinct from (old.user_id, old.plan_id, old.grams, old.created_at, old.matures_at, old.stake_price_aed_per_gram, old.lock_days, old.reward_rate)
    then raise exception 'staking terms are immutable'; end if;
    if new.status <> old.status and (old.status <> 'active' or now() < old.matures_at) then
      raise exception 'not allowed: locked until the maturity date';
    end if;
  end if;
  return new;
end $$;
create trigger staking_position_rules before insert or update on public.staking_positions for each row execute function public.staking_position_rules();
create trigger staking_positions_no_delete before delete or truncate on public.staking_positions for each statement execute function public.block_change();

create function public.audit_plan_change() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_logs (actor_id, action, target, details)
  values (auth.uid(), 'staking_plan_' || lower(tg_op), new.id::text,
          jsonb_build_object('before', case when tg_op = 'UPDATE' then to_jsonb(old) end, 'after', to_jsonb(new)));
  return null;
end $$;
create trigger staking_plans_audit after insert or update on public.staking_plans for each row execute function public.audit_plan_change();

create function public.admin_save_staking_plan(p_id uuid, p_name text, p_lock_days integer, p_rate numeric, p_min numeric, p_max numeric, p_enabled boolean, p_legal text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare result uuid; legal text := nullif(btrim(p_legal), '');
begin
  if not public.has_role('super_admin','finance_admin') then raise exception 'not allowed'; end if;
  if coalesce(btrim(p_name), '') = '' or p_min is null or p_min <= 0 then raise exception 'name and a minimum above zero are required'; end if;
  if p_enabled and (legal is null or p_rate is null) then raise exception 'a plan can only be switched on with a rate and a legal approval reference'; end if;
  if p_id is null then
    insert into public.staking_plans (name, lock_days, reward_rate, min_grams, max_grams, enabled, legal_approval_reference)
    values (btrim(p_name), p_lock_days, p_rate, p_min, p_max, p_enabled, legal) returning id into result;
  else
    update public.staking_plans set name = btrim(p_name), lock_days = p_lock_days, reward_rate = p_rate, min_grams = p_min,
      max_grams = p_max, enabled = p_enabled, legal_approval_reference = legal where id = p_id returning id into result;
    if result is null then raise exception 'plan not found'; end if;
  end if;
  return result;
end $$;

create function public.admin_set_account_status(target uuid, new_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('super_admin','compliance_officer') then raise exception 'not allowed'; end if;
  if target = auth.uid() then raise exception 'you cannot change your own status'; end if;
  update public.profiles set account_status = new_status where id = target;
  if not found then raise exception 'customer not found'; end if;
  insert into public.audit_logs (actor_id, action, target, details) values (auth.uid(), 'account_status', target::text, jsonb_build_object('status', new_status));
end $$;

create function public.admin_set_ticket_status(ticket uuid, new_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('super_admin','operations_manager','customer_support') then raise exception 'not allowed'; end if;
  update public.support_tickets set status = new_status where id = ticket;
  if not found then raise exception 'ticket not found'; end if;
  insert into public.audit_logs (actor_id, action, target, details) values (auth.uid(), 'ticket_status', ticket::text, jsonb_build_object('status', new_status));
end $$;

create function public.admin_set_site_notice(message text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('super_admin') then raise exception 'not allowed'; end if;
  if char_length(message) > 200 then raise exception 'notice violates the 200 character limit'; end if;
  insert into public.system_settings (key, value) values ('site_notice', to_jsonb(btrim(message)))
  on conflict (key) do update set value = excluded.value;
  insert into public.audit_logs (actor_id, action, target, details) values (auth.uid(), 'site_notice', 'site_notice', jsonb_build_object('message', btrim(message)));
end $$;

-- The only two things visitors can read.
create function public.get_site_notice() returns text language sql stable security definer set search_path = '' as $$
  select value #>> '{}' from public.system_settings where key = 'site_notice';
$$;
create function public.public_staking_plans()
returns table (id uuid, name text, lock_days integer, reward_rate numeric, min_grams numeric, max_grams numeric)
language sql stable security definer set search_path = '' as $$
  select s.id, s.name, s.lock_days, s.reward_rate, s.min_grams, s.max_grams from public.staking_plans s where s.enabled order by s.lock_days;
$$;

revoke all on function public.staking_position_rules(), public.audit_plan_change(),
  public.admin_save_staking_plan(uuid,text,integer,numeric,numeric,numeric,boolean,text), public.admin_set_account_status(uuid,text),
  public.admin_set_ticket_status(uuid,text), public.admin_set_site_notice(text), public.get_site_notice(), public.public_staking_plans()
  from public, anon, authenticated;
grant execute on function public.admin_save_staking_plan(uuid,text,integer,numeric,numeric,numeric,boolean,text), public.admin_set_account_status(uuid,text),
  public.admin_set_ticket_status(uuid,text), public.admin_set_site_notice(text) to authenticated;
grant execute on function public.get_site_notice(), public.public_staking_plans() to anon, authenticated;

commit;
