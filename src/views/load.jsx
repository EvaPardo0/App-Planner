import { useState } from 'preact/hooks';
import * as S from '../store.js';
import { toast, go, setUI } from '../ui.js';
import {
  ctx, weekLoads, deadlines, fmtH, openTasks, column, sumHours, finishDate, report, capacity, tasks,
} from '../logic.js';
import { Section, Empty, Chip, ProjectTag } from '../components.jsx';
import { fmtDM, fmtShort, addDays, rel } from '../dates.js';

export function copyText(txt) {
  const fallback = () => {
    const ta = document.createElement('textarea');
    ta.value = txt;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch {}
    ta.remove();
  };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(txt).catch(fallback);
  else fallback();
  toast('Copiado al portapapeles');
}

export function Load() {
  const c = ctx();
  const [n, setN] = useState(8);
  const weeks = weekLoads(n, c);
  const dls = deadlines(c);
  const pool = (cols) => sumHours(openTasks().filter((t) => t.taskType !== 'wait' && cols.includes(column(t, c))));
  const committed = pool(['today', 'tomorrow', 'week', 'nextweek', 'month']) + sumHours(openTasks().filter((t) => t.taskType !== 'wait' && column(t, c).startsWith('d:')));
  const fin = finishDate(committed, c);
  const maxH = Math.max(1, ...weeks.map((w) => Math.max(w.hours, w.cap)));
  const short = dls.filter((g) => g.gap > 0);
  const pname = (id) => S.get(id);
  return (
    <div class="view load">
      <header class="vh">
        <div>
          <h1>Carga y plazos</h1>
          <div class="sub">¿Llego? Capacidad real = jornada − reuniones − colchón de imprevistos ({Math.round(c.st.buffer * 100)} %).</div>
        </div>
        <div class="vh-r row gap">
          <button class="btn" onClick={() => copyText(report(c))}>📋 Copiar informe</button>
        </div>
      </header>

      <div class="kpis">
        <div class="kpi"><div class="kpi-v">{fmtH(committed)}</div><div class="kpi-l">comprometido (hoy → este mes)</div></div>
        <div class="kpi"><div class="kpi-v">{fin ? fmtShort(fin) : '—'}</div><div class="kpi-l">lo terminarías al ritmo actual</div></div>
        <div class="kpi"><div class={'kpi-v ' + (short.length ? 'red-t' : 'green-t')}>{short.length ? short.length : '✓'}</div><div class="kpi-l">{short.length ? 'plazos que no llegan' : 'todos los plazos llegan'}</div></div>
        <div class="kpi"><div class="kpi-v">{fmtH(pool(['later', 'inbox']))}</div><div class="kpi-l">sin fecha (más adelante + bandeja)</div></div>
      </div>

      <Section title="Carga por semana" right={<div class="seg">{[4, 8, 12].map((x) => <button class={n === x ? 'on' : ''} onClick={() => setN(x)}>{x} sem</button>)}</div>}>
        <div class="weeks">
          {weeks.map((w) => {
            const pct = w.cap ? w.hours / w.cap : w.hours ? 9 : 0;
            const tone = pct > 1 ? 'red' : pct > 0.8 ? 'amber' : 'green';
            return (
              <div class="wk">
                <div class="wk-l">
                  <b>S{w.week}</b> <span class="muted small">{fmtDM(w.mon)}</span>
                </div>
                <div class="wk-bar">
                  <div class="wk-cap" style={{ width: (w.cap / maxH) * 100 + '%' }} />
                  <div class="wk-stack">
                    {Object.entries(w.byProject).sort((a, b) => b[1] - a[1]).map(([pid, h]) => (
                      <div class="wk-seg" title={(pname(pid)?.name || 'Sin proyecto') + ': ' + fmtH(h)}
                        style={{ width: (h / maxH) * 100 + '%', background: pname(pid)?.color || '#9aa0aa' }} />
                    ))}
                  </div>
                </div>
                <div class={'wk-v ' + tone + '-t'}>{w.cap ? Math.round(pct * 100) + ' %' : '—'}<span class="muted small"> {fmtH(w.hours)}/{fmtH(w.cap)}</span></div>
              </div>
            );
          })}
        </div>
        <p class="muted small">La barra gris es tu capacidad de esa semana; los colores, las horas planificadas por proyecto. Lo que está en «Este mes» o «Más adelante» sin semana no se cuenta aquí: arrástralo a una semana desde Planificar.</p>
      </Section>

      <Section title="Plazos: ¿llego?" count={dls.length}>
        {dls.length === 0 && <Empty>Ninguna tarea abierta tiene fecha de vencimiento ni está ligada a un hito.</Empty>}
        <p class="muted small">Ordenado por fecha. «Necesitas» acumula todo lo que vence antes (lo atiendes primero); «dispones» es tu capacidad desde hoy hasta esa fecha.</p>
        <div class="dl-table">
          {dls.map((g) => (
            <div class={'dl ' + (g.gap > 0 ? 'bad' : 'ok')}>
              <div class="dl-d">{fmtDM(g.date)}<div class="muted small">{rel(g.date, c.today)}</div></div>
              <div class="dl-m">
                <div><b>{g.label}</b></div>
                <div class="small">{pname(g.pid) ? <ProjectTag p={pname(g.pid)} /> : null} {g.n} tarea(s) · {fmtH(g.hours)}</div>
              </div>
              <div class="dl-v">
                <div class="small">necesitas {fmtH(g.cum)} · dispones {fmtH(g.avail)}</div>
                {g.gap > 0 ? <Chip tone="red">faltan {fmtH(g.gap)}</Chip> : <Chip tone="green">margen {fmtH(-g.gap)}</Chip>}
              </div>
            </div>
          ))}
        </div>
        {short.length > 0 && (
          <div class="note mt">
            Opciones cuando falta capacidad: pedir ayuda o delegar tareas concretas, renegociar la fecha, bajar alcance, o mover a «Algún día» lo que no tenga plazo. El informe (📋) recoge estos números para pedirlo con datos.
          </div>
        )}
      </Section>
    </div>
  );
}

export function People() {
  const c = ctx();
  const [sel, setSel] = useState(null);
  const people = S.all('person').sort((a, b) => a.name.localeCompare(b.name));
  const open = openTasks().concat(tasks().filter((t) => t.dormant && !t.done));
  const owe = (pid) => open.filter((t) => t.personId === pid && (t.taskType || 'do') === 'do');
  const owed = (pid) => open.filter((t) => t.personId === pid && t.taskType !== 'do');
  const p = sel && S.get(sel);
  return (
    <div class="view people">
      <header class="vh">
        <div><h1>Personas y proveedores</h1><div class="sub">Qué le debes a cada uno y qué te debe. Útil para 1:1 y para perseguir proveedores.</div></div>
        <div class="vh-r"><button class="btn primary" onClick={() => { const n = prompt('Nombre'); if (n) setSel(S.create('person', { name: n.trim(), kind: 'interno', notes: '' }).id); }}>＋ Persona</button></div>
      </header>
      <div class="people-grid">
        <div class="plist">
          {people.length === 0 && <Empty>Se crean solas al escribir @nombre en una tarea.</Empty>}
          {people.map((x) => (
            <button class={'prow' + (sel === x.id ? ' on' : '')} onClick={() => setSel(x.id)}>
              <span>{x.name} <span class="muted small">{x.kind}</span></span>
              <span class="row gap">
                {owe(x.id).length > 0 && <Chip>le debo {owe(x.id).length}</Chip>}
                {owed(x.id).length > 0 && <Chip tone="amber">me debe {owed(x.id).length}</Chip>}
              </span>
            </button>
          ))}
        </div>
        {p && (
          <div class="pdetail">
            <input class="h-in" value={p.name} onInput={(e) => S.put({ id: p.id, name: e.target.value })} />
            <div class="pills">
              {['interno', 'externo', 'proveedor'].map((k) => <button class={'pill' + (p.kind === k ? ' on' : '')} onClick={() => S.put({ id: p.id, kind: k })}>{k}</button>)}
            </div>
            <textarea rows={2} value={p.notes || ''} onInput={(e) => S.put({ id: p.id, notes: e.target.value })} placeholder="Rol, contacto, notas…" />
            <h4>Le debo ({owe(p.id).length})</h4>
            <div class="list">{owe(p.id).map((t) => <TaskCard t={t} c={c} showWhen />)}</div>
            <h4>Me debe / supervisar ({owed(p.id).length})</h4>
            <div class="list">{owed(p.id).map((t) => <TaskCard t={t} c={c} />)}</div>
            <button class="btn danger sm mt" onClick={() => { if (confirm('¿Borrar persona? Las tareas se mantienen.')) { const { undo } = S.transaction(() => { S.remove(p.id); open.filter((t) => t.personId === p.id).forEach((t) => S.put({ id: t.id, personId: null })); }); setSel(null); toast('Persona borrada', undo); } }}>Borrar persona</button>
          </div>
        )}
      </div>
    </div>
  );
}
import { TaskCard } from '../components.jsx';
