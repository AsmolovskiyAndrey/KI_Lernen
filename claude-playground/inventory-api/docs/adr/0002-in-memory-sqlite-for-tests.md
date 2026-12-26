# 2. In-memory SQLite for tests

Date: 2026-12-26

## Status

Accepted

## Context

Tests need a real database, because `GET /health` checks the database connection.
Tests must not change the development database and must not depend on each other.

## Decision

Each test creates its own SQLite database in memory (`:memory:`), applies all migrations,
and passes the database to `createApp(db, options)`. The test closes the database afterwards.

## Consequences

- Tests are fast and isolated. They need no setup and no cleanup of files.
- Tests run the same migrations as the real database.
- `createApp` takes the database as a parameter. The app never opens a database itself.
