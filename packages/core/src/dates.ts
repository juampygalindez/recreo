import type { Term } from './model.ts';
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MONTHS_LONG = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];
const DAYS_LONG = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const pad = (n: number) => String(n).padStart(2, '0');
/** Calendar day in the device's own time zone, never UTC. */
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const utc = (iso: string) => Date.parse(iso + 'T00:00:00Z');
export const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / 864e5);
export const addDays = (iso: string, n: number) => new Date(utc(iso) + n * 864e5).toISOString().slice(0, 10);
export const weekday = (iso: string) => new Date(utc(iso)).getUTCDay();
export const monthDays = (ym: string) => {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};
export const addMonths = (ym: string, n: number) => {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};
export const shortDate = (iso?: string) => (iso ? `${+iso.slice(8)} ${MONTHS[+iso.slice(5, 7) - 1]}` : 'sin fecha');
export const longDate = (iso: string) => `${DAYS_LONG[weekday(iso)]} ${+iso.slice(8)} de ${MONTHS_LONG[+iso.slice(5, 7) - 1]}`;
export const monthName = (ym: string) => `${MONTHS_LONG[+ym.slice(5, 7) - 1]} de ${ym.slice(0, 4)}`;
export const weekdayLong = (d: number) => DAYS_LONG[d]!;
export const weekdayShort = (d: number) => ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá'][d]!;
export function relative(iso: string, today: string) {
  const d = daysBetween(today, iso);
  return d < -1 ? `hace ${-d} días` : d === -1 ? 'ayer' : d === 0 ? 'hoy' : d === 1 ? 'mañana' : `en ${d} días`;
}
export const minutes = (h: string) => {
  const [a, b] = h.split(':').map(Number) as [number, number];
  return a * 60 + b;
};
/** Never past midnight: a class ends on the day it starts. */
export const addMinutes = (h: string, n: number) => {
  const t = Math.min(1439, minutes(h) + n);
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
};
export const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
/** Starting point for a new school. From mid December on, it is about next year. */
export function defaultTerms(count: number, today: string): Term[] {
  const y = +today.slice(0, 4) + (today.slice(5) > '12-15' ? 1 : 0);
  const plan =
    count === 3
      ? [
          ['1er trimestre', '03-09', '05-29'],
          ['2° trimestre', '06-01', '09-11'],
          ['3er trimestre', '09-14', '12-04'],
        ]
      : [
          ['1er cuatrimestre', '03-09', '07-17'],
          ['2° cuatrimestre', '08-03', '12-01'],
        ];
  return plan.map(([name, from, to]) => ({ name: name!, from: `${y}-${from}`, to: `${y}-${to}`, remind: 3 }));
}
