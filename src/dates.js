// Utilidades de fechas. Todas las fechas son cadenas locales 'YYYY-MM-DD'.
const pad = (n) => String(n).padStart(2, '0');
export const toStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
export const todayStr = () => toStr(new Date());
export const addDays = (s, n) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return toStr(d);
};
/** a - b en días */
export const diffDays = (a, b) => Math.round((parse(a) - parse(b)) / 864e5);
/** 1 = lunes ... 7 = domingo */
export const dow = (s) => {
  const x = parse(s).getDay();
  return x === 0 ? 7 : x;
};
export const mondayOf = (s) => addDays(s, 1 - dow(s));
export const monthOf = (s) => s.slice(0, 7) + '-01';
export const addMonths = (s, n) => {
  const d = parse(monthOf(s));
  d.setMonth(d.getMonth() + n);
  return toStr(d);
};
// wd: días laborables [1..7]; wd.off(s) opcional marca días libres (vacaciones, festivos)
export const isWork = (s, wd) => (!wd || !wd.length || wd.includes(dow(s))) && !(wd && wd.off && wd.off(s));
export const nextWork = (s, wd) => {
  let x = addDays(s, 1);
  for (let i = 0; i < 14 && !isWork(x, wd); i++) x = addDays(x, 1);
  return x;
};
export const workOnOrAfter = (s, wd) => (isWork(s, wd) ? s : nextWork(s, wd));
export const addWork = (s, n, wd) => {
  if (!wd || !wd.length || n === 0) return addDays(s, n);
  let x = s;
  const step = n < 0 ? -1 : 1;
  let k = Math.abs(n);
  let guard = 0;
  while (k > 0 && guard++ < 5000) {
    x = addDays(x, step);
    if (isWork(x, wd)) k--;
  }
  return x;
};
export const workdaysBetween = (a, b, wd) => {
  // días laborables en [a, b]
  let n = 0;
  for (let x = a; x <= b; x = addDays(x, 1)) if (isWork(x, wd)) n++;
  return n;
};

const DN = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
const DL = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const MN = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const ML = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const DAY_NAMES = DL;
export const fmtShort = (s) => `${DN[dow(s) - 1]} ${parse(s).getDate()} ${MN[parse(s).getMonth()]}`;
export const fmtDM = (s) => `${parse(s).getDate()} ${MN[parse(s).getMonth()]}`;
export const fmtDay = (s) => DN[dow(s) - 1];
export const dayName = (s) => DL[dow(s) - 1];
export const monthName = (s) => ML[parse(s).getMonth()];
export const fmtLong = (s) => `${DL[dow(s) - 1]} ${parse(s).getDate()} de ${ML[parse(s).getMonth()]}`;
export const isoWeek = (s) => {
  const d = parse(s);
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - y0) / 864e5 + 1) / 7);
};
/** Texto relativo corto: "hoy", "mañana", "en 3 d", "hace 2 d" */
export const rel = (s, today) => {
  const n = diffDays(s, today);
  if (n === 0) return 'hoy';
  if (n === 1) return 'mañana';
  if (n === -1) return 'ayer';
  if (n < 0) return `hace ${-n} d`;
  if (n < 14) return `en ${n} d`;
  return fmtDM(s);
};
