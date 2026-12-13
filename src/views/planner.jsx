import { useState, useEffect, useRef } from 'preact/hooks';
import * as S from '../store.js';
import { useUI, setUI, toast, clearSel, openModal } from '../ui.js';
import {
  ctx, openTasks, column, meetingHours, capacityRange, taskHours, whenForColumn, sortTasks, sumHours, capacity, dayItem, setDay, fmtH, doneHoursOn,
} from '../logic.js';
import { TaskCard, SortList, CapBar, QuickAdd } from '../components.jsx';
import { addDays, fmtDM, dayName, isWork, monthName, isoWeek } from '../dates.js';

export function plannerColumns(c) {
  const cols = [{ key: 'inbox', name: 'Bandeja', sub: 'sin planificar' }];
  cols.push({ key: 'today', name: 'Hoy', sub: fmtDM(c.today), day: c.today });
  cols.push({ key: 'tomorrow', name: c.tomorrow === addDays(c.today, 1) ? 'Mañana' : cap1(dayName(c.tomorrow)), sub: fmtDM(c.tomorrow), day: c.tomorrow });
  for (let d = addDays(c.tomorrow, 1); d < c.nextMon; d = addDays(d, 1))
    if (isWork(d, c.wd)) cols.push({ key: 'd:' + d, name: cap1(dayName(d)), sub: fmtDM(d), day: d });
  cols.push({ key: 'week', name: 'Esta semana', sub: `sin día fijo · S${isoWeek(c.thisMon)}` });
  cols.push({ key: 'nextweek', name: 'Próxima semana', sub: `S${isoWeek(c.nextMon)} · ${fmtDM(c.nextMon)}`, week: c.nextMon });
  cols.push({ key: 'month', name: 'Este mes', sub: monthName(c.today) });
  cols.push({ key: 'later', name: 'Más adelante', sub: 'con o sin fecha' });
  cols.push({ key: 'someday', name: 'Algún día', sub: 'sin compromiso' });
  return cols;
}
const cap1 = (s) => s.replace(/^./, (x) => x.toUpperCase());

export function Planner() {
  const u = useUI();
  const c = ctx();
  const [filter, setFilter] = useState('');
  const [hideEdges, setHideEdges] = useState(() => localStorage.getItem('tareas.hideEdges') === '1');
  const boardRef = useRef();
  useEffect(() => {
    // arranca con la columna Hoy visible (en el móvil la Bandeja quedaría primero)
    const b = boardRef.current;
    const el = b && b.querySelector('.col-today');
    if (b && el) b.scrollLeft = Math.max(0, el.offsetLeft - b.offsetLeft - 8);
  }, []);
  const projects = S.all('project').filter((p) => !p.archived).sort((a, b) => a.name.localeCompare(b.name));
  let cols = plannerColumns(c);
  if (hideEdges) cols = cols.filter((x) => !['inbox', 'someday'].includes(x.key));
  const keys = new Set(cols.map((x) => x.key));
  const byCol = {};
  for (const x of cols) byCol[x.key] = [];
  for (const t of openTasks()) {
    if (t.taskType === 'wait') continue;
    if (filter && (t.projectId || '') !== (filter === '_none' ? '' : filter)) continue;
    let k = column(t, c);
    if (!keys.has(k)) k = k.startsWith('d:') ? 'week' : k;
    if (byCol[k]) byCol[k].push(t);
  }
  for (const k in byCol) byCol[k] = sortTasks(byCol[k], c);

  /**
   * Capacidad que le queda a una semana para lo que no tiene día fijo:
   * días que quedan (desde hoy) − lo ya hecho hoy − lo planificado en días concretos de esa semana.
   */
  function bucketCap(mon) {
    const end = addDays(mon, 6);
    const from = c.today > mon ? c.today : mon;
    if (from > end) return 0;
    let cap = capacityRange(from, end, c);
    for (const t of openTasks()) {
      if (t.taskType === 'wait' || !t.when || t.when.t !== 'day') continue;
      const col = column(t, c);
      if (!(col === 'today' || col === 'tomorrow' || col.startsWith('d:'))) continue;
      const d = t.when.d < c.today ? c.today : t.when.d;
      if (d >= mon && d <= end) cap -= taskHours(t);
    }
    return Math.max(0, cap);
  }

  /**
   * Hueco que le queda al mes para «Este mes»: capacidad desde hoy hasta fin de mes
   * (vacaciones y festivos ya cuentan 0) − lo hecho hoy − todo lo planificado en columnas anteriores dentro del mes.
   */
  function monthCap() {
    const end = addDays(c.nextMonth, -1);
    let cap = capacityRange(c.today, end, c);
    for (const t of openTasks()) {
      if (t.taskType === 'wait' || !t.when) continue;
      const col = column(t, c);
      if (!['today', 'tomorrow', 'week', 'nextweek'].includes(col) && !col.startsWith('d:')) continue;
      const start = t.when.t === 'day' ? (t.when.d < c.today ? c.today : t.when.d) : t.when.d;
      if (start <= end) cap -= taskHours(t);
    }
    return Math.max(0, cap);
  }

  function drop(id, toCol, idx, fromCol) {
    const t = S.get(id);
    if (!t) return;
    const target = byCol[toCol].filter((x) => x.id !== id);
    target.splice(Math.min(idx, target.length), 0, t);
    const { undo } = S.transaction(() => {
      if (toCol !== fromCol) S.put({ id, when: whenForColumn(toCol, c) });
      target.forEach((x, i) => S.put({ id: x.id, order: i }));
    });
    if (toCol !== fromCol) toast('→ ' + cols.find((x) => x.key === toCol).name, undo);
  }

  const editMeetings = (day) => openModal({ kind: 'meetings', day });
  const offSoon = (c.st.daysOff || []).filter((o) => (o.to || o.from) >= c.today && o.from < addDays(c.today, 21));

  return (
    <div class="view planner">
      <header class="vh">
        <div>
          <h1>Planificar</h1>
          <div class="sub">Arrastra tarjetas entre columnas. En el móvil, mantén pulsado para arrastrar.</div>
        </div>
        <div class="vh-r row gap wrap">
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">Todos los proyectos</option>
            <option value="_none">(sin proyecto)</option>
            {projects.map((p) => <option value={p.id}>{p.name}</option>)}
          </select>
          <button class={'btn sm' + (u.selecting ? ' primary' : '')} onClick={() => (u.selecting ? clearSel() : setUI({ selecting: true }))}>
            {u.selecting ? 'Terminar selección' : '☐ Seleccionar varias'}
          </button>
          <button class="btn sm ghost" onClick={() => { localStorage.setItem('tareas.hideEdges', hideEdges ? '0' : '1'); setHideEdges(!hideEdges); }}>
            {hideEdges ? 'Mostrar Bandeja/Algún día' : 'Ocultar Bandeja/Algún día'}
          </button>
        </div>
      </header>
      {offSoon.length > 0 && (
        <div class="offs">
          {offSoon.map((o) => <span class="chip blue">🏖 {o.label || 'Día libre'} · {fmtDM(o.from)}{o.to && o.to !== o.from ? ' – ' + fmtDM(o.to) : ''}</span>)}
        </div>
      )}
      <QuickAdd compact projectId={filter && filter !== '_none' ? filter : null} />
      <div class="board" ref={boardRef}>
        {cols.map((col) => {
          const list = byCol[col.key];
          const h = sumHours(list);
          let cap = null;
          if (col.day) cap = capacity(col.day, c) - (col.day === c.today ? Math.min(capacity(col.day, c), doneHoursOn(c.today)) : 0);
          else if (col.key === 'week') cap = bucketCap(c.thisMon);
          else if (col.week) cap = bucketCap(col.week);
          else if (col.key === 'month') cap = monthCap();
          const meet = col.day && meetingHours(col.day, c);
          return (
            <div class={'col col-' + col.key.replace(':', '-') + (col.key === 'today' ? ' col-today' : '')}>
              <div class="col-h">
                <div class="col-t">
                  <b>{col.name}</b> <span class="muted small">{col.sub}</span>
                  <span class="count">{list.length}</span>
                </div>
                {cap !== null ? (
                  <div class="col-cap" onClick={() => col.day && editMeetings(col.day)} title={col.day ? 'Toca para ver o añadir reuniones de este día' : col.key === 'month' ? 'Horas libres que quedan este mes después de todo lo ya planificado (vacaciones y festivos cuentan 0)' : 'Horas libres de esa semana para lo que no tiene día fijo: días que quedan, menos reuniones, menos lo ya planificado en días concretos'}>
                    <CapBar h={h} cap={cap} />
                    {meet ? <span class="muted small">🗓 {fmtH(meet)} reuniones</span> : null}
                  </div>
                ) : (
                  <div class="col-cap"><span class="muted small">{fmtH(h)}</span></div>
                )}
              </div>
              <SortList listKey={col.key} group="planner" onDrop={drop} cls="col-list">
                {list.map((t) => <TaskCard key={t.id} t={t} c={c} showWhen={['later', 'month', 'nextweek'].includes(col.key) && t.when?.t === 'day'} />)}
              </SortList>
            </div>
          );
        })}
      </div>
    </div>
  );
}
