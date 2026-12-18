import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, SUPABASE_TIMEOUT_MS } from './store';

interface AuthState {
  mode: 'supabase' | 'local';
  loading: boolean;
  /** Mensagem quando não foi possível falar com o Supabase ao abrir o app. */
  error: string | null;
  userId: string | null;
  email: string | null;
  signOut: () => Promise<void>;
}
const Ctx = createContext<AuthState>({ mode: 'local', loading: true, error: null, userId: null, email: null, signOut: async () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(!!supabase);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    // getSession pode tentar renovar o login no servidor; se o Supabase não responde, não deixamos o app esperar para sempre.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('O servidor de dados (Supabase) não respondeu a tempo.')), SUPABASE_TIMEOUT_MS + 5_000);
    });
    Promise.race([supabase.auth.getSession(), timeout])
      .then(({ data }) => setSession(data.session))
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => { clearTimeout(timer); setLoading(false); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const value: AuthState = supabase
    ? { mode: 'supabase', loading, error, userId: session?.user.id ?? null, email: session?.user.email ?? null, signOut: async () => { await supabase!.auth.signOut(); } }
    : { mode: 'local', loading: false, error: null, userId: 'local', email: null, signOut: async () => {} };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export const useAuth = () => useContext(Ctx);
