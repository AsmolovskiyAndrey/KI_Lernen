# 03: Receipts and stock levels

Status: ready-for-agent

**Blocked by:** 01 (deactivate workers), 02 (create and view products).

**What to build:** A signed-in worker records a receipt of a quantity of a product. The stock level of the product
goes up, both in `GET /products/:id` and in `GET /products`. Every receipt records who recorded it and when.
This ticket introduces stock movements as described in ADR 0005 and `.scratch/stock/spec.md`.

Ticket 01 must be done first: a stock movement refers to the worker without cascade,
so deleting a worker with movements would fail.

- [ ] `POST /products/:id/receipts` with `{ quantity, note? }` returns `201` and the stock movement
      `{ id, productId, type: "receipt", quantity, note, recordedAt, recordedBy: { id, name } }`.
- [ ] `recordedBy` is the signed-in worker. `recordedAt` is the server time as an ISO 8601 string. Unknown fields in the body, such as a date, return `400`.
- [ ] The quantity is a JSON number greater than 0 and at most 1 000 000 000, with at most 3 decimal places; otherwise `400`.
- [ ] For a product in `pcs` the quantity must be a whole number; otherwise `400`.
- [ ] The note is trimmed, at most 500 characters; an empty or missing note is returned as `null`.
- [ ] An unknown product returns `404`. Without a session `401`.
- [ ] The stock level is the sum of all receipts. Quantities are stored as integers in thousandths:
      three receipts of 0.1 kg give a stock level of exactly 0.3.
- [ ] `GET /products/:id` and `GET /products` show the new stock level.
- [ ] One new migration creates the stock movements table. Its references to product and worker do not cascade.
- [ ] README lists the new endpoint.
- [ ] Tests through HTTP; a direct database check only for the thousandths storage.
- [ ] `npm test`, `npm run typecheck`, `npm run lint` and `npm run format:check` pass.
