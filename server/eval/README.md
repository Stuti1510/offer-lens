# Extraction accuracy

`sample/` holds 12 invented postings, written to include awkward cases. They catch regressions. They are **not** evidence of accuracy on real postings, so don't quote their score as if they were.

`real/` is for the 30 real postings. Git ignores the JSON files there because the text belongs to whoever wrote it.

For each posting, read it yourself and write down the right answers **before** you run the tool:

```json
{
  "text": "the full posting",
  "readOn": "2026-12-21",
  "expected": {
    "deadline": "2027-01-10",
    "payType": "incentive",
    "skills": ["React", "Node.js"]
  }
}
```

- `readOn` is the day you copied it. It settles dates written without a year.
- `deadline` is `null` when the posting doesn't give one.
- `payType` is `fixed`, `incentive`, `mixed`, `unpaid` or `unclear`.

Take postings from several sites and include some without a deadline or a stated stipend. If you change the rules or the prompt after seeing the misses, collect a few new postings and score those too.
