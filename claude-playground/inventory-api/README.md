# inventory-api

Inventory API for a small shop. TypeScript, Express 5, Drizzle ORM and SQLite.

Signed-in workers keep the list of products of the warehouse and record
receipts and write-offs. Every product shows its current stock level.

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
npm run db:migrate    # once, creates the tables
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

## Reset a password

When a worker forgot their password, the server operator gives them a new one:

```sh
npm run worker:reset-password -- --email anna@example.com
```

The command asks for the new password twice in a hidden prompt, like
`worker:create`. The same password rules apply. The command ends all sessions
of the worker, so every device must log in again with the new password.
Sessions of other workers stay valid.

```
New password:
Repeat new password:
Reset the password of worker #1: Anna Schmidt <anna@example.com>. All their sessions have ended.
```

## Deactivate a worker

Workers are never deleted, so stock movements always show who recorded them.
When a worker leaves, the server operator deactivates them:

```sh
npm run worker:deactivate -- --email anna@example.com
# Deactivated worker #1: Anna Schmidt <anna@example.com>. All their sessions have ended.
```

The command marks the worker as deactivated and ends all their sessions at
once. A deactivated worker cannot log in: login answers with the same
`401 {"error":"Invalid email or password"}` as a wrong password. The record
stays, and the email cannot be used for a new worker: `worker:create` refuses
it and points to `worker:reactivate`. The command fails for a worker who is
already deactivated.

When the worker comes back, the operator gives them access back:

```sh
npm run worker:reactivate -- --email anna@example.com
# Reactivated worker #1: Anna Schmidt <anna@example.com>. They can sign in with their current password.
```

The password stays the same. `worker:reset-password` also works for a
deactivated worker, for example to prepare a return, but it does not give
access back. `worker:reactivate` fails for a worker who is not deactivated.

The commands `worker:reset-password`, `worker:deactivate` and
`worker:reactivate` find the worker by email in any letter case and with
surrounding spaces. On an error, for example `Error: No worker with email ...`,
they print the reason, change nothing and exit with a non-zero code.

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

## Log in

A worker logs in with email and password. The server creates a session and
sets the `session` cookie (`HttpOnly`, `SameSite=Strict`, valid 7 days, never
extended). Every login creates a new session, so a worker can be signed in on
several devices.

For local HTTP, set `COOKIE_SECURE=false` in `.env`. With the default `true`
the cookie has the `Secure` flag, and clients send it back only over HTTPS.

```sh
curl -i -c cookies.txt -H "Content-Type: application/json" \
  -d '{"email":"anna@example.com","password":"your password here"}' \
  http://localhost:3000/auth/login
# HTTP/1.1 200 OK
# Set-Cookie: session=...; Max-Age=604800; Path=/; Expires=...; HttpOnly; SameSite=Strict
# {"id":1,"email":"anna@example.com","name":"Anna Schmidt"}
```

`-c cookies.txt` saves the cookie. Send it with later requests with
`-b cookies.txt`. The file holds a valid session token: keep it private and
delete it when you are done.

The email is case-insensitive and may have surrounding spaces. Errors:

| Status | Body                                    | When                                                                                                        |
| ------ | --------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `400`  | `{"error":"..."}`                       | Malformed JSON, `email` or `password` missing or not a string, empty password, password over 128 characters |
| `401`  | `{"error":"Invalid email or password"}` | Unknown email or wrong password (the same answer for both)                                                  |

## Log out

A signed-in worker logs out with the saved cookie. The server deletes this
session and clears the `session` cookie. Other sessions of the same worker
(other devices) stay valid.

```sh
curl -i -b cookies.txt -c cookies.txt -X POST http://localhost:3000/auth/logout
# HTTP/1.1 204 No Content
# Set-Cookie: session=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Strict
rm cookies.txt
```

Without a valid session the answer is `401 {"error":"Unauthorized"}`.

## Products

A product is a kind of goods that the warehouse keeps (see `GLOSSARY.md`).
Every products endpoint needs a session; without one the answer is
`401 {"error":"Unauthorized"}`.

| Endpoint                        | Success                                             |
| ------------------------------- | --------------------------------------------------- |
| `POST /products`                | `201` the new product                               |
| `GET /products`                 | `200` all products, sorted by SKU (any letter case) |
| `GET /products/:id`             | `200` the product                                   |
| `PATCH /products/:id`           | `200` the changed product                           |
| `DELETE /products/:id`          | `204` no body                                       |
| `POST /products/:id/receipts`   | `201` the new receipt (a stock movement)            |
| `POST /products/:id/write-offs` | `201` the new write-off (a stock movement)          |
| `GET /products/:id/movements`   | `200` a page of the movement history, newest first  |

A product is `{ "id", "name", "sku", "unit", "stockLevel" }`. A new product
has a stock level of 0. The stock level is all receipts minus all write-offs
of the product (see "Receipts" and "Write-offs").

```sh
curl -i -b cookies.txt -H "Content-Type: application/json" \
  -d '{"name":"Basmati rice","sku":"RICE-01","unit":"kg"}' \
  http://localhost:3000/products
# HTTP/1.1 201 Created
# {"id":1,"name":"Basmati rice","sku":"RICE-01","unit":"kg","stockLevel":0}
```

Rules for `POST /products` with the body `{ name, sku, unit }`:

- The name and the SKU are trimmed. The name has 1 to 200 characters. The SKU
  has 1 to 64 characters and no control characters (tab, newline, ...).
- The SKU is unique without regard to letter case and is stored as typed.
  Letter case is ignored for all letters, so `RICE-01` and `rice-01`, or
  `Ä-1` and `ä-1`, are the same SKU.
- The unit is one of `pcs`, `kg`, `l`, `m`.
- Other fields are not allowed.

Errors of `POST /products`:

| Status | Body                                                 | When                                                                                    |
| ------ | ---------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `400`  | `{"error":"..."}`                                    | Body is not a JSON object, a field is missing, has a wrong type or value, or is unknown |
| `409`  | `{"error":"A product with this SKU already exists"}` | Another product has this SKU in any letter case                                         |

The id in `/products/:id` is a positive integer without leading zeros.
Errors of every endpoint with `/products/:id`:

| Status | Body                                                | When                    |
| ------ | --------------------------------------------------- | ----------------------- |
| `400`  | `{"error":"Product id must be a positive integer"}` | The id is not valid     |
| `404`  | `{"error":"Product not found"}`                     | No product with this id |

### Changing and deleting products

`PATCH /products/:id` takes any non-empty subset of `{ name, sku, unit }` and
returns the changed product with its stock level. The rules of
`POST /products` apply to each field sent.

```sh
curl -i -b cookies.txt -X PATCH -H "Content-Type: application/json" \
  -d '{"name":"Basmati rice 5 kg bag","sku":"RICE-05"}' \
  http://localhost:3000/products/1
# HTTP/1.1 200 OK
# {"id":1,"name":"Basmati rice 5 kg bag","sku":"RICE-05","unit":"kg","stockLevel":2.5}
```

`DELETE /products/:id` deletes a product that was created by mistake.

```sh
curl -i -b cookies.txt -X DELETE http://localhost:3000/products/2
# HTTP/1.1 204 No Content
```

A product with stock movements keeps its history (ADR 0005): its unit cannot
change, and it cannot be deleted. Sending the unit it already has is allowed.

Errors:

| Status | Body                                                                   | When                                                         |
| ------ | ---------------------------------------------------------------------- | ------------------------------------------------------------ |
| `400`  | `{"error":"..."}`                                                      | Invalid or empty body, unknown field, or invalid id          |
| `404`  | `{"error":"Product not found"}`                                        | No product with this id                                      |
| `409`  | `{"error":"A product with this SKU already exists"}`                   | Another product has this SKU in any letter case              |
| `409`  | `{"error":"The unit of a product with stock movements cannot change"}` | `PATCH` with another unit for a product with stock movements |
| `409`  | `{"error":"A product with stock movements cannot be deleted"}`         | `DELETE` of a product with stock movements                   |

## Receipts

A receipt records that a quantity of a product came into the warehouse. It
raises the stock level of the product. Stock movements are never changed or
deleted (ADR 0005).

```sh
curl -i -b cookies.txt -H "Content-Type: application/json" \
  -d '{"quantity":2.5,"note":"Invoice 4711"}' \
  http://localhost:3000/products/1/receipts
# HTTP/1.1 201 Created
# {"id":1,"productId":1,"type":"receipt","quantity":2.5,"note":"Invoice 4711",
#  "recordedAt":"2026-12-26T10:15:00.000Z","recordedBy":{"id":1,"name":"Anna Schmidt"}}
```

Rules for the body `{ quantity, note? }`:

- The quantity is a JSON number greater than 0 and at most 1 000 000 000,
  with at most 3 decimal places, in the unit of the product. For a product in
  `pcs` it must be a whole number.
- The note is optional and trimmed, at most 500 characters. A missing, empty
  or `null` note is returned as `null`.
- The server sets `recordedAt` (ISO 8601) and `recordedBy` (the signed-in
  worker). Other fields, such as a date, are not allowed.

Quantities are stored in thousandths of the unit, so sums are exact: three
receipts of 0.1 kg give a stock level of 0.3.

Errors: `400` for an invalid body or id, `404 {"error":"Product not found"}`
for an unknown product.

## Write-offs

A write-off records that a quantity of a product left the warehouse, for any
reason, including a sale. It lowers the stock level of the product. The note
can say why.

```sh
curl -i -b cookies.txt -H "Content-Type: application/json" \
  -d '{"quantity":0.5,"note":"Sale 0815"}' \
  http://localhost:3000/products/1/write-offs
# HTTP/1.1 201 Created
# {"id":2,"productId":1,"type":"write-off","quantity":0.5,"note":"Sale 0815",
#  "recordedAt":"2026-12-26T11:00:00.000Z","recordedBy":{"id":1,"name":"Anna Schmidt"}}
```

The body has the same rules as for a receipt. A write-off can remove at most
the current stock level, so the stock level is never negative. A write-off of
exactly the stock level leaves 0.

Errors: `400` for an invalid body or id, `404 {"error":"Product not found"}`
for an unknown product, and for more than the stock level:

```
HTTP/1.1 409 Conflict
{"error":"Insufficient stock","stockLevel":2}
```

`stockLevel` is the current stock level; nothing is recorded.

## Movement history

`GET /products/:id/movements` returns the stock movements of one product,
receipts and write-offs mixed, newest first, one page at a time.

```sh
curl -i -b cookies.txt "http://localhost:3000/products/1/movements?limit=1"
# HTTP/1.1 200 OK
# {"movements":[{"id":2,"productId":1,"type":"write-off","quantity":0.5,"note":"Sale 0815",
#  "recordedAt":"2026-12-26T11:00:00.000Z","recordedBy":{"id":1,"name":"Anna Schmidt"}}],
#  "nextBefore":2}
```

- Each movement has the same shape as the answer of a receipt or write-off.
  `recordedBy` keeps the name of a worker who was deactivated later.
- `limit` is an integer from 1 to 200, default 50.
- `before=<movementId>` returns only movements older than that movement.
  Pass `nextBefore` of a page as `before` to get the next, older page.
  `nextBefore` is `null` when there are no older movements.
- `before` is a position in time: any movement id works, also one of another
  product or one that does not exist.
- Other query parameters are not allowed.

Errors: `400` for an invalid id, `limit` or `before`, or an unknown query
parameter; `404 {"error":"Product not found"}` for an unknown product.

## Configuration

| Variable        | Default         | Meaning                                                     |
| --------------- | --------------- | ----------------------------------------------------------- |
| `PORT`          | `3000`          | HTTP port                                                   |
| `DATABASE_URL`  | `./data/dev.db` | Path to the SQLite database                                 |
| `COOKIE_SECURE` | `true`          | `Secure` flag of the session cookie; `false` for local HTTP |

## Scripts

| Script                          | What it does                                  |
| ------------------------------- | --------------------------------------------- |
| `npm run dev`                   | Start the server and restart on file changes  |
| `npm test`                      | Run the tests (Vitest, in-memory SQLite)      |
| `npm run typecheck`             | Check types with `tsc`                        |
| `npm run lint`                  | Run ESLint                                    |
| `npm run format`                | Format files with Prettier                    |
| `npm run format:check`          | Check formatting                              |
| `npm run db:generate`           | Generate a migration from `src/db/schema.ts`  |
| `npm run db:migrate`            | Apply migrations to the database              |
| `npm run worker:create`         | Create a worker (password in a hidden prompt) |
| `npm run worker:reset-password` | Set a new password, end the worker's sessions |
| `npm run worker:deactivate`     | Deactivate a worker, end their sessions       |
| `npm run worker:reactivate`     | Give a deactivated worker access back         |

## Project layout

```
src/app.ts      createApp(db, options): routes, 404 and error handlers
src/server.ts   starts the server, graceful shutdown
src/config/     environment variables
src/db/         Drizzle client and schema
src/workers/    worker accounts, password rules, email normalization
src/sessions/   session tokens and their storage
src/auth/       POST /auth/login
src/products/   products and stock module, /products routes
src/cli/        CLI commands for the server operator
src/health/     GET /health
test/           tests
drizzle/        migrations
docs/adr/       architecture decisions
```
