export const STATUSES = [['saved', 'Saved'], ['applied', 'Applied'], ['interview', 'Interview'], ['offer', 'Offer']];
export const PAY = {
  fixed: 'Fixed pay', incentive: 'Incentive pay', mixed: 'Fixed plus incentive', unpaid: 'Unpaid', unclear: 'Pay unclear',
};
export const MODES = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'In the office', unclear: 'Not stated' };

/** Whole days from today, in the reader's own time zone, to a YYYY-MM-DD date. */
export function daysUntil(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const now = new Date();
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
}

export function shortDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const year = y === new Date().getFullYear() ? undefined : 'numeric';
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year });
}

export function relativeDay(iso) {
  const n = daysUntil(iso);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}

export const openQuestions = (a) => a.questions.filter((q) => !q.answer.trim());
export const titleOf = (a) => a.role || 'Untitled role';
