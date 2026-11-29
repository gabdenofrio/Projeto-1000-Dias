// Datas sempre como string ISO 'YYYY-MM-DD' no fuso America/Sao_Paulo.
export const TZ = 'America/Sao_Paulo';
export const PROJECT_DAYS = 1000;

const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const hm = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });

export function todayISO(now: Date = new Date()): string {
  return ymd.format(now);
}
export function nowTimeHM(now: Date = new Date()): string {
  return hm.format(now);
}
function toUTC(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}
function fromUTC(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}
export function addDays(iso: string, n: number): string {
  return fromUTC(toUTC(iso) + n * 86400000);
}
export function diffDays(a: string, b: string): number {
  return Math.round((toUTC(a) - toUTC(b)) / 86400000);
}
/** 0 = domingo … 6 = sábado */
export function weekday(iso: string): number {
  return new Date(toUTC(iso)).getUTCDay();
}
/** Semanas começam na segunda-feira. */
export function weekStart(iso: string): string {
  const wd = weekday(iso);
  return addDays(iso, wd === 0 ? -6 : 1 - wd);
}
export function monthStart(iso: string): string {
  return iso.slice(0, 8) + '01';
}
export function monthEnd(iso: string): string {
  const [y, m] = iso.split('-').map(Number);
  return fromUTC(Date.UTC(y, m, 0));
}
export function rangeDays(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
export function projectDay(start: string, date: string): number {
  return diffDays(date, start) + 1;
}
export function projectEnd(start: string): string {
  return addDays(start, PROJECT_DAYS - 1);
}
export function clampToProject(start: string, date: string): string {
  const end = projectEnd(start);
  return date < start ? start : date > end ? end : date;
}

const longFmt = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const shortFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', timeZone: 'UTC' });
const fullFmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
const monthFmt = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const fmtLong = (iso: string) => cap(longFmt.format(new Date(toUTC(iso))));
export const fmtShort = (iso: string) => shortFmt.format(new Date(toUTC(iso))).replace('.', '');
export const fmtFull = (iso: string) => fullFmt.format(new Date(toUTC(iso)));
export const fmtMonth = (iso: string) => cap(monthFmt.format(new Date(toUTC(iso))));
export const WEEKDAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const WEEKDAYS_LONG = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

export function timeToMin(t?: string | null): number | null {
  if (!t) return null;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
}
export function minToTime(min: number): string {
  const h = Math.floor(min / 60) % 24, m = Math.round(min % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
export const hhmm = (t?: string | null) => (t ? t.slice(0, 5) : '');
