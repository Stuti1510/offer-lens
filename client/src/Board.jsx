import {
  closestCenter, DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, useDroppable, useSensor, useSensors,
} from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api.js';
import { Link } from './App.jsx';
import { daysUntil, openQuestions, PAY, relativeDay, shortDate, STATUSES, titleOf } from './format.js';

const group = (apps) => Object.fromEntries(STATUSES.map(([s]) => [s, apps.filter((a) => a.status === s).map((a) => a.id)]));
const isColumn = (id) => STATUSES.some(([s]) => s === id);

/** Picks the column at the pointer (or at the card's centre for keyboard moves), then the nearest card in it. */
function collide(args) {
  const { collisionRect: r, pointerCoordinates, droppableContainers, droppableRects } = args;
  const x = pointerCoordinates?.x ?? r.left + r.width / 2;
  const within = (c) => { const box = droppableRects.get(c.id); return box && x >= box.left && x <= box.right; };
  const here = droppableContainers.filter(within);
  const cards = here.filter((c) => !isColumn(c.id));
  return closestCenter({ ...args, droppableContainers: cards.length ? cards : here });
}

/** Left and right jump a whole column. Up and down step through the cards. */
function keyboardMove(event, args) {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[event.code];
  if (!step) return sortableKeyboardCoordinates(event, args);
  event.preventDefault();
  const { collisionRect, droppableRects } = args.context;
  const boxes = STATUSES.map(([s]) => droppableRects.get(s));
  const centre = collisionRect.left + collisionRect.width / 2;
  const next = boxes[boxes.findIndex((b) => centre >= b.left && centre <= b.right) + step];
  return next && { x: next.left + (next.width - collisionRect.width) / 2, y: next.top + 56 };
}

export function Board() {
  const [apps, setApps] = useState(null);
  const [columns, setColumns] = useState({});
  const [reminders, setReminders] = useState([]);
  const [error, setError] = useState('');
  const [active, setActive] = useState(null);
  const before = useRef(null);
  const moves = useRef(0);

  const show = (list) => { setApps(list); setColumns(group(list)); };
  const load = () => Promise.all([api('GET', '/applications'), api('GET', '/reminders')])
    .then(([a, r]) => { show(a); setReminders(r); }, (err) => setError(err.message));
  useEffect(() => { load(); }, []);

  const byId = useMemo(() => new Map((apps ?? []).map((a) => [a.id, a])), [apps]);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: keyboardMove }),
  );
  const columnOf = (id, cols = columns) => (id in cols ? id : Object.keys(cols).find((s) => cols[s].includes(id)));
  const nameOf = (id) => { const a = byId.get(id); return a ? titleOf(a) : STATUSES.find(([s]) => s === id)?.[1]; };

  const onDragOver = ({ active: a, over }) => {
    if (!over) return;
    setColumns((cols) => {
      const [from, to] = [columnOf(a.id, cols), columnOf(over.id, cols)];
      if (!to || from === to) return cols;
      const at = over.id === to ? cols[to].length : cols[to].indexOf(over.id);
      return { ...cols, [from]: cols[from].filter((id) => id !== a.id), [to]: cols[to].toSpliced(at, 0, a.id) };
    });
  };

  const onDragEnd = async ({ active: a, over }) => {
    setActive(null);
    const status = columnOf(a.id);
    if (!over) { setColumns(before.current); return; }
    let ids = columns[status];
    if (over.id !== status && ids.includes(over.id)) ids = arrayMove(ids, ids.indexOf(a.id), ids.indexOf(over.id));
    setColumns({ ...columns, [status]: ids });
    if (before.current[status].join() === ids.join()) return;

    const move = ++moves.current;
    setError('');
    try {
      const list = await api('POST', `/applications/${a.id}/move`, { status, index: ids.indexOf(a.id) });
      if (move === moves.current) show(list); // ignore replies that a newer move has overtaken
    } catch (err) {
      setError(`The move was not saved. ${err.message}`);
      load();
    }
  };

  const tick = async (r) => {
    setReminders((list) => list.filter((x) => x.id !== r.id));
    try { await api('PATCH', `/reminders/${r.id}`, { done: true }); } catch (err) { setError(err.message); load(); }
  };

  if (!apps) return <main className="page">{error && <p className="error" role="alert">{error}</p>}</main>;

  const announcements = {
    onDragStart: ({ active: a }) => `Picked up ${nameOf(a.id)}.`,
    onDragOver: ({ over }) => over && `Over ${STATUSES.find(([s]) => s === columnOf(over.id))[1]}.`,
    onDragEnd: ({ active: a }) => `Dropped ${nameOf(a.id)} in ${STATUSES.find(([s]) => s === columnOf(a.id))[1]}.`,
    onDragCancel: () => 'Move cancelled.',
  };

  return (
    <main className="board-page">
      <h1 className="sr">Your applications</h1>
      {error && <p className="error" role="alert">{error}</p>}
      <Next apps={apps} reminders={reminders} byId={byId} onDone={tick} />
      {!apps.length && (
        <div className="empty"><h2>Add your first posting</h2><p>Paste one you're considering. You'll see its pay, deadline and what to ask.</p><Link to="/add" className="button">Add posting</Link></div>
      )}
      <DndContext sensors={sensors} collisionDetection={collide} accessibility={{ announcements }}
        onDragStart={({ active: a }) => { before.current = columns; setActive(a.id); }}
        onDragOver={onDragOver} onDragEnd={onDragEnd}
        onDragCancel={() => { setActive(null); setColumns(before.current); }}>
        <div className="board">
          {STATUSES.map(([status, name]) => (
            <Column key={status} status={status} name={name} ids={columns[status]}>
              {columns[status].map((id) => <SortableCard key={id} app={byId.get(id)} />)}
            </Column>
          ))}
        </div>
        <DragOverlay>{active && <Card app={byId.get(active)} lifted />}</DragOverlay>
      </DndContext>
    </main>
  );
}

function Column({ status, name, ids, children }) {
  const { setNodeRef } = useDroppable({ id: status });
  return (
    <section className="column" ref={setNodeRef} aria-label={name}>
      <h2>{name} <span>{ids.length}</span></h2>
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>{children}</SortableContext>
    </section>
  );
}

function SortableCard({ app }) {
  const s = useSortable({ id: app.id });
  return (
    <div ref={s.setNodeRef} style={{ transform: CSS.Translate.toString(s.transform), transition: s.transition }}
      className={s.isDragging ? 'ghost' : ''} {...s.listeners}>
      <Card app={app} handle={<button className="handle" ref={s.setActivatorNodeRef} {...s.attributes} aria-label={`Move ${titleOf(app)}`}><span aria-hidden="true">⠿</span></button>} />
    </div>
  );
}

function Card({ app, handle, lifted }) {
  const open = openQuestions(app);
  const warn = open.some((q) => q.level === 'warning');
  return (
    <article className={`card${lifted ? ' lifted' : ''}`}>
      <h3><Link to={`/application/${app.id}`}>{titleOf(app)}</Link></h3>
      {handle}
      {app.company && <p>{app.company}</p>}
      <p className="marks">
        <mark className="pay">{PAY[app.payType]}</mark>
        {app.status === 'saved' && app.deadline && (
          <mark className="deadline">{daysUntil(app.deadline) < 0 ? 'Closed' : 'Closes'} {relativeDay(app.deadline)}</mark>
        )}
      </p>
      {open.length > 0 && <p className={warn ? 'asks warning' : 'asks'}>{open.length} {open.length === 1 ? 'question' : 'questions'} to ask{warn && ', check first'}</p>}
    </article>
  );
}

/** Closing dates for postings not yet applied to, together with reminders, soonest first. */
function Next({ apps, reminders, byId, onDone }) {
  const items = [
    ...apps.filter((a) => a.status === 'saved' && a.deadline && daysUntil(a.deadline) >= 0)
      .map((a) => ({ key: a.id, on: a.deadline, app: a, title: `Apply to ${a.company || titleOf(a)}` })),
    ...reminders.filter((r) => !r.done && byId.has(r.applicationId)).map((r) => ({ key: r.id, on: r.dueOn, app: byId.get(r.applicationId), title: r.title, reminder: r })),
  ].sort((a, b) => a.on.localeCompare(b.on)).slice(0, 4);
  if (!items.length) return null;
  return (
    <section className="next" aria-label="Coming up">
      <h2>Coming up</h2>
      <ol>
        {items.map((i) => (
          <li key={i.key} className={daysUntil(i.on) <= 1 ? 'soon' : ''}>
            <time dateTime={i.on}>{shortDate(i.on)}</time>
            <Link to={`/application/${i.app.id}`}>{i.title}</Link>
            <span className="hint">{i.reminder ? i.app.company || titleOf(i.app) : `Closes ${relativeDay(i.on)}`}</span>
            {i.reminder && <button className="quiet" aria-label={`Mark done: ${i.title}`} onClick={() => onDone(i.reminder)}>Done</button>}
          </li>
        ))}
      </ol>
    </section>
  );
}
