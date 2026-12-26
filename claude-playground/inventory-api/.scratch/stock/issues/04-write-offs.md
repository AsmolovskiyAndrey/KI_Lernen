# 04: Write-offs that never make the stock level negative

Status: ready-for-agent

**Blocked by:** 03 (receipts and stock levels).

**What to build:** A signed-in worker records a write-off of a quantity of a product, for any reason, including a sale.
The stock level goes down. A write-off of more than the stock level is refused and tells the worker the current stock level.
See ADR 0005 and `.scratch/stock/spec.md`.

- [ ] `POST /products/:id/write-offs` with `{ quantity, note? }` returns `201` and the stock movement with `type: "write-off"`.
- [ ] The same quantity and note rules as for receipts apply, with the same `400` answers.
- [ ] The stock level is all receipts minus all write-offs, in `GET /products/:id` and `GET /products`.
- [ ] A write-off of exactly the stock level succeeds and leaves 0.
- [ ] A write-off of more than the stock level returns `409 { "error": "Insufficient stock", "stockLevel": <number> }` and records nothing.
- [ ] The stock level check and the insert run in one database transaction.
- [ ] Fractional cases are exact: after a receipt of 1 kg, write-offs of 0.1 kg ten times succeed and the eleventh returns `409`.
- [ ] An unknown product returns `404`. Without a session `401`.
- [ ] README lists the new endpoint.
- [ ] Tests through HTTP.
- [ ] `npm test`, `npm run typecheck`, `npm run lint` and `npm run format:check` pass.
