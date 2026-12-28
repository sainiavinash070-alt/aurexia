-- AUREXIA first-phase schema. Run once on a NEW Supabase project.
-- If the existing AUREXIA database has tables with these names, review and merge by hand first.
-- Money tables have no browser write policy: only trusted server code (service_role) may write.

create type public.staff_role as enum ('super_admin','finance_admin','compliance_officer','kyc_officer','operations_manager','customer_support');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  full_name text not null default '' check (char_length(full_name) <= 120),
  phone text,
  country text,
  account_status text not null default 'active' check (account_status in ('active','restricted','closed')),
  created_at timestamptz not null default now()
);
create table public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.staff_role not null,
  granted_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key (user_id, role)
);

-- True only for a staff member holding one of the roles AND signed in with a second factor.
create function public.has_role(variadic wanted public.staff_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
     and exists (select 1 from public.user_roles r where r.user_id = auth.uid() and r.role = any(wanted));
$$;

create table public.vaults (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  custodian text not null,
  location text not null,
  created_at timestamptz not null default now()
);
create table public.gold_assets (
  id uuid primary key default gen_random_uuid(),
  vault_id uuid not null references public.vaults(id),
  serial_number text not null unique,
  weight_grams numeric(20,6) not null check (weight_grams > 0),
  purity numeric(6,2) not null check (purity > 0 and purity <= 1000),
  status text not null default 'recorded' check (status in ('recorded','custody_confirmed','allocated','released')),
  certificate_path text,
  created_at timestamptz not null default now()
);
create index on public.gold_assets (vault_id);
create table public.reserve_audits (
  id uuid primary key default gen_random_uuid(),
  audit_date date not null,
  auditor text not null,
  verified_grams numeric(20,6) not null check (verified_grams >= 0),
  report_path text not null,
  approved_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index on public.reserve_audits (approved_by);
create table public.gold_reserves (
  id uuid primary key default gen_random_uuid(),
  audit_id uuid not null references public.reserve_audits(id),
  asset_id uuid not null references public.gold_assets(id),
  unique (audit_id, asset_id),
  created_at timestamptz not null default now()
);
create index on public.gold_reserves (audit_id);
create index on public.gold_reserves (asset_id);
create table public.kyc_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  status text not null default 'not_started' check (status in ('not_started','pending','approved','rejected')),
  provider text,
  provider_reference text unique,
  risk_level text,
  reviewed_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index on public.kyc_records (user_id);
create index on public.kyc_records (reviewed_by);
create table public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  chain_id bigint not null,
  address text not null,
  unique (chain_id, address),
  created_at timestamptz not null default now()
);
create index on public.wallets (user_id);
create table public.token_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  kind text not null check (kind in ('mint','burn','transfer')),
  grams numeric(20,6) not null check (grams > 0),
  tx_hash text,
  log_index integer,
  status text not null default 'pending' check (status in ('pending','confirmed','failed')),
  unique (tx_hash, log_index),
  created_at timestamptz not null default now()
);
create index on public.token_transactions (user_id);
create table public.buy_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  grams numeric(20,6) not null check (grams > 0),
  currency text not null check (currency in ('AED','USD','EUR','GBP')),
  total_amount numeric(20,2) not null check (total_amount > 0),
  idempotency_key text not null unique,
  status text not null default 'quoted' check (status in ('quoted','awaiting_payment','paid','settled','cancelled','failed')),
  created_at timestamptz not null default now()
);
create index on public.buy_orders (user_id);
create table public.sell_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  grams numeric(20,6) not null check (grams > 0),
  currency text not null check (currency in ('AED','USD','EUR','GBP')),
  total_amount numeric(20,2) not null check (total_amount > 0),
  idempotency_key text not null unique,
  status text not null default 'quoted' check (status in ('quoted','confirmed','settled','paid_out','cancelled','failed')),
  created_at timestamptz not null default now()
);
create index on public.sell_orders (user_id);
create table public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  buy_order_id uuid references public.buy_orders(id),
  sell_order_id uuid references public.sell_orders(id),
  provider text not null,
  provider_event_id text not null,
  amount numeric(20,2) not null check (amount > 0),
  currency text not null check (currency in ('AED','USD','EUR','GBP')),
  status text not null default 'received' check (status in ('received','reconciled','rejected')),
  unique (provider, provider_event_id),
  check (num_nonnulls(buy_order_id, sell_order_id) = 1),
  created_at timestamptz not null default now()
);
create index on public.payment_transactions (user_id);
create index on public.payment_transactions (buy_order_id);
create index on public.payment_transactions (sell_order_id);
create table public.staking_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  lock_days integer not null check (lock_days > 0),
  reward_rate numeric(8,4) check (reward_rate >= 0),
  min_grams numeric(20,6) not null,
  max_grams numeric(20,6) not null,
  enabled boolean not null default false,
  legal_approval_reference text,
  check (max_grams >= min_grams),
  check (not enabled or legal_approval_reference is not null),
  created_at timestamptz not null default now()
);
create table public.reward_pools (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.staking_plans(id),
  funding_source text not null,
  funded_grams numeric(20,6) not null check (funded_grams >= 0),
  created_at timestamptz not null default now()
);
create index on public.reward_pools (plan_id);
create table public.staking_positions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  plan_id uuid not null references public.staking_plans(id),
  grams numeric(20,6) not null check (grams > 0),
  matures_at timestamptz not null,
  status text not null default 'active' check (status in ('active','completed','withdrawn')),
  created_at timestamptz not null default now()
);
create index on public.staking_positions (user_id);
create index on public.staking_positions (plan_id);
create table public.reward_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  position_id uuid not null references public.staking_positions(id),
  pool_id uuid not null references public.reward_pools(id),
  grams numeric(20,6) not null check (grams > 0),
  status text not null default 'calculated' check (status in ('calculated','approved','settled')),
  created_at timestamptz not null default now()
);
create index on public.reward_transactions (user_id);
create index on public.reward_transactions (position_id);
create index on public.reward_transactions (pool_id);
create table public.redemption_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  grams numeric(20,6) not null check (grams > 0),
  delivery_country text not null,
  status text not null default 'submitted' check (status in ('submitted','under_review','approved','processing','dispatched','delivered','rejected')),
  created_at timestamptz not null default now()
);
create index on public.redemption_requests (user_id);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id);
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  subject text not null check (char_length(subject) between 1 and 150),
  message text not null check (char_length(message) between 1 and 4000),
  status text not null default 'open' check (status in ('open','in_progress','closed')),
  created_at timestamptz not null default now()
);
create index on public.support_tickets (user_id);
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  action text not null,
  target text,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create table public.system_settings (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  value jsonb not null,
  created_at timestamptz not null default now()
);

-- Lock everything down, then grant back only what the website needs.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function public.has_role(public.staff_role[]) to authenticated;

alter table public.profiles enable row level security;
grant select on public.profiles to authenticated;
alter table public.user_roles enable row level security;
grant select on public.user_roles to authenticated;
alter table public.vaults enable row level security;
grant select on public.vaults to authenticated;
alter table public.gold_assets enable row level security;
grant select on public.gold_assets to authenticated;
alter table public.reserve_audits enable row level security;
grant select on public.reserve_audits to authenticated;
alter table public.gold_reserves enable row level security;
grant select on public.gold_reserves to authenticated;
alter table public.kyc_records enable row level security;
grant select on public.kyc_records to authenticated;
alter table public.wallets enable row level security;
grant select on public.wallets to authenticated;
alter table public.token_transactions enable row level security;
grant select on public.token_transactions to authenticated;
alter table public.buy_orders enable row level security;
grant select on public.buy_orders to authenticated;
alter table public.sell_orders enable row level security;
grant select on public.sell_orders to authenticated;
alter table public.payment_transactions enable row level security;
grant select on public.payment_transactions to authenticated;
alter table public.staking_plans enable row level security;
grant select on public.staking_plans to authenticated;
alter table public.reward_pools enable row level security;
grant select on public.reward_pools to authenticated;
alter table public.staking_positions enable row level security;
grant select on public.staking_positions to authenticated;
alter table public.reward_transactions enable row level security;
grant select on public.reward_transactions to authenticated;
alter table public.redemption_requests enable row level security;
grant select on public.redemption_requests to authenticated;
alter table public.notifications enable row level security;
grant select on public.notifications to authenticated;
alter table public.support_tickets enable row level security;
grant select on public.support_tickets to authenticated;
alter table public.audit_logs enable row level security;
grant select on public.audit_logs to authenticated;
alter table public.system_settings enable row level security;
grant select on public.system_settings to authenticated;

create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.has_role('super_admin','finance_admin','compliance_officer','kyc_officer','operations_manager','customer_support'));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid() and account_status = 'active') with check (id = auth.uid());
grant update (full_name, phone, country) on public.profiles to authenticated;

create policy user_roles_read on public.user_roles for select to authenticated
  using (user_id = auth.uid() or public.has_role('super_admin'));

create policy vaults_read on public.vaults for select to authenticated using (public.has_role('super_admin','finance_admin','operations_manager'));
create policy gold_assets_read on public.gold_assets for select to authenticated using (public.has_role('super_admin','finance_admin','operations_manager'));
create policy reserve_audits_read on public.reserve_audits for select to authenticated using (public.has_role('super_admin','finance_admin','compliance_officer'));
create policy gold_reserves_read on public.gold_reserves for select to authenticated using (public.has_role('super_admin','finance_admin','compliance_officer'));
create policy kyc_records_read on public.kyc_records for select to authenticated using (user_id = auth.uid() or public.has_role('super_admin','compliance_officer','kyc_officer'));
create policy wallets_read on public.wallets for select to authenticated using (user_id = auth.uid() or public.has_role('super_admin','finance_admin'));
create policy token_transactions_read on public.token_transactions for select to authenticated using (user_id = auth.uid() or public.has_role('super_admin','finance_admin','compliance_officer'));
create policy buy_orders_read on public.buy_orders for select to authenticated using (user_id = auth.uid() or public.has_role('super_admin','finance_admin','compliance_officer'));
create policy sell_orders_read on public.sell_orders for select to authenticated using (user_id = auth.uid() or public.has_role('super_admin','finance_admin','compliance_officer'));
create policy payment_transactions_read on public.payment_transactions for select to authenticated using (user_id = auth.uid() or public.has_role('super_admin','finance_admin'));
create policy staking_plans_read on public.staking_plans for select to authenticated using (public.has_role('super_admin','finance_admin'));
create policy reward_pools_read on public.reward_pools for select to authenticated using (public.has_role('super_admin','finance_admin'));
create policy staking_positions_read on public.staking_positions for select to authenticated using (user_id = auth.uid() or public.has_role('super_admin','finance_admin'));
create policy reward_transactions_read on public.reward_transactions for select to authenticated using (user_id = auth.uid() or public.has_role('super_admin','finance_admin'));
create policy redemption_requests_read on public.redemption_requests for select to authenticated using (user_id = auth.uid() or public.has_role('super_admin','operations_manager'));
create policy notifications_read on public.notifications for select to authenticated using (user_id = auth.uid() or public.has_role('super_admin','operations_manager','customer_support'));
create policy support_tickets_read on public.support_tickets for select to authenticated using (user_id = auth.uid() or public.has_role('super_admin','operations_manager','customer_support'));
create policy audit_logs_read on public.audit_logs for select to authenticated using (public.has_role('super_admin','compliance_officer'));
create policy system_settings_read on public.system_settings for select to authenticated using (public.has_role('super_admin'));

grant insert (user_id, subject, message) on public.support_tickets to authenticated;
create policy support_tickets_create on public.support_tickets for insert to authenticated
  with check (user_id = auth.uid());

-- Profile is created by the database at sign-up; nothing from sign-up data can grant a role.
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120), new.phone);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Audit records can be added, never changed or removed.
create function public.block_change() returns trigger language plpgsql set search_path = '' as $$
begin raise exception '% records are immutable', tg_table_name; end $$;
create trigger audit_logs_immutable before update or delete or truncate on public.audit_logs for each statement execute function public.block_change();

create function public.audit_role_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare r public.user_roles;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  insert into public.audit_logs (actor_id, action, target, details)
  values (auth.uid(), 'role_' || lower(tg_op), r.user_id::text, jsonb_build_object('role', r.role));
  return null;
end $$;
create trigger user_roles_audit after insert or update or delete on public.user_roles for each row execute function public.audit_role_change();

-- Only a super admin (with second factor) can change roles, and never their own.
create function public.set_user_role(target uuid, new_role public.staff_role, grant_it boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('super_admin') then raise exception 'not allowed'; end if;
  if target = auth.uid() then raise exception 'you cannot change your own roles'; end if;
  if grant_it then
    insert into public.user_roles (user_id, role, granted_by) values (target, new_role, auth.uid()) on conflict do nothing;
  else
    delete from public.user_roles where user_id = target and role = new_role;
  end if;
end $$;
revoke all on function public.set_user_role(uuid, public.staff_role, boolean) from public, anon;
grant execute on function public.set_user_role(uuid, public.staff_role, boolean) to authenticated;
revoke all on function public.handle_new_user(), public.block_change(), public.audit_role_change() from public, anon, authenticated;

-- A user who has turned on two-step verification cannot reach any data with the password alone.
create function public.mfa_ok() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified');
$$;
revoke all on function public.mfa_ok() from public, anon;
grant execute on function public.mfa_ok() to authenticated;
do $$ declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('create policy require_mfa on public.%I as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok())', t);
  end loop;
end $$;
