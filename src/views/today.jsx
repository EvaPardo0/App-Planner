import { useState } from 'preact/hooks';
import * as S from '../store.js';
import { useUI, setUI, toast, openModal, go } from '../ui.js';
import {
  ctx, todayPlan, dayItem, setDay, openTasks, tasks, effDue, whenStart, column, fmtH, sumHours, capacity,
  setWhen, complete, sortTasks, taskHours, TYPES,
} from '../logic.js';
import { TaskCard, SortList, CapBar, Section, Empty, QuickAdd, Chip } from '../components.jsx';
import { fmtLong, diffDays, addWork, rel } from '../dates.js';

export function reorderToday(id, toList, idx) {
  const c = ctx();
  const plan = todayPlan(c);
  const all = [...plan.fits, ...plan.over].filter((t) => t.id !== id);
  const t = S.get(id);
  const offset = toList === 'today-over' ? plan.fits.filter((x) => x.id !== id).length : 0;
  all.splice(Math.min(all.length, idx + offset), 0, t);
  return S.transaction(() => {
    if (column(t, c) !== 'today') S.put({ id, when: { t: 'day', d: c.today } });
    all.forEach((x, i) => S.put({ id: x.id, order: i }));
  });
}

export function Today() {
  const u = useUI();
  const c = ctx();
  const plan = todayPlan(c);
  const day = dayItem(c.today) || {};
  const next = plan.fits.find((t) => t.taskType !== 'wait');
  const followups = sortTasks(openTasks().filter((t) => t.taskType !== 'do' && t.followUp && t.followUp <= c.today), c);
  const risky = openTasks().filter((t) => {
    if (t.taskType === 'wait') return false;
    const d = effDue(t);
    if (!d) return false;
    const col = column(t, c);
    if (col === 'today') return false;
    if (diffDays(d, c.today) > 7) return false;
    const s = whenStart(t.when);
    return !s || s > d || ['later', 'someday', 'inbox', 'month', 'nextweek', 'week'].includes(col);
  });
  const doneToday = tasks().filter((t) => t.done && t.doneOn === c.today);
  const inboxN = openTasks().filter((t) => column(t, c) === 'inbox').length;
  const isWorkday = capacity(c.today, c) > 0 || c.wd.includes(((new Date().getDay() + 6) % 7) + 1);

  const moveOverToTomorrow = () => {
    const { undo } = setWhen(plan.over.map((t) => t.id), { t: 'day', d: c.tomorrow });
    toast(`${plan.over.length} tareas → mañana`, undo);
  };

  return (
    <div class="view today">
      <header class="vh">
        <div>
          <h1>Hoy</h1>
          <div class="sub">{fmtLong(c.today)}{!isWorkday && ' · día no laborable'}</div>
        </div>
        <div class="vh-r">
          <CapBar h={plan.planned + plan.done} cap={plan.cap} wide />
        </div>
      </header>

      <div class="today-tools">
        <label class="inline">
          Reuniones hoy
          <input type="number" class="num" min="0" step="0.5" value={day.meetings || 0}
            onInput={(e) => setDay(c.today, { meetings: Math.max(0, Number(e.target.value) || 0) })} /> h
        </label>
        {day.lost > 0 && <Chip tone="amber">perdidas {fmtH(day.lost)}</Chip>}
        <button class="btn sm" onClick={() => openModal({ kind: 'lost' })}>⏱ He perdido tiempo</button>
        <button class="btn sm" onClick={() => openModal({ kind: 'daily' })}>☀ Revisión del día</button>
        <span class="muted small">hecho {fmtH(plan.done)} · pendiente {fmtH(plan.planned)} · capacidad {fmtH(plan.cap)}</span>
      </div>

      <QuickAdd defaultWhen={{ t: 'day', d: c.today }} placeholder="Añadir para hoy…  (o escribe «mañana», «semana», #proyecto…)" />

      {next && (
        <div class="next" onClick={() => setUI({ editId: next.id })}>
          <div class="next-l">SIGUIENTE</div>
          <div class="next-t">{next.title}</div>
          <div class="next-m">
            {next.projectId && S.get(next.projectId)?.name}
            {next.size && ` · ${next.size}`}
            {effDue(next) && ` · vence ${rel(effDue(next), c.today)}`}
          </div>
          <button class="btn primary sm" onClick={(e) => { e.stopPropagation(); const { undo } = complete(next.id); toast('Hecho ✓', undo); }}>✓ Hecho</button>
        </div>
      )}

      <Section title="Plan de hoy" count={plan.fits.length} right={<span class="muted small">{fmtH(sumHours(plan.fits))}</span>}>
        <SortList listKey="today-fits" group="today" handle onDrop={(id, to, idx) => reorderToday(id, to, idx)} empty={plan.list.length ? '' : 'Nada planificado para hoy. Arrastra desde Planificar o añade arriba.'}>
          {plan.fits.map((t) => <TaskCard key={t.id} t={t} swipe handle c={c} />)}
        </SortList>
        <p class="hint">Desliza → para pasar a mañana, ← para marcar hecha. Arrastra por ⋮⋮ para reordenar.</p>
      </Section>

      {plan.over.length > 0 && (
        <Section title="No cabe hoy" count={plan.over.length} right={<button class="btn sm" onClick={moveOverToTomorrow}>Todo a mañana →</button>}>
          <p class="muted small">Con tu capacidad real de hoy esto no entra. No pasa nada: muévelo o reordena si algo es más importante.</p>
          <SortList listKey="today-over" group="today" handle onDrop={(id, to, idx) => reorderToday(id, to, idx)} cls="over">
            {plan.over.map((t) => <TaskCard key={t.id} t={t} swipe handle c={c} />)}
          </SortList>
        </Section>
      )}

      {followups.length > 0 && (
        <Section title="Seguimientos para hoy" count={followups.length}>
          <div class="list">
            {followups.map((t) => (
              <div class="fu-row">
                <TaskCard key={t.id} t={t} c={c} />
                <div class="fu-actions">
                  <button class="btn sm" title="Ya he preguntado; volver a mirar en unos días"
                    onClick={() => { const { undo } = S.transaction(() => S.put({ id: t.id, followUp: addWork(c.today, c.st.followUpDays || 3, c.wd) })); toast('Seguimiento pospuesto', undo); }}>
                    Preguntado → +{c.st.followUpDays || 3} d
                  </button>
                  <button class="btn sm" onClick={() => { const { undo } = complete(t.id); toast('Resuelto ✓', undo); }}>Resuelto</button>
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      {risky.length > 0 && (
        <Section title="⚠ Vence pronto y no está planificado a tiempo" count={risky.length}>
          <div class="list">
            {risky.map((t) => <TaskCard key={t.id} t={t} c={c} showWhen />)}
          </div>
        </Section>
      )}

      {inboxN > 0 && (
        <button class="banner" onClick={() => go('planner')}>📥 {inboxN} en la bandeja sin planificar → Planificar</button>
      )}

      {(() => {
        const last = S.getMeta('lastExport');
        const hasData = S.all('task').length > 0;
        const stale = hasData && (!last || diffDays(c.today, last) >= 7);
        return stale ? (
          <button class="banner" onClick={() => { S.downloadBackup(); toast('Copia descargada: guárdala en tu OneDrive'); }}>
            💾 {last ? `Tu última copia de seguridad es de hace ${diffDays(c.today, last)} días` : 'Aún no tienes copia de seguridad'} → Descargar copia ahora
          </button>
        ) : null;
      })()}

      {doneToday.length > 0 && (
        <Section title="Hecho hoy" count={doneToday.length} collapsed>
          <div class="list">{doneToday.map((t) => <TaskCard key={t.id} t={t} c={c} />)}</div>
        </Section>
      )}
    </div>
  );
}

// ---------- Modal: he perdido tiempo ----------
import { Modal } from '../components.jsx';
import { closeModal } from '../ui.js';
export function LostModal() {
  const c = ctx();
  const [h, setH] = useState(2);
  const day = dayItem(c.today) || {};
  // simulación: qué dejaría de caber
  const capNow = capacity(c.today, c);
  const capAfter = Math.max(0, capNow - h);
  const plan = todayPlan(c);
  const ordered = [...plan.fits, ...plan.over];
  const left = Math.max(0, capAfter - plan.done);
  let acc = 0;
  const keep = [], out = [];
  for (const t of ordered) {
    const x = taskHours(t);
    const urgent = effDue(t) && diffDays(effDue(t), c.today) <= 1;
    if (acc + x <= left + 0.001 || urgent) { keep.push(t); acc += x; } else out.push(t);
  }
  const [sel, setSel] = useState(null);
  const chosen = sel || new Set(out.map((t) => t.id));
  const apply = () => {
    const { undo } = S.transaction(() => {
      setDay(c.today, { lost: (day.lost || 0) + h });
      for (const id of chosen) S.put({ id, when: { t: 'day', d: c.tomorrow }, order: null });
    });
    closeModal();
    toast(`−${fmtH(h)} hoy · ${chosen.size} tareas → mañana`, undo);
  };
  return (
    <Modal title="He perdido tiempo" footer={<><button class="btn" onClick={closeModal}>Cancelar</button><button class="btn primary" onClick={apply}>Aplicar</button></>}>
      <div class="row gap">
        {[0.5, 1, 2, 3, 4].map((x) => <button class={'pill' + (h === x ? ' on' : '')} onClick={() => { setH(x); setSel(null); }}>{fmtH(x)}</button>)}
        <input type="number" class="num" step="0.5" min="0" value={h} onInput={(e) => { setH(Math.max(0, Number(e.target.value) || 0)); setSel(null); }} />
      </div>
      <p class="muted">Capacidad de hoy: {fmtH(capNow)} → {fmtH(capAfter)}. Propuesta (puedes desmarcar): pasar a mañana lo que ya no cabe, sin tocar lo que vence hoy o mañana.</p>
      {out.length === 0 && <Empty>Todo sigue cabiendo. Solo se descontará el tiempo.</Empty>}
      {out.map((t) => (
        <label class="check-row">
          <input type="checkbox" checked={chosen.has(t.id)} onChange={(e) => { const s = new Set(chosen); e.target.checked ? s.add(t.id) : s.delete(t.id); setSel(s); }} />
          {t.title} <span class="muted">· {t.size}</span>
        </label>
      ))}
    </Modal>
  );
}

// ---------- Modal: revisión del día ----------
export function DailyModal() {
  const c = ctx();
  const day = dayItem(c.today) || {};
  const plan = todayPlan(c);
  const rolled = sortTasks(openTasks().filter((t) => t.rolledOn === c.today && column(t, c) === 'today'), c);
  const followN = openTasks().filter((t) => t.taskType !== 'do' && t.followUp && t.followUp <= c.today).length;
  const dueSoon = openTasks().filter((t) => t.due && diffDays(t.due, c.today) <= 3 && t.due >= c.today);
  const finish = () => {
    setDay(c.today, { started: true });
    closeModal();
  };
  const mv = (t, w, label) => {
    const { undo } = setWhen(t.id, w);
    toast(`${t.title} → ${label}`, undo);
  };
  return (
    <Modal title={`Buenos días · ${fmtLong(c.today)}`} wide footer={<button class="btn primary" onClick={finish}>Empezar el día →</button>}>
      <div class="daily-cap">
        <label class="inline">Reuniones hoy
          <input type="number" class="num" min="0" step="0.5" value={day.meetings || 0} onInput={(e) => setDay(c.today, { meetings: Math.max(0, Number(e.target.value) || 0) })} /> h
        </label>
        <CapBar h={plan.planned + plan.done} cap={plan.cap} wide />
      </div>
      {plan.planned > plan.cap && <p class="warn-t">Tienes {fmtH(plan.planned)} planificadas para {fmtH(plan.cap)} de capacidad: decide abajo qué sale de hoy.</p>}
      {rolled.length > 0 ? (
        <>
          <h4>Arrastradas de días anteriores ({rolled.length})</h4>
          <p class="muted small">Ya están en Hoy. Confirma o recolócalas con un toque.</p>
          {rolled.map((t) => (
            <div class="daily-row">
              <div class="daily-t">
                {t.title}
                <span class="muted small"> · {t.size}{t.rolled >= 3 ? ` · ↻${t.rolled} ¿partirla o delegarla?` : ''}</span>
              </div>
              <div class="row gap wrap">
                <button class="btn sm" onClick={() => mv(t, { t: 'day', d: c.tomorrow }, 'mañana')}>Mañana</button>
                <button class="btn sm" onClick={() => mv(t, { t: 'week', d: c.thisMon }, 'esta semana')}>Semana</button>
                <button class="btn sm" onClick={() => mv(t, { t: 'week', d: c.nextMon }, 'próx. semana')}>Próx. sem.</button>
                <button class="btn sm" onClick={() => mv(t, { t: 'someday' }, 'algún día')}>Algún día</button>
                <button class="btn sm" onClick={() => { const { undo } = complete(t.id); toast('Hecho ✓', undo); }}>✓</button>
              </div>
            </div>
          ))}
        </>
      ) : (
        <p class="muted">No se ha arrastrado nada de días anteriores.</p>
      )}
      {dueSoon.length > 0 && (
        <>
          <h4>Vence en los próximos 3 días</h4>
          {dueSoon.map((t) => <div class="daily-row"><div class="daily-t">{t.title} <span class="muted small">· vence {rel(t.due, c.today)}</span></div></div>)}
        </>
      )}
      {followN > 0 && <p class="muted">👁 {followN} seguimiento(s) pendientes hoy (los verás en Hoy).</p>}
    </Modal>
  );
}
