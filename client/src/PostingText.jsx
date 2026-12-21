const KIND = { pay: 'pay', deadline: 'deadline', skills: 'skills' };

/** The original posting with the source of each detail marked. Text is rendered as text, never as HTML. */
export function PostingText({ text, highlights }) {
  const parts = [];
  let at = 0;
  for (const h of [...highlights].sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (h.start < at) continue; // skip overlaps
    parts.push(text.slice(at, h.start), <mark key={h.start} className={KIND[h.field] ?? 'about'}>{text.slice(h.start, h.end)}</mark>);
    at = h.end;
  }
  parts.push(text.slice(at));

  return (
    <section className="posting" aria-label="Original posting">
      <p className="key"><mark className="pay">Pay</mark> <mark className="deadline">Deadline</mark> <mark className="skills">Skills</mark> <mark className="about">Other details</mark></p>
      <div className="posting-text">{parts}</div>
    </section>
  );
}
