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

## Create the first worker

Workers sign in with an email and a password. There is no public registration:
the server operator creates workers with a CLI command.

```sh
npm run db:migrate    # once, creates the workers table
npm run worker:create -- --email anna@example.com --name "Anna Schmidt"
```

The command asks for the password twice in a hidden prompt. It never takes
the password from arguments, so the password does not appear on screen or in
the shell history. Run it in an interactive terminal.

```
Password:
Repeat password:
Created worker #1: Anna Schmidt <anna@example.com>
```

Rules:

- The email is stored trimmed and lowercased. It must be a valid ASCII address
  and must not belong to another worker (letter case does not matter).
- The name must not be empty.
- The password has 15 to 128 characters. Umlauts, Cyrillic, emoji and spaces
  are allowed; control characters (tab, newline, ...) are not. There are no
  rules for digits or symbols. Spaces and letter case are kept as typed.
- The database stores only an `scrypt` hash of the password.

On an error the command prints the reason, creates nothing and exits with a
non-zero code.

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

| Script                  | What it does                                  |
| ----------------------- | --------------------------------------------- |
| `npm run dev`           | Start the server and restart on file changes  |
| `npm test`              | Run the tests (Vitest, in-memory SQLite)      |
| `npm run typecheck`     | Check types with `tsc`                        |
| `npm run lint`          | Run ESLint                                    |
| `npm run format`        | Format files with Prettier                    |
| `npm run format:check`  | Check formatting                              |
| `npm run db:generate`   | Generate a migration from `src/db/schema.ts`  |
| `npm run db:migrate`    | Apply migrations to the database              |
| `npm run worker:create` | Create a worker (password in a hidden prompt) |

## Project layout

```
src/app.ts      createApp(db): routes, 404 and error handlers
src/server.ts   starts the server, graceful shutdown
src/config/     environment variables
src/db/         Drizzle client and schema
src/workers/    worker accounts, password rules, email normalization
src/cli/        CLI commands for the server operator
src/health/     GET /health
test/           tests
drizzle/        migrations
docs/adr/       architecture decisions
```
