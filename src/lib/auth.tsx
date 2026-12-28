import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

export const STAFF_ROLES = ['super_admin', 'finance_admin', 'compliance_officer', 'kyc_officer', 'operations_manager', 'customer_support'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

type Auth = { loading: boolean; session: Session | null; needsMfa: boolean; refresh: () => Promise<void> };
const Ctx = createContext<Auth>({ loading: false, session: null, needsMfa: false, refresh: async () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState({ loading: !!supabase, session: null as Session | null, needsMfa: false });
  const refresh = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.auth.getSession();
    let needsMfa = false;
    if (data.session) {
      const aal = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      // Fail closed: if the level cannot be read, ask for the second factor.
      needsMfa = !!aal.error || (aal.data.nextLevel === 'aal2' && aal.data.currentLevel !== 'aal2');
    }
    setState({ loading: false, session: data.session, needsMfa });
  }, []);
  useEffect(() => {
    if (!supabase) return;
    void refresh();
    // Deferred: calling Supabase inside this callback can deadlock the client.
    const { data } = supabase.auth.onAuthStateChange(() => { setTimeout(() => void refresh(), 0); });
    return () => data.subscription.unsubscribe();
  }, [refresh]);
  return <Ctx.Provider value={{ ...state, refresh }}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);
