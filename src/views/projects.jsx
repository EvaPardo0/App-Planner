import { useState } from 'preact/hooks';
import * as S from '../store.js';
import { useUI, setUI, toast, openModal, closeModal, go } from '../ui.js';
import {
  ctx, tasks, openTasks, sortTasks, sumHours, fmtH, KIND, PRIO, COLORS, DELIV_STATES, applyTemplate,
  shiftProject, setMilestoneDone, moveMilestone, projectToTemplate, effDue, deadlines,
} from '../logic.js';
import { TaskCard, Section, QuickAdd, Modal, Empty, Chip, ProjectTag } from '../components.jsx';
import { fmtShort, fmtDM, diffDays, rel, todayStr } from '../dates.js';

export function nextColor() {
  const used = S.all('project').map((p) => p.color);
  return COLORS.find((c) => !used.includes(c)) || COLORS[Math.floor(Math.random() * COLORS.length)];
}

export function Projects() {
  const c = ctx();
  const [showArch, setShowArch] = useState(false);
  const ps = S.all('project').filter((p) => showArch || !p.archived);
  const all = tasks();
  const ms = S.all('milestone');
  const risk = new Map();
  for (const g of deadlines(c)) if (g.gap > 0 && g.pid) risk.set(g.pid, Math.max(risk.get(g.pid) || 0, g.gap));
  const groups = ['dated', 'continuous', 'loose'];
  const noProj = all.filter((t) => !t.projectId && !t.done && !t.dormant);
  return (
    <div class="view projects">
      <header class="vh">
        <div>
          <h1>Proyectos</h1>
          <div class="sub">{ps.filter((p) => !p.archived).length} activos</div>
        </div>
        <div class="vh-r row gap">
          <label class="inline small"><input type="checkbox" checked={showArch} onChange={(e) => setShowArch(e.target.checked)} /> archivados</label>
          <button class="btn primary" onClick={() => openModal({ kind: 'newProject' })}>＋ Proyecto</button>
        </div>
      </header>
      {ps.length === 0 && <Empty>Aún no hay proyectos. Crea el primero (puedes partir de una plantilla, p. ej. «Campaña de ensayo»).</Empty>}
      {groups.map((g) => {
        const list = ps.filter((p) => (p.kind || 'continuous') === g).sort((a, b) => (a.priority || 2) - (b.priority || 2) || a.name.localeCompare(b.name));
        if (!list.length) return null;
        return (
          <Section title={KIND[g]} count={list.length}>
            <div class="pgrid">
              {list.map((p) => {
                const ts = all.filter((t) => t.projectId === p.id);
                const open = ts.filter((t) => !t.done && !t.dormant);
                const done = ts.filter((t) => t.done).length;
                const wait = open.filter((t) => t.taskType === 'wait').length;
                const nm = ms.filter((m) => m.projectId === p.id && !m.done).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
                const dl = p.deliverables || [];
                const pct = ts.length ? done / ts.length : 0;
                return (
                  <div class={'pcard' + (p.archived ? ' arch' : '')} onClick={() => go('project', { projectId: p.id })}>
                    <div class="pcard-h">
                      <ProjectTag p={p} />
                      {p.priority === 1 && <Chip tone="red">prioritario</Chip>}
                      {risk.has(p.id) && <Chip tone="red">faltan {fmtH(risk.get(p.id))}</Chip>}
                    </div>
                    <div class="prog"><div style={{ width: pct * 100 + '%', background: p.color }} /></div>
                    <div class="pcard-m">
                      <span>{open.length} abiertas · {fmtH(sumHours(open))}</span>
                      {wait > 0 && <span>⏳ {wait}</span>}
                      {dl.length > 0 && <span>📄 {dl.filter((d) => d.state === 'aprobado').length}/{dl.length}</span>}
                    </div>
                    {nm && (
                      <div class="pcard-ms">
                        ◆ {nm.name} · {fmtDM(nm.date)} <span class="muted">({rel(nm.date, c.today)})</span>
                        {nm.baseline && nm.baseline !== nm.date && <span class="red-t"> {diffDays(nm.date, nm.baseline) > 0 ? '+' : ''}{diffDays(nm.date, nm.baseline)} d</span>}
                      </div>
                    )}
                    {p.due && <div class="muted small">Entrega {fmtShort(p.due)}</div>}
                  </div>
                );
              })}
            </div>
          </Section>
        );
      })}
      {noProj.length > 0 && (
        <Section title="Sin proyecto" count={noProj.length} collapsed>
          <div class="list">{sortTasks(noProj, c).map((t) => <TaskCard key={t.id} t={t} c={c} showWhen />)}</div>
        </Section>
      )}
    </div>
  );
}

export function NewProjectModal() {
  const templates = S.all('template');
  const [f, setF] = useState({ name: '', kind: 'dated', priority: 2, color: nextColor(), start: todayStr(), due: '', tpl: '', anchor: '' });
  const set = (p) => setF({ ...f, ...p });
  const tpl = templates.find((t) => t.id === f.tpl);
  const save = () => {
    if (!f.name.trim()) return;
    const { result: p } = S.transaction(() =>
      S.create('project', { name: f.name.trim(), kind: f.kind, priority: f.priority, color: f.color, start: f.start || null, due: f.due || null, description: '', links: [], deliverables: [], archived: false }));
    if (f.tpl) applyTemplate(f.tpl, p.id, f.anchor || f.start || todayStr());
    closeModal();
    go('project', { projectId: p.id });
  };
  return (
    <Modal title="Nuevo proyecto" footer={<><button class="btn" onClick={closeModal}>Cancelar</button><button class="btn primary" onClick={save} disabled={!f.name.trim()}>Crear</button></>}>
      <label class="lbl">Nombre</label>
      <input autofocus value={f.name} onInput={(e) => set({ name: e.target.value })} placeholder="Nombre corto (lo usarás como #nombre)" />
      <label class="lbl">Tipo</label>
      <div class="pills">
        {Object.entries(KIND).map(([k, l]) => <button class={'pill' + (f.kind === k ? ' on' : '')} onClick={() => set({ kind: k })}>{l}</button>)}
      </div>
      <p class="muted small">Con fechas: inicio, hitos y entrega. Continuo: trabajo de todo el año sin final. Varios: RRHH, cursos, gestión…</p>
      <div class="grid2">
        <div><label class="lbl">Inicio</label><input type="date" value={f.start} onInput={(e) => set({ start: e.target.value })} /></div>
        <div><label class="lbl">Entrega</label><input type="date" value={f.due} onInput={(e) => set({ due: e.target.value })} /></div>
      </div>
      <label class="lbl">Prioridad</label>
      <div class="pills">{[1, 2, 3].map((p) => <button class={'pill' + (f.priority === p ? ' on' : '')} onClick={() => set({ priority: p })}>{PRIO[p]}</button>)}</div>
      <label class="lbl">Color</label>
      <div class="swatches">{COLORS.map((col) => <button class={'sw' + (f.color === col ? ' on' : '')} style={{ background: col }} onClick={() => set({ color: col })} />)}</div>
      <label class="lbl">Plantilla (opcional)</label>
      <select value={f.tpl} onChange={(e) => set({ tpl: e.target.value })}>
        <option value="">Ninguna</option>
        {templates.map((t) => <option value={t.id}>{t.name} ({(t.tasks || []).length} tareas)</option>)}
      </select>
      {tpl && (
        <>
          <label class="lbl">{tpl.anchorLabel || 'Fecha ancla'}</label>
          <input type="date" value={f.anchor} onInput={(e) => set({ anchor: e.target.value })} />
          <p class="muted small">Las tareas se colocan en días laborables antes/después de esta fecha; las que dependen de otras quedan durmientes.</p>
        </>
      )}
    </Modal>
  );
}

export function ProjectDetail() {
  const u = useUI();
  const c = ctx();
  const p = S.get(u.projectId);
  const [editing, setEditing] = useState(false);
  if (!p) return <div class="view"><Empty>Proyecto no encontrado. <button class="link" onClick={() => go('projects')}>Volver</button></Empty></div>;
  const set = (patch) => S.put({ id: p.id, ...patch });
  const ts = tasks().filter((t) => t.projectId === p.id);
  const open = sortTasks(ts.filter((t) => !t.done && !t.dormant), c);
  const doDo = open.filter((t) => (t.taskType || 'do') === 'do');
  const check = open.filter((t) => t.taskType === 'check');
  const wait = open.filter((t) => t.taskType === 'wait');
  const dormant = ts.filter((t) => t.dormant && !t.done);
  const done = ts.filter((t) => t.done).sort((a, b) => (b.doneOn || '').localeCompare(a.doneOn || ''));
  const ms = S.all('milestone').filter((m) => m.projectId === p.id).sort((a, b) => (a.date < b.date ? -1 : 1));
  const dl = p.deliverables || [];
  const links = p.links || [];

  return (
    <div class="view project">
      <button class="link back" onClick={() => go('projects')}>← Proyectos</button>
      <header class="vh">
        <div>
          <h1><i class="pdot" style={{ background: p.color }} /> {p.name}</h1>
          <div class="sub">
            {KIND[p.kind || 'continuous']} · prioridad {PRIO[p.priority || 2].toLowerCase()}
            {p.start && ` · inicio ${fmtShort(p.start)}`}
            {p.due && ` · entrega ${fmtShort(p.due)} (${rel(p.due, c.today)})`}
            {' · '}{open.length} abiertas · {fmtH(sumHours(open))}
          </div>
        </div>
        <div class="vh-r row gap wrap">
          <button class="btn sm" onClick={() => setEditing(!editing)}>{editing ? 'Cerrar edición' : '✎ Editar'}</button>
          <button class="btn sm" onClick={() => openModal({ kind: 'shift', projectId: p.id })}>⇥ Desplazar</button>
          <button class="btn sm" onClick={() => openModal({ kind: 'applyTpl', projectId: p.id })}>＋ Plantilla</button>
        </div>
      </header>

      {editing && (
        <div class="box">
          <div class="grid2">
            <div><label class="lbl">Nombre</label><input value={p.name} onInput={(e) => set({ name: e.target.value })} /></div>
            <div><label class="lbl">Tipo</label>
              <select value={p.kind || 'continuous'} onChange={(e) => set({ kind: e.target.value })}>
                {Object.entries(KIND).map(([k, l]) => <option value={k}>{l}</option>)}
              </select>
            </div>
            <div><label class="lbl">Inicio</label><input type="date" value={p.start || ''} onInput={(e) => set({ start: e.target.value || null })} /></div>
            <div><label class="lbl">Entrega</label><input type="date" value={p.due || ''} onInput={(e) => set({ due: e.target.value || null })} /></div>
          </div>
          <label class="lbl">Prioridad</label>
          <div class="pills">{[1, 2, 3].map((x) => <button class={'pill' + ((p.priority || 2) === x ? ' on' : '')} onClick={() => set({ priority: x })}>{PRIO[x]}</button>)}</div>
          <label class="lbl">Color</label>
          <div class="swatches">{COLORS.map((col) => <button class={'sw' + (p.color === col ? ' on' : '')} style={{ background: col }} onClick={() => set({ color: col })} />)}</div>
          <label class="lbl">Descripción / contexto</label>
          <textarea rows={3} value={p.description || ''} onInput={(e) => set({ description: e.target.value })} />
          <div class="row gap mt wrap">
            <button class="btn" onClick={() => { const n = prompt('Nombre de la plantilla', p.name); if (n) { projectToTemplate(p.id, n); toast('Plantilla guardada'); } }}>Guardar como plantilla</button>
            <button class="btn" onClick={() => set({ archived: !p.archived })}>{p.archived ? 'Desarchivar' : 'Archivar'}</button>
            <button class="btn danger" onClick={() => {
              if (!confirm(`¿Borrar «${p.name}» con sus ${ts.length} tareas y ${ms.length} hitos?`)) return;
              const { undo } = S.transaction(() => { ts.forEach((t) => S.remove(t.id)); ms.forEach((m) => S.remove(m.id)); S.remove(p.id); });
              go('projects');
              toast('Proyecto borrado', undo);
            }}>Borrar proyecto</button>
          </div>
        </div>
      )}
      {!editing && p.description && <p class="desc">{p.description}</p>}

      <QuickAdd projectId={p.id} placeholder={`Nueva tarea en ${p.name}…  (mañana, semana, M, !fecha, @persona)`} />

      <Section title="Hitos" count={ms.length} right={<button class="btn sm" onClick={() => openModal({ kind: 'milestone', projectId: p.id })}>＋ Hito</button>}>
        {ms.length === 0 && <p class="muted small">Sin hitos. Añádelos para ver el roadmap y si llegas.</p>}
        <div class="ms-list">
          {ms.map((m) => {
            const slip = m.baseline && m.baseline !== m.date ? diffDays(m.date, m.baseline) : 0;
            const nT = ts.filter((t) => t.milestoneId === m.id && !t.done);
            return (
              <div class={'ms-row' + (m.done ? ' done' : '')}>
                <button class={'chk' + (m.done ? ' on' : '')} onClick={() => { const { undo } = setMilestoneDone(m.id, !m.done); toast(m.done ? 'Hito reabierto' : 'Hito cumplido ◆', undo); }}>{m.done ? '✓' : ''}</button>
                <div class="ms-main" onClick={() => openModal({ kind: 'milestone', projectId: p.id, id: m.id })}>
                  <b>◆ {m.name}</b>
                  <span class="muted"> {fmtShort(m.date)}{Math.abs(diffDays(m.date, c.today)) < 14 ? ' · ' + rel(m.date, c.today) : ''}</span>
                  {slip !== 0 && <Chip tone={slip > 0 ? 'red' : 'green'}>{slip > 0 ? '+' : ''}{slip} d vs plan</Chip>}
                  {nT.length > 0 && <Chip>{nT.length} tareas · {fmtH(sumHours(nT))}</Chip>}
                  {(m.dependsOn || []).length > 0 && <span class="muted small"> tras {(m.dependsOn || []).map((d) => S.get(d)?.name).filter(Boolean).join(', ')}</span>}
                </div>
                <div class="row gap">
                  <button class="btn sm" title="−1 semana" onClick={() => { const { undo } = moveMilestone(m.id, addD(m.date, -7)) || {}; undo && toast('Hito −1 semana', undo); }}>−7</button>
                  <button class="btn sm" title="+1 semana (arrastra dependientes)" onClick={() => { const { undo } = moveMilestone(m.id, addD(m.date, 7)) || {}; undo && toast('Hito +1 semana (y dependientes)', undo); }}>+7</button>
                </div>
              </div>
            );
          })}
        </div>
      </Section>

      <Section title="Entregables y documentación" count={dl.length}>
        {dl.map((d, i) => (
          <div class="dl-row">
            <input class="flat" value={d.name} onInput={(e) => set({ deliverables: dl.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} />
            <button class={'state st-' + DELIV_STATES.indexOf(d.state)} onClick={() => set({ deliverables: dl.map((x, j) => (j === i ? { ...x, state: DELIV_STATES[(DELIV_STATES.indexOf(x.state) + 1) % DELIV_STATES.length] } : x)) })}>{d.state}</button>
            {d.link ? <a href={d.link} target="_blank" rel="noopener">🔗</a> : null}
            <button class="icon-btn sm" title="Enlace" onClick={() => { const l = prompt('URL del documento', d.link || ''); if (l !== null) set({ deliverables: dl.map((x, j) => (j === i ? { ...x, link: l.trim() } : x)) }); }}>✎</button>
            <button class="icon-btn sm" onClick={() => set({ deliverables: dl.filter((_, j) => j !== i) })}>✕</button>
          </div>
        ))}
        <button class="btn sm" onClick={() => { const n = prompt('Nombre del entregable (p. ej. Procedimiento de ensayo)'); if (n) set({ deliverables: [...dl, { id: S.uid(), name: n.trim(), state: 'pendiente', link: '' }] }); }}>＋ Entregable</button>
        <div class="links mt">
          {links.map((l, i) => (
            <span class="chip"><a href={l.url} target="_blank" rel="noopener">{l.label || l.url}</a> <button class="x" onClick={() => set({ links: links.filter((_, j) => j !== i) })}>✕</button></span>
          ))}
          <button class="btn sm ghost" onClick={() => { const url = prompt('URL (carpeta de SharePoint, Teams…)'); if (url) { const label = prompt('Nombre', '') || ''; set({ links: [...links, { url, label }] }); } }}>＋ Enlace</button>
        </div>
      </Section>

      <Section title="Para hacer" count={doDo.length} right={<span class="muted small">{fmtH(sumHours(doDo))}</span>}>
        <div class="list">{doDo.map((t) => <TaskCard key={t.id} t={t} c={c} hideProject showWhen />)}</div>
        {!doDo.length && <p class="muted small">Nada pendiente.</p>}
      </Section>
      {check.length > 0 && (
        <Section title="👁 Supervisar / asegurar" count={check.length}>
          <div class="list">{check.map((t) => <TaskCard key={t.id} t={t} c={c} hideProject showWhen />)}</div>
        </Section>
      )}
      {wait.length > 0 && (
        <Section title="⏳ En espera" count={wait.length}>
          <div class="list">{wait.map((t) => <TaskCard key={t.id} t={t} c={c} hideProject />)}</div>
        </Section>
      )}
      {dormant.length > 0 && (
        <Section title="💤 Durmientes (se activan solas)" count={dormant.length} collapsed>
          <div class="list">{dormant.map((t) => <TaskCard key={t.id} t={t} c={c} hideProject />)}</div>
        </Section>
      )}
      {done.length > 0 && (
        <Section title="Hechas" count={done.length} collapsed>
          <div class="list">{done.slice(0, 100).map((t) => <TaskCard key={t.id} t={t} c={c} hideProject />)}</div>
        </Section>
      )}
    </div>
  );
}
import { addDays as addD } from '../dates.js';

export function MilestoneModal({ projectId, id }) {
  const m = id ? S.get(id) : null;
  const [f, setF] = useState(m ? { ...m } : { name: '', date: todayStr(), dependsOn: [] });
  const [cascade, setCascade] = useState(true);
  const others = S.all('milestone').filter((x) => x.id !== id);
  const save = () => {
    if (!f.name.trim() || !f.date) return;
    if (!m) {
      S.create('milestone', { projectId, name: f.name.trim(), date: f.date, baseline: f.date, done: false, dependsOn: f.dependsOn || [] });
    } else {
      const r = S.transaction(() => {
        S.put({ id, name: f.name.trim(), dependsOn: f.dependsOn || [] });
        if (f.date !== m.date) moveMilestone(id, f.date, cascade);
      });
      toast('Hito actualizado', r.undo);
    }
    closeModal();
  };
  return (
    <Modal title={m ? 'Editar hito' : 'Nuevo hito'} footer={<>
      {m && <button class="btn danger" onClick={() => { const { undo } = S.transaction(() => S.remove(id)); closeModal(); toast('Hito borrado', undo); }}>Borrar</button>}
      <span class="grow" />
      <button class="btn" onClick={closeModal}>Cancelar</button>
      <button class="btn primary" onClick={save}>Guardar</button>
    </>}>
      <label class="lbl">Nombre</label>
      <input autofocus value={f.name} onInput={(e) => setF({ ...f, name: e.target.value })} placeholder="p. ej. TRR, Entrega informe, CDR…" />
      <label class="lbl">Fecha</label>
      <input type="date" value={f.date} onInput={(e) => setF({ ...f, date: e.target.value })} />
      {m && m.baseline && (
        <p class="muted small">
          Fecha original (plan): {fmtShort(m.baseline)}.{' '}
          <button class="link" onClick={() => { S.put({ id, baseline: m.date }); toast('Plan original reajustado a la fecha actual'); }}>Rebasar plan a la fecha actual</button>
        </p>
      )}
      {m && f.date !== m.date && (
        <label class="check-row"><input type="checkbox" checked={cascade} onChange={(e) => setCascade(e.target.checked)} /> Retrasar también los hitos que dependen de este (y sus tareas)</label>
      )}
      <label class="lbl">Depende de (va después de)</label>
      <div class="dep-list">
        {others.length === 0 && <span class="muted small">No hay otros hitos.</span>}
        {others.map((o) => (
          <label class="check-row">
            <input type="checkbox" checked={(f.dependsOn || []).includes(o.id)} onChange={(e) => setF({ ...f, dependsOn: e.target.checked ? [...(f.dependsOn || []), o.id] : (f.dependsOn || []).filter((x) => x !== o.id) })} />
            ◆ {o.name} <span class="muted small">· {S.get(o.projectId)?.name} · {fmtDM(o.date)}</span>
          </label>
        ))}
      </div>
    </Modal>
  );
}

export function ShiftModal({ projectId }) {
  const p = S.get(projectId);
  const c = ctx();
  const [from, setFrom] = useState(c.today);
  const [n, setN] = useState(5);
  const [wd, setWd] = useState(true);
  const [opts, setOpts] = useState({ tasks: true, milestones: true, dates: true });
  const apply = () => {
    const { undo } = shiftProject(projectId, from, Number(n) || 0, wd, opts);
    closeModal();
    toast(`«${p.name}» desplazado ${n > 0 ? '+' : ''}${n} días`, undo);
  };
  return (
    <Modal title={`Desplazar «${p?.name}»`} footer={<><button class="btn" onClick={closeModal}>Cancelar</button><button class="btn primary" onClick={apply}>Desplazar</button></>}>
      <p class="muted">Mueve de golpe todo lo que esté a partir de una fecha. Las fechas originales de los hitos se conservan para ver la desviación.</p>
      <div class="pills">
        {[[-5, '−1 sem'], [-1, '−1 d'], [1, '+1 d'], [2, '+2 d'], [5, '+1 sem'], [10, '+2 sem'], [20, '+4 sem']].map(([v, l]) => (
          <button class={'pill' + (Number(n) === v ? ' on' : '')} onClick={() => { setN(v); setWd(true); }}>{l}</button>
        ))}
      </div>
      <div class="grid2 mt">
        <div><label class="lbl">Días</label><input type="number" value={n} onInput={(e) => setN(e.target.value)} /></div>
        <div><label class="lbl">Desde</label><input type="date" value={from} onInput={(e) => setFrom(e.target.value)} /></div>
      </div>
      <label class="check-row"><input type="checkbox" checked={wd} onChange={(e) => setWd(e.target.checked)} /> Contar días laborables</label>
      <label class="check-row"><input type="checkbox" checked={opts.tasks} onChange={(e) => setOpts({ ...opts, tasks: e.target.checked })} /> Tareas (cuándo, vencimiento y seguimiento)</label>
      <label class="check-row"><input type="checkbox" checked={opts.milestones} onChange={(e) => setOpts({ ...opts, milestones: e.target.checked })} /> Hitos</label>
      <label class="check-row"><input type="checkbox" checked={opts.dates} onChange={(e) => setOpts({ ...opts, dates: e.target.checked })} /> Inicio y entrega del proyecto</label>
    </Modal>
  );
}

export function ApplyTemplateModal({ projectId }) {
  const templates = S.all('template');
  const [tpl, setTpl] = useState(templates[0]?.id || '');
  const [anchor, setAnchor] = useState(todayStr());
  const t = S.get(tpl);
  return (
    <Modal title="Aplicar plantilla" footer={<><button class="btn" onClick={closeModal}>Cancelar</button><button class="btn primary" disabled={!tpl} onClick={() => { const r = applyTemplate(tpl, projectId, anchor); closeModal(); r && toast('Plantilla aplicada', r.undo); }}>Aplicar</button></>}>
      <select value={tpl} onChange={(e) => setTpl(e.target.value)}>{templates.map((x) => <option value={x.id}>{x.name}</option>)}</select>
      <label class="lbl">{t?.anchorLabel || 'Fecha ancla'}</label>
      <input type="date" value={anchor} onInput={(e) => setAnchor(e.target.value)} />
      {t && <ul class="tpl-prev">{(t.tasks || []).map((x) => <li>{x.title} <span class="muted small">· {x.size} · {x.after ? 'tras «' + (t.tasks.find((y) => y.key === x.after)?.title || '?') + '»' : (x.offset > 0 ? '+' : '') + x.offset + ' d'}</span></li>)}</ul>}
    </Modal>
  );
}
