import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './data/auth';
import { useProfile } from './data/hooks';
import { Layout } from './components/Layout';
import Login from './pages/Login';
import Onboarding from './pages/Onboarding';
import Today from './pages/Today';
import Checkin, { useCheckinDone } from './pages/Checkin';
import { todayISO } from './lib/dates';
import Dashboard from './pages/Dashboard';
import AreaPage from './pages/Area';
import Agenda from './pages/Agenda';
import Journal from './pages/Journal';
import Experiments from './pages/Experiments';
import Reviews from './pages/Reviews';
import Goals from './pages/Goals';
import Settings from './pages/Settings';

function Splash({ text = 'Carregando…' }: { text?: string }) {
  return <div className="grid h-full min-h-screen place-items-center text-sm text-muted">{text}</div>;
}

/** Apaga a sessão do Supabase guardada no aparelho (às vezes um login antigo trava a renovação) e recarrega. */
function resetLogin() {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith('sb-')) localStorage.removeItem(k);
  } catch { /* ignore */ }
  location.reload();
}

/** Tela de erro de conexão, com o que fazer e um botão para tentar de novo (nunca um "Carregando…" eterno). */
function ConnectionProblem({ detail }: { detail: string }) {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center p-6">
      <div className="max-w-sm space-y-3">
        <h1 className="text-lg font-semibold">Não foi possível carregar seus dados</h1>
        <p className="text-sm text-muted break-words">{detail}</p>
        <p className="text-sm text-muted">
          Confira sua internet. Se ela estiver ok, o banco de dados pode estar pausado: o plano gratuito do Supabase pausa
          o projeto depois de alguns dias sem uso. Entre em supabase.com/dashboard, abra o projeto e clique em
          “Restore project”. Seus dados continuam guardados.
        </p>
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary h-10 px-4" onClick={() => location.reload()}>Tentar de novo</button>
          <button className="h-10 px-4 text-sm text-muted underline" onClick={resetLogin}>Sair e entrar de novo</button>
        </div>
        <p className="text-xs text-muted">“Sair e entrar de novo” apaga só o login guardado neste aparelho; seus dados ficam no servidor.</p>
      </div>
    </div>
  );
}

export default function App() {
  const { loading, userId, error: authError } = useAuth();
  const location = useLocation();
  const { profile, loading: profileLoading, error } = useProfile();
  if (loading) return <Splash />;
  if (authError) return <ConnectionProblem detail={authError} />;
  if (!userId) return <Login />;
  if (profileLoading) return <Splash />;
  if (error) return <ConnectionProblem detail={(error as Error).message} />;
  if (!profile?.onboarding_completed_at) return <Onboarding />;
  return (
    <Layout>
      <OpenCheckinFirst />
      <Routes>
        <Route path="/checkin" element={<Checkin key={location.search} />} />
        <Route path="/" element={<Today key={location.search} />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/area/:slug" element={<AreaPage />} />
        <Route path="/agenda" element={<Agenda />} />
        <Route path="/diario" element={<Journal />} />
        <Route path="/experimentos" element={<Experiments />} />
        <Route path="/revisoes" element={<Reviews />} />
        <Route path="/metas" element={<Goals />} />
        <Route path="/configuracoes" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}

/** Ao abrir o app, se o check-in de hoje ainda não foi feito, começa por ele (uma vez por sessão). */
function OpenCheckinFirst() {
  const { done, loading } = useCheckinDone(todayISO());
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (loading) return;
    let seen = false;
    try { seen = sessionStorage.getItem('p1000-checkin-redirect') === '1'; sessionStorage.setItem('p1000-checkin-redirect', '1'); } catch { /* ignore */ }
    if (!seen && !done && location.pathname === '/' && !location.search) navigate('/checkin', { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);
  return null;
}
