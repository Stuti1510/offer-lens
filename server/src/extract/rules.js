import { findDate } from './dates.js';

const SKILLS = {
  JavaScript: /\bjava ?script\b|\bjs\b(?<!\.js)/i, TypeScript: /\btypescript\b/i, React: /\breact(?:\.?js)?\b(?! native)/i,
  'React Native': /\breact native\b/i, 'Next.js': /\bnext\.?js\b/i, 'Vue.js': /\bvue(?:\.?js)?\b/i, AngularJS: /\bangular ?js\b/i,
  Angular: /\bangular\b(?! ?js)/i, 'Node.js': /\bnode(?:\.?js)?\b/i, Express: /\bexpress(?:\.?js)\b|\bexpress\b(?=\s*(?:,|and|\/|\)|$))/im,
  HTML: /\bhtml5?\b/i, CSS: /\bcss3?\b/i, 'Tailwind CSS': /\btailwind\b/i, Python: /\bpython\b/i, Django: /\bdjango\b/i,
  Flask: /\bflask\b/i, FastAPI: /\bfastapi\b/i, Java: /\bjava\b(?! ?script)/i, 'Spring Boot': /\bspring ?boot\b/i, Kotlin: /\bkotlin\b/i,
  Swift: /\bswift\b/, Flutter: /\bflutter\b/i, 'C++': /\bc\+\+/i, 'C#': /\bc#/i, Go: /\bgolang\b|\bGo\b(?=\s*[,/)])/, PHP: /\bphp\b/i,
  Laravel: /\blaravel\b/i, SQL: /\bsql\b/i, PostgreSQL: /\bpostgres(?:ql)?\b/i, MySQL: /\bmysql\b/i, MongoDB: /\bmongo(?:db)?\b/i,
  Firebase: /\bfirebase\b/i, 'REST APIs': /\brest(?:ful)?[ -]apis?\b/i, GraphQL: /\bgraphql\b/i, Git: /\bgit(?:hub)?\b/i,
  Docker: /\bdocker\b/i, Kubernetes: /\bkubernetes\b|\bk8s\b/i, AWS: /\baws\b/i, Azure: /\bazure\b/i, GCP: /\bgcp\b|\bgoogle cloud\b/i,
  Linux: /\blinux\b/i, 'Machine learning': /\bmachine learning\b/i, TensorFlow: /\btensorflow\b/i, PyTorch: /\bpytorch\b/i,
  Pandas: /\bpandas\b/i, Excel: /\bexcel\b(?= |,|\.|\)|$)(?! (?:in|at)\b)/i, 'Power BI': /\bpower ?bi\b/i, Tableau: /\btableau\b/i,
  Figma: /\bfigma\b/i, 'Bubble.io': /\bbubble(?:\.io)\b/i, WordPress: /\bwordpress\b/i, SEO: /\bseo\b/i, Canva: /\bcanva\b/i,
};

const MONEY = /(?:₹|\brs\.?|\binr\b|\$|€|£|\busd\b)\s*\d[\d,.]*\s*(?:k\b|lakhs?\b|lpa\b)?|\b\d[\d,.]*\s*(?:k\b|lpa\b|lakhs?\b|inr\b|rupees\b|\/-)/i;
const PAY_WORD = /\b(?:stipend|salary|compensation|remuneration|pay|paid|unpaid|ctc)\b/i;
const VARIABLE = /\b(?:performance|incentives?|commissions?|variable|bonus(?:es)?|target|per (?:sale|lead)|up ?to)\b/i;
const BASE = /\b(?:fixed|base|guaranteed)\b|\bplus\b|\+/i;
const UNPAID = /\bunpaid\b|\bno (?:stipend|pay|salary|monetary)\b|\bnot (?:be )?(?:a )?paid\b|\bwithout (?:a )?(?:stipend|pay)\b/i;

// A capitalised name of up to four words. Dots count only inside a word ("Acme.io"), so a name stops at the end of its sentence.
const NAME = "[A-Z][\\w&]*(?:\\.[\\w&]+)*(?: (?:[A-Z]|&(?= ))[\\w&]*(?:\\.[\\w&]+)*){0,3}";

/** First match of `re`, narrowed to its first capture group, as { value, start, end }. */
function find(text, re) {
  const m = new RegExp(re.source, re.flags.includes('d') ? re.flags : `${re.flags}d`).exec(text);
  if (!m) return null;
  const i = m[1] === undefined ? 0 : 1;
  const raw = m[i];
  const value = raw.trim().replace(/[.,;:]+$/, '');
  const start = m.indices[i][0] + (raw.length - raw.trimStart().length);
  return value && { value, start, end: start + value.length };
}
const first = (text, ...patterns) => {
  for (const re of patterns) { const hit = find(text, re); if (hit) return hit; }
  return null;
};
const label = (words) => new RegExp(`^[ \\t*•\\-]*(?:${words})[ \\t]*[:\\-–][ \\t]*(\\S[^\\n]{0,150})`, 'im');

function sentences(text) {
  const out = [];
  // A full stop ends a sentence only before a space and a capital, so "Rs. 5,000" stays whole.
  const re = /[^\n]+?(?:[.!?](?=\s+[A-Z])|(?=\n)|$)/g;
  for (const m of text.matchAll(re)) {
    const lead = m[0].length - m[0].trimStart().length;
    const value = m[0].trim();
    if (value) out.push({ value, start: m.index + lead, end: m.index + lead + value.length });
  }
  return out;
}

export function classifyPay(text) {
  if (UNPAID.test(text)) return 'unpaid';
  const money = MONEY.test(text);
  if (VARIABLE.test(text)) return money && BASE.test(text.replace(/performance[- ]based|based/gi, '')) ? 'mixed' : 'incentive';
  return money ? 'fixed' : 'unclear';
}

/** Reads a posting without AI. Used when there is no API key or the API fails. */
export function readWithRules(text, today) {
  const highlights = [];
  const mark = (field, hit) => { if (hit) highlights.push({ field, start: hit.start, end: hit.end }); return hit?.value ?? ''; };
  const parts = sentences(text);

  const company = mark('company', first(text,
    label('company(?: name)?|organi[sz]ation|employer'),
    new RegExp(`\\b(?!(?:This|The|We|It|Our|There|Who)\\b)(${NAME}) is (?:hiring|looking|seeking|a |an )`),
    new RegExp(`^[^\\n]*?\\bat (${NAME})`),
    /^about (?!the |us\b|you\b|this |role|internship)([A-Z][\w&. ]{1,40})$/im));

  const role = mark('role', first(text,
    label('role|position|title|job title|profile|internship title'),
    /\b((?:[A-Z][\w./+-]*[ /&-]+){1,5}(?:Intern(?:ship)?|Trainee)\b)/,
    /\b(?:hiring|seeking|looking for) (?:an? )?([\w ./+-]{2,50}?intern)\b/i));

  const remote = first(text, /\b(?:remote|work from home|wfh)\b/i);
  const hybrid = first(text, /\bhybrid\b/i);
  const onsite = first(text, /\b(?:on-?site|in-?office|work from office|in-person|no remote|not remote)\b/i);
  const modeHit = hybrid ?? (/\b(?:no|not) (?:a )?remote\b/i.test(text) ? onsite : remote ?? onsite);
  const workMode = !modeHit ? 'unclear' : modeHit === hybrid ? 'hybrid' : modeHit === remote ? 'remote' : 'onsite';
  mark('workMode', modeHit);

  const location = mark('location', first(text, label('(?:job |work )?location|based in|city'),
    /\b(?:based in|office in|located in|from our) ([A-Z][a-z]+(?:,? [A-Z][a-z]+){0,2})/,
    /\b(Bengaluru|Bangalore|Mumbai|Pune|Hyderabad|Chennai|New Delhi|Delhi|Gurugram|Gurgaon|Noida|Kolkata|Ahmedabad|Jaipur|Kochi|Indore)\b/));

  const span = '(?:\\d+(?:\\s*(?:-|–|to)\\s*\\d+)?|one|two|three|four|six|twelve)[\\s-]*(?:months?|weeks?)';
  const duration = mark('duration', first(text,
    new RegExp(`\\bduration\\b[^\\n\\d]{0,25}?(${span})`, 'i'),
    new RegExp(`\\b(${span})[\\s-]*(?:long\\s+)?(?:\\w+\\s+)?(?:internship|program)`, 'i'),
    new RegExp(`\\binternship\\b[^\\n.]{0,30}?\\bfor (${span})`, 'i')));

  let deadline = null;
  let ambiguousDate = false;
  for (const s of parts) {
    if (!/\bdeadline|\bapply (?:by|before)|\blast date|\bapplications? (?:close|due|are open until|open till)|\bclosing date|\bclos(?:es|ing) on|\bapply on or before/i.test(s.value)) continue;
    const hit = findDate(s.value, today);
    if (hit) { deadline = hit.iso; ambiguousDate = hit.ambiguous; mark('deadline', s); break; }
  }

  // Fees, funding and company revenue also mention money, so a sentence needs a pay word or a rate.
  const pay = parts.filter((s) => (PAY_WORD.test(s.value) && !/\b(?:fee|deposit|pay attention)\b/i.test(s.value))
    || (MONEY.test(s.value) && /\bper month\b|\/ ?month|\bmonthly\b|\bper sale\b/i.test(s.value) && !/\b(?:fee|deposit|revenue)\b/i.test(s.value)));
  const payParts = pay.slice(0, 3);
  const payText = payParts.map((s) => s.value.replace(/^[-*•\s]+/, '')).join(' ').slice(0, 300);
  payParts.forEach((s) => mark('pay', s));

  const skills = [];
  for (const [name, re] of Object.entries(SKILLS)) {
    const hit = find(text, re);
    if (hit) { skills.push(name); mark('skills', hit); }
  }

  return {
    company, role, location, workMode, duration, deadline, ambiguousDate,
    payType: classifyPay(payText), payText, skills, highlights, questions: [],
  };
}
