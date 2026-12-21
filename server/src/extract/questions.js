const MONEY_RANGE = /\d[\d,.]*\s*k?\s*(?:-|–|to)\s*(?:₹|rs\.?|inr|\$)?\s*\d/i;

/** Checks that don't need AI. Each looks for one thing a posting leaves out or that should worry a reader. */
export function standardQuestions(d, text) {
  const out = [];
  const ask = (topic, question, reason, level = 'ask') => out.push({ topic, level, question, reason, answer: '' });

  const fee = /\b(?:registration|training|security|enrol?lment|processing|onboarding|certificate|refundable)\s+(?:fee|deposit|charges?)\b/i.exec(text);
  if (fee && !/\b(?:no|without|zero|any)\s+(?:\w+\s+){0,2}$/i.test(text.slice(0, fee.index))) {
    ask('fee', 'Why do interns have to pay, and is it a condition of getting the internship?',
      'The posting asks you for money. Real internships rarely do, so confirm who they are before paying anything.', 'warning');
  }
  if (/\b(?:service agreement|bond period|\d+[- ](?:year|month) bond|sign a bond|employment bond)\b/i.test(text)) {
    ask('bond', 'What does the bond commit me to, and what does leaving early cost?',
      'The posting mentions a bond or service agreement. Read it before accepting.', 'warning');
  }

  if (d.payType === 'incentive') {
    ask('pay', 'What is the guaranteed monthly amount, before any incentives?', 'The pay depends on results, so find out what you receive if targets are missed.', 'warning');
  } else if (d.payType === 'mixed') {
    ask('pay', 'How is the variable part worked out, and what do interns usually receive?', 'Only part of the pay is guaranteed.');
  } else if (d.payType === 'unpaid') {
    ask('pay', 'Is there any stipend, or are travel and other costs covered?', 'The posting says the internship is unpaid.');
  } else if (d.payType === 'unclear') {
    ask('pay', 'Is there a stipend, how much is it, and is it fixed?', 'The posting does not state an amount.');
  } else if (MONEY_RANGE.test(d.payText)) {
    ask('pay', 'What decides where in the stipend range I would be?', 'The posting gives a range without saying how it is set.');
  }

  if (!d.deadline) ask('deadline', 'When do applications close?', 'No closing date was found.');
  else if (d.ambiguousDate) ask('deadline', 'Which is the day and which is the month in the closing date?', 'The date can be read two ways. It was read as day first.');
  if (!d.duration) ask('duration', 'How long is the internship, and when does it start?', 'No length was found.');
  if (!/\b\d+\s*(?:-|–|to)?\s*\d*\s*(?:hours|hrs)\b|\bfull[- ]?time\b|\bpart[- ]?time\b|\bflexible (?:hours|timings?)\b/i.test(text)) {
    ask('hours', 'How many hours a week are expected?', 'No working hours were found.');
  }
  if (d.workMode === 'unclear') ask('location', 'Is the work remote, hybrid or in the office?', 'The posting does not say where the work happens.');
  else if (d.workMode === 'hybrid' && !/\bdays? (?:a|per) week\b|\bdays? in(?: the)? office\b/i.test(text)) {
    ask('location', 'How many days a week are in the office?', 'The posting says hybrid without the split.');
  }
  if (/\bppo\b|\bpre-?placement\b|\bfull[- ]time (?:offer|role|opportunity|employment)\b/i.test(text)) {
    ask('conversion', 'How many of the last group of interns received a full-time offer?', 'A full-time offer is mentioned but not promised.');
  }
  return out;
}

/** The fixed checks come first. Claude's questions are added for anything they don't already cover. */
export function mergeQuestions(standard, extra) {
  const covered = new Set(standard.map((q) => q.topic));
  const added = extra.filter((q) => q.topic === 'other' || !covered.has(q.topic));
  const all = [...standard, ...added].slice(0, 12);
  return [...all.filter((q) => q.level === 'warning'), ...all.filter((q) => q.level !== 'warning')];
}
