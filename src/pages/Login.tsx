import { useState } from 'react';
import { supabase } from '@/data/store';
import { Segmented } from '@/components/ui';

export default function Login() {
  const [mode, setMode] = useState<'senha' | 'link' | 'criar'>('senha');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true); setMsg(null);
    try {
      if (mode === 'senha') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === 'criar') {
        const { error, data } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
        if (error) throw error;
        if (!data.session) setMsg({ tone: 'ok', text: 'Conta criada. Confirme pelo link enviado ao seu e-mail.' });
      } else {
        const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } });
        if (error) throw error;
        setMsg({ tone: 'ok', text: 'Enviamos um link de acesso para o seu e-mail.' });
      }
    } catch (err) {
      setMsg({ tone: 'err', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-5 safe-top">
      <div className="w-full max-w-sm">
        <div className="mb-8">
          <div className="mb-6 grid h-12 w-12 place-items-center rounded-2xl bg-ink text-sm font-bold text-bg">1000</div>
          <h1 className="font-display text-[40px] leading-none tracking-tight">Projeto 1000</h1>
          <p className="mt-3 text-[15px] text-muted">Usar dados para construir uma vida melhor, e não transformar a vida em uma obrigação de performar.</p>
        </div>
        <Segmented value={mode} onChange={setMode} options={[{ value: 'senha', label: 'Entrar' }, { value: 'link', label: 'Link por e-mail' }, { value: 'criar', label: 'Criar conta' }]} />
        <form onSubmit={submit} className="mt-5 space-y-3">
          <input className="input" type="email" required autoComplete="email" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} />
          {mode !== 'link' && (
            <input className="input" type="password" required minLength={8} autoComplete={mode === 'criar' ? 'new-password' : 'current-password'}
              placeholder="Senha (mín. 8 caracteres)" value={password} onChange={(e) => setPassword(e.target.value)} />
          )}
          <button className="btn-primary h-11 w-full" disabled={busy}>
            {busy ? 'Aguarde…' : mode === 'senha' ? 'Entrar' : mode === 'link' ? 'Enviar link' : 'Criar conta'}
          </button>
          {msg && <p className={msg.tone === 'err' ? 'text-sm text-red-500' : 'text-sm text-muted'}>{msg.text}</p>}
        </form>
      </div>
    </div>
  );
}
