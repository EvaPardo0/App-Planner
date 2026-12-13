import { useState, useEffect } from 'preact/hooks';
import * as S from '../store.js';
import { toast, go, openModal, closeModal } from '../ui.js';
import {
  ctx, openTasks, tasks, column, sortTasks, weekLoads, fmtH, report, moveMilestone, setWhen, complete,
  SIZES, TYPES,
} from '../logic.js';
import { TaskCard, Section, Empty, Chip, CapBar, Modal } from '../components.jsx';
import { copyText } from './load.jsx';
import { addWork, addDays, fmtDM, fmtShort, rel, diffDays } from '../dates.js';
import * as Sync from '../sync.js';
import { DaysOffSettings, RecurringMeetingsSettings } from './meetings.jsx';

export function Review() {
  const c = ctx();
  const inbox = sortTasks(openTasks().filter((t) => column(t, c) === 'inbox'), c);
  const waits = sortTasks(openTasks().filter((t) => t.taskType !== 'do'), c);
  const stale = sortTasks(openTasks().filter((t) => (t.rolled || 0) >= 3), c);
  const dormant = tasks().filter((t) => t.dormant && !t.done);
  const loads = weekLoads(4, c);
  const ms = S.all('milestone').filter((m) => !m.done && m.date <= addDays(c.today, 28)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const last = S.getMeta('lastWeekly');
  const fu = (t, n) => {
    const { undo } = S.transaction(() => S.put({ id: t.id, followUp: addWork(c.today, n, c.wd) }));
    toast('Seguimiento ' + rel(addWork(c.today, n, c.wd), c.today), undo);
  };
  return (
    <div class="view review">
      <header class="vh">
        <div>
          <h1>Revisión semanal</h1>
          <div class="sub">15 minutos, de arriba abajo. {last ? `Última: ${fmtShort(last)}.` : ''}</div>
        </div>
        <div class="vh-r"><button class="btn primary" onClick={() => { S.setMeta('lastWeekly', c.today); toast('Revisión registrada ✓'); }}>Marcar revisión hecha</button></div>
      </header>

      <Section title="1 · Vaciar la bandeja" count={inbox.length}>
        {inbox.length ? <p class="muted small">Dale a cada una un cuándo (toca → horizonte) o bórrala.</p> : <Empty>Bandeja vacía ✓</Empty>}
        <div class="list">{inbox.map((t) => <TaskCard t={t} c={c} swipe />)}</div>
      </Section>

      <Section title="2 · Seguimientos y esperas" count={waits.length}>
        {!waits.length && <Empty>Nada en espera ni por supervisar.</Empty>}
        {waits.map((t) => (
          <div class="fu-row">
            <TaskCard t={t} c={c} />
            <div class="fu-actions">
              <button class="btn sm" onClick={() => fu(t, 1)}>Mañana</button>
              <button class="btn sm" onClick={() => fu(t, 3)}>+3 d</button>
              <button class="btn sm" onClick={() => fu(t, 5)}>+1 sem</button>
              <button class="btn sm" onClick={() => { const { undo } = complete(t.id); toast('Resuelto ✓', undo); }}>Resuelto</button>
            </div>
          </div>
        ))}
      </Section>

      <Section title="3 · Arrastradas 3+ veces" count={stale.length}>
        {stale.length ? <p class="muted small">Si algo se arrastra tanto, o es demasiado grande (pártela), o no es tuya (deléga/pásala a supervisar), o no importa (Algún día).</p> : <Empty>Nada atascado ✓</Empty>}
        {stale.map((t) => (
          <div class="fu-row">
            <TaskCard t={t} c={c} />
            <div class="fu-actions">
              <button class="btn sm" onClick={() => { const { undo } = setWhen(t.id, { t: 'someday' }); toast('→ Algún día', undo); }}>Algún día</button>
              <button class="btn sm" onClick={() => { S.put({ id: t.id, taskType: 'check', rolled: 0 }); toast('Ahora es «supervisar»'); }}>Delegar</button>
              <button class="btn sm" onClick={() => S.put({ id: t.id, rolled: 0 })}>Reiniciar ↻</button>
            </div>
          </div>
        ))}
      </Section>

      <Section title="4 · Carga de las próximas 4 semanas">
        {loads.map((w) => (
          <div class="row gap wk-mini">
            <b>S{w.week}</b><span class="muted small">{fmtDM(w.mon)}</span>
            <CapBar h={w.hours} cap={w.cap} wide />
          </div>
        ))}
        <button class="btn sm mt" onClick={() => go('planner')}>Ajustar en Planificar →</button>
      </Section>

      <Section title="5 · Hitos de las próximas 4 semanas" count={ms.length}>
        {!ms.length && <Empty>Sin hitos próximos.</Empty>}
        {ms.map((m) => (
          <div class="ms-row">
            <div class="ms-main" onClick={() => openModal({ kind: 'milestone', projectId: m.projectId, id: m.id })}>
              <b>◆ {m.name}</b> <span class="muted">· {S.get(m.projectId)?.name} · {fmtShort(m.date)} ({rel(m.date, c.today)})</span>
              {m.baseline && m.baseline !== m.date && <Chip tone="red">{diffDays(m.date, m.baseline) > 0 ? '+' : ''}{diffDays(m.date, m.baseline)} d</Chip>}
            </div>
            <button class="btn sm" onClick={() => { const r = moveMilestone(m.id, addDays(m.date, 7)); r && toast('Hito +1 semana', r.undo); }}>+1 sem</button>
          </div>
        ))}
      </Section>

      {dormant.length > 0 && (
        <Section title="6 · Durmientes (esperando a que pase algo)" count={dormant.length} collapsed>
          <div class="list">{dormant.map((t) => <TaskCard t={t} c={c} />)}</div>
        </Section>
      )}

      <Section title="7 · Informe para tu responsable">
        <pre class="report">{report(c)}</pre>
        <button class="btn primary" onClick={() => copyText(report(c))}>📋 Copiar informe</button>
      </Section>
    </div>
  );
}

// ---------- Ajustes ----------
export function Settings() {
  const st = S.settings();
  const set = (p) => S.put({ id: 'settings', type: 'settings', ...p });
  const [sync, setSync] = useState(Sync.getStatus());
  useEffect(() => Sync.onStatus(() => setSync(Sync.getStatus())), []);
  const [cfg, setCfg] = useState(Sync.cfg() || { url: '', key: '' });
  const [cred, setCred] = useState({ email: '', pw: '' });
  const [busy, setBusy] = useState(false);
  const templates = S.all('template');
  const days = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  const run = async (fn) => {
    setBusy(true);
    try { await fn(); } catch (e) { alert(e.message || e); } finally { setBusy(false); }
  };
  return (
    <div class="view settings">
      <header class="vh"><div><h1>Ajustes</h1></div></header>

      <Section title="Capacidad">
        <div class="grid3">
          <div><label class="lbl">Horas de jornada (por defecto)</label><input type="number" step="0.25" min="1" max="14" value={st.hoursPerDay} onInput={(e) => set({ hoursPerDay: Number(e.target.value) || 8 })} /></div>
          <div><label class="lbl">Colchón imprevistos %</label><input type="number" min="0" max="80" step="5" value={Math.round(st.buffer * 100)} onInput={(e) => set({ buffer: Math.min(0.8, Math.max(0, (Number(e.target.value) || 0) / 100)) })} /></div>
          <div><label class="lbl">Seguimiento por defecto (días)</label><input type="number" min="1" max="20" value={st.followUpDays || 3} onInput={(e) => set({ followUpDays: Number(e.target.value) || 3 })} /></div>
        </div>
        <label class="lbl">Días laborables</label>
        <div class="pills">
          {days.map((d, i) => {
            const on = st.workdays.includes(i + 1);
            return <button class={'pill' + (on ? ' on' : '')} onClick={() => set({ workdays: on ? st.workdays.filter((x) => x !== i + 1) : [...st.workdays, i + 1].sort() })}>{d}</button>;
          })}
        </div>
        <label class="lbl">Horas de cada día <span class="muted">(déjalo vacío para usar las de por defecto)</span></label>
        <div class="hours-days">
          {days.map((d, i) => st.workdays.includes(i + 1) ? (
            <label class="hd">
              <span>{d}</span>
              <input type="number" step="0.25" min="0" max="14" placeholder={String(st.hoursPerDay)}
                value={st.hoursByDay && st.hoursByDay[i + 1] != null ? st.hoursByDay[i + 1] : ''}
                onInput={(e) => {
                  const hb = { ...(st.hoursByDay || {}) };
                  if (e.target.value === '') delete hb[i + 1];
                  else hb[i + 1] = Number(e.target.value);
                  set({ hoursByDay: hb });
                }} />
            </label>
          ) : null)}
        </div>
        <p class="muted small">
          Capacidad de foco por día con tus ajustes, sin reuniones:{' '}
          {days.map((d, i) => st.workdays.includes(i + 1) ? `${d} ${fmtH((((st.hoursByDay || {})[i + 1] ?? st.hoursPerDay)) * (1 - st.buffer))}` : null).filter(Boolean).join(' · ')}
          {' '}· total semana {fmtH(st.workdays.reduce((a, n) => a + (((st.hoursByDay || {})[n] ?? st.hoursPerDay)) * (1 - st.buffer), 0))}
        </p>
        <p class="muted small">Capacidad de foco de un día = (jornada − reuniones) × (1 − colchón) − tiempo perdido. Si apuntas las reuniones y usas «He perdido tiempo», el colchón puede ser bajo (10–15 %): solo cubre interrupciones pequeñas. Las reuniones fijas y los días libres se configuran abajo; las puntuales, desde Hoy o tocando la cabecera de un día en Planificar.</p>
      </Section>

      <Section title="Vacaciones y festivos">
        <DaysOffSettings />
      </Section>

      <Section title="Reuniones fijas">
        <RecurringMeetingsSettings />
      </Section>

      <Section title="Sincronización entre ordenador y móvil">
        <p class="muted small">
          Estado: <b>{{ local: 'solo en este dispositivo', signedout: 'configurado, sin sesión', syncing: 'sincronizando…', ok: 'sincronizado ✓', offline: 'sin conexión (se sincroniza al volver)', error: 'error' }[sync.status]}</b>
          {sync.email && ` · ${sync.email}`}
          {sync.error && <span class="red-t"> · {sync.error}</span>}
        </p>
        {sync.status === 'local' || sync.status === 'signedout' ? (
          <>
            <div class="grid2">
              <div><label class="lbl">Project URL de Supabase</label><input value={cfg.url} onInput={(e) => setCfg({ ...cfg, url: e.target.value })} placeholder="https://xxxx.supabase.co" /></div>
              <div><label class="lbl">Clave pública (anon / publishable)</label><input value={cfg.key} onInput={(e) => setCfg({ ...cfg, key: e.target.value })} placeholder="eyJ… o sb_publishable_…" /></div>
            </div>
            {sync.status === 'local' && <button class="btn" disabled={busy || !cfg.url || !cfg.key} onClick={() => run(() => Sync.configure(cfg.url, cfg.key))}>Guardar conexión</button>}
            {sync.status === 'signedout' && (
              <>
                <div class="grid2 mt">
                  <div><label class="lbl">Email</label><input type="email" autocomplete="username" value={cred.email} onInput={(e) => setCred({ ...cred, email: e.target.value })} /></div>
                  <div><label class="lbl">Contraseña</label><input type="password" autocomplete="current-password" value={cred.pw} onInput={(e) => setCred({ ...cred, pw: e.target.value })} /></div>
                </div>
                <div class="row gap">
                  <button class="btn primary" disabled={busy} onClick={() => run(() => Sync.signIn(cred.email, cred.pw))}>Entrar y sincronizar</button>
                  <button class="btn ghost" onClick={() => { Sync.forget(); setCfg({ url: '', key: '' }); }}>Quitar conexión</button>
                </div>
              </>
            )}
            <p class="muted small">Los pasos para crear tu base de datos gratuita están en el README del repositorio. La URL y la clave se guardan solo en este dispositivo.</p>
          </>
        ) : (
          <div class="row gap">
            <button class="btn" onClick={() => Sync.syncNow()}>Sincronizar ahora</button>
            <button class="btn ghost" onClick={() => run(() => Sync.signOut())}>Cerrar sesión</button>
          </div>
        )}
      </Section>

      <Section title="Plantillas de proyecto" count={templates.length}>
        {templates.map((t) => (
          <div class="prow static">
            <span>{t.name} <span class="muted small">· {(t.tasks || []).length} tareas · {(t.milestones || []).length} hitos</span></span>
            <span class="row gap">
              <button class="btn sm" onClick={() => openModal({ kind: 'template', id: t.id })}>Editar</button>
            </span>
          </div>
        ))}
        <button class="btn sm mt" onClick={() => { const t = S.create('template', { name: 'Nueva plantilla', anchorLabel: 'Fecha ancla', tasks: [], milestones: [], deliverables: [] }); openModal({ kind: 'template', id: t.id }); }}>＋ Plantilla</button>
      </Section>

      <Section title="Captura rápida: cómo escribir">
        <div class="help">
          <p>Escribe la tarea y, al final, lo que quieras de esto (vale con dictado por voz):</p>
          <ul>
            <li><code>#proyecto</code> (basta el principio del nombre) · <code>@persona</code> (si no existe, se crea)</li>
            <li>Cuándo: <code>hoy</code>, <code>mañana</code>, <code>pasado mañana</code>, <code>viernes</code>, <code>semana</code>, <code>próxima semana</code>, <code>mes</code>, <code>más adelante</code>, <code>algún día</code>, <code>18/12</code></li>
            <li>Vence: <code>!18/12</code>, <code>!viernes</code> o <code>vence 18/12</code></li>
            <li>Tamaño: <code>XS</code> <code>S</code> <code>M</code> <code>L</code> o <code>30min</code>, <code>2h</code></li>
            <li>Momento: <code>por la tarde</code>, <code>por la mañana</code> (ojo: <code>mañana</code> sola es el día de mañana)</li>
            <li>Tipo: <code>espera</code>, <code>supervisar</code> · Prioridad: <code>urgente</code>/<code>p1</code>, <code>p3</code> · <code>bloquea</code></li>
          </ul>
          <p>Ejemplo: <code>revisar procedimiento de vibración #campaña @Luis viernes M !20/12</code></p>
          <p>Atajos de teclado (ordenador): <code>N</code> nueva tarea · <code>1</code>–<code>8</code> cambiar de vista · <code>Esc</code> cerrar.</p>
        </div>
      </Section>

      <Section title="Versión">
        <p class="muted small">Versión instalada: <b>{__BUILD__}</b>. Las actualizaciones llegan solas al abrir la app o volver a ella.</p>
        <button class="btn" onClick={() => { window.__checkForUpdate && window.__checkForUpdate(); toast('Buscando actualización… si la hay, la app se recargará sola'); setTimeout(() => location.reload(), 2500); }}>Buscar actualización ahora</button>
      </Section>

      <Section title="Copia de seguridad">
        <p class="muted small">
          Sin sincronización, tus datos viven solo en el navegador de este dispositivo. Si se borran los datos de navegación, se pierden: exporta una copia de vez en cuando y guárdala en tu OneDrive.
          {S.getMeta('lastExport') ? ` Última copia: ${S.getMeta('lastExport')}.` : ' Aún no has hecho ninguna copia.'}
        </p>
        <div class="row gap wrap">
          <button class="btn" onClick={() => S.downloadBackup()}>Exportar copia (JSON)</button>
          <label class="btn">Importar JSON<input type="file" accept="application/json" hidden onChange={async (e) => {
            const f = e.target.files[0];
            if (!f) return;
            try { S.importJSON(await f.text()); toast('Importado ✓'); } catch (err) { alert(err.message); }
          }} /></label>
          <button class="btn danger" onClick={() => { if (confirm('¿Borrar todos los datos de ESTE dispositivo? (lo sincronizado sigue en la nube)')) S.wipeLocal(); }}>Borrar datos locales</button>
        </div>
      </Section>
    </div>
  );
}

export function TemplateModal({ id }) {
  const t = S.get(id);
  if (!t) return null;
  const set = (p) => S.put({ id, ...p });
  const rows = t.tasks || [];
  const mrows = t.milestones || [];
  const setRow = (i, p) => set({ tasks: rows.map((r, j) => (j === i ? { ...r, ...p } : r)) });
  const setM = (i, p) => set({ milestones: mrows.map((r, j) => (j === i ? { ...r, ...p } : r)) });
  return (
    <Modal title="Editar plantilla" wide footer={<>
      <button class="btn danger" onClick={() => { if (confirm('¿Borrar plantilla?')) { S.remove(id); closeModal(); } }}>Borrar</button>
      <span class="grow" />
      <button class="btn primary" onClick={closeModal}>Listo</button>
    </>}>
      <div class="grid2">
        <div><label class="lbl">Nombre</label><input value={t.name} onInput={(e) => set({ name: e.target.value })} /></div>
        <div><label class="lbl">Qué es la fecha ancla</label><input value={t.anchorLabel || ''} onInput={(e) => set({ anchorLabel: e.target.value })} /></div>
      </div>
      <label class="lbl">Tareas <span class="muted small">· días laborables respecto al ancla (negativo = antes), o «tras» otra tarea (queda durmiente)</span></label>
      <div class="tpl-table">
        {rows.map((r, i) => (
          <div class="tpl-row">
            <input class="flat grow" value={r.title} onInput={(e) => setRow(i, { title: e.target.value })} />
            <select value={r.size} onChange={(e) => setRow(i, { size: e.target.value })}>{SIZES.map((s) => <option>{s}</option>)}</select>
            <select value={r.taskType || 'do'} onChange={(e) => setRow(i, { taskType: e.target.value })}>{Object.entries(TYPES).map(([k, l]) => <option value={k}>{l}</option>)}</select>
            <select value={r.after || ''} onChange={(e) => setRow(i, { after: e.target.value || undefined })}>
              <option value="">en fecha</option>
              {rows.filter((x) => x.key !== r.key).map((x) => <option value={x.key}>tras: {x.title.slice(0, 24)}</option>)}
            </select>
            <input type="number" class="num" value={r.after ? r.afterOffset || 0 : r.offset || 0} onInput={(e) => setRow(i, r.after ? { afterOffset: Number(e.target.value) || 0 } : { offset: Number(e.target.value) || 0 })} />
            <button class="icon-btn sm" onClick={() => set({ tasks: rows.filter((_, j) => j !== i) })}>✕</button>
          </div>
        ))}
      </div>
      <button class="btn sm" onClick={() => set({ tasks: [...rows, { key: 'k' + S.uid().slice(0, 6), title: 'Nueva tarea', size: 'S', taskType: 'do', offset: 0 }] })}>＋ Tarea</button>
      <label class="lbl">Hitos</label>
      {mrows.map((m, i) => (
        <div class="tpl-row">
          <input class="flat grow" value={m.name} onInput={(e) => setM(i, { name: e.target.value })} />
          <input type="number" class="num" value={m.offset || 0} onInput={(e) => setM(i, { offset: Number(e.target.value) || 0 })} />
          <button class="icon-btn sm" onClick={() => set({ milestones: mrows.filter((_, j) => j !== i) })}>✕</button>
        </div>
      ))}
      <button class="btn sm" onClick={() => set({ milestones: [...mrows, { key: 'm' + S.uid().slice(0, 6), name: 'Hito', offset: 0 }] })}>＋ Hito</button>
      <label class="lbl">Entregables (uno por línea)</label>
      <textarea rows={3} value={(t.deliverables || []).join('\n')} onChange={(e) => set({ deliverables: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean) })} />
    </Modal>
  );
}
