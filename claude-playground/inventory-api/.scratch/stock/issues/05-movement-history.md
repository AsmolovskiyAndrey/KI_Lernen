# 05: Movement history of a product

Status: ready-for-agent

**Blocked by:** 03 (receipts and stock levels), 04 (write-offs).

**What to build:** A signed-in worker sees the stock movements of one product, newest first, page by page.
Each movement shows its type, quantity, note, time and the worker who recorded it, also after that worker is deactivated.
See the API contract in `.scratch/stock/spec.md`.

- [ ] `GET /products/:id/movements` returns `200 { movements, nextBefore }`. Each movement has the same shape as the response of a receipt or write-off.
- [ ] Movements are newest first, receipts and write-offs mixed.
- [ ] Only the movements of this product are returned.
- [ ] `limit` is 1 to 200, default 50. Any other value returns `400`.
- [ ] `before=<movementId>` returns only movements older than that movement.
- [ ] `nextBefore` is the id to pass as `before` for the next page, or `null` when there are no older movements.
- [ ] Walking all pages returns every movement exactly once.
- [ ] A product without movements returns `{ movements: [], nextBefore: null }`.
- [ ] The history still shows `recordedBy` with the name of a worker who was deactivated after recording the movement.
- [ ] An unknown product returns `404`. Without a session `401`.
- [ ] README lists the new endpoint.
- [ ] Tests through HTTP.
- [ ] `npm test`, `npm run typecheck`, `npm run lint` and `npm run format:check` pass.
