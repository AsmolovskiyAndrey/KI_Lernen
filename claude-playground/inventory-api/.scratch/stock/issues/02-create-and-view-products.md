# 02: Create and view products

Status: ready-for-agent

**Blocked by:** None (can start immediately).

**What to build:** A signed-in worker creates a product with a name, a SKU and a unit, sees one product,
and sees the list of all products. Every product has a stock level of 0 for now; ticket 03 makes it real.
See the API contract in `.scratch/stock/spec.md`.

**Note:** this ticket and ticket 01 both change the schema and add a migration. Do them one after the other, not in parallel branches, or the migration numbers collide.

- [ ] `POST /products` with `{ name, sku, unit }` returns `201` and the product `{ id, name, sku, unit, stockLevel: 0 }`.
- [ ] The unit must be one of `pcs`, `kg`, `l`, `m`; anything else returns `400`.
- [ ] Name and SKU are trimmed. The name has 1 to 200 characters, the SKU 1 to 64 characters without control characters; otherwise `400`.
- [ ] A SKU that another product already has, in any letter case, returns `409`. The stored SKU keeps the letter case as typed.
- [ ] A body that is not an object, misses a field or has an unknown field returns `400`.
- [ ] `GET /products/:id` returns `200` and the product. An unknown id returns `404 {"error":"Product not found"}`. An id that is not a positive integer returns `400`.
- [ ] `GET /products` returns `200` and all products sorted by SKU, each with `stockLevel`.
- [ ] Every products endpoint returns `401` without a session.
- [ ] One new migration creates the products table.
- [ ] README lists the new endpoints.
- [ ] Tests through HTTP (`createApp` + `supertest`).
- [ ] `npm test`, `npm run typecheck`, `npm run lint` and `npm run format:check` pass.
