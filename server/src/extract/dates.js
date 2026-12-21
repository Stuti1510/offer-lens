const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\\.?';
const pad = (n) => String(n).padStart(2, '0');

export function toIso(year, month, day) {
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Finds the first date in `text`. `today` (YYYY-MM-DD) supplies the year when the posting leaves it out. */
export function findDate(text, today) {
  const build = (y, m, d, ambiguous = false) => {
    if (y) {
      const iso = toIso(y < 100 ? 2000 + y : y, m, d);
      return iso && { iso, ambiguous };
    }
    const year = Number(today.slice(0, 4));
    let iso = toIso(year, m, d);
    // "Apply by 10 January" read in December means next January. A date just past stays in the past.
    if (iso && Date.parse(today) - Date.parse(iso) > 60 * 864e5) iso = toIso(year + 1, m, d);
    return iso && { iso, ambiguous };
  };
  const month = (s) => MONTHS.indexOf(s.slice(0, 3).toLowerCase()) + 1;
  const patterns = [
    [/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/, (m) => build(+m[1], +m[2], +m[3])],
    [new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)?[\\s-]+${MONTH}(?:,?[\\s-]+['’]?(\\d{4}|\\d{2})\\b)?`, 'i'),
      (m) => build(m[3] && +m[3], month(m[2]), +m[1])],
    [new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?`, 'i'),
      (m) => build(m[3] && +m[3], month(m[1]), +m[2])],
    [/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/, (m) => {
      const [a, b, y] = [+m[1], +m[2], +m[3]];
      return b > 12 ? build(y, a, b) : build(y, b, a, a <= 12 && a !== b); // day first unless impossible
    }],
  ];
  let best = null;
  for (const [re, read] of patterns) {
    const m = re.exec(text);
    const found = m && read(m);
    if (found && (!best || m.index < best.index)) best = { ...found, index: m.index };
  }
  return best;
}
