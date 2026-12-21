import { describe, expect, it, vi } from 'vitest';
import { createClaudeReader, locate } from '../src/extract/claude.js';
import { findDate } from '../src/extract/dates.js';
import { createReader } from '../src/extract/index.js';
import { classifyPay, readWithRules } from '../src/extract/rules.js';
import { POSTING } from './helpers.js';

const TODAY = '2026-12-21';

describe('dates', () => {
  it.each([
    ['Apply by 5th January 2027', '2027-01-05'],
    ['Apply by Jan 5, 2027', '2027-01-05'],
    ['2027-01-05', '2027-01-05'],
    ['Apply by 5 January', '2027-01-05'],
    ['closed 15 December', '2026-12-15'],
    ['25/01/2027', '2027-01-25'],
    ['01/25/2027', '2027-01-25'],
  ])('reads %s', (text, iso) => expect(findDate(text, TODAY)).toMatchObject({ iso, ambiguous: false }));

  it('flags a date that can be read two ways', () =>
    expect(findDate('05/01/2027', TODAY)).toMatchObject({ iso: '2027-01-05', ambiguous: true }));
  it('ignores impossible dates', () => expect(findDate('31 February 2027', TODAY)).toBeFalsy());
});

describe('pay', () => {
  it.each([
    ['Stipend: ₹10,000 per month', 'fixed'],
    ['Stipend up to Rs. 15,000', 'incentive'],
    ['Performance-based stipend of ₹5,000', 'incentive'],
    ['Fixed ₹8,000 plus incentives', 'mixed'],
    ['This is an unpaid role', 'unpaid'],
    ['Stipend: as per industry standards', 'unclear'],
    ['', 'unclear'],
  ])('%s is %s', (text, type) => expect(classifyPay(text)).toBe(type));
});

describe('rules reader', () => {
  it('marks where each detail came from', () => {
    const r = readWithRules(POSTING, TODAY);
    const quote = (f) => { const h = r.highlights.find((x) => x.field === f); return POSTING.slice(h.start, h.end); };
    expect(quote('company')).toBe('Fernhill Systems');
    expect(quote('deadline')).toBe('Apply by 20 January 2027');
  });
  it.each([
    ['Full Stack Intern at Larkspur Digital. Skills: React.', 'Larkspur Digital'],
    ['Intern at Acme.io. Apply now.', 'Acme.io'],
    ['Frontend Intern at Harrow & Pine\nStipend: none', 'Harrow & Pine'],
    ['Tidepool Maps is looking for an intern.', 'Tidepool Maps'],
  ])('finds the company in %j', (text, company) => expect(readWithRules(text, TODAY).company).toBe(company));
  it('tells Java and JavaScript apart', () => {
    expect(readWithRules('You need JavaScript.', TODAY).skills).toEqual(['JavaScript']);
    expect(readWithRules('You need Java.', TODAY).skills).toEqual(['Java']);
  });
});

describe('questions', () => {
  const read = createReader({ claude: null, today: () => TODAY });
  const topics = async (text) => (await read(text)).questions.map((q) => q.topic);

  it('warns about fees, unless the posting says there are none', async () => {
    expect((await read('Pay a registration fee of ₹500 to join.')).questions[0]).toMatchObject({ topic: 'fee', level: 'warning' });
    expect(await topics('There is no registration fee.')).not.toContain('fee');
  });
  it('asks about whatever is missing', async () =>
    expect(await topics('Intern wanted.')).toEqual(['pay', 'deadline', 'duration', 'hours', 'location']));
});

describe('Claude reader', () => {
  const answer = (over = {}) => ({
    company: 'Fernhill Systems', role: 'Backend Intern', location: 'Chennai', workMode: 'Onsite', duration: '3 months',
    deadline: '2027-01-20', ambiguousDate: false, payType: 'incentive', payText: 'Up to ₹15,000 a month', skills: ['Node.js', 'Node.js'],
    evidence: [
      { field: 'deadline', quote: 'apply by  20 January 2027' },
      { field: 'pay', quote: 'up to ₹15,000 per month' },
      { field: 'company', quote: 'words that are not there' },
    ],
    questions: [
      { topic: 'pay', question: 'Duplicate of a standard check?', reason: '' },
      { topic: 'other', question: 'Who will mentor me?', reason: 'No team is named.' },
    ], ...over,
  });
  const clientFor = (body, stop_reason = 'end_turn') => ({
    messages: { create: vi.fn(async () => ({ stop_reason, content: [{ type: 'text', text: JSON.stringify(body) }] })) },
  });
  const read = (client) => createReader({ claude: createClaudeReader({ client }), today: () => TODAY })(POSTING);

  it('keeps quotes found in the posting and drops the rest', async () => {
    const r = await read(clientFor(answer()));
    expect(r).toMatchObject({ readBy: 'claude', workMode: 'onsite', skills: ['Node.js'], deadline: '2027-01-20' });
    expect(r.highlights.map((h) => h.field)).toEqual(['deadline', 'pay']);
    expect(r.questions.filter((q) => q.topic === 'pay')).toHaveLength(1);
    expect(r.questions.at(-1).question).toBe('Who will mentor me?');
  });

  it('discards a deadline and pay type that nothing in the posting supports', async () => {
    const r = await read(clientFor(answer({ evidence: [{ field: 'deadline', quote: 'Apply by 1 March 2027' }] })));
    expect(r).toMatchObject({ deadline: null, payType: 'unclear' });
  });

  it.each([
    ['a refusal', clientFor(answer(), 'refusal')],
    ['a cut-off reply', clientFor(answer(), 'max_tokens')],
    ['an unusable reply', clientFor({ hello: 1 })],
    ['a network error', { messages: { create: async () => { throw new Error('offline'); } } }],
  ])('falls back to rules after %s', async (_, client) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await read(client)).toMatchObject({ readBy: 'rules', company: 'Fernhill Systems' });
  });

  it('stops calling Claude at the daily limit', async () => {
    const client = clientFor(answer());
    const limited = createReader({ claude: createClaudeReader({ client }), today: () => TODAY, dailyLimit: 1 });
    expect((await limited(POSTING)).readBy).toBe('claude');
    expect((await limited(POSTING)).readBy).toBe('rules');
    expect(client.messages.create).toHaveBeenCalledTimes(1);
  });

  it('matches whole words when looking up a quote', () =>
    expect(locate('JavaScript or Java', 'Java')).toEqual({ start: 14, end: 18 }));
});
