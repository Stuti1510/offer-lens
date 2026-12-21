import { useEffect, useState } from 'react';
import { api } from './api.js';
import { DetailsForm, Questions } from './DetailsForm.jsx';
import { relativeDay, shortDate, STATUSES, titleOf } from './format.js';
import { PostingText } from './PostingText.jsx';

const EDITABLE = ['company', 'role', 'location', 'workMode', 'duration', 'deadline', 'payType', 'payText', 'skills', 'questions', 'notes'];
const pick = (a) => Object.fromEntries(EDITABLE.map((k) => [k, a[k]]));

export function Detail({ id, onDeleted }) {
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    let live = true;
    api('GET', `/applications/${id}`).then((a) => { if (live) { setSaved(a); setForm(pick(a)); } }, (err) => live && setError(err.message));
    return () => { live = false; };
  }, [id]);

  const changed = form && JSON.stringify(form) !== JSON.stringify(pick(saved));
  useEffect(() => {
    if (!changed) return undefined;
    const warn = (e) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changed]);

  if (!form) return <main className="page">{error && <p className="error" role="alert">{error}</p>}</main>;

  const run = async (work) => {
    setBusy(true);
    setError('');
    try { await work(); } catch (err) { setError(err.message); }
    setBusy(false);
  };
  const save = () => run(async () => { const a = await api('PATCH', `/applications/${id}`, form); setSaved(a); setForm(pick(a)); });
  const move = (status) => run(async () => {
    const board = await api('POST', `/applications/${id}/move`, { status, index: 0 });
    const { appliedAt } = board.find((a) => a.id === id);
    setSaved((s) => ({ ...s, status, appliedAt }));
  });
  const remove = () => run(async () => { await api('DELETE', `/applications/${id}`); onDeleted(); });

  return (
    <main className="page">
      <div className="heading">
        <div>
          <h1>{titleOf(saved)}</h1>
          <p>{saved.company}{saved.appliedAt && ` (applied ${new Date(saved.appliedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })})`}</p>
        </div>
        <label>Stage
          <select value={saved.status} disabled={busy} onChange={(e) => move(e.target.value)}>
            {STATUSES.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>
      </div>
      <div className="split">
        <PostingText text={saved.text} highlights={saved.highlights} />
        <div className="stack">
          <Questions value={form} onChange={setForm} />
          <Reminders id={id} />
          <section>
            <h2>Notes</h2>
            <textarea aria-label="Notes" rows={5} maxLength={10000} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </section>
          <section><h2>Details</h2><DetailsForm value={form} onChange={setForm} /></section>
          <div>
            {confirming ? (
              <div className="actions" role="group" aria-label="Confirm delete">
                <span>Delete this application, its notes and reminders?</span>
                <button className="danger" disabled={busy} onClick={remove}>Delete</button>
                <button className="quiet" onClick={() => setConfirming(false)}>Keep it</button>
              </div>
            ) : <button className="quiet" onClick={() => setConfirming(true)}>Delete application</button>}
          </div>
        </div>
      </div>
      {(changed || error) && (
        <div className="savebar" role="status">
          {error ? <span className="error">{error}</span> : <span>You have unsaved changes.</span>}
          {changed && <><button className="quiet" onClick={() => { setForm(pick(saved)); setError(''); }}>Discard</button>
            <button disabled={busy} onClick={save}>Save changes</button></>}
        </div>
      )}
    </main>
  );
}

function Reminders({ id }) {
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    api('GET', '/reminders').then((all) => live && setItems(all.filter((r) => r.applicationId === id)), (err) => live && setError(err.message));
    return () => { live = false; };
  }, [id]);

  const attempt = async (work) => { setError(''); try { await work(); } catch (err) { setError(err.message); } };
  const add = (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    attempt(async () => {
      const r = await api('POST', `/applications/${id}/reminders`, Object.fromEntries(new FormData(form)));
      setItems((list) => [...list, r].sort((a, b) => a.done - b.done || a.dueOn.localeCompare(b.dueOn)));
      form.reset();
    });
  };
  const toggle = (r) => attempt(async () => {
    const next = await api('PATCH', `/reminders/${r.id}`, { done: !r.done });
    setItems((list) => list.map((x) => (x.id === r.id ? next : x)));
  });
  const remove = (r) => attempt(async () => {
    await api('DELETE', `/reminders/${r.id}`);
    setItems((list) => list.filter((x) => x.id !== r.id));
  });

  return (
    <section>
      <h2>Reminders</h2>
      <ul className="reminders">
        {items.map((r) => (
          <li key={r.id} className={r.done ? 'done' : ''}>
            <label><input type="checkbox" checked={r.done} onChange={() => toggle(r)} /><span>{r.title}</span></label>
            <span className="hint">{shortDate(r.dueOn)}, {relativeDay(r.dueOn)}</span>
            <button className="quiet" aria-label={`Delete reminder: ${r.title}`} onClick={() => remove(r)}>Delete</button>
          </li>
        ))}
      </ul>
      <form className="add-reminder" onSubmit={add}>
        <label>Remind me to<input name="title" required maxLength={200} /></label>
        <label>On<input name="dueOn" type="date" required /></label>
        <button className="secondary">Add reminder</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
