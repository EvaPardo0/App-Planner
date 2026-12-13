import { useEffect, useState } from 'preact/hooks';
import * as S from './store.js';
import * as Sync from './sync.js';
import { useUI, setUI, go, closeModal, openModal } from './ui.js';
import { ctx, rollover, dayItem, openTasks, column } from './logic.js';
import { TaskEditor } from './editor.jsx';
import { isWork as isWorkDay } from './dates.js';
import { MeetingsModal } from './views/meetings.jsx';
import { ActionBar, Toast, MoveModal } from './components.jsx';
import { Today, LostModal, DailyModal } from './views/today.jsx';
import { Planner } from './views/planner.jsx';
import { Projects, ProjectDetail, NewProjectModal, MilestoneModal, ShiftModal, ApplyTemplateModal } from './views/projects.jsx';
import { Roadmap } from './views/roadmap.jsx';
import { Load, People } from './views/load.jsx';
import { Review, Settings, TemplateModal } from './views/review.jsx';

const NAV = [
  ['today', 'Hoy', '☀'],
  ['planner', 'Planificar', '▦'],
  ['projects', 'Proyectos', '◧'],
  ['roadmap', 'Hitos', '◆'],
  ['load', 'Carga', '▮'],
  ['people', 'Personas', '☺'],
  ['review', 'Revisión', '↻'],
  ['settings', 'Ajustes', '⚙'],
];
const MOBILE_NAV = ['today', 'planner', 'projects', 'load'];

function useData() {
  const [, f] = useState(0);
  useEffect(() => S.subscribe(() => f((x) => x + 1)), []);
}
function useSync() {
  const [s, setS] = useState(Sync.getStatus());
  useEffect(() => Sync.onStatus(() => setS(Sync.getStatus())), []);
  return s;
}

let lastDay = null;
function dailyTick() {
  const c = ctx();
  rollover();
  if (lastDay !== c.today) {
    lastDay = c.today;
    const d = dayItem(c.today);
    const isWork = isWorkDay(c.today, c.wd);
    const hasTasks = openTasks().some((t) => column(t, c) === 'today');
    if (isWork && hasTasks && !(d && d.started)) openModal({ kind: 'daily' });
  }
}

export function App() {
  useData();
  const u = useUI();
  const sync = useSync();
  useEffect(() => {
    // primero intenta traer lo de la nube; luego arrastra y pregunta
    let done = false;
    const kick = () => { if (!done) { done = true; dailyTick(); } };
    Sync.setAfterPull(() => rollover());
    Sync.init().then(() => setTimeout(kick, Sync.getStatus().status === 'syncing' ? 1500 : 0)).catch(kick);
    setTimeout(kick, 3000);
    const iv = setInterval(dailyTick, 60000);
    const vis = () => !document.hidden && dailyTick();
    document.addEventListener('visibilitychange', vis);
    const keys = (e) => {
      const tag = (e.target.tagName || '').toLowerCase();
      if (['input', 'textarea', 'select'].includes(tag) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'n' || e.key === 'N' || e.key === '/') {
        const el = document.querySelector('.quick input');
        if (el) { e.preventDefault(); el.focus(); }
      } else if (/^[1-8]$/.test(e.key)) go(NAV[Number(e.key) - 1][0]);
      else if (e.key === 'Escape') setUI({ editId: null, selecting: false, selection: new Set() });
    };
    window.addEventListener('keydown', keys);
    return () => { clearInterval(iv); document.removeEventListener('visibilitychange', vis); window.removeEventListener('keydown', keys); };
  }, []);

  const c = ctx();
  const inboxN = openTasks().filter((t) => column(t, c) === 'inbox').length;
  const todayN = openTasks().filter((t) => column(t, c) === 'today' && t.taskType !== 'wait').length;
  const badge = { today: todayN, planner: inboxN };
  const view = u.view;
  const active = view === 'project' ? 'projects' : view;

  let body;
  switch (view) {
    case 'planner': body = <Planner />; break;
    case 'projects': body = <Projects />; break;
    case 'project': body = <ProjectDetail />; break;
    case 'roadmap': body = <Roadmap />; break;
    case 'load': body = <Load />; break;
    case 'people': body = <People />; break;
    case 'review': body = <Review />; break;
    case 'settings': body = <Settings />; break;
    default: body = <Today />;
  }

  const m = u.modal;
  let modal = null;
  if (m) {
    if (m.kind === 'move') modal = <MoveModal ids={m.ids} />;
    else if (m.kind === 'lost') modal = <LostModal />;
    else if (m.kind === 'daily') modal = <DailyModal />;
    else if (m.kind === 'newProject') modal = <NewProjectModal />;
    else if (m.kind === 'milestone') modal = <MilestoneModal projectId={m.projectId} id={m.id} />;
    else if (m.kind === 'shift') modal = <ShiftModal projectId={m.projectId} />;
    else if (m.kind === 'applyTpl') modal = <ApplyTemplateModal projectId={m.projectId} />;
    else if (m.kind === 'template') modal = <TemplateModal id={m.id} />;
    else if (m.kind === 'meetings') modal = <MeetingsModal day={m.day} />;
  }
  const syncDot = { local: 'off', signedout: 'off', syncing: 'busy', ok: 'ok', offline: 'warn', error: 'err' }[sync.status];

  return (
    <div class={'app' + (u.editId ? ' has-drawer' : '') + (view === 'planner' || view === 'roadmap' ? ' wide-view' : '')}>
      <nav class="side">
        <div class="brand">Planner</div>
        {NAV.map(([k, l, i], idx) => (
          <button class={'nav' + (active === k ? ' on' : '')} onClick={() => go(k)} title={`${l} (${idx + 1})`}>
            <span class="ni">{i}</span> {l}
            {badge[k] ? <span class="badge">{badge[k]}</span> : null}
          </button>
        ))}
        <div class="side-ver" title="Versión instalada">v {__BUILD__}</div>
        <div class="side-foot" onClick={() => go('settings')}>
          <span class={'dot ' + syncDot} />
          {{ local: 'Solo local', signedout: 'Sin sesión', syncing: 'Sincronizando', ok: 'Sincronizado', offline: 'Sin conexión', error: 'Error de sync' }[sync.status]}
        </div>
      </nav>
      <main class="main">{body}</main>
      {u.editId && (
        <>
          <div class="drawer-back" onClick={() => setUI({ editId: null })} />
          <TaskEditor key={u.editId} id={u.editId} />
        </>
      )}
      <nav class="tabbar">
        {MOBILE_NAV.map((k) => {
          const [, l, i] = NAV.find((x) => x[0] === k);
          return (
            <button class={'tab' + (active === k ? ' on' : '')} onClick={() => go(k)}>
              <span class="ti">{i}{badge[k] ? <span class="badge">{badge[k]}</span> : null}</span>
              <span class="tl">{l}</span>
            </button>
          );
        })}
        <button class={'tab' + (!MOBILE_NAV.includes(active) ? ' on' : '')} onClick={() => setUI({ more: !u.more })}>
          <span class="ti">⋯<span class={'dot mini ' + syncDot} /></span>
          <span class="tl">Más</span>
        </button>
      </nav>
      {u.more && (
        <div class="overlay" onClick={() => setUI({ more: false })}>
          <div class="more-sheet">
            {NAV.filter(([k]) => !MOBILE_NAV.includes(k)).map(([k, l, i]) => (
              <button class="nav" onClick={() => go(k)}><span class="ni">{i}</span> {l}</button>
            ))}
          </div>
        </div>
      )}
      <ActionBar />
      {modal}
      <Toast />
    </div>
  );
}
