import { useState, useRef } from 'preact/hooks';
import * as S from '../store.js';
import { toast, openModal, go } from '../ui.js';
import { ctx, moveMilestone, shiftProject } from '../logic.js';
import { Empty } from '../components.jsx';
import { addDays, diffDays, fmtDM, parse, monthName, mondayOf, isoWeek } from '../dates.js';

const ZOOM = { semanas: 22, meses: 7, trimestre: 3.5 };

export function Roadmap() {
  const c = ctx();
  const [zoom, setZoom] = useState(localStorage.getItem('tareas.zoom') || 'semanas');
  const [cascade, setCascade] = useState(true);
  const [drag, setDrag] = useState(null); // {kind, id, dx}
  const dw = ZOOM[zoom];
  const start = mondayOf(addDays(c.today, -14));
  const days = zoom === 'semanas' ? 120 : zoom === 'meses' ? 270 : 400;
  const end = addDays(start, days);
  const width = days * dw;
  const x = (d) => diffDays(d, start) * dw;
  const projects = S.all('project').filter((p) => !p.archived).sort((a, b) => (a.priority || 2) - (b.priority || 2) || a.name.localeCompare(b.name));
  const ms = S.all('milestone');
  const rows = projects.filter((p) => p.start || p.due || ms.some((m) => m.projectId === p.id));

  // marcas de cabecera
  const ticks = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const dd = parse(d);
    if (dd.getDate() === 1) ticks.push({ d, label: monthName(d), big: true });
    else if (zoom === 'semanas' && dd.getDay() === 1) ticks.push({ d, label: 'S' + isoWeek(d) + ' · ' + dd.getDate() });
  }

  function startDrag(e, kind, id) {
    e.preventDefault();
    e.stopPropagation();
    const x0 = e.clientX;
    const el = e.currentTarget;
    try { el.setPointerCapture(e.pointerId); } catch {}
    let dx = 0;
    const move = (ev) => {
      dx = ev.clientX - x0;
      setDrag({ kind, id, dx });
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      setDrag(null);
      const n = Math.round(dx / dw);
      if (Math.abs(dx) < 4) {
        if (kind === 'ms') openModal({ kind: 'milestone', projectId: S.get(id)?.projectId, id });
        else go('project', { projectId: id });
        return;
      }
      if (!n) return;
      if (kind === 'ms') {
        const m = S.get(id);
        const r = moveMilestone(id, addDays(m.date, n), cascade);
        r && toast(`◆ ${m.name} ${n > 0 ? '+' : ''}${n} d${cascade && n > 0 ? ' (y dependientes)' : ''}`, r.undo);
      } else {
        const r = shiftProject(id, '0000-01-01', n, false);
        toast(`Proyecto ${n > 0 ? '+' : ''}${n} días`, r.undo);
      }
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  const off = (kind, id) => (drag && drag.kind === kind && drag.id === id ? drag.dx : 0);
  const projDx = (pid) => (drag && drag.kind === 'proj' && drag.id === pid ? drag.dx : 0);

  return (
    <div class="view roadmap">
      <header class="vh">
        <div>
          <h1>Roadmap de hitos</h1>
          <div class="sub">Arrastra un ◆ para moverlo; arrastra la barra del proyecto para desplazarlo entero (tareas incluidas).</div>
        </div>
        <div class="vh-r row gap wrap">
          <label class="inline small"><input type="checkbox" checked={cascade} onChange={(e) => setCascade(e.target.checked)} /> Retrasar dependientes en cascada</label>
          <div class="seg">
            {Object.keys(ZOOM).map((z) => <button class={zoom === z ? 'on' : ''} onClick={() => { setZoom(z); localStorage.setItem('tareas.zoom', z); }}>{z}</button>)}
          </div>
        </div>
      </header>
      {rows.length === 0 ? (
        <Empty>Aún no hay proyectos con fechas o hitos. Añade hitos desde la ficha de cada proyecto.</Empty>
      ) : (
        <div class="rm-wrap">
          <div class="rm-names">
            <div class="rm-hd" />
            {rows.map((p) => (
              <div class="rm-name" onClick={() => go('project', { projectId: p.id })}>
                <i class="pdot" style={{ background: p.color }} /> {p.name}
              </div>
            ))}
          </div>
          <div class="rm-scroll" ref={(el) => el && !el.dataset.init && ((el.dataset.init = 1), (el.scrollLeft = Math.max(0, x(c.today) - 120)))}>
            <div class="rm-canvas" style={{ width: width + 'px' }}>
              <div class="rm-hd">
                {ticks.map((t) => <div class={'rm-tick' + (t.big ? ' big' : '')} style={{ left: x(t.d) + 'px' }}>{t.label}</div>)}
              </div>
              {ticks.map((t) => <div class={'rm-grid' + (t.big ? ' big' : '')} style={{ left: x(t.d) + 'px' }} />)}
              <div class="rm-today" style={{ left: x(c.today) + dw / 2 + 'px' }} />
              {rows.map((p) => {
                const pm = ms.filter((m) => m.projectId === p.id);
                const dates = [p.start, p.due, ...pm.map((m) => m.date)].filter(Boolean).sort();
                const a = p.start || dates[0];
                const b = p.due || dates[dates.length - 1];
                const pdx = projDx(p.id);
                return (
                  <div class="rm-row">
                    {a && b && (
                      <div class="rm-bar" style={{ left: x(a) + pdx + 'px', width: Math.max(dw, x(b) - x(a) + dw) + 'px', background: p.color }}
                        onPointerDown={(e) => startDrag(e, 'proj', p.id)} title="Arrastra para desplazar todo el proyecto" />
                    )}
                    {pm.map((m) => {
                      const dx = off('ms', m.id) + (m.done ? 0 : pdx);
                      const slip = m.baseline && m.baseline !== m.date;
                      return (
                        <>
                          {slip && <div class="rm-base" style={{ left: x(m.baseline) + dw / 2 - 5 + 'px' }} title={'Plan original ' + fmtDM(m.baseline)} />}
                          {slip && (
                            <div class="rm-slipline" style={{ left: Math.min(x(m.baseline), x(m.date)) + dw / 2 + 'px', width: Math.abs(x(m.date) - x(m.baseline)) + 'px' }} />
                          )}
                          <div class={'rm-ms' + (m.done ? ' done' : '') + (m.date < c.today && !m.done ? ' late' : '')}
                            style={{ left: x(m.date) + dw / 2 - 8 + dx + 'px', '--c': p.color }}
                            onPointerDown={(e) => !m.done && startDrag(e, 'ms', m.id)}>
                            <span class="rm-dia" />
                            <span class="rm-lbl">{m.name} · {fmtDM(addDays(m.date, Math.round(dx / dw)))}</span>
                          </div>
                        </>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
