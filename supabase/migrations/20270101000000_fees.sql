-- AUREXIA: fees and deductions. Run ONCE, after the earlier files. It deletes no data and sets no rates.
begin;

create table public.fee_schedules (
  kind text primary key check (kind in ('buy','sell','withdraw')),
  spread_pct numeric(7,4) not null check (spread_pct >= 0 and spread_pct <= 50),
  fee_pct numeric(7,4) not null check (fee_pct >= 0 and fee_pct <= 50),
  fee_aed numeric(12,2) not null check (fee_aed >= 0),
  tax_pct numeric(7,4) not null check (tax_pct >= 0 and tax_pct <= 50),
  tax_on text not null check (tax_on in ('charges','value')),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  check (kind <> 'withdraw' or spread_pct = 0)
);
alter table public.fee_schedules enable row level security;
revoke all on public.fee_schedules from anon, authenticated;
grant select on public.fee_schedules to authenticated;
create policy fee_schedules_read on public.fee_schedules for select to authenticated using (public.has_role('super_admin','finance_admin'));
create policy require_mfa on public.fee_schedules as restrictive for all to authenticated using (public.mfa_ok()) with check (public.mfa_ok());

create function public.audit_fee_change() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_logs (actor_id, action, target, details)
  values (auth.uid(), 'fees_' || lower(tg_op), coalesce(new.kind, old.kind),
          jsonb_build_object('before', case when tg_op <> 'INSERT' then to_jsonb(old) end, 'after', case when tg_op <> 'DELETE' then to_jsonb(new) end));
  return null;
end $$;
create trigger fee_schedules_audit after insert or update or delete on public.fee_schedules for each row execute function public.audit_fee_change();

create function public.admin_save_fees(p_kind text, p_spread numeric, p_fee_pct numeric, p_fee_aed numeric, p_tax_pct numeric, p_tax_on text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('super_admin','finance_admin') then raise exception 'not allowed'; end if;
  insert into public.fee_schedules (kind, spread_pct, fee_pct, fee_aed, tax_pct, tax_on, updated_at, updated_by)
  values (p_kind, p_spread, p_fee_pct, p_fee_aed, p_tax_pct, p_tax_on, now(), auth.uid())
  on conflict (kind) do update set spread_pct = excluded.spread_pct, fee_pct = excluded.fee_pct, fee_aed = excluded.fee_aed,
    tax_pct = excluded.tax_pct, tax_on = excluded.tax_on, updated_at = now(), updated_by = auth.uid();
end $$;

create function public.admin_clear_fees(p_kind text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_role('super_admin','finance_admin') then raise exception 'not allowed'; end if;
  delete from public.fee_schedules where kind = p_kind;
end $$;

-- The one place the calculation lives. buy: p_amount is AED paid. sell: grams. withdraw: AED.
-- Returns null when no fees have been set. p_price (AED per gram) is for estimates only.
create function public.fee_quote(p_kind text, p_amount numeric, p_price numeric)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s public.fee_schedules; f numeric; t numeric; unit numeric; value numeric; fee numeric; tax numeric; result numeric; grams numeric;
begin
  if p_amount is null or p_amount <= 0 or p_amount > 1000000000 or p_price is null or p_price <= 0 then raise exception 'invalid amount'; end if;
  select * into s from public.fee_schedules where kind = p_kind;
  if not found then return null; end if;
  f := s.fee_pct / 100; t := s.tax_pct / 100;
  unit := round(p_price * case p_kind when 'buy' then 1 + s.spread_pct / 100 when 'sell' then 1 - s.spread_pct / 100 else 1 end, 4);
  if p_kind = 'buy' then
    value := case s.tax_on when 'value' then (p_amount / (1 + t) - s.fee_aed) / (1 + f)
                           else (p_amount - s.fee_aed * (1 + t)) / (1 + f * (1 + t)) end;
    value := round(value, 2);
    fee := round(value * f + s.fee_aed, 2);
    tax := p_amount - value - fee;          -- the lines always add up to the amount paid
    grams := trunc(value / unit, 6);
    result := p_amount;
    if value <= 0 then return jsonb_build_object('too_small', true); end if;
  else
    value := round(case p_kind when 'sell' then p_amount * unit else p_amount end, 2);
    fee := round(value * f + s.fee_aed, 2);
    tax := round(t * case s.tax_on when 'value' then value else fee end, 2);
    result := value - fee - tax;
    grams := case p_kind when 'sell' then p_amount end;
    if result <= 0 then return jsonb_build_object('too_small', true); end if;
  end if;
  return jsonb_build_object('unit_price', unit, 'spread_pct', s.spread_pct, 'value', value, 'fee', fee, 'fee_pct', s.fee_pct,
    'fee_aed', s.fee_aed, 'tax', tax, 'tax_pct', s.tax_pct, 'tax_on', s.tax_on, 'total', result, 'grams', grams);
end $$;

revoke all on function public.audit_fee_change(), public.admin_save_fees(text,numeric,numeric,numeric,numeric,text), public.admin_clear_fees(text), public.fee_quote(text,numeric,numeric) from public, anon, authenticated;
grant execute on function public.admin_save_fees(text,numeric,numeric,numeric,numeric,text), public.admin_clear_fees(text) to authenticated;
grant execute on function public.fee_quote(text,numeric,numeric) to anon, authenticated;

commit;
