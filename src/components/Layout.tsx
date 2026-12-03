import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Menu, Moon, PanelLeftClose, PanelLeftOpen, Sun as SunIcon } from 'lucide-react';
import { BOTTOM, NAV } from './nav';
import { cx, Sheet } from './ui';
import { useAuth } from '@/data/auth';

export function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    try { localStorage.setItem('p1000-theme', next ? 'dark' : 'light'); } catch { /* ignore */ }
  };
  return { dark, toggle };
}

function Logo({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid h-8 w-8 place-items-center rounded-[10px] bg-ink text-[11px] font-bold tracking-tight text-bg">
        <span>1000</span>
      </div>
      {!compact && <span className="text-[15px] font-semibold tracking-tight">Projeto 1000</span>}
    </div>
  );
}

function NavList({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const groups: { key: 'main' | 'areas' | 'tools'; label: string }[] = [
    { key: 'main', label: '' }, { key: 'areas', label: 'Áreas da vida' }, { key: 'tools', label: 'Ferramentas' },
  ];
  return (
    <nav className="space-y-5">
      {groups.map((g) => (
        <div key={g.key}>
          {g.label && !collapsed && <div className="eyebrow mb-1.5 px-3">{g.label}</div>}
          <ul className="space-y-0.5">
            {NAV.filter((n) => n.group === g.key).map((n) => (
              <li key={n.to}>
                <NavLink to={n.to} end={n.to === '/'} onClick={onNavigate} title={collapsed ? n.label : undefined}
                  className={({ isActive }) => cx('flex items-center gap-3 rounded-xl px-3 py-2 text-[14px] transition',
                    isActive ? 'bg-raised font-medium text-ink' : 'text-muted hover:bg-raised/60 hover:text-ink', collapsed && 'justify-center px-0')}>
                  <n.icon size={17} strokeWidth={1.8} className="shrink-0" />
                  {!collapsed && <span className="truncate">{n.label}</span>}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('p1000-sidebar') === '1');
  const [more, setMore] = useState(false);
  const { dark, toggle } = useTheme();
  const { mode } = useAuth();
  const loc = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  useEffect(() => { try { localStorage.setItem('p1000-sidebar', collapsed ? '1' : '0'); } catch { /* ignore */ } }, [collapsed]);

  return (
    <div className="min-h-full md:flex">
      <aside className={cx('sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-surface/60 px-3 py-4 md:flex', collapsed ? 'w-[68px]' : 'w-[260px]')}>
        <div className={cx('mb-6 flex items-center', collapsed ? 'justify-center' : 'justify-between px-2')}>
          <Logo compact={collapsed} />
          {!collapsed && (
            <button className="btn-ghost h-8 px-2 text-muted" onClick={() => setCollapsed(true)} aria-label="Recolher menu"><PanelLeftClose size={17} /></button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto"><NavList collapsed={collapsed} /></div>
        <div className={cx('mt-3 flex gap-1 border-t border-line pt-3', collapsed ? 'flex-col items-center' : '')}>
          {collapsed && <button className="btn-ghost h-9 px-2 text-muted" onClick={() => setCollapsed(false)} aria-label="Expandir menu"><PanelLeftOpen size={17} /></button>}
          <button className="btn-ghost h-9 px-2 text-muted" onClick={toggle} aria-label="Alternar tema">{dark ? <SunIcon size={17} /> : <Moon size={17} />}</button>
        </div>
      </aside>

      <div className="min-w-0 flex-1 overflow-x-clip">
        {mode === 'local' && (
          <div className="border-b border-line bg-amber-500/10 px-4 py-2 text-center text-xs text-muted safe-top">
            Modo local: os dados ficam só neste navegador até o Supabase ser configurado.
          </div>
        )}
        <div className="flex items-center justify-between px-4 pb-1 pt-3 md:hidden safe-top">
          <Logo />
          <button className="btn-ghost h-9 px-2 text-muted" onClick={toggle} aria-label="Alternar tema">{dark ? <SunIcon size={18} /> : <Moon size={18} />}</button>
        </div>
        <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-4 md:px-8 md:pb-12 md:pt-8">{children}</main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/90 backdrop-blur-xl md:hidden safe-bottom">
        <ul className="grid grid-cols-5">
          {BOTTOM.map((to) => {
            const n = NAV.find((x) => x.to === to)!;
            const label = to === '/revisoes' ? 'Revisões' : to === '/diario' ? 'Diário' : to === '/checkin' ? 'Check-in' : n.label;
            return (
              <li key={to}>
                <NavLink to={to} end={to === '/'} className={({ isActive }) => cx('flex flex-col items-center gap-1 pb-1 pt-2.5 text-[10.5px]', isActive ? 'text-ink' : 'text-faint')}>
                  {({ isActive }) => (<><n.icon size={21} strokeWidth={isActive ? 2.2 : 1.7} /><span>{label}</span></>)}
                </NavLink>
              </li>
            );
          })}
          <li>
            <button onClick={() => setMore(true)} className="flex w-full flex-col items-center gap-1 pb-1 pt-2.5 text-[10.5px] text-faint">
              <Menu size={21} strokeWidth={1.7} /><span>Mais</span>
            </button>
          </li>
        </ul>
      </nav>
      <Sheet open={more} onClose={() => setMore(false)} title="Navegação">
        <NavList onNavigate={() => setMore(false)} />
      </Sheet>
    </div>
  );
}
