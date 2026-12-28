import { useEffect, useState } from 'react';
import { supabase } from './supabase';

/** A completed purchase. It keeps the price paid and is the only thing that can be staked. */
export type Holding = { id: string; at: number; grams: number; price: number; stakedUntil?: number };
export type Portfolio = { holdings: Holding[]; owned: number; staked: number; free: number };

export function usePortfolio(userId?: string) {
  const [s, set] = useState<{ data?: Portfolio; error?: boolean }>({});
  useEffect(() => {
    if (!supabase || !userId) return;
    let live = true;
    void Promise.all([
      supabase.from('buy_orders').select('id,created_at,grams,price_aed_per_gram').eq('user_id', userId).eq('status', 'settled').order('created_at'),
      supabase.from('sell_orders').select('grams').eq('user_id', userId).not('status', 'in', '(cancelled,failed)'),
      supabase.from('staking_positions').select('buy_order_id,grams,matures_at').eq('user_id', userId).eq('status', 'active'),
    ]).then(([buy, sell, stake]) => {
      if (!live) return;
      if (buy.error || sell.error || stake.error) return set({ error: true });
      const holdings = buy.data.map((b) => {
        const st = stake.data.find((x) => x.buy_order_id === b.id);
        return { id: b.id as string, at: Date.parse(b.created_at), grams: Number(b.grams), price: Number(b.price_aed_per_gram), stakedUntil: st ? Date.parse(st.matures_at) : undefined };
      });
      const sum = (rows: { grams: unknown }[]) => rows.reduce((t, r) => t + Number(r.grams), 0);
      const owned = sum(buy.data) - sum(sell.data), staked = sum(stake.data);
      set({ data: { holdings, owned, staked, free: owned - staked } });
    });
    return () => { live = false; };
  }, [userId]);
  return s;
}
