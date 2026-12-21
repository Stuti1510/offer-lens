import { insertApplication } from './applications.js';
import { finish } from './extract/index.js';
import { readWithRules } from './extract/rules.js';

const inDays = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const written = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

// Invented companies. Dates are set from today so the demo never looks stale.
const samples = () => [
  { status: 'saved', text: `Full Stack Developer Intern at Kitewire Labs

Kitewire Labs is a small team building booking software for sports clubs.

What you'll do
- Build responsive screens in React
- Write REST APIs in Node.js and Express, backed by PostgreSQL
- Fix bugs and write tests

Duration: 6 months
Location: Pune (hybrid)
Stipend: ₹12,000 to ₹20,000 per month based on performance and targets met.
Strong performers may receive a PPO.

Apply by ${written(inDays(4))}.`,
    reminder: ['Ask about the guaranteed stipend', 1] },
  { status: 'saved', text: `Data Analyst Intern

Company: Marrow & Finch
Location: Bengaluru, in-office

You will clean survey data and build weekly dashboards. Skills: SQL, Python, Pandas and Power BI.

This is a full-time internship. Stipend will be discussed at the interview.
Applications close on ${written(inDays(11))}.` },
  { status: 'saved', text: `Web Development Internship at Skillbright Academy

Work from home. 2 months internship with certificate.
Learn HTML, CSS and JavaScript on live projects, 10 hours a week.

This is an unpaid internship. Selected interns pay a refundable security deposit of ₹1,999 before onboarding.` },
  { status: 'applied', text: `Frontend Engineering Intern at Tidepool Maps

Tidepool Maps is looking for an intern to work on our map editor. You'll use TypeScript, React and CSS, and learn how we draw large maps smoothly.

Remote within India, 40 hours per week.
Duration: 3 months, starting in the new year.
Stipend: ₹35,000 per month, fixed.
Last date to apply: ${written(inDays(6))}`,
    reminder: ['Follow up if there is no reply', 5] },
  { status: 'interview', text: `Backend Intern (Node.js)

Company: Halden Freight
Location: Hyderabad
Hybrid, 3 days a week in office, full-time.

Help us move order tracking to new REST APIs. You should know Node.js, SQL and Git. Docker is a plus.

Duration: 6 months
Compensation: ₹25,000 per month plus a performance bonus each quarter.
Deadline: ${written(inDays(-8))}`,
    reminder: ['Revise SQL joins and indexes', 2] },
];

export async function seedGuest(db, userId) {
  // Reversed because each new card goes to the top of its column.
  for (const { status, text, reminder } of samples().reverse()) {
    const draft = finish(readWithRules(text, inDays(0)), text, 'rules');
    const id = await insertApplication(db, userId, { ...draft, text }, status);
    if (reminder) {
      await db.query('INSERT INTO reminders (user_id, application_id, title, due_on) VALUES ($1, $2, $3, $4)',
        [userId, id, reminder[0], inDays(reminder[1])]);
    }
  }
}
