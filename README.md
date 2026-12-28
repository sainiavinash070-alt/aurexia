# AUREXIA — phase 1

Public website plus account, dashboard and admin foundations. Live gold price in AED is indicative only (gold-api.com; history from the CC0 exchange-api).

**AURG is not on sale and nothing is backed by gold today.** No payments, minting, staking, redemption, wallet, KYC, dealing-price or reserve service is connected.

## Switch on accounts (Supabase)
1. Create a project at supabase.com.
2. SQL Editor: run `supabase/migrations/20261229000000_init.sql` once (new project only; review by hand against any existing database), then `supabase/migrations/20261230000000_phase2.sql` once, then `supabase/migrations/20261231000000_holdings_staking.sql` once, then `supabase/migrations/20270101000000_fees.sql` once, then `supabase/migrations/20270102000000_practice.sql` once (Practice mode, virtual only).
3. Authentication > URL Configuration: set Site URL to the live website address and add `<site>/login` and `<site>/reset-password` (and `<site>/**`) as redirect URLs.
4. Authentication: keep "Confirm email" on, set minimum password length 10, enable TOTP MFA, and set up your own SMTP sender before real users.
5. GitHub repo > Settings > Secrets and variables > Actions > **Variables**: add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the public anon key, never service_role). Then Actions > run "Test and publish website".

## First super admin
Register on the website, then in the Supabase SQL Editor (use your own email):
```sql
insert into public.user_roles (user_id, role) select id, 'super_admin' from auth.users where email = 'you@example.com';
```
Sign in, turn on two-step verification on the dashboard, then open `/master-admin`.
The admin area has its own sign-in at `/master-admin`. Further roles and the fees are managed there.

## Develop
`npm ci` · `npm run dev` · `npm run build` (includes type check) · `npm run test:db`.
`tests/ui.py` checks the sign-in screens against a stub, not a real Supabase project.

## Merging with existing code
Pages in `src/pages`, shared parts in `src/components`, Supabase access in `src/lib`, SQL in `supabase/migrations`.
