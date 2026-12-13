# mediateka-api

REST API for a personal list of books, movies, series and games. Node 24+, Express 5, Prisma 7 with SQLite (better-sqlite3 adapter), Zod 4, ESM. TypeScript runs through Node type stripping: there is no build step. No frontend.

## Docs

- `PRD.md`: what the product does, for whom, its features, business rules and open questions. Read it before you change what an endpoint accepts or returns, or how status, rating or `completedAt` behave, and when a request conflicts with a rule there.
- `ROADMAP.md`: planned tasks in priority order. Read it when you choose the next task or plan a change.
- `docs/openapi.yaml`: the OpenAPI description, served at `/openapi.yaml` and shown at `/docs`. When you change what an endpoint accepts or returns, update it in the same change.
- `specs/`: one spec per feature. Read the feature's spec before you plan, build or change that feature.

## Checks

Run from this folder. All of them passed on 2026-12-13.

- `npm run typecheck`: `tsc` without writing files.
- `npm run lint`: ESLint with type-checked rules.
- `npm run format:check`: Prettier, including Markdown files.
- `npm run dev`, then `curl -i http://localhost:3000/auth/me`: the server is up when this returns `401 {"message":"Unauthorized"}`. This request does not touch the database. Log in as the demo user from `README.md` to test `/media`.

There are no tests and no `test` script yet. Vitest and supertest are installed and `vitest.config.ts` is ready: tests run against `test.db`, and `vitest.global-setup.ts` deletes that file and runs `prisma migrate deploy` before each run.

## Reuse before you add

- **Validation** goes through `validate({ body, query, params })` in `src/middleware/validate.ts`. The parsed body replaces `req.body`; parsed query and params go to `res.locals.query` and `res.locals.params`. Type them in the controller as `media.controller.ts` does (`QueryLocals`, `ParamsLocals`).
- **Schemas** live next to their feature: `src/auth/auth.schema.ts` (`registerSchema`, `loginSchema`) and `src/media/media.schema.ts` (`mediaTypeSchema`, `mediaStatusSchema`, `ratingSchema`, `createMediaSchema`, `updateMediaSchema`, `listMediaQuerySchema`, `mediaIdParamsSchema`). Build new fields from these parts. Enum schemas come from the generated Prisma enums. Request bodies use `z.strictObject`.
- **Status, rating and `completedAt`** are computed only by `applyCompletionRule` in `src/media/completion-rule.ts`. Every create or update of a media item passes through it.
- **Current user**: put `authenticate` on the router, then call `getAuthUser(res)` in the controller (`src/middleware/authenticate.ts`).
- **Session cookie**: `setSessionCookie`, `clearSessionCookie`, `readSessionToken` in `src/middleware/authenticate.ts`; `hashToken` in `src/helpers/hash-token.ts`. The database stores only token hashes.
- **Media responses** use `mediaSelect` in `src/media/media.service.ts`, which leaves out `userId`.
- **Errors**: throw `createError(status, message)` from `http-errors`, or a `ZodError` for a field-level 400. `src/middleware/error-handler.ts` turns them into JSON: `{ message, errors: { field: [messages] } }` for 400s, `{ message }` otherwise.
- **Config**: read `env` from `src/config/env.ts`, which validates `process.env` with Zod. Add new variables to its schema and to `.env.example`.

## Traps

- **Every media query is scoped by `userId`** (`where: { id, userId }`). Another user's item gives 404, the same as a missing one.
- **Controllers have no try/catch.** Express 5 passes rejected promises to `errorHandler`.
- **Imports end in `.ts`**, and `erasableSyntaxOnly` is on: no TypeScript `enum`, `namespace` or constructor parameter properties.
- **The Prisma client lives in `generated/prisma/`** and is git-ignored. It is created by `prisma generate` (part of `npm run setup`). After a change to `prisma/schema.prisma`, the client and the enum schemas are stale until it runs again.
- **`npm run db:reset` deletes all data in `dev.db`**, then re-applies migrations and the seed.
- **`listMediaQuerySchema` is not strict**: unknown query parameters are ignored, while unknown body keys give 400.
- **The `?? "planned"` default exists twice**: in `createMediaSchema` and in `applyCompletionRule`. Change both together.
- **`NODE_ENV` is not in `.env.example`.** `test` silences the logger (`src/logger.ts`); `production` makes the cookie `secure`.
