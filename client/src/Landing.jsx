import { useState } from 'react';
import { api } from './api.js';
import { Link } from './App.jsx';

// Invented postings. [kind, words] pairs are marked, plain strings are not.
const EXAMPLES = [
  {
    name: 'Pay by results',
    lines: [
      ['Full Stack Developer Intern. Build screens in ', ['skills', 'React'], ' and APIs in ', ['skills', 'Node.js'], '.'],
      [['pay', 'Stipend: up to ₹20,000 per month based on performance.']],
      [['deadline', 'Apply by 10 January.']],
    ],
    ask: 'What is the guaranteed monthly amount, before any incentives?',
    why: 'The pay depends on results, so find out what you receive if targets are missed.',
  },
  {
    name: 'A fee to join',
    lines: [
      ['Web Development Internship. Learn ', ['skills', 'HTML'], ', ', ['skills', 'CSS'], ' and ', ['skills', 'JavaScript'], ' on live projects.'],
      [['pay', 'This is an unpaid internship.']],
      ['Selected interns pay a refundable security deposit of ₹1,999 before onboarding.'],
    ],
    ask: 'Why do interns have to pay, and is it a condition of getting the internship?',
    why: 'The posting asks you for money. Confirm who they are before paying anything.',
  },
  {
    name: 'A date with two meanings',
    lines: [
      ['Data Analyst Intern. You will use ', ['skills', 'SQL'], ' and ', ['skills', 'Python'], ' every day.'],
      [['pay', 'Stipend: ₹18,000 per month.']],
      [['deadline', 'Applications close on 05/01/2027.']],
    ],
    ask: 'Which is the day and which is the month in the closing date?',
    why: 'It could be 5 January or 1 May.',
  },
];

const CHECKS = [
  ['Pay that depends on targets', 'Fixed, incentive, mixed, unpaid or simply not stated.'],
  ['Fees and deposits', 'Anything you would have to pay before you start.'],
  ['Bonds and service agreements', 'What you commit to, and what leaving early costs.'],
  ['A missing deadline, length or hours', 'The gaps you only notice after you have applied.'],
  ['A full-time offer that is only hinted at', 'So you can ask how many interns received one.'],
];

export function Landing({ onEnter }) {
  const [pick, setPick] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const example = EXAMPLES[pick];

  const demo = async () => {
    setBusy(true);
    setError('');
    try { onEnter(await api('POST', '/auth/guest')); } catch (err) { setError(err.message); setBusy(false); }
  };
  const start = (
    <div className="start">
      <button className="demo" disabled={busy} onClick={demo}>{busy ? 'Opening demo' : 'Try the demo'}</button>
      <Link to="/signup" className="button secondary">Create an account</Link>
    </div>
  );

  return (
    <div className="landing">
      <header className="bar">
        <Link to="/" className="brand">Offer Lens</Link>
        <Link to="/login">Log in</Link>
      </header>
      <main>
        <section className="hero">
          <div className="pitch">
            <h1>See what an internship posting leaves out</h1>
            <p>Paste a posting. Offer Lens marks the skills, deadline and pay, then tells you what to ask before you apply.</p>
            {start}
            {error ? <p className="error" role="alert">{error}</p> : <p className="hint">The demo needs no account and opens with sample postings.</p>}
          </div>
          <div className="specimen">
            <div className="picker" role="group" aria-label="Example postings">
              {EXAMPLES.map((e, i) => <button key={e.name} aria-pressed={i === pick} onClick={() => setPick(i)}>{e.name}</button>)}
            </div>
            <div aria-live="polite" key={pick}>
              <blockquote>
                {example.lines.map((line, i) => (
                  <p key={i}>{line.map((part, n) => (typeof part === 'string' ? part : <mark key={n} className={`${part[0]} stroke`}>{part[1]}</mark>))}</p>
                ))}
              </blockquote>
              <div className="ask"><p>Ask them</p><p className="question">{example.ask}</p><p className="hint">{example.why}</p></div>
            </div>
          </div>
        </section>

        <section className="checks">
          <h2>What it looks for in every posting</h2>
          <dl>{CHECKS.map(([term, text]) => <div key={term}><dt>{term}</dt><dd>{text}</dd></div>)}</dl>
        </section>

        <section className="tour">
          <div>
            <h2>Then keep track of where you stand</h2>
            <p>Drag each application from Saved to Applied, Interview and Offer. Closing dates and your reminders stay at the top, soonest first.</p>
          </div>
          <img src="/board.webp" width="1360" height="740" loading="lazy" alt="The board, with sample applications in the Saved, Applied and Interview columns and upcoming dates above them." />
        </section>

        <section className="proof">
          <h2>You can check every reading</h2>
          <p>Offer Lens marks where it found each detail in the posting, and nothing is saved until you've compared the two. Your postings and notes are visible only to your account.</p>
          {start}
        </section>
      </main>
    </div>
  );
}
