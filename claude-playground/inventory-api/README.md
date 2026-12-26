# inventory-api

Inventory API for a small shop. TypeScript, Express 5, Drizzle ORM and SQLite.

This is the project skeleton. It has no business endpoints yet, only `GET /health`.

## Requirements

- Node.js 24 or newer (the server runs `.ts` files directly)
- npm

## Setup

```sh
npm install
cp .env.example .env    # optional: defaults work without it
npm run db:migrate
```

## Run

```sh
npm run dev
```

The server listens on `http://localhost:3000` by default.

```sh
curl http://localhost:3000/health
# {"status":"ok","db":"up"}
```

`GET /health` returns `503 {"status":"error","db":"down"}` when the database does not answer.

## Configuration

| Variable       | Default         | Meaning                     |
| -------------- | --------------- | --------------------------- |
| `PORT`         | `3000`          | HTTP port                   |
| `DATABASE_URL` | `./data/dev.db` | Path to the SQLite database |

## Scripts

| Script                 | What it does                                 |
| ---------------------- | -------------------------------------------- |
| `npm run dev`          | Start the server and restart on file changes |
| `npm test`             | Run the tests (Vitest, in-memory SQLite)     |
| `npm run typecheck`    | Check types with `tsc`                       |
| `npm run lint`         | Run ESLint                                   |
| `npm run format`       | Format files with Prettier                   |
| `npm run format:check` | Check formatting                             |
| `npm run db:generate`  | Generate a migration from `src/db/schema.ts` |
| `npm run db:migrate`   | Apply migrations to the database             |

## Project layout

```
src/app.ts      createApp(db): routes, 404 and error handlers
src/server.ts   starts the server, graceful shutdown
src/config/     environment variables
src/db/         Drizzle client and schema
src/health/     GET /health
test/           tests
drizzle/        migrations
docs/adr/       architecture decisions
```
