import { useState } from 'react';
import { api } from './api.js';
import { DetailsForm, Questions } from './DetailsForm.jsx';
import { PostingText } from './PostingText.jsx';

export function AddPosting({ onSaved }) {
  const [text, setText] = useState('');
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (work) => {
    setBusy(true);
    setError('');
    try { await work(); } catch (err) { setError(err.message); }
    setBusy(false);
  };
  const read = (e) => {
    e.preventDefault();
    run(async () => { setDraft(await api('POST', '/extract', { text })); window.scrollTo(0, 0); });
  };
  const save = () => run(async () => { await api('POST', '/applications', { ...draft, text }); onSaved(); });

  if (!draft) {
    return (
      <main className="page narrow">
        <h1>Add a posting</h1>
        <form onSubmit={read}>
          <label>Posting text
            <textarea autoFocus rows={16} maxLength={20000} required value={text} onChange={(e) => setText(e.target.value)}
              placeholder="Copy the whole posting from the job site and paste it here." />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button disabled={busy}>{busy ? 'Reading posting' : 'Read posting'}</button>
        </form>
      </main>
    );
  }
  return (
    <main className="page">
      <h1>Check the details</h1>
      <p>{draft.readBy === 'claude'
        ? 'Claude read this posting. Compare the details with the marked text before you save.'
        : 'This posting was read with simple rules, which miss unusual wording. Compare each detail with the text before you save.'}</p>
      <div className="split">
        <PostingText text={text} highlights={draft.highlights} />
        <div className="stack">
          <DetailsForm value={draft} onChange={setDraft} />
          <Questions value={draft} onChange={setDraft} />
          {error && <p className="error" role="alert">{error}</p>}
          <div className="actions">
            <button disabled={busy} onClick={save}>Save to board</button>
            <button className="quiet" disabled={busy} onClick={() => setDraft(null)}>Edit posting text</button>
          </div>
        </div>
      </div>
    </main>
  );
}
