import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './data/auth';
import { useProfile } from './data/hooks';
import { Layout } from './components/Layout';
import Login from './pages/Login';
import Onboarding from './pages/Onboarding';
import Today from './pages/Today';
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
      <Routes>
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
