import * as S from './store.js';
import {
  todayStr, addDays, diffDays, mondayOf, monthOf, addMonths, isWork, nextWork, workOnOrAfter, addWork,
  dow, fmtDM, fmtShort, isoWeek, parse, toStr, workdaysBetween,
} from './dates.js';

export const SIZES = ['XS', 'S', 'M', 'L'];
export const SIZE_H = { XS: 0.25, S: 1, M: 4, L: 8 };
export const SIZE_LABEL = { XS: '15 min', S: '1 h', M: '½ día', L: '1 día' };
export const TYPES = { do: 'Hacer', check: 'Supervisar', wait: 'En espera' };
export const PRIO = { 1: 'Alta', 2: 'Normal', 3: 'Baja' };
export const KIND = { dated: 'Con fechas', continuous: 'Continuo', loose: 'Varios' };
export const COLORS = ['#4f6bed', '#e0703a', '#2f9e74', '#c2459b', '#8a63d2', '#d4a72c', '#1f9bb8', '#d0453f', '#6b8e23', '#7a7f8c'];
export const DELIV_STATES = ['pendiente', 'borrador', 'en revisión', 'aprobado'];

// ---------- Contexto temporal ----------
export function dayOff(d, st = S.settings()) {
  return (st.daysOff || []).find((o) => d >= o.from && d <= (o.to || o.from)) || null;
}

export function ctx() {
  const st = S.settings();
  const wd = [...st.workdays];
  wd.off = (s) => !!dayOff(s, st);
  const today = todayStr();
  // La "semana actual" es la del próximo día laborable: en fin de semana ya es la que empieza el lunes.
  const thisMon = mondayOf(workOnOrAfter(today, wd));
  const nextMon = addDays(thisMon, 7);
  const thisMonth = monthOf(today);
  return {
    st, wd, today, thisMon, nextMon,
    weekAfter: addDays(nextMon, 7),
    tomorrow: nextWork(today, wd),
    workToday: workOnOrAfter(today, wd),
    thisMonth,
    nextMonth: addMonths(today, 1),
  };
}

// ---------- Tareas ----------
export const isOpen = (t) => !t.done && !t.dormant;
export const taskHours = (t) => (t.taskType === 'wait' ? 0 : SIZE_H[t.size || (t.taskType === 'check' ? 'XS' : 'S')] ?? 1);
export const tasks = () => S.all('task');
export const openTasks = () => tasks().filter(isOpen);

export function effDue(t) {
  if (t.due) return t.due;
  if (t.milestoneId) {
    const m = S.get(t.milestoneId);
    if (m && !m.done && m.date) return m.date;
  }
  return null;
}

/** Columna del planificador en la que cae una tarea. */
export function column(t, c) {
  const w = t.when || { t: 'inbox' };
  switch (w.t) {
    case 'day': {
      const d = w.d;
      if (d <= c.today) return 'today';
      if (d === c.tomorrow) return 'tomorrow';
      if (d < c.nextMon) return 'd:' + d;
      if (d < c.weekAfter) return 'nextweek';
      if (d < c.nextMonth) return 'month';
      return 'later';
    }
    case 'week':
      if (w.d <= c.thisMon) return 'week';
      if (w.d === c.nextMon) return 'nextweek';
      if (w.d < c.nextMonth) return 'month';
      return 'later';
    case 'month':
      return w.d <= c.thisMonth ? 'month' : 'later';
    case 'later':
      return 'later';
    case 'someday':
      return 'someday';
    default:
      return 'inbox';
  }
}

export function whenForColumn(col, c) {
  if (col === 'inbox') return { t: 'inbox' };
  if (col === 'today') return { t: 'day', d: c.today };
  if (col === 'tomorrow') return { t: 'day', d: c.tomorrow };
  if (col.startsWith('d:')) return { t: 'day', d: col.slice(2) };
  if (col === 'week') return { t: 'week', d: c.thisMon };
  if (col === 'nextweek') return { t: 'week', d: c.nextMon };
  if (col === 'month') return { t: 'month', d: c.thisMonth };
  if (col === 'later') return { t: 'later' };
  if (col === 'someday') return { t: 'someday' };
  return { t: 'inbox' };
}

export function whenLabel(w, c) {
  if (!w) return 'Bandeja';
  switch (w.t) {
    case 'day':
      if (w.d === c.today) return 'Hoy';
      if (w.d === c.tomorrow) return 'Mañana';
      return fmtShort(w.d);
    case 'week':
      if (w.d === c.thisMon) return 'Esta semana';
      if (w.d === c.nextMon) return 'Próx. semana';
      return 'Semana ' + isoWeek(w.d);
    case 'month':
      return w.d === c.thisMonth ? 'Este mes' : 'Mes ' + w.d.slice(5, 7);
    case 'later':
      return 'Más adelante';
    case 'someday':
      return 'Algún día';
    default:
      return 'Bandeja';
  }
}

/** Fecha más temprana en la que la tarea podría estar planificada (para detectar choques con el vencimiento). */
export function whenStart(w) {
  if (!w) return null;
  if (w.t === 'day' || w.t === 'week' || w.t === 'month') return w.d;
  return null;
}

// ---------- Prioridad automática ----------
export function score(t, c) {
  let s = 0;
  const due = effDue(t);
  if (due) {
    const n = diffDays(due, c.today);
    if (n < 0) s += 120;
    else s += Math.max(0, 60 - n * 6);
  }
  if (t.blocking) s += 25;
  s += t.priority === 1 ? 20 : t.priority === 3 ? 0 : 10;
  const p = t.projectId && S.get(t.projectId);
  if (p) s += p.priority === 1 ? 8 : p.priority === 3 ? 0 : 4;
  s += Math.min(t.rolled || 0, 5) * 3;
  if (t.taskType === 'check') s += 4;
  if (t.slot === 'am') s += 3;
  if (t.slot === 'pm') s -= 3;
  return s;
}
export function sortTasks(list, c) {
  return [...list].sort((a, b) => {
    const ao = a.order ?? null, bo = b.order ?? null;
    if (ao !== null && bo !== null) return ao - bo;
    if (ao !== null) return -1;
    if (bo !== null) return 1;
    return score(b, c) - score(a, c) || (a.createdAt || 0) - (b.createdAt || 0);
  });
}

// ---------- Capacidad ----------
export const dayItem = (d) => S.get('day-' + d);
export function setDay(d, patch) {
  S.put({ id: 'day-' + d, type: 'day', date: d, ...patch });
}
/** Reuniones de un día: fijas (recurrentes) + puntuales + horas sueltas. */
export function meetingsOn(d, c = ctx()) {
  const day = dayItem(d) || {};
  const skip = day.skip || [];
  const rec = (c.st.meetings || [])
    .filter((m) => {
      if (Number(m.weekday) !== dow(d) || skip.includes(m.id)) return false;
      if (m.start && d < m.start) return false;
      if (m.until && d > m.until) return false;
      const n = Number(m.every || 1);
      if (n > 1) {
        const w = diffDays(mondayOf(d), mondayOf(m.start || d)) / 7;
        if (((w % n) + n) % n !== 0) return false;
      }
      return true;
    })
    .map((m) => ({ id: m.id, name: m.name, h: Number(m.hours) || 0, recurring: true }));
  const extra = (day.events || []).map((e) => ({ ...e, h: Number(e.h) || 0 }));
  const legacy = day.meetings ? [{ id: 'legacy', name: 'Otras reuniones', h: day.meetings, legacy: true }] : [];
  return [...rec, ...extra, ...legacy];
}
/** Horas de jornada de ese día de la semana (pueden ser distintas, p. ej. viernes). */
export const hoursOn = (d, st = S.settings()) => {
  const v = st.hoursByDay && st.hoursByDay[dow(d)];
  return v !== undefined && v !== null && v !== '' ? Number(v) : st.hoursPerDay;
};
export const meetingHours = (d, c = ctx()) => meetingsOn(d, c).reduce((a, m) => a + m.h, 0);

export function capacity(d, c = ctx()) {
  if (!isWork(d, c.wd)) return 0;
  const day = dayItem(d) || {};
  const base = (hoursOn(d, c.st) - meetingHours(d, c)) * (1 - c.st.buffer);
  return Math.max(0, Math.round((base - (day.lost || 0)) * 4) / 4);
}
export function doneHoursOn(d) {
  return tasks().filter((t) => t.done && t.doneOn === d).reduce((a, t) => a + taskHours(t), 0);
}
export const sumHours = (list) => list.reduce((a, t) => a + taskHours(t), 0);
export const fmtH = (h) => {
  const r = Math.round(h * 4) / 4;
  return (Number.isInteger(r) ? r : r.toFixed(r * 4 % 2 ? 2 : 1).replace('.', ',')) + ' h';
};
/** Capacidad disponible desde hoy hasta d (incluido). */
export function capacityRange(from, to, c = ctx()) {
  let h = 0;
  for (let x = from; x <= to; x = addDays(x, 1)) {
    h += capacity(x, c);
    if (x === c.today) h -= Math.min(capacity(x, c), doneHoursOn(x));
  }
  return Math.max(0, h);
}

/** Tareas de hoy separadas en lo que cabe y lo que no. */
export function todayPlan(c = ctx()) {
  const list = sortTasks(openTasks().filter((t) => t.taskType !== 'wait' && column(t, c) === 'today'), c);
  const cap = capacity(c.today, c);
  const done = doneHoursOn(c.today);
  let left = Math.max(0, cap - done);
  const fits = [], over = [];
  let acc = 0;
  for (const t of list) {
    const h = taskHours(t);
    if (acc + h <= left + 0.001 || (fits.length === 0 && over.length === 0 && left > 0)) {
      fits.push(t);
      acc += h;
    } else over.push(t);
  }
  return { list, fits, over, cap, done, planned: acc + sumHours(over) };
}

// ---------- Operaciones ----------
export function setWhen(ids, when) {
  return S.transaction(() => {
    for (const id of [].concat(ids)) S.put({ id, when, order: null });
  });
}

export function complete(id, done = true) {
  return S.transaction(() => {
    const t = S.get(id);
    if (!t) return;
    const c = ctx();
    if (!done) {
      S.put({ id, done: false, doneOn: null });
      return;
    }
    S.put({ id, done: true, doneOn: c.today, order: null });
    activateTriggers('task', id, c);
    if (t.repeat && t.repeat.unit) spawnRepeat(t, c);
  });
}

function activateTriggers(kind, id, c) {
  for (const d of tasks()) {
    if (d.dormant && d.trigger && d.trigger.kind === kind && d.trigger.id === id) {
      const off = Number(d.trigger.offset || 0);
      const date = workOnOrAfter(addWork(c.today, off, c.wd), c.wd);
      S.put({ id: d.id, dormant: false, when: { t: 'day', d: date }, activatedOn: c.today });
    }
  }
}

function spawnRepeat(t, c) {
  const r = t.repeat;
  const n = Math.max(1, Number(r.every || 1));
  const base = t.when && t.when.t === 'day' && t.when.d > c.today ? t.when.d : c.today;
  let next;
  if (r.unit === 'day') next = r.workdays === false ? addDays(base, n) : addWork(base, n, c.wd);
  else if (r.unit === 'week') next = addDays(base, 7 * n);
  else {
    const d = parse(base);
    d.setMonth(d.getMonth() + n);
    next = toStr(d);
  }
  next = workOnOrAfter(next, c.wd);
  const { id, createdAt, updatedAt, done, doneOn, rolled, rolledOn, order, ...rest } = t;
  S.create('task', {
    ...rest,
    when: { t: 'day', d: next },
    checklist: (t.checklist || []).map((x) => ({ ...x, done: false })),
    due: t.due ? addDays(t.due, diffDays(next, base)) : null,
    rolled: 0,
  });
}

export function setMilestoneDone(mid, done) {
  return S.transaction(() => {
    S.put({ id: mid, done });
    if (done) activateTriggers('milestone', mid, ctx());
  });
}

/** Arrastre automático de lo no hecho. Devuelve cuántas tareas se movieron. */
export function rollover() {
  const c = ctx();
  let n = 0;
  const target = c.workToday;
  S.batch(() => {
    for (const t of openTasks()) {
      const w = t.when;
      if (!w) continue;
      if (w.t === 'day' && w.d < c.today) {
        S.put({ id: t.id, when: { t: 'day', d: target }, rolled: (t.rolled || 0) + 1, rolledOn: c.today, order: null });
        n++;
      } else if (w.t === 'week' && w.d < c.thisMon) {
        S.put({ id: t.id, when: { t: 'week', d: c.thisMon }, rolled: (t.rolled || 0) + 1, rolledOn: c.today });
        n++;
      } else if (w.t === 'month' && w.d < c.thisMonth) {
        S.put({ id: t.id, when: { t: 'month', d: c.thisMonth }, rolledOn: c.today });
        n++;
      }
    }
  });
  return n;
}

/** Desplaza una lista de tareas N días (laborables) manteniendo su tipo de horizonte. */
export function shiftTasks(ids, n, c = ctx()) {
  return S.transaction(() => {
    for (const id of ids) {
      const t = S.get(id);
      if (!t) continue;
      const w = t.when || { t: 'inbox' };
      let nw = w;
      if (w.t === 'day') nw = { t: 'day', d: workOnOrAfter(addWork(w.d < c.today ? c.today : w.d, n, c.wd), c.wd) };
      else if (w.t === 'week') {
        const wk = Math.round(n / 5);
        if (wk) nw = { t: 'week', d: mondayOf(addDays(w.d < c.thisMon ? c.thisMon : w.d, wk * 7)) };
      }
      else if (w.t === 'inbox' || w.t === 'someday' || w.t === 'later') nw = { t: 'day', d: workOnOrAfter(addWork(c.today, n, c.wd), c.wd) };
      S.put({ id, when: nw, order: null });
    }
  });
}

/**
 * Desplaza un proyecto entero: tareas (cuándo, vencimiento, seguimiento) e hitos con fecha >= from.
 * n en días naturales o laborables.
 */
export function shiftProject(pid, from, n, workdays, opts = { tasks: true, milestones: true, dates: true }) {
  const c = ctx();
  const mv = (d) => (!d || d < from ? d : workdays ? addWork(d, n, c.wd) : addDays(d, n));
  return S.transaction(() => {
    if (opts.tasks)
      for (const t of tasks().filter((t) => t.projectId === pid && !t.done)) {
        const w = t.when;
        const patch = { id: t.id };
        if (w && w.t === 'day') patch.when = { t: 'day', d: mv(w.d) };
        if (w && w.t === 'week' && w.d >= mondayOf(from)) patch.when = { t: 'week', d: mondayOf(addDays(w.d, workdays ? Math.round(n * 7 / 5) : n)) };
        if (t.due) patch.due = mv(t.due);
        if (t.followUp) patch.followUp = mv(t.followUp);
        S.put(patch);
      }
    if (opts.milestones)
      for (const m of S.all('milestone').filter((m) => m.projectId === pid && !m.done)) S.put({ id: m.id, date: mv(m.date) });
    const p = S.get(pid);
    if (opts.dates && p) S.put({ id: pid, start: mv(p.start), due: mv(p.due) });
  });
}

/** Mueve un hito; si cascade, arrastra a sus dependientes (en cadena) y a sus tareas asociadas. */
export function moveMilestone(mid, newDate, cascade = true) {
  const m = S.get(mid);
  if (!m) return;
  const delta = diffDays(newDate, m.date);
  if (!delta) return;
  return S.transaction(() => {
    const seen = new Set();
    const shiftOne = (id, d) => {
      if (seen.has(id)) return;
      seen.add(id);
      const x = S.get(id);
      if (!x) return;
      S.put({ id, date: addDays(x.date, d), baseline: x.baseline || x.date });
      // tareas ligadas al hito
      for (const t of tasks().filter((t) => t.milestoneId === id && !t.done)) {
        const patch = { id: t.id };
        if (t.due) patch.due = addDays(t.due, d);
        if (t.when && t.when.t === 'day' && t.when.d > todayStr()) patch.when = { t: 'day', d: addDays(t.when.d, d) };
        S.put(patch);
      }
      if (cascade && d > 0)
        for (const dep of S.all('milestone').filter((y) => (y.dependsOn || []).includes(id) && !y.done)) shiftOne(dep.id, d);
    };
    shiftOne(mid, delta);
  });
}

export function splitTask(id, lines) {
  return S.transaction(() => {
    const t = S.get(id);
    if (!t) return;
    const { id: _i, createdAt, updatedAt, title, size, checklist, order, ...rest } = t;
    lines.filter((l) => l.trim()).forEach((l, i) =>
      S.create('task', { ...rest, title: l.trim(), size: 'M', notes: i === 0 ? t.notes : '', checklist: [] }));
    S.remove(id);
  });
}

export function applyTemplate(tplId, pid, anchor) {
  const tpl = S.get(tplId);
  if (!tpl) return;
  const c = ctx();
  return S.transaction(() => {
    const keyToId = {};
    const msKey = {};
    for (const m of tpl.milestones || []) {
      const date = workOnOrAfter(addWork(anchor, Number(m.offset || 0), c.wd), c.wd);
      const it = S.create('milestone', { projectId: pid, name: m.name, date, baseline: date, done: false, dependsOn: [] });
      msKey[m.key] = it.id;
    }
    for (const m of tpl.milestones || [])
      if (m.dependsOn && m.dependsOn.length) S.put({ id: msKey[m.key], dependsOn: m.dependsOn.map((k) => msKey[k]).filter(Boolean) });
    for (const x of tpl.tasks || []) keyToId[x.key] = S.uid();
    for (const x of tpl.tasks || []) {
      const base = { projectId: pid, milestoneId: (x.ms && msKey[x.ms]) || null, title: x.title, size: x.size || 'S', taskType: x.taskType || 'do', priority: 2, checklist: [], links: [] };
      if (x.after && keyToId[x.after]) {
        S.put({ id: keyToId[x.key], type: 'task', createdAt: Date.now(), ...base, dormant: true, when: { t: 'later' },
          trigger: { kind: 'task', id: keyToId[x.after], offset: Number(x.afterOffset || 0) } });
      } else {
        let d = workOnOrAfter(addWork(anchor, Number(x.offset || 0), c.wd), c.wd);
        if (d < c.today) d = c.workToday;
        S.put({ id: keyToId[x.key], type: 'task', createdAt: Date.now(), ...base, when: { t: 'day', d } });
      }
    }
    const p = S.get(pid);
    const dl = (tpl.deliverables || []).filter((n) => !(p.deliverables || []).some((d) => d.name === n));
    if (dl.length) S.put({ id: pid, deliverables: [...(p.deliverables || []), ...dl.map((name) => ({ id: S.uid(), name, state: 'pendiente', link: '' }))] });
  });
}

export function projectToTemplate(pid, name) {
  const p = S.get(pid);
  const ts = tasks().filter((t) => t.projectId === pid);
  const ms = S.all('milestone').filter((m) => m.projectId === pid);
  const dates = [...ts.map((t) => t.when && t.when.t === 'day' && t.when.d), ...ms.map((m) => m.date)].filter(Boolean).sort();
  const anchor = dates[0] || todayStr();
  const c = ctx();
  const wdOff = (d) => (d >= anchor ? 1 : -1) * Math.max(0, workdaysBetween(d < anchor ? d : anchor, d < anchor ? anchor : d, c.wd) - 1);
  const keyOf = (id) => 'k' + id.slice(0, 6);
  S.create('template', {
    name: name || p.name,
    anchorLabel: 'Fecha de inicio',
    tasks: ts.map((t) => ({
      key: keyOf(t.id), title: t.title, size: t.size || 'S', taskType: t.taskType || 'do', ...(t.milestoneId ? { ms: keyOf(t.milestoneId) } : {}),
      ...(t.trigger && t.trigger.kind === 'task' ? { after: keyOf(t.trigger.id), afterOffset: t.trigger.offset || 0 } : { offset: t.when && t.when.t === 'day' ? wdOff(t.when.d) : 0 }),
    })),
    milestones: ms.map((m) => ({ key: keyOf(m.id), name: m.name, offset: wdOff(m.date), dependsOn: (m.dependsOn || []).map(keyOf) })),
    deliverables: (p.deliverables || []).map((d) => d.name),
  });
}

// ---------- Viabilidad: ¿llego? ----------
export function deadlines(c = ctx()) {
  const groups = new Map();
  for (const t of openTasks()) {
    if (t.taskType === 'wait') continue;
    let key, label, date, pid = t.projectId;
    if (t.due) {
      key = 't:' + t.id; label = t.title; date = t.due;
    } else if (t.milestoneId) {
      const m = S.get(t.milestoneId);
      if (!m || m.done || !m.date) continue;
      key = 'm:' + m.id; label = 'Hito: ' + m.name; date = m.date; pid = m.projectId;
    } else continue;
    const g = groups.get(key) || { key, label, date, pid, hours: 0, n: 0 };
    g.hours += taskHours(t);
    g.n++;
    groups.set(key, g);
  }
  const list = [...groups.values()].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  let cum = 0;
  return list.map((g) => {
    cum += g.hours;
    const avail = g.date < c.today ? 0 : capacityRange(c.today, g.date, c);
    return { ...g, cum, avail, gap: Math.round((cum - avail) * 4) / 4 };
  });
}

/** Fecha en la que se terminaría un volumen de horas con la capacidad configurada. */
export function finishDate(hours, c = ctx()) {
  let left = hours;
  let d = c.today;
  for (let i = 0; i < 730; i++) {
    let cap = capacity(d, c);
    if (d === c.today) cap = Math.max(0, cap - doneHoursOn(d));
    left -= cap;
    if (left <= 0.001) return d;
    d = addDays(d, 1);
  }
  return null;
}

export function weekLoads(nWeeks = 8, c = ctx()) {
  const out = [];
  for (let i = 0; i < nWeeks; i++) {
    const mon = addDays(c.thisMon, 7 * i);
    const end = addDays(mon, 6);
    const list = openTasks().filter((t) => {
      const w = t.when;
      if (!w || t.taskType === 'wait') return false;
      if (w.t === 'day') return i === 0 ? w.d <= end : w.d >= mon && w.d <= end;
      if (w.t === 'week') return i === 0 ? w.d <= mon : w.d === mon;
      return false;
    });
    let cap = 0;
    for (let d = i === 0 ? c.today : mon; d <= end; d = addDays(d, 1)) cap += capacity(d, c);
    if (i === 0) cap = Math.max(0, cap - Math.min(capacity(c.today, c), doneHoursOn(c.today)));
    const byProject = {};
    for (const t of list) byProject[t.projectId || ''] = (byProject[t.projectId || ''] || 0) + taskHours(t);
    out.push({ mon, end, week: isoWeek(mon), hours: sumHours(list), cap, byProject, n: list.length });
  }
  return out;
}

// ---------- Captura rápida ----------
export const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
const WD = { lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6, domingo: 7 };
function nextWeekday(n, c) {
  const cur = dow(c.today);
  let diff = n - cur;
  if (diff <= 0) diff += 7;
  return addDays(c.today, diff);
}
function parseDateTok(tok, c) {
  const w = norm(tok);
  if (w === 'hoy') return c.today;
  if (w === 'manana') return c.tomorrow;
  if (WD[w]) return nextWeekday(WD[w], c);
  let m = tok.match(/^\+(\d+)$/);
  if (m) return addWork(c.today, Number(m[1]), c.wd);
  m = tok.match(/^(\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))?$/);
  if (m) {
    let y = m[3] ? Number(m[3]) : Number(c.today.slice(0, 4));
    if (y < 100) y += 2000;
    const mo = Number(m[2]), d = Number(m[1]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    let s = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (!m[3] && s < addDays(c.today, -31)) s = `${y + 1}${s.slice(4)}`;
    return s;
  }
  return null;
}
function hoursToSize(h) {
  if (h <= 0.5) return 'XS';
  if (h <= 2) return 'S';
  if (h <= 5) return 'M';
  return 'L';
}

export function parseQuick(text, c = ctx()) {
  const res = { title: '', projectId: null, personId: null, newPerson: null, when: null, due: null, size: null, priority: null, taskType: null, blocking: false, warn: [] };
  const projects = S.all('project').filter((p) => !p.archived);
  const people = S.all('person');
  const rest = [];
  for (const tok of text.trim().split(/\s+/).filter(Boolean)) {
    if (/^#.+/.test(tok)) {
      const q = norm(tok.slice(1));
      const p = projects.find((p) => norm(p.name) === q) || projects.find((p) => norm(p.name).startsWith(q)) || projects.find((p) => p.name.split(/\s+/).some((w) => norm(w).startsWith(q)));
      if (p) res.projectId = p.id;
      else {
        res.warn.push(`Proyecto «${tok.slice(1)}» no encontrado`);
        rest.push(tok);
      }
    } else if (/^@.+/.test(tok)) {
      const q = norm(tok.slice(1));
      const p = people.find((p) => norm(p.name) === q) || people.find((p) => norm(p.name).startsWith(q));
      if (p) res.personId = p.id;
      else res.newPerson = tok.slice(1).replace(/^./, (x) => x.toUpperCase());
    } else if (/^!.+/.test(tok)) {
      const d = parseDateTok(tok.slice(1), c);
      if (d) res.due = d;
      else rest.push(tok);
    } else rest.push(tok);
  }
  // palabras clave al final del texto
  let i = rest.length - 1;
  while (i >= 0) {
    const w = norm(rest[i]);
    const prev = i > 0 ? norm(rest[i - 1]) : '';
    let used = 1;
    const pp = i > 1 ? norm(rest[i - 2]) : '';
    if ((w === 'manana' || w === 'tarde') && prev === 'la' && pp === 'por') { res.slot = res.slot || (w === 'tarde' ? 'pm' : 'am'); used = 3; }
    else if (w === 'tarde') res.slot = res.slot || 'pm';
    else if (w === 'hoy') res.when = res.when || { t: 'day', d: c.today };
    else if (w === 'manana' && prev === 'pasado') { res.when = res.when || { t: 'day', d: addWork(c.today, 2, c.wd) }; used = 2; }
    else if (w === 'manana') res.when = res.when || { t: 'day', d: c.tomorrow };
    else if (WD[w]) { res.when = res.when || { t: 'day', d: nextWeekday(WD[w], c) }; if (prev === 'el') used = 2; }
    else if (w === 'semana' && ['proxima', 'siguiente', 'prox'].includes(prev)) { res.when = res.when || { t: 'week', d: c.nextMon }; used = 2; if (i > 1 && norm(rest[i - 2]) === 'la') used = 3; }
    else if (w === 'semana') { res.when = res.when || { t: 'week', d: c.thisMon }; if (prev === 'esta') used = 2; }
    else if (w === 'proxima' || w === 'prox') res.when = res.when || { t: 'week', d: c.nextMon };
    else if (w === 'mes') { res.when = res.when || { t: 'month', d: c.thisMonth }; if (prev === 'este') used = 2; }
    else if (w === 'adelante' && prev === 'mas') { res.when = res.when || { t: 'later' }; used = 2; }
    else if (['luego', 'despues', 'masadelante'].includes(w)) res.when = res.when || { t: 'later' };
    else if (w === 'dia' && prev === 'algun') { res.when = res.when || { t: 'someday' }; used = 2; }
    else if (w === 'algundia' || w === 'algun') res.when = res.when || { t: 'someday' };
    else if (w === 'bandeja') res.when = res.when || { t: 'inbox' };
    else if (['xs', 's', 'm', 'l'].includes(w) && rest[i].length <= 2) res.size = res.size || w.toUpperCase();
    else if (/^(\d+(?:[.,]\d+)?)(h|min|m)$/i.test(rest[i])) {
      const m = rest[i].match(/^(\d+(?:[.,]\d+)?)(h|min|m)$/i);
      const h = parseFloat(m[1].replace(',', '.')) / (m[2].toLowerCase() === 'h' ? 1 : 60);
      res.size = res.size || hoursToSize(h);
    } else if (['p1', 'urgente'].includes(w)) res.priority = res.priority || 1;
    else if (w === 'p2') res.priority = res.priority || 2;
    else if (w === 'p3') res.priority = res.priority || 3;
    else if (['espera', 'esperando'].includes(w)) res.taskType = res.taskType || 'wait';
    else if (['supervisar', 'asegurar', 'seguimiento'].includes(w)) res.taskType = res.taskType || 'check';
    else if (['bloquea', 'bloqueante'].includes(w)) res.blocking = true;
    else {
      const d = parseDateTok(rest[i], c);
      if (d && /[\d+]/.test(rest[i])) {
        if (prev === 'vence') { res.due = res.due || d; used = 2; }
        else res.when = res.when || { t: 'day', d };
      } else break;
    }
    i -= used;
  }
  res.title = rest.slice(0, i + 1).join(' ').trim();
  return res;
}

export function createFromQuick(text, extra = {}) {
  const c = ctx();
  const r = parseQuick(text, c);
  if (!r.title) return null;
  return S.transaction(() => {
    let personId = r.personId;
    if (!personId && r.newPerson) personId = S.create('person', { name: r.newPerson, kind: 'interno', notes: '' }).id;
    const tt = r.taskType || 'do';
    return S.create('task', {
      title: r.title,
      notes: '',
      projectId: r.projectId || extra.projectId || null,
      personId: personId || null,
      when: r.when || extra.when || { t: 'inbox' },
      due: r.due,
      size: r.size || (tt === 'check' ? 'XS' : 'S'),
      priority: r.priority || 2,
      taskType: tt,
      followUp: tt !== 'do' ? addWork(c.today, c.st.followUpDays || 3, c.wd) : null,
      blocking: r.blocking,
      slot: r.slot || null,
      checklist: [],
      links: [],
      milestoneId: extra.milestoneId || null,
    });
  });
}

// ---------- Informe ----------
export function report(c = ctx()) {
  const since = addDays(c.today, -7);
  const pname = (id) => (id && S.get(id) ? S.get(id).name : 'General');
  const done = tasks().filter((t) => t.done && t.doneOn && t.doneOn > since);
  const thisWeek = openTasks().filter((t) => {
    if (t.taskType === 'wait') return false;
    const col = column(t, c);
    return col === 'today' || col === 'week' || col.startsWith('d:') || (col === 'tomorrow' && t.when.d < c.nextMon);
  });
  const waiting = openTasks().filter((t) => t.taskType === 'wait');
  const dls = deadlines(c).filter((g) => g.gap > 0);
  const slipped = S.all('milestone').filter((m) => !m.done && m.baseline && m.date !== m.baseline);
  const loads = weekLoads(4, c);
  const group = (list) => {
    const m = {};
    for (const t of list) (m[pname(t.projectId)] ||= []).push(t);
    return Object.entries(m);
  };
  const L = [];
  L.push(`INFORME DE ESTADO — semana ${isoWeek(c.today)} (${fmtDM(c.thisMon)} – ${fmtDM(addDays(c.thisMon, 4))})`, '');
  L.push(`✅ HECHO (últimos 7 días): ${done.length}`);
  for (const [p, ts] of group(done)) L.push(`  ${p}: ${ts.map((t) => t.title).join('; ')}`);
  L.push('', `🔄 EN CURSO ESTA SEMANA: ${thisWeek.length}`);
  for (const [p, ts] of group(thisWeek)) L.push(`  ${p}: ${ts.map((t) => t.title).join('; ')}`);
  L.push('', `⏳ BLOQUEOS / EN ESPERA: ${waiting.length}`);
  for (const t of waiting) {
    const who = t.personId && S.get(t.personId);
    L.push(`  - ${t.title} (${pname(t.projectId)})${who ? ' — esperando a ' + who.name : ''}`);
  }
  L.push('', '⚠️ RIESGOS');
  if (!dls.length && !slipped.length) L.push('  Sin riesgos de plazo detectados.');
  for (const g of dls) L.push(`  - ${g.label} (${pname(g.pid)}), vence ${fmtDM(g.date)}: faltan ${fmtH(g.gap)} de capacidad`);
  for (const m of slipped) {
    const n = diffDays(m.date, m.baseline);
    L.push(`  - Hito «${m.name}» (${pname(m.projectId)}): ${n > 0 ? '+' : ''}${n} días respecto al plan (${fmtDM(m.baseline)} → ${fmtDM(m.date)})`);
  }
  L.push('', '📊 CARGA PRÓXIMAS SEMANAS');
  L.push('  ' + loads.map((w) => `S${w.week}: ${w.cap ? Math.round((w.hours / w.cap) * 100) : 0}% (${fmtH(w.hours)}/${fmtH(w.cap)})`).join(' · '));
  const unplanned = sumHours(openTasks().filter((t) => ['month', 'later', 'inbox'].includes(column(t, c)) && t.taskType !== 'wait'));
  L.push(`  Sin semana asignada (mes / más adelante / bandeja): ${fmtH(unplanned)}`);
  return L.join('\n');
}
