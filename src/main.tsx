import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './data/auth';
import { configError } from './data/store';
import App from './App';
import './index.css';

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: true, retry: 1 } } });

function Problem({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-bg p-6 text-ink">
      <div className="max-w-sm space-y-3">
        <h1 className="text-lg font-semibold">{title}</h1>
        <p className="text-sm text-muted break-words">{detail}</p>
        <button className="btn-primary h-10 px-4" onClick={() => location.reload()}>Recarregar</button>
      </div>
    </div>
  );
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error(error); }
  render() {
    return this.state.error
      ? <Problem title="Algo deu errado ao abrir o app" detail={this.state.error.message} />
      : this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {configError ? (
      <Problem title="Configuração do Supabase incompleta" detail={`${configError} Corrija em Vercel → Settings → Environment Variables e faça Redeploy.`} />
    ) : (
      <ErrorBoundary>
        <QueryClientProvider client={qc}>
          <AuthProvider>
            <BrowserRouter>
              <App />
            </BrowserRouter>
          </AuthProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    )}
  </React.StrictMode>,
);
