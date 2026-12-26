# BurnoutIQ

BurnoutIQ is a website where students log their day (hours studied, assignments due, sleep, mood, extracurricular hours and screen time) and get a burnout risk score from 0 to 100. The dashboard shows the score, a trend chart, a day streak and suggestions, and there is a journal and a history page.

Built with React, TypeScript, Express, Tailwind and Recharts. Logs are saved in a local file by default, or in a PostgreSQL database if you set one up.

## How the score works

The score is a weighted formula, written by hand. The weights were chosen when the project was built and have **not yet been checked against real student data**, so treat the score as a rough guide, not a measured prediction.

| Part | Weight | What fills it |
| --- | --- | --- |
| Workload | 35% | 12 study hours and 10 assignments due |
| Sleep | 25% | 4 hours of sleep or less (8 hours adds nothing) |
| Deadlines | 20% | 5 or more assignments due |
| Mood | 20% | A mood of 1 out of 10 (10 adds nothing) |

A score above 30 is Moderate risk and above 60 is High risk. The dashboard shows how many points each part added to your latest score, so you can see what pushed it up. The formula lives in [`server/burnout.ts`](server/burnout.ts), and the tests in [`server/burnout.test.ts`](server/burnout.test.ts) show how it behaves.

### Why it isn't a trained model yet

I tested whether real student survey data could train a model to predict stress from these inputs. In a public survey of 300 university students, sleep, study hours, workload and mood didn't predict self-rated stress any better than guessing the average. The full method and result are in [`research/README.md`](research/README.md).

So the daily log now also asks **"How drained do you feel?"** from 1 to 10. Once you have about a month of logs, `npm run research:my-logs` trains a model on them and says whether it beats the hand-written score.

The suggestions are general study and sleep habits. They don't claim to lower the score by a set amount, because there is no data yet to back a number like that.

## Run it on your own computer

You need [Node.js](https://nodejs.org) version 22.18 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:5000. Your logs are saved in `data/burnoutiq-logs.json`, which Git ignores.

To try it with sample data, send an empty POST request to `/api/seed` while the app is running, for example with `curl -X POST http://localhost:5000/api/seed`.

### Using a PostgreSQL database instead

1. Create a PostgreSQL database, on your own computer or with a free hosted service.
2. Copy `.env.example` to `.env` and set `DATABASE_URL` to the database's connection string.
3. Run `npm run db:push` once to create the `daily_logs` table.
4. Run `npm run dev` again.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the website and the server together, reloading as you edit |
| `npm test` | Runs the tests for the score, its breakdown, suggestions, streak, statistics and the model |
| `npm run check` | Checks the TypeScript types |
| `npm run research:survey` | Repeats the 300-student survey test |
| `npm run research:my-logs` | Trains the model on your own logs (the app must be running) |
| `npm run build` | Builds the site into `dist/` |
| `npm start` | Runs the built site |

The same checks run on GitHub for every pull request.

## Project layout

- `client/`: the React website (dashboard, daily log, journal and history pages)
- `server/`: the Express server, the score formula and storage
- `shared/`: the database table and the API contract used by both sides
- `research/`: the survey test, the survey data and the script that trains on your own logs

## What's next

- Collect a month of "how drained" ratings, then switch the score to the trained model if it does better.
- Add sign-in, so more than one student can use the same copy.
