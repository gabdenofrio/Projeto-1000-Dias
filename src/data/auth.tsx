import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './store';

interface AuthState {
  mode: 'supabase' | 'local';
  loading: boolean;
  userId: string | null;
  email: string | null;
  signOut: () => Promise<void>;
}
const Ctx = createContext<AuthState>({ mode: 'local', loading: true, userId: null, email: null, signOut: async () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(!!supabase);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const value: AuthState = supabase
    ? { mode: 'supabase', loading, userId: session?.user.id ?? null, email: session?.user.email ?? null, signOut: async () => { await supabase!.auth.signOut(); } }
    : { mode: 'local', loading: false, userId: 'local', email: null, signOut: async () => {} };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);
