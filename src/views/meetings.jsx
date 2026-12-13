import { useState } from 'preact/hooks';
import * as S from '../store.js';
import { openModal, closeModal, toast, go } from '../ui.js';
import { ctx, openTasks, meetingsOn, meetingHours, dayItem, setDay, dayOff, fmtH, capacity } from '../logic.js';
import { Modal, Chip } from '../components.jsx';
import { fmtLong, fmtDM, fmtShort, DAY_NAMES, workdaysBetween, addDays, todayStr, workOnOrAfter } from '../dates.js';

const QUICK_H = [0.5, 1, 1.5, 2, 3];

/** Botón compacto "🗓 Reuniones: 2 h" que abre el detalle del día. */
export function MeetingsButton({ day }) {
  const c = ctx();
  const ms = meetingsOn(day, c);
  const h = meetingHours(day, c);
  return (
    <button class="btn sm" onClick={() => openModal({ kind: 'meetings', day })} title="Reuniones de este día">
      🗓 Reuniones: {ms.length ? `${fmtH(h)} (${ms.length})` : 'ninguna'} ＋
    </button>
  );
}

/** Reuniones de un día concreto: fijas (se pueden saltar ese día) + puntuales. */
export function MeetingsModal({ day }) {
  const c = ctx();
  const [name, setName] = useState('');
  const [h, setH] = useState(1);
  const ms = meetingsOn(day, c);
  const d = dayItem(day) || {};
  const off = dayOff(day, c.st);
  const add = (e) => {
    e && e.preventDefault();
    const hh = Number(String(h).replace(',', '.')) || 0;
    if (!hh) return;
    setDay(day, { events: [...(d.events || []), { id: S.uid(), name: name.trim() || 'Reunión', h: hh }] });
    setName('');
  };
  const removeOne = (m) => {
    if (m.recurring) {
      const { undo } = S.transaction(() => setDay(day, { skip: [...(d.skip || []), m.id] }));
      toast(`«${m.name}» quitada solo de este día`, undo);
    } else if (m.legacy) setDay(day, { meetings: 0 });
    else setDay(day, { events: (d.events || []).filter((e) => e.id !== m.id) });
  };
  const skipped = (c.st.meetings || []).filter((m) => (d.skip || []).includes(m.id));
  return (
    <Modal title={`Reuniones · ${fmtLong(day)}`} footer={<><button class="btn ghost" onClick={() => { closeModal(); go('settings'); }}>Reuniones fijas y días libres →</button><span class="grow" /><button class="btn primary" onClick={closeModal}>Listo</button></>}>
      {off && <p class="note">🏖 Este día está marcado como libre ({off.label || 'día libre'}): capacidad 0.</p>}
      {ms.length === 0 && <p class="muted">Sin reuniones este día.</p>}
      {ms.map((m) => (
        <div class="meet-row">
          <span>{m.recurring ? '🔁 ' : '🗓 '}{m.name}</span>
          <span class="muted">{fmtH(m.h)}</span>
          <button class="icon-btn sm" title={m.recurring ? 'Quitar solo este día' : 'Quitar'} onClick={() => removeOne(m)}>✕</button>
        </div>
      ))}
      {skipped.length > 0 && (
        <p class="muted small">
          Saltadas este día: {skipped.map((m) => m.name).join(', ')}.{' '}
          <button class="link" onClick={() => setDay(day, { skip: [] })}>Restaurar</button>
        </p>
      )}
      <form class="meet-add" onSubmit={add}>
        <label class="lbl">Añadir reunión puntual</label>
        <input value={name} onInput={(e) => setName(e.target.value)} placeholder="Nombre (opcional): revisión con proveedor…" />
        <div class="row gap wrap mt">
          {QUICK_H.map((x) => <button type="button" class={'pill' + (Number(h) === x ? ' on' : '')} onClick={() => setH(x)}>{fmtH(x)}</button>)}
          <input type="number" class="num" min="0" step="0.25" value={h} onInput={(e) => setH(e.target.value)} />
          <button class="btn primary" type="submit">Añadir</button>
        </div>
      </form>
      <p class="muted small mt">
        Total {fmtH(meetingHours(day, c))} · capacidad de foco que queda: {fmtH(capacity(day, c))}
      </p>
    </Modal>
  );
}

/** Ajustes: reuniones fijas. */
export function RecurringMeetingsSettings() {
  const st = S.settings();
  const list = st.meetings || [];
  const set = (meetings) => S.put({ id: 'settings', type: 'settings', meetings });
  const [f, setF] = useState({ name: '', weekday: 1, hours: 1, every: 1, start: todayStr() });
  const add = () => {
    set([...list, { id: S.uid(), name: f.name.trim() || 'Reunión', weekday: Number(f.weekday), hours: Number(f.hours) || 1, every: Number(f.every) || 1, start: f.start || todayStr() }]);
    setF({ ...f, name: '' });
  };
  const short = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  return (
    <>
      {list.length === 0 && <p class="muted small">Ninguna todavía. Se descuentan solas de la capacidad de cada día en que caen.</p>}
      {list.map((m) => (
        <div class="meet-row">
          <span>🔁 <b>{m.name}</b> <span class="muted">· {DAY_NAMES[m.weekday - 1]} · {fmtH(m.hours)} · {m.every > 1 ? `cada ${m.every} semanas` : 'semanal'}{m.until ? ` · hasta ${fmtDM(m.until)}` : ''}</span></span>
          <button class="icon-btn sm" title="Terminar (deja de contar desde hoy)" onClick={() => set(list.map((x) => (x.id === m.id ? { ...x, until: addDays(todayStr(), -1) } : x)))}>⏹</button>
          <button class="icon-btn sm" title="Borrar" onClick={() => { if (confirm(`¿Borrar «${m.name}»?`)) set(list.filter((x) => x.id !== m.id)); }}>✕</button>
        </div>
      ))}
      <div class="box">
        <div class="grid2">
          <div><label class="lbl">Nombre</label><input value={f.name} onInput={(e) => setF({ ...f, name: e.target.value })} placeholder="Reunión de equipo" /></div>
          <div><label class="lbl">Duración (h)</label><input type="number" min="0.25" step="0.25" value={f.hours} onInput={(e) => setF({ ...f, hours: e.target.value })} /></div>
        </div>
        <label class="lbl">Día</label>
        <div class="pills">{short.map((d, i) => <button class={'pill' + (Number(f.weekday) === i + 1 ? ' on' : '')} onClick={() => setF({ ...f, weekday: i + 1 })}>{d}</button>)}</div>
        <div class="grid2">
          <div><label class="lbl">Frecuencia</label>
            <select value={f.every} onChange={(e) => setF({ ...f, every: e.target.value })}>
              <option value="1">Todas las semanas</option>
              <option value="2">Cada 2 semanas</option>
              <option value="3">Cada 3 semanas</option>
              <option value="4">Cada 4 semanas</option>
            </select>
          </div>
          <div><label class="lbl">Desde (primera vez)</label><input type="date" value={f.start} onInput={(e) => setF({ ...f, start: e.target.value })} /></div>
        </div>
        <button class="btn primary mt" onClick={add}>＋ Añadir reunión fija</button>
      </div>
    </>
  );
}

/** Ajustes: vacaciones y festivos. */
export function DaysOffSettings() {
  const st = S.settings();
  const c = ctx();
  const today = todayStr();
  const list = [...(st.daysOff || [])].sort((a, b) => (a.from < b.from ? -1 : 1));
  const [showPast, setShowPast] = useState(false);
  const set = (daysOff) => S.put({ id: 'settings', type: 'settings', daysOff });
  const [f, setF] = useState({ kind: 'Vacaciones', label: '', from: '', to: '' });
  const add = () => {
    if (!f.from) return;
    const to = f.to && f.to >= f.from ? f.to : f.from;
    let moved = 0;
    const { undo } = S.transaction(() => {
      set([...(st.daysOff || []), { id: S.uid(), from: f.from, to, label: f.label.trim() || f.kind }]);
      const c2 = ctx(); // ya con el día libre
      for (const t of openTasks())
        if (t.when && t.when.t === 'day' && t.when.d >= f.from && t.when.d <= to) {
          S.put({ id: t.id, when: { t: 'day', d: workOnOrAfter(t.when.d, c2.wd) }, order: null });
          moved++;
        }
    });
    setF({ ...f, label: '', from: '', to: '' });
    toast(`Día(s) libre(s) añadidos${moved ? ` · ${moved} tarea(s) movidas al siguiente día laborable` : ''}`, undo);
  };
  const wdNoOff = [...st.workdays];
  const visible = list.filter((o) => showPast || (o.to || o.from) >= today);
  return (
    <>
      {visible.length === 0 && <p class="muted small">Ningún día libre próximo.</p>}
      {visible.map((o) => (
        <div class="meet-row">
          <span>🏖 <b>{o.label}</b> <span class="muted">· {o.to && o.to !== o.from ? `${fmtShort(o.from)} – ${fmtShort(o.to)} (${workdaysBetween(o.from, o.to, wdNoOff)} días lab.)` : fmtShort(o.from)}</span></span>
          <button class="icon-btn sm" onClick={() => set((st.daysOff || []).filter((x) => x.id !== o.id))}>✕</button>
        </div>
      ))}
      {list.length > visible.length && <button class="link small" onClick={() => setShowPast(true)}>Ver pasados ({list.length - visible.length})</button>}
      <div class="box">
        <div class="pills">
          {['Vacaciones', 'Festivo', 'Formación fuera', 'Otro'].map((k) => <button class={'pill' + (f.kind === k ? ' on' : '')} onClick={() => setF({ ...f, kind: k })}>{k}</button>)}
        </div>
        <div class="grid3">
          <div><label class="lbl">Desde</label><input type="date" value={f.from} onInput={(e) => setF({ ...f, from: e.target.value })} /></div>
          <div><label class="lbl">Hasta (opcional)</label><input type="date" value={f.to} min={f.from} onInput={(e) => setF({ ...f, to: e.target.value })} /></div>
          <div><label class="lbl">Nota (opcional)</label><input value={f.label} onInput={(e) => setF({ ...f, label: e.target.value })} placeholder={f.kind === 'Festivo' ? 'Navidad, San Isidro…' : ''} /></div>
        </div>
        <button class="btn primary mt" disabled={!f.from} onClick={add}>＋ Añadir</button>
        <p class="muted small">Esos días no aparecen en Planificar, cuentan con capacidad 0 en Carga y en los plazos, y lo que tengas planificado salta al siguiente día laborable.</p>
      </div>
    </>
  );
}
