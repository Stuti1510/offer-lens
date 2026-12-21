import { createClaudeReader } from './claude.js';
import { mergeQuestions, standardQuestions } from './questions.js';
import { readWithRules } from './rules.js';

const isoToday = () => new Date().toISOString().slice(0, 10);

/** Turns a raw reading into the draft the app shows. */
export function finish(reading, text, readBy) {
  const questions = mergeQuestions(standardQuestions(reading, text), reading.questions);
  const { ambiguousDate, ...details } = reading;
  return { ...details, questions, readBy };
}

export function createReader({
  claude = process.env.ANTHROPIC_API_KEY ? createClaudeReader() : null,
  dailyLimit = Number(process.env.AI_DAILY_LIMIT ?? 200),
  today = isoToday,
} = {}) {
  let day = '';
  let used = 0;
  return async function readPosting(text) {
    const date = today();
    if (date !== day) { day = date; used = 0; }
    if (claude && used < dailyLimit) {
      used += 1;
      try {
        return finish(await claude(text, date), text, 'claude');
      } catch (err) {
        console.error('Claude could not read the posting, using rules:', err.message);
      }
    }
    return finish(readWithRules(text, date), text, 'rules');
  };
}
