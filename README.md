# Offer Lens

**Live demo:** https://offer-lens-65sq.onrender.com (the first visit can take a minute while the free server wakes up)

Paste an internship posting. Offer Lens pulls out the skills, deadline and pay, marks where each came from in the text, and lists what the posting leaves out. Then you track the application on a board: Saved, Applied, Interview, Offer.

## Run it

You need Node.js 22 or later and Docker (or your own Postgres).

```sh
docker compose up -d
cp .env.example .env
npm install
npm run dev
```

Open http://localhost:5173 and choose **Try the demo**, or create an account. Tables are created on first start.

To read postings with Claude, put an `ANTHROPIC_API_KEY` in `.env`. Without one, the app uses built-in rules, which handle standard layouts and miss unusual wording.

## How it works

| Part | Built with |
| --- | --- |
| `client/` | React, dnd-kit, Vite |
| `server/` | Node.js, Express, PostgreSQL |
| `server/src/extract/` | Claude API, with a rules fallback |

**Extraction has to show its evidence.** Claude returns a quote from the posting for each detail. The server looks for each quote in the original text. If it can't find one for the deadline or the pay, it discards that detail and asks a question instead.

**Some checks never depend on AI.** Fees, bonds, incentive-only pay, and missing dates or hours are found by plain code in `questions.js`, so they work the same with or without Claude.

**One person's data stays theirs.** Every query filters by user. Two-column foreign keys also stop the database from linking a row to someone else's.

**Security:**
- Passwords are hashed with scrypt.
- Sessions live in an HttpOnly cookie, and the database holds only a hash of the token.
- Input is validated on every endpoint.
- Login, demo and extraction requests are rate limited, and AI use has a daily cap.
- Requests from other sites can't make changes.

## Test it

```sh
npm test                      # API, privacy and extraction tests, on a real Postgres
npm run eval                  # accuracy with the rules
npm run eval -- --engine claude
```

The sample postings in `server/eval/sample` are invented. To measure accuracy on real ones, follow [server/eval/README.md](server/eval/README.md).

## Deploy it

Push to GitHub, then create a Blueprint on Render from the repository. `render.yaml` sets up the web service and database. Any host that runs a Dockerfile and has Postgres also works.

On Render's free plan, the site sleeps after 15 minutes without visitors and takes about a minute to wake. The free database expires 30 days after you create it, so upgrade it or move the data before then. See [Render's free plan limits](https://render.com/docs/free).

## Not built yet

- Reminders show in the app only. They don't send email.
- There is no password reset, because that also needs email.
- Rate limits and the AI cap are held in memory, so they reset on restart and assume one server.
