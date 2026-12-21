import { useState } from 'react';
import { MODES, openQuestions, PAY } from './format.js';

const options = (map) => Object.entries(map).map(([value, name]) => <option key={value} value={value}>{name}</option>);

/** Editable details, shared by the review step and the application page. */
export function DetailsForm({ value, onChange }) {
  const [skillText, setSkillText] = useState(value.skills.join(', '));
  const field = (key) => ({ value: value[key] ?? '', onChange: (e) => onChange({ ...value, [key]: e.target.value }) });

  return (
    <div className="fields">
      <label className="wide">Role<input maxLength={200} {...field('role')} /></label>
      <label className="wide">Company<input maxLength={200} {...field('company')} /></label>
      <label className="tint pay">Pay<select {...field('payType')}>{options(PAY)}</select></label>
      <label className="tint deadline">Deadline
        <input type="date" value={value.deadline ?? ''} onChange={(e) => onChange({ ...value, deadline: e.target.value || null })} />
      </label>
      <label className="wide">Pay terms<input maxLength={300} {...field('payText')} /></label>
      <label className="wide tint skills">Skills
        <input value={skillText} aria-describedby="skills-hint" onChange={(e) => {
          setSkillText(e.target.value);
          onChange({ ...value, skills: e.target.value.split(',').map((s) => s.trim().slice(0, 60)).filter(Boolean).slice(0, 40) });
        }} />
        <span className="hint" id="skills-hint">Separate skills with commas.</span>
      </label>
      <label>Location<input maxLength={200} {...field('location')} /></label>
      <label>Work place<select {...field('workMode')}>{options(MODES)}</select></label>
      <label>Length<input maxLength={100} {...field('duration')} /></label>
    </div>
  );
}

export function Questions({ value, onChange }) {
  const [copied, setCopied] = useState('');
  const open = openQuestions(value);
  const answer = (i, text) => onChange({ ...value, questions: value.questions.map((q, n) => (n === i ? { ...q, answer: text } : q)) });

  const copy = async () => {
    const role = value.role ? `the ${value.role} role` : 'your internship posting';
    const message = `Hello,\n\nI'm interested in ${role}${value.company ? ` at ${value.company}` : ''}. Could you help me with ${open.length === 1 ? 'a question' : 'a few questions'}?\n\n${open.map((q) => `- ${q.question}`).join('\n')}\n\nThank you for your time.`;
    try { await navigator.clipboard.writeText(message); setCopied('Copied. Paste it into an email and add your name.'); } catch { setCopied('Your browser blocked copying. Select the questions and copy them instead.'); }
  };

  if (!value.questions.length) return <section><h2>Questions to ask</h2><p>Nothing important looks missing from this posting.</p></section>;
  return (
    <section>
      <h2>Questions to ask</h2>
      <ul className="questions">
        {value.questions.map((q, i) => (
          <li key={`${q.topic}-${q.question}`} className={q.level}>
            <p className="question">{q.level === 'warning' && <strong>Check first. </strong>}{q.question}</p>
            <p className="hint">{q.reason}</p>
            <label>Their answer<input maxLength={1000} value={q.answer} onChange={(e) => answer(i, e.target.value)} /></label>
          </li>
        ))}
      </ul>
      {open.length > 0 && <button type="button" className="secondary" onClick={copy}>Copy as a message</button>}
      <p className="hint" role="status">{copied}</p>
    </section>
  );
}
