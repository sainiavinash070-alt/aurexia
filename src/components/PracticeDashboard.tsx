import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { aed, useGoldPrice } from '../lib/price';
import { supabase } from '../lib/supabase';
import { vaed, vg, when } from './Practice';

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export type Overview = { price: { price: number; price_at: string } | null; totals: Row; users: Row[]; orders: Row[]; stakes: Row[]; records: Row[]; notes: Row[]; rewards: number };
export type View = 'Dashboard' | 'Users' | 'Orders' | 'Stakes';

/** Every admin section starts the same way: its name, a Practice mark and one plain line of help. */
export function Section({ title, help, practice = true, children }: { title: string; help: string; practice?: boolean; children: ReactNode }) {
  return (
    <div className="section">
      <h2>{title} {practice && <span className="badge">PRACTICE · virtual</span>}</h2>
      <p className="help">{help}</p>
      {children}
    </div>
  );
}

export function useOverview() {
  const [state, set] = useState<{ data?: Overview; error?: string }>({});
  const load = useCallback(() => {
    void supabase!.rpc('practice_admin_overview').then(({ data, error }) => set(data?.totals ? { data: data as Overview }
      : { error: /could not find the function|schema cache/i.test(error?.message ?? '') ? 'update' : error?.message ?? 'Could not load.' }));
  }, []);
  useEffect(load, [load]);
  return { ...state, load };
}

const Grid = ({ head, rows, empty }: { head: string[]; rows: ReactNode[][]; empty: string }) => !rows.length ? <p className="muted">{empty}</p> : (
  <div className="card scroll"><table><thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table></div>
);
const who = (r: Row) => r.full_name || `User ${String(r.user_id).slice(0, 8)}`;

function PriceStatus({ server }: { server?: Overview['price'] }) {
  const live = useGoldPrice();
  return (
    <div className="card">
      <p className="muted">Gold price status</p>
      {server ? <><p className="big">{aed(Number(server.price))} / g</p><p className="ok">Working · orders use this price · {when(server.price_at)}</p></>
        : server === null ? <p className="error">The price for practice orders is unavailable. Orders wait until it returns.</p>
        : <p>{live.price ? `Website price: ${aed(live.price)} / g` : live.status === 'unavailable' ? 'Website price is unavailable.' : 'Loading price…'}</p>}
    </div>
  );
}

export default function PracticeDashboard({ view, overview, accounts }: { view: View; overview: ReturnType<typeof useOverview>; accounts?: number }) {
  const { data, error, load } = overview;
  const notice = error === 'update'
    ? <div className="draft">Sab users ki practice activity dekhne ke liye Supabase mein <code>20270103000000_practice_admin.sql</code> ek baar chalayein, phir Refresh dabayein.</div>
    : error ? <p className="error">{error}</p> : !data ? <p className="muted">Loading…</p> : null;
  const refresh = <button className="btn ghost small" onClick={load}>Refresh</button>;

  if (view === 'Users') return (
    <Section title="Practice users" help="Jin logon ne practice shuru ki hai, unka virtual balance aur gold yahan dikhta hai.">
      {notice ?? <Grid head={['Name', 'Balance', 'Gold held', 'Orders', 'Active stakes', 'Started']} empty="Abhi kisi ne practice shuru nahi ki."
        rows={data!.users.map((u) => [who(u), vaed(u.balance_aed), vg(u.grams), u.orders, u.stakes, when(u.created_at)])} />}
      {refresh}
    </Section>
  );
  if (view === 'Orders') return (
    <Section title="Virtual orders" help="Users ke practice buy, sell aur reward; yeh sirf dekhne ke liye hai, kuch approve nahi karna.">
      {notice ?? <Grid head={['Date', 'Name', 'Type', 'Gold', 'Price per gram', 'Amount']} empty="Abhi koi practice order nahi hai."
        rows={data!.orders.map((o) => [when(o.created_at), who(o), o.side, vg(o.grams), vaed(o.unit_price), vaed(o.total)])} />}
      {refresh}
    </Section>
  );
  if (view === 'Stakes') return (
    <Section title="Virtual stakes" help="Kis user ka kitna practice gold kab tak lock hai; lock date se pehle koi nahi nikal sakta.">
      {notice ?? <Grid head={['Name', 'Plan', 'Gold', 'Started', 'Unlocks', 'Status']} empty="Abhi koi practice stake nahi hai."
        rows={data!.stakes.map((k) => [who(k), k.plan_name, vg(k.grams), when(k.created_at), when(k.unlocks_at), k.released_at ? 'Released' : new Date(k.unlocks_at) > new Date() ? 'Locked' : 'Ready to release'])} />}
      {refresh}
    </Section>
  );
  const t = data?.totals;
  const stats: [string, string | number][] = [
    ['Registered accounts', accounts ?? '—'], ['Practice users', t?.users ?? '—'],
    ['Virtual buys', t ? `${t.buys} · ${vaed(t.buy_aed)}` : '—'], ['Virtual sells', t ? `${t.sells} · ${vaed(t.sell_aed)}` : '—'],
    ['Practice gold held', t ? vg(t.grams) : '—'], ['Active stakes', t ? `${t.stakes} · ${vg(t.staked_grams)}` : '—'],
    ['Virtual balance left', t ? vaed(t.balance) : '—'], ['Virtual fees and tax', t ? vaed(t.fees) : '—'],
  ];
  return (
    <Section title="Practice dashboard" help="Poori practice ka hisaab ek jagah; asli paisa ya asli gold kuch nahi hai.">
      {notice}
      <div className="grid stats">{stats.map(([label, value]) => <div className="card" key={label}><p className="muted">{label}</p><p className="big">{value}</p></div>)}</div>
      <PriceStatus server={data ? data.price : undefined} />
      {refresh}
    </Section>
  );
}
