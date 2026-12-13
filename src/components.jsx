import { useEffect, useRef, useState } from 'preact/hooks';
import Sortable from 'sortablejs';
import * as S from './store.js';
import { useUI, setUI, toggleSel, toast, clearSel, closeModal, openModal } from './ui.js';
import {
  ctx, effDue, whenStart, whenLabel, complete, setWhen, shiftTasks, parseQuick, createFromQuick,
  fmtH, TYPES, SIZE_LABEL, column,
} from './logic.js';
import { diffDays, rel, fmtShort, addDays, dayName, fmtDM, fmtDay, isWork } from './dates.js';

export const TYPE_ICON = { check: '👁', wait: '⏳' };

export function Chip({ children, tone, title }) {
  return <span class={'chip' + (tone ? ' ' + tone : '')} title={title}>{children}</span>;
}

export function ProjectTag({ p }) {
  if (!p) return null;
  return (
    <span class="ptag">
      <i style={{ background: p.color || '#888' }} />
      {p.name}
    </span>
  );
}

export function CapBar({ h, cap, wide }) {
  const pct = cap > 0 ? h / cap : h > 0 ? 9 : 0;
  const tone = pct > 1 ? 'red' : pct > 0.8 ? 'amber' : 'green';
  return (
    <div class={'capbar ' + (wide ? 'wide' : '')} title={`${fmtH(h)} de ${fmtH(cap)}`}>
      <div class="capbar-track">
        <div class={'capbar-fill ' + tone} style={{ width: Math.min(100, pct * 100) + '%' }} />
      </div>
      <span class={'capbar-txt ' + (pct > 1 ? 'red-t' : '')}>
        {fmtH(h)} / {fmtH(cap)}
      </span>
    </div>
  );
}

// ---------- Tarjeta de tarea ----------
export function TaskCard({ t, swipe, handle, hideProject, showWhen, c = ctx() }) {
  const u = useUI();
  const ref = useRef();
  const st = useRef(null);
  const [dx, setDx] = useState(0);
  const p = t.projectId && S.get(t.projectId);
  const person = t.personId && S.get(t.personId);
  const due = effDue(t);
  const dueDays = due ? diffDays(due, c.today) : null;
  const start = whenStart(t.when);
  const late = !t.done && due && start && start > due;
  const cl = t.checklist || [];
  const cld = cl.filter((x) => x.done).length;
  const sel = u.selection.has(t.id);

  function click(e) {
    if (st.current && st.current.moved) return;
    if (u.selecting || e.ctrlKey || e.metaKey || e.shiftKey) {
      e.preventDefault();
      toggleSel(t.id);
      return;
    }
    setUI({ editId: t.id });
  }
  function check(e) {
    e.stopPropagation();
    const { undo } = complete(t.id, !t.done);
    if (!t.done) toast('Hecho ✓', undo);
  }
  const onDown = (e) => {
    if (!swipe || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (e.target.closest('.chk,.handle')) return;
    st.current = { x: e.clientX, y: e.clientY, active: false, moved: false };
  };
  const onMove = (e) => {
    const s = st.current;
    if (!s) return;
    const ddx = e.clientX - s.x, ddy = e.clientY - s.y;
    if (!s.active) {
      if (Math.abs(ddx) > 14 && Math.abs(ddx) > Math.abs(ddy) * 1.6) {
        s.active = true;
        s.moved = true;
        try { ref.current.setPointerCapture(e.pointerId); } catch {}
      } else if (Math.abs(ddy) > 12) {
        st.current = null;
        return;
      }
    }
    if (s.active) setDx(ddx);
  };
  const onUp = () => {
    const s = st.current;
    if (s && s.active) {
      if (dx > 90) {
        const { undo } = setWhen(t.id, { t: 'day', d: c.tomorrow });
        toast('→ ' + (c.tomorrow === addDays(c.today, 1) ? 'Mañana' : fmtShort(c.tomorrow)), undo);
      } else if (dx < -90) {
        const { undo } = complete(t.id, true);
        toast('Hecho ✓', undo);
      }
      setDx(0);
      setTimeout(() => (st.current = null), 30);
    } else st.current = null;
  };

  return (
    <div class="tw" data-id={t.id}>
      {dx !== 0 && (
        <div class={'swipe-bg ' + (dx > 0 ? 'right' : 'left')}>
          <span>{dx > 0 ? '→ Mañana' : ''}</span>
          <span>{dx < 0 ? 'Hecho ✓' : ''}</span>
        </div>
      )}
      <div
        ref={ref}
        class={'task' + (t.done ? ' done' : '') + (sel ? ' sel' : '') + (t.dormant ? ' dormant' : '')}
        onClick={click}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        style={dx ? { transform: `translateX(${dx}px)`, transition: 'none' } : null}
      >
        {handle && <span class="handle" title="Arrastrar">⋮⋮</span>}
        <button class={'chk' + (t.done ? ' on' : '')} onClick={check} aria-label="Completar" title="Completar">
          {t.done ? '✓' : ''}
        </button>
        <div class="tbody">
          <div class="ttitle">
            {t.dormant && <span title="Durmiente: se activa sola">💤 </span>}
            {TYPE_ICON[t.taskType] && <span title={TYPES[t.taskType]}>{TYPE_ICON[t.taskType]} </span>}
            {t.priority === 1 && <span class="prio" title="Prioridad alta">!</span>}
            {t.title}
          </div>
          <div class="tmeta">
            {!hideProject && p && <ProjectTag p={p} />}
            {showWhen && <Chip>{whenLabel(t.when, c)}</Chip>}
            {t.taskType !== 'wait' && <Chip tone="size" title={SIZE_LABEL[t.size]}>{t.size || 'S'}</Chip>}
            {due && (
              <Chip tone={dueDays < 0 ? 'red' : dueDays <= 2 ? 'amber' : ''}>
                {t.due ? 'vence' : 'hito'} {rel(due, c.today)}
              </Chip>
            )}
            {late && <Chip tone="red">planificada tras vencer</Chip>}
            {t.rolled > 0 && !t.done && <Chip tone={t.rolled >= 3 ? 'amber' : ''} title="Veces arrastrada">↻{t.rolled}</Chip>}
            {person && <Chip>@{person.name}</Chip>}
            {cl.length > 0 && <Chip>☑ {cld}/{cl.length}</Chip>}
            {t.blocking && <Chip tone="amber">⚑ bloquea</Chip>}
            {t.followUp && t.taskType !== 'do' && !t.done && (
              <Chip tone={t.followUp <= c.today ? 'amber' : ''}>seguir {rel(t.followUp, c.today)}</Chip>
            )}
            {t.slot && <Chip title="Momento del día">{t.slot === 'am' ? '🌅 mañana' : '🌇 tarde'}</Chip>}
            {t.repeat && t.repeat.unit && <Chip title="Se repite">🔁</Chip>}
            {(t.links || []).length > 0 && <Chip title="Enlaces">🔗{t.links.length}</Chip>}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------- Lista arrastrable ----------
export function SortList({ listKey, group, handle, onDrop, children, cls, empty, sort = true }) {
  const ref = useRef();
  const cb = useRef(onDrop);
  cb.current = onDrop;
  useEffect(() => {
    const s = Sortable.create(ref.current, {
      group: group || listKey,
      sort,
      animation: 150,
      handle: handle ? '.handle' : undefined,
      delay: 200,
      delayOnTouchOnly: true,
      touchStartThreshold: 6,
      draggable: '.tw',
      ghostClass: 'ghost',
      chosenClass: 'chosen',
      dragClass: 'dragging',
      filter: '.chk',
      preventOnFilter: false,
      emptyInsertThreshold: 40,
      scroll: true,
      bubbleScroll: true,
      forceAutoScrollFallback: true,
      scrollSensitivity: 80,
      onEnd: (e) => {
        const { item, from, to, oldIndex, newDraggableIndex } = e;
        if (from === to && oldIndex === e.newIndex) return;
        to.removeChild(item);
        from.insertBefore(item, from.children[oldIndex] || null);
        cb.current && cb.current(item.dataset.id, to.dataset.list, newDraggableIndex, from.dataset.list);
      },
    });
    return () => s.destroy();
  }, []);
  return (
    <div ref={ref} class={'list ' + (cls || '')} data-list={listKey} data-empty={empty || ''}>
      {children}
    </div>
  );
}

// ---------- Captura rápida ----------
export function QuickAdd({ projectId, milestoneId, defaultWhen, placeholder, id, compact }) {
  const [v, setV] = useState('');
  const c = ctx();
  const r = v.trim() ? parseQuick(v, c) : null;
  function submit(e) {
    e && e.preventDefault();
    if (!v.trim()) return;
    const out = createFromQuick(v, { projectId, milestoneId, when: defaultWhen });
    if (!out) return;
    const t = out.result;
    setV('');
    toast('Añadida → ' + whenLabel(t.when, c), out.undo);
  }
  const p = r && (r.projectId ? S.get(r.projectId) : projectId ? S.get(projectId) : null);
  return (
    <form class={'quick ' + (compact ? 'compact' : '')} onSubmit={submit}>
      <div class="quick-row">
        <span class="quick-plus">＋</span>
        <input
          id={id}
          value={v}
          onInput={(e) => setV(e.target.value)}
          placeholder={placeholder || 'Nueva tarea…  ej: informe de ensayo #proyecto @persona mañana M !18/12'}
          autocomplete="off"
          enterkeyhint="done"
          onKeyDown={(e) => e.key === 'Escape' && (setV(''), e.target.blur())}
        />
        {v.trim() && <button class="btn primary sm" type="submit">Añadir</button>}
      </div>
      {r && (
        <div class="quick-prev">
          <Chip>{r.title || '—'}</Chip>
          {p && <ProjectTag p={p} />}
          <Chip tone="blue">{whenLabel(r.when || defaultWhen || { t: 'inbox' }, c)}</Chip>
          {r.size && <Chip tone="size">{r.size}</Chip>}
          {r.due && <Chip tone="amber">vence {fmtDM(r.due)}</Chip>}
          {r.personId && <Chip>@{S.get(r.personId).name}</Chip>}
          {r.newPerson && <Chip>@{r.newPerson} (nueva)</Chip>}
          {r.taskType && <Chip>{TYPES[r.taskType]}</Chip>}
          {r.priority === 1 && <Chip tone="red">alta</Chip>}
          {r.blocking && <Chip tone="amber">bloquea</Chip>}
          {r.slot && <Chip>{r.slot === 'am' ? 'por la mañana' : 'por la tarde'}</Chip>}
          {r.warn.map((w) => <Chip tone="red">{w}</Chip>)}
        </div>
      )}
    </form>
  );
}

// ---------- Modal ----------
export function Modal({ title, onClose, children, wide, footer }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && (onClose || closeModal)();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  return (
    <div class="overlay" onClick={(e) => e.target === e.currentTarget && (onClose || closeModal)()}>
      <div class={'modal ' + (wide ? 'wide' : '')} role="dialog">
        <div class="modal-h">
          <h3>{title}</h3>
          <button class="icon-btn" onClick={onClose || closeModal} aria-label="Cerrar">✕</button>
        </div>
        <div class="modal-b">{children}</div>
        {footer && <div class="modal-f">{footer}</div>}
      </div>
    </div>
  );
}

// ---------- Mover a… ----------
export function horizonOptions(c) {
  const out = [
    ['Hoy', { t: 'day', d: c.today }],
    [c.tomorrow === addDays(c.today, 1) ? 'Mañana' : 'Próx. día lab.', { t: 'day', d: c.tomorrow }],
  ];
  out.push(
    ['Esta semana', { t: 'week', d: c.thisMon }],
    ['Próx. semana', { t: 'week', d: c.nextMon }],
    ['Este mes', { t: 'month', d: c.thisMonth }],
    ['Más adelante', { t: 'later' }],
    ['Algún día', { t: 'someday' }],
    ['Bandeja', { t: 'inbox' }],
  );
  return out;
}

/** Fila de los próximos días laborables para elegir un día concreto con un toque. */
export function DayStrip({ value, due, onPick, n = 10 }) {
  const c = ctx();
  const days = [];
  for (let d = c.today, i = 0; days.length < n && i < 40; d = addDays(d, 1), i++) if (isWork(d, c.wd)) days.push(d);
  return (
    <div class="daystrip">
      {days.map((d, i) => {
        const newWeek = i > 0 && d >= c.nextMon && days[i - 1] < c.nextMon;
        return (
          <>
            {newWeek && <span class="ds-sep" />}
            <button type="button" class={'ds' + (value === d ? ' on' : '') + (due === d ? ' due' : '') + (due && d > due ? ' late' : '')}
              onClick={() => onPick(d)} title={fmtShort(d) + (due === d ? ' · vence' : '')}>
              <span class="ds-w">{d === c.today ? 'hoy' : fmtDay(d)}</span>
              <span class="ds-n">{Number(d.slice(8))}</span>
            </button>
          </>
        );
      })}
    </div>
  );
}

export function MoveModal({ ids }) {
  const c = ctx();
  const [date, setDate] = useState('');
  const apply = (w, label) => {
    const { undo } = setWhen(ids, w);
    closeModal();
    clearSel();
    toast(`${ids.length > 1 ? ids.length + ' tareas' : 'Tarea'} → ${label}`, undo);
  };
  const shift = (n, label) => {
    const { undo } = shiftTasks(ids, n, c);
    closeModal();
    clearSel();
    toast(`${ids.length > 1 ? ids.length + ' tareas' : 'Tarea'} ${label}`, undo);
  };
  return (
    <Modal title={ids.length > 1 ? `Mover ${ids.length} tareas` : 'Mover tarea'}>
      <div class="grid-btns">
        {horizonOptions(c).map(([l, w]) => (
          <button class="btn" onClick={() => apply(w, l)}>{l}</button>
        ))}
      </div>
      <label class="lbl">Un día concreto</label>
      <DayStrip onPick={(d) => apply({ t: 'day', d }, fmtShort(d))} />
      <div class="row gap mt">
        <button class="btn" onClick={() => shift(1, '+1 día')}>+1 día lab.</button>
        <button class="btn" onClick={() => shift(5, '+1 semana')}>+1 semana</button>
        <button class="btn" onClick={() => shift(-1, '−1 día')}>−1 día</button>
      </div>
      <div class="row gap mt">
        <input type="date" value={date} onInput={(e) => setDate(e.target.value)} />
        <button class="btn primary" disabled={!date} onClick={() => apply({ t: 'day', d: date }, fmtShort(date))}>
          Al día elegido
        </button>
      </div>
    </Modal>
  );
}

// ---------- Barra de selección múltiple ----------
export function ActionBar() {
  const u = useUI();
  const ids = [...u.selection];
  if (!u.selecting) return null;
  const c = ctx();
  const projects = S.all('project').filter((p) => !p.archived);
  const doAll = () => {
    const { undo } = S.transaction(() => ids.forEach((id) => complete(id, true)));
    clearSel();
    toast(`${ids.length} hechas ✓`, undo);
  };
  const del = () => {
    if (!confirm(`¿Borrar ${ids.length} tarea(s)?`)) return;
    const { undo } = S.transaction(() => ids.forEach((id) => S.remove(id)));
    clearSel();
    toast('Borradas', undo);
  };
  const setProj = (pid) => {
    const { undo } = S.transaction(() => ids.forEach((id) => S.put({ id, projectId: pid || null })));
    clearSel();
    toast('Proyecto cambiado', undo);
  };
  const quick = (w, l) => {
    const { undo } = setWhen(ids, w);
    clearSel();
    toast(`${ids.length} → ${l}`, undo);
  };
  return (
    <div class="actionbar">
      <span class="ab-count">{ids.length} sel.</span>
      <button class="btn sm" disabled={!ids.length} onClick={() => quick({ t: 'day', d: c.today }, 'Hoy')}>Hoy</button>
      <button class="btn sm" disabled={!ids.length} onClick={() => quick({ t: 'day', d: c.tomorrow }, 'Mañana')}>Mañana</button>
      <button class="btn sm" disabled={!ids.length} onClick={() => openModal({ kind: 'move', ids })}>Mover…</button>
      <button class="btn sm" disabled={!ids.length} onClick={doAll}>✓ Hecho</button>
      <select class="sm" disabled={!ids.length} onChange={(e) => e.target.value !== '_' && setProj(e.target.value)} value="_">
        <option value="_">Proyecto…</option>
        <option value="">(sin proyecto)</option>
        {projects.map((p) => <option value={p.id}>{p.name}</option>)}
      </select>
      <button class="btn sm danger" disabled={!ids.length} onClick={del}>Borrar</button>
      <button class="btn sm ghost" onClick={clearSel}>✕</button>
    </div>
  );
}

export function Toast() {
  const u = useUI();
  if (!u.toast) return null;
  return (
    <div class="toast" key={u.toast.k}>
      <span>{u.toast.text}</span>
      {u.toast.undo && (
        <button
          onClick={() => {
            u.toast.undo();
            setUI({ toast: null });
          }}
        >
          Deshacer
        </button>
      )}
    </div>
  );
}

export function Section({ title, right, children, collapsed: initial, count }) {
  const [col, setCol] = useState(!!initial);
  return (
    <section class="sec">
      <div class="sec-h">
        <button class="sec-t" onClick={() => setCol(!col)}>
          <span class="caret">{col ? '▸' : '▾'}</span> {title}
          {count !== undefined && <span class="count">{count}</span>}
        </button>
        <div class="sec-r">{right}</div>
      </div>
      {!col && children}
    </section>
  );
}

export function Empty({ children }) {
  return <div class="empty">{children}</div>;
}
