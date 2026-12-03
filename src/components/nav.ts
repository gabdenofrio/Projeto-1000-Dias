import {
  BookOpen, Briefcase, ClipboardPen, CalendarDays, ClipboardCheck, FlaskConical, HeartPulse, Hourglass, LayoutDashboard, Leaf, Megaphone,
  NotebookPen, Settings, Sparkles, Sun, Target, TrendingUp, Users, type LucideIcon,
} from 'lucide-react';

export interface NavItem { to: string; label: string; icon: LucideIcon; group: 'main' | 'areas' | 'tools' }
export const NAV: NavItem[] = [
  { to: '/checkin', label: 'Check-in do dia', icon: ClipboardPen, group: 'main' },
  { to: '/', label: 'Hoje', icon: Sun, group: 'main' },
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, group: 'main' },
  { to: '/area/saude', label: 'Saúde e condicionamento', icon: HeartPulse, group: 'areas' },
  { to: '/area/marca', label: 'Marca pessoal e conteúdo', icon: Megaphone, group: 'areas' },
  { to: '/area/negocio', label: 'Negócio digital e finanças', icon: TrendingUp, group: 'areas' },
  { to: '/area/intelectual', label: 'Desenvolvimento intelectual', icon: BookOpen, group: 'areas' },
  { to: '/area/imagem', label: 'Imagem e autoestima', icon: Sparkles, group: 'areas' },
  { to: '/area/familia', label: 'Família e relacionamento', icon: Users, group: 'areas' },
  { to: '/area/carreira', label: 'Carreira', icon: Briefcase, group: 'areas' },
  { to: '/area/emocional', label: 'Saúde emocional', icon: Leaf, group: 'areas' },
  { to: '/area/tempo', label: 'Gestão do tempo', icon: Hourglass, group: 'areas' },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays, group: 'tools' },
  { to: '/diario', label: 'Diário pessoal', icon: NotebookPen, group: 'tools' },
  { to: '/experimentos', label: 'Experimentos', icon: FlaskConical, group: 'tools' },
  { to: '/revisoes', label: 'Revisões e planejamento', icon: ClipboardCheck, group: 'tools' },
  { to: '/metas', label: 'Metas', icon: Target, group: 'tools' },
  { to: '/configuracoes', label: 'Integrações e configurações', icon: Settings, group: 'tools' },
];
export const BOTTOM = ['/checkin', '/', '/dashboard', '/diario'];
