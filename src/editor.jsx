import { useState, useEffect } from 'preact/hooks';
import * as S from './store.js';
import { setUI, toast, openModal } from './ui.js';
import { ctx, SIZES, SIZE_LABEL, TYPES, PRIO, complete, setWhen, whenLabel, splitTask, tasks } from './logic.js';
import { horizonOptions, Modal, DayStrip } from './components.jsx';
import { fmtShort, addWork } from './dates.js';

export function TaskEditor({ id }) {
  const t = S.get(id);
  const [split, setSplit] = useState(false);
  const [splitText, setSplitText] = useState('');
  const [newLink, setNewLink] = useState('');
  const [newItem, setNewItem] = useState('');
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && !document.querySelector('.overlay') && setUI({ editId: null });
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  if (!t) return null;
  const c = ctx();
  const set = (patch) => S.put({ id, ...patch });
  const projects = S.all('project').filter((p) => !p.archived || p.id === t.projectId).sort((a, b) => a.name.localeCompare(b.name));
  const people = S.all('person').sort((a, b) => a.name.localeCompare(b.name));
  const milestones = t.projectId ? S.all('milestone').filter((m) => m.projectId === t.projectId) : [];
  const triggerTasks = tasks().filter((x) => x.id !== id && !x.done && (!t.projectId || x.projectId === t.projectId));
  const close = () => setUI({ editId: null });
  const cl = t.checklist || [];
  const links = t.links || [];

  return (
    <aside class="drawer">
      <div class="drawer-h">
        <button class={'chk big' + (t.done ? ' on' : '')} onClick={() => { const { undo } = complete(id, !t.done); !t.done && toast('Hecho ✓', undo); }}>
          {t.done ? '✓' : ''}
        </button>
        <textarea class="title-in" rows={1} value={t.title} onInput={(e) => set({ title: e.target.value })} placeholder="Título" />
        <button class="icon-btn" onClick={close} aria-label="Cerrar">✕</button>
      </div>
      <div class="drawer-b">
        {t.dormant && (
          <div class="note">
            💤 Durmiente: aparecerá sola cuando se complete «{S.get(t.trigger?.id)?.title || S.get(t.trigger?.id)?.name || '…'}».{' '}
            <button class="link" onClick={() => set({ dormant: false, when: { t: 'day', d: c.workToday } })}>Activar ya</button>
          </div>
        )}

        <label class="lbl">Cuándo lo hago <span class="muted">· {whenLabel(t.when, c)}</span></label>
        <div class="pills">
          {horizonOptions(c).map(([l, w]) => {
            const on = JSON.stringify(w) === JSON.stringify(t.when || { t: 'inbox' });
            return <button class={'pill' + (on ? ' on' : '')} onClick={() => setWhen(id, w)}>{l}</button>;
          })}
          <input type="date" class="pill-date" value={t.when?.t === 'day' ? t.when.d : ''} onInput={(e) => e.target.value && setWhen(id, { t: 'day', d: e.target.value })} title="Otra fecha" />
        </div>
        <DayStrip value={t.when?.t === 'day' ? t.when.d : null} due={t.due} onPick={(d) => setWhen(id, { t: 'day', d })} />
        <div class="pills mt-s">
          <span class="muted small">Momento:</span>
          {[[null, 'Cualquiera'], ['am', '🌅 Mañana'], ['pm', '🌇 Tarde']].map(([v, l]) => (
            <button class={'pill sm' + ((t.slot || null) === v ? ' on' : '')} onClick={() => set({ slot: v })}>{l}</button>
          ))}
        </div>

        <div class="grid2">
          <div>
            <label class="lbl">Vence (fecha dura)</label>
            <div class="row gap">
              <input type="date" value={t.due || ''} onInput={(e) => set({ due: e.target.value || null })} />
              {t.due && <button class="icon-btn" onClick={() => set({ due: null })}>✕</button>}
            </div>
          </div>
          <div>
            <label class="lbl">Proyecto</label>
            <select value={t.projectId || ''} onChange={(e) => set({ projectId: e.target.value || null, milestoneId: null })}>
              <option value="">(sin proyecto)</option>
              {projects.map((p) => <option value={p.id}>{p.name}</option>)}
            </select>
          </div>
        </div>

        <label class="lbl">Tamaño</label>
        <div class="pills">
          {SIZES.map((s) => (
            <button class={'pill' + ((t.size || 'S') === s ? ' on' : '')} onClick={() => set({ size: s })}>
              {s} <span class="muted">{SIZE_LABEL[s]}</span>
            </button>
          ))}
          <button class="pill warn" onClick={() => { setSplit(true); setSplitText(''); }}>XL → dividir</button>
        </div>
        {split && (
          <div class="box">
            <p class="muted">Más de un día no se puede planificar bien: escribe un paso por línea. Se crearán como tareas (M) del mismo proyecto y esta desaparece.</p>
            <textarea rows={5} value={splitText} onInput={(e) => setSplitText(e.target.value)} placeholder={'Paso 1\nPaso 2\nPaso 3'} />
            <div class="row gap">
              <button class="btn primary" onClick={() => { const { undo } = splitTask(id, splitText.split('\n')); setUI({ editId: null }); toast('Tarea dividida', undo); }}>Dividir</button>
              <button class="btn" onClick={() => setSplit(false)}>Cancelar</button>
            </div>
          </div>
        )}

        <div class="grid2">
          <div>
            <label class="lbl">Tipo</label>
            <div class="pills">
              {Object.entries(TYPES).map(([k, l]) => (
                <button class={'pill' + ((t.taskType || 'do') === k ? ' on' : '')}
                  onClick={() => set({ taskType: k, followUp: k !== 'do' && !t.followUp ? addWork(c.today, c.st.followUpDays || 3, c.wd) : t.followUp, size: k === 'check' && !t.size ? 'XS' : t.size })}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label class="lbl">Prioridad</label>
            <div class="pills">
              {[1, 2, 3].map((p) => (
                <button class={'pill' + ((t.priority || 2) === p ? ' on' : '')} onClick={() => set({ priority: p })}>{PRIO[p]}</button>
              ))}
            </div>
          </div>
        </div>

        <div class="grid2">
          <div>
            <label class="lbl">{t.taskType === 'wait' ? 'Esperando a' : t.taskType === 'check' ? 'Quién lo hace' : 'Persona / para quién'}</label>
            <select value={t.personId || ''} onChange={(e) => {
              if (e.target.value === '__new') {
                const n = prompt('Nombre de la persona o proveedor');
                if (n) set({ personId: S.create('person', { name: n.trim(), kind: 'interno', notes: '' }).id });
              } else set({ personId: e.target.value || null });
            }}>
              <option value="">—</option>
              {people.map((p) => <option value={p.id}>{p.name}</option>)}
              <option value="__new">+ Nueva persona…</option>
            </select>
          </div>
          {t.taskType !== 'do' && (
            <div>
              <label class="lbl">Perseguir / comprobar el</label>
              <div class="row gap">
                <input type="date" value={t.followUp || ''} onInput={(e) => set({ followUp: e.target.value || null })} />
              </div>
            </div>
          )}
        </div>

        <label class="check-row">
          <input type="checkbox" checked={!!t.blocking} onChange={(e) => set({ blocking: e.target.checked })} />
          Otros esperan por esto (bloquea a alguien)
        </label>

        <label class="lbl">Descripción</label>
        <textarea rows={4} value={t.notes || ''} onInput={(e) => set({ notes: e.target.value })} placeholder="Detalles, contexto, criterios de hecho…" />

        <label class="lbl">Pasos</label>
        <div class="checklist">
          {cl.map((x, i) => (
            <div class="cl-item">
              <input type="checkbox" checked={x.done} onChange={(e) => set({ checklist: cl.map((y, j) => (j === i ? { ...y, done: e.target.checked } : y)) })} />
              <input class="flat" value={x.text} onInput={(e) => set({ checklist: cl.map((y, j) => (j === i ? { ...y, text: e.target.value } : y)) })} />
              <button class="icon-btn sm" onClick={() => set({ checklist: cl.filter((_, j) => j !== i) })}>✕</button>
            </div>
          ))}
          <form class="row gap" onSubmit={(e) => { e.preventDefault(); if (newItem.trim()) { set({ checklist: [...cl, { id: S.uid(), text: newItem.trim(), done: false }] }); setNewItem(''); } }}>
            <input value={newItem} onInput={(e) => setNewItem(e.target.value)} placeholder="Añadir paso…" />
          </form>
        </div>

        <label class="lbl">Enlaces y documentos</label>
        {links.map((l, i) => (
          <div class="row gap link-row">
            <a href={l.url} target="_blank" rel="noopener">{l.label || l.url}</a>
            <button class="icon-btn sm" onClick={() => set({ links: links.filter((_, j) => j !== i) })}>✕</button>
          </div>
        ))}
        <form class="row gap" onSubmit={(e) => { e.preventDefault(); const u = newLink.trim(); if (u) { const label = prompt('Nombre del enlace (opcional)', '') || ''; set({ links: [...links, { url: /^https?:|^file:|^\\\\/i.test(u) ? u : 'https://' + u, label }] }); setNewLink(''); } }}>
          <input value={newLink} onInput={(e) => setNewLink(e.target.value)} placeholder="Pega una URL (SharePoint, Teams…)" />
        </form>

        {milestones.length > 0 && (
          <>
            <label class="lbl">Hito al que contribuye</label>
            <select value={t.milestoneId || ''} onChange={(e) => set({ milestoneId: e.target.value || null })}>
              <option value="">—</option>
              {milestones.map((m) => <option value={m.id}>{m.name} · {fmtShort(m.date)}</option>)}
            </select>
          </>
        )}

        <details class="adv" open={!!(t.repeat?.unit || t.trigger)}>
          <summary>Repetición y activación automática</summary>
          <label class="lbl">Repetir al completarla</label>
          <div class="row gap">
            <select value={t.repeat?.unit || ''} onChange={(e) => set({ repeat: e.target.value ? { unit: e.target.value, every: t.repeat?.every || 1 } : null })}>
              <option value="">No se repite</option>
              <option value="day">Cada N días laborables</option>
              <option value="week">Cada N semanas</option>
              <option value="month">Cada N meses</option>
            </select>
            {t.repeat?.unit && <input type="number" min="1" class="num" value={t.repeat.every || 1} onInput={(e) => set({ repeat: { ...t.repeat, every: Math.max(1, Number(e.target.value) || 1) } })} />}
          </div>
          <label class="lbl">Activar cuando se complete…</label>
          <div class="row gap">
            <select value={t.trigger?.kind === 'task' ? 'task:' + t.trigger.id : t.trigger?.kind === 'milestone' ? 'ms:' + t.trigger.id : ''}
              onChange={(e) => {
                const v = e.target.value;
                if (!v) return set({ trigger: null, dormant: false, when: t.dormant ? { t: 'inbox' } : t.when });
                const [k, tid] = v.split(':');
                const trig = { kind: k === 'task' ? 'task' : 'milestone', id: tid, offset: t.trigger?.offset || 0 };
                const src = S.get(tid);
                const already = src && src.done;
                set({ trigger: trig, dormant: !already });
              }}>
              <option value="">(nada — tarea normal)</option>
              <optgroup label="Tareas">{triggerTasks.map((x) => <option value={'task:' + x.id}>{x.title}</option>)}</optgroup>
              {milestones.length > 0 && <optgroup label="Hitos">{milestones.filter((m) => !m.done).map((m) => <option value={'ms:' + m.id}>{m.name}</option>)}</optgroup>}
            </select>
            {t.trigger && (
              <>
                <span class="muted">+</span>
                <input type="number" class="num" min="0" value={t.trigger.offset || 0} onInput={(e) => set({ trigger: { ...t.trigger, offset: Number(e.target.value) || 0 } })} />
                <span class="muted">días lab.</span>
              </>
            )}
          </div>
          <p class="muted small">Mientras espera queda «durmiente»: no ocupa capacidad ni aparece en Hoy. Al completarse la otra, se planifica sola.</p>
        </details>

        <div class="row gap mt wrap">
          <button class="btn" onClick={() => openModal({ kind: 'move', ids: [id] })}>Mover…</button>
          <button class="btn" onClick={() => {
            const { id: _, createdAt, updatedAt, done, doneOn, rolled, order, ...rest } = t;
            const n = S.create('task', { ...rest, title: t.title + ' (copia)' });
            setUI({ editId: n.id });
          }}>Duplicar</button>
          <button class="btn danger" onClick={() => { const { undo } = S.transaction(() => S.remove(id)); close(); toast('Tarea borrada', undo); }}>Borrar</button>
        </div>
        <p class="muted small mt">
          Creada {t.createdAt ? new Date(t.createdAt).toLocaleDateString('es-ES') : '—'}
          {t.rolled ? ` · arrastrada ${t.rolled} ${t.rolled === 1 ? 'vez' : 'veces'}` : ''}
          {t.doneOn ? ` · hecha ${fmtShort(t.doneOn)}` : ''}
        </p>
      </div>
    </aside>
  );
}
