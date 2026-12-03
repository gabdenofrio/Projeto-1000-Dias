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

export default function App() {
  const { loading, userId } = useAuth();
  const location = useLocation();
  const { profile, loading: profileLoading, error } = useProfile();
  if (loading) return <Splash />;
  if (!userId) return <Login />;
  if (profileLoading) return <Splash />;
  if (error) return <Splash text={`Não foi possível carregar seus dados: ${(error as Error).message}`} />;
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
