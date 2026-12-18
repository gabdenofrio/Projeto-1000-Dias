import clsx from 'clsx';
import { isValidElement, type ReactNode } from 'react';
import { Info } from 'lucide-react';

export const cx = clsx;

export function PageHeader({ eyebrow, title, subtitle, actions }: { eyebrow?: ReactNode; title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-1.5">{eyebrow}</div>}
        <h1 className="font-display text-[34px] leading-[1.05] tracking-tight md:text-[42px]">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-[15px] text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </header>
  );
}

export function Card({ title, action, children, className, pad = true }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; pad?: boolean }) {
  return (
    <section className={cx('card', pad && 'p-4 md:p-5', className)}>
      {(title || action) && (
        <div className={cx('mb-3 flex items-center justify-between gap-2', !pad && 'px-4 pt-4 md:px-5')}>
          {title && <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, accent, onClick }: { label: ReactNode; value: ReactNode; hint?: ReactNode; accent?: boolean; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag onClick={onClick} className={cx('card p-4 text-left', onClick && 'transition hover:border-ink/30')}>
      <div className="eyebrow">{label}</div>
      <div className={cx('mt-2 text-[28px] font-semibold leading-none tracking-tight tabular', accent && 'text-accent-strong')}>{value}</div>
      {hint && <div className="mt-2 text-xs text-muted">{hint}</div>}
    </Tag>
  );
}

export function Empty({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line p-6 text-center">
      <div className="text-[15px] font-medium">{title}</div>
      {children && <div className="mx-auto mt-1.5 max-w-md text-sm text-muted">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Note({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'warn' }) {
  return (
    <div className={cx('flex gap-2.5 rounded-xl px-3.5 py-3 text-sm',
      tone === 'accent' && 'bg-accent-soft text-ink', tone === 'neutral' && 'bg-raised text-muted', tone === 'warn' && 'bg-amber-500/10 text-ink')}>
      <Info size={16} className="mt-0.5 shrink-0 opacity-70" />
      <div>{children}</div>
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, size = 'md' }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; size?: 'sm' | 'md' }) {
  return (
    <div className="inline-flex max-w-full overflow-x-auto rounded-xl bg-raised p-1">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)}
          className={cx('whitespace-nowrap rounded-lg px-3 font-medium transition', size === 'sm' ? 'h-7 text-xs' : 'h-8 text-sm',
            value === o.value ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Escala 1–5 com descrição de cada nível. */
export function Scale({ value, onChange, labels, low = 'Baixo', high = 'Alto' }: { value: number | null | undefined; onChange: (v: number | null) => void; labels?: Record<string, string> | null; low?: string; high?: string }) {
  return (
    <div>
      <div className="grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" onClick={() => onChange(value === n ? null : n)} aria-pressed={value === n}
            title={labels?.[String(n)]}
            className={cx('h-10 rounded-xl border text-sm font-semibold tabular transition',
              value === n ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface text-muted hover:border-ink/30')}>
            {n}
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-faint">
        <span>{labels?.['1'] ?? low}</span>
        {value != null && labels?.[String(value)] && <span className="text-muted">{labels[String(value)]}</span>}
        <span>{labels?.['5'] ?? high}</span>
      </div>
    </div>
  );
}

/** Usa <label> só para campos nativos; grupos de botões (escalas, chips) ficam em <div role="group">,
 *  para que tocar no texto do rótulo não acione o primeiro botão. */
export function Field({ label, children, hint }: { label: ReactNode; children: ReactNode; hint?: ReactNode }) {
  const native = isValidElement(children) && typeof children.type === 'string' && ['input', 'select', 'textarea'].includes(children.type);
  const body = (
    <>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-faint">{hint}</span>}
    </>
  );
  return native ? <label className="block">{body}</label> : <div role="group" className="block">{body}</div>;
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="inline-flex items-center gap-2.5 text-sm">
      <span className={cx('relative h-6 w-10 rounded-full transition', checked ? 'bg-accent' : 'bg-line')}>
        <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition', checked ? 'left-[18px]' : 'left-0.5')} />
      </span>
      {label}
    </button>
  );
}

export function Ring({ value, size = 120, stroke = 10, label, sub }: { value: number | null; size?: number; stroke?: number; label?: ReactNode; sub?: ReactNode }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const v = value == null ? 0 : Math.max(0, Math.min(100, value));
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--line))" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgb(var(--accent))" strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} style={{ transition: 'stroke-dashoffset .6s ease' }} />
      </svg>
      <div className="absolute text-center">
        <div className="text-[26px] font-semibold leading-none tracking-tight tabular">{label ?? (value == null ? '—' : Math.round(value))}</div>
        {sub && <div className="mt-1 text-[11px] text-muted">{sub}</div>}
      </div>
    </div>
  );
}

export function Bar({ value, className }: { value: number | null; className?: string }) {
  return (
    <div className={cx('h-1.5 w-full overflow-hidden rounded-full bg-raised', className)}>
      <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${Math.max(0, Math.min(100, value ?? 0))}%` }} />
    </div>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" role="dialog" aria-modal="true">
      <button aria-label="Fechar" className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative max-h-[88vh] w-full overflow-y-auto rounded-t-3xl bg-surface p-5 pb-8 shadow-2xl md:max-w-lg md:rounded-3xl safe-bottom">
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line md:hidden" />
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold tracking-tight">{title}</h3>
          <button onClick={onClose} className="btn-ghost h-8 px-2 text-muted">Fechar</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export const pct = (v: number | null | undefined, digits = 0) => (v == null ? '—' : `${v.toFixed(digits)}%`);
export const num = (v: number | null | undefined, digits = 0) =>
  v == null ? '—' : v.toLocaleString('pt-BR', { maximumFractionDigits: digits, minimumFractionDigits: 0 });

export function Coverage({ coverage, threshold }: { coverage: number | null; threshold: number }) {
  if (coverage == null) return <span className="text-xs text-faint">sem itens aplicáveis</span>;
  const low = coverage * 100 < threshold;
  return (
    <span className={cx('text-xs', low ? 'text-amber-600 dark:text-amber-400' : 'text-muted')}>
      cobertura {Math.round(coverage * 100)}%{low && ' · poucos dados'}
    </span>
  );
}
