# 1. SQLite with Drizzle ORM

Date: 2026-12-26

## Status

Accepted

## Context

The first stack proposal was TypeScript, Express and Drizzle ORM with MongoDB.
Drizzle ORM supports only SQL databases (PostgreSQL, MySQL, SQLite). It has no MongoDB driver.
The API serves one small shop, so a database server is not needed.

## Decision

Keep Drizzle ORM and use SQLite through the `better-sqlite3` driver.

- The database file path comes from `DATABASE_URL` (default `./data/dev.db`).
- `drizzle-kit` generates migrations into `drizzle/` (`npm run db:generate`).
- Migrations run as a separate step (`npm run db:migrate`). The server does not apply them on start.

## Consequences

- No database server and no Docker are needed for development.
- SQLite allows one writer at a time. This is enough for one small shop.
- Moving to PostgreSQL later means a new Drizzle dialect and new migrations.
