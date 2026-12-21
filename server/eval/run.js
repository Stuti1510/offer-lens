// Scores extraction against hand-labelled postings.
//   npm run eval                      rules, all postings
//   npm run eval -- --engine claude   Claude, needs ANTHROPIC_API_KEY
//   npm run eval -- --set real        only your own postings in eval/real
import { readdir, readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { createClaudeReader } from '../src/extract/claude.js';
import { readWithRules } from '../src/extract/rules.js';

const { values: { engine, set } } = parseArgs({
  options: { engine: { type: 'string', default: 'rules' }, set: { type: 'string', default: 'all' } },
});
if (!['rules', 'claude'].includes(engine)) throw new Error('--engine must be rules or claude');
if (!['all', 'sample', 'real'].includes(set)) throw new Error('--set must be all, sample or real');
const read = engine === 'claude' ? createClaudeReader() : readWithRules;
const key = (s) => s.toLowerCase().replace(/[^a-z0-9+#]/g, '').replace(/js$/, '');
const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}% (${n}/${d})` : 'n/a');

for (const folder of set === 'all' ? ['sample', 'real'] : [set]) {
  const dir = new URL(`./${folder}/`, import.meta.url);
  const files = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort();
  if (!files.length) { console.log(`\n${folder}: no postings yet. See eval/README.md.`); continue; }

  const t = { deadline: 0, pay: 0, found: 0, right: 0, wanted: 0, n: 0, failed: 0 };
  const misses = [];
  for (const file of files) {
    const { text, readOn, expected } = JSON.parse(await readFile(new URL(file, dir), 'utf8'));
    t.n += 1;
    const want = new Set(expected.skills.map(key));
    t.wanted += want.size;
    let got;
    try { got = await read(text, readOn); } catch (err) { t.failed += 1; misses.push(`${file}: failed, ${err.message}`); continue; }
    const have = new Set(got.skills.map(key));
    const right = [...have].filter((s) => want.has(s)).length;
    t.found += have.size; t.right += right;
    if (got.deadline === expected.deadline) t.deadline += 1; else misses.push(`${file}: deadline ${got.deadline}, expected ${expected.deadline}`);
    if (got.payType === expected.payType) t.pay += 1; else misses.push(`${file}: pay ${got.payType}, expected ${expected.payType}`);
    const missing = [...want].filter((s) => !have.has(s)); const extra = [...have].filter((s) => !want.has(s));
    if (missing.length || extra.length) misses.push(`${file}: skills missed [${missing}], added [${extra}]`);
  }
  console.log(`\n${folder} postings, read with ${engine} (${t.n}${t.failed ? `, ${t.failed} failed` : ''})`);
  console.table({
    'Deadline correct': pct(t.deadline, t.n), 'Pay type correct': pct(t.pay, t.n),
    'Listed skills that were found': pct(t.right, t.wanted), 'Found skills that were right': pct(t.right, t.found),
  });
  if (misses.length) console.log(`Misses:\n  ${misses.join('\n  ')}`);
}
