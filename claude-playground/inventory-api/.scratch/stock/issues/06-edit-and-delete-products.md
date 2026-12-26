# 06: Edit and delete products

Status: ready-for-agent

**Blocked by:** 03 (receipts and stock levels).

**What to build:** A signed-in worker renames a product, changes its SKU, changes its unit while it has no stock movements,
and deletes a product created by mistake. A product with stock movements keeps its unit and cannot be deleted,
so its history is never lost or misread. See ADR 0005 and `.scratch/stock/spec.md`.

- [ ] `PATCH /products/:id` with any subset of `{ name, sku, unit }` returns `200` and the updated product with its stock level.
- [ ] The same name, SKU and unit rules as on create apply, with the same `400` answers. An empty body or unknown fields return `400`.
- [ ] A SKU that another product already has, in any letter case, returns `409`. Changing only the letter case of the product's own SKU succeeds.
- [ ] Changing the unit of a product without stock movements succeeds.
- [ ] Changing the unit of a product with stock movements returns `409` and changes nothing. Setting the same unit it already has succeeds.
- [ ] `DELETE /products/:id` of a product without stock movements returns `204`; then `GET /products/:id` returns `404`.
- [ ] `DELETE /products/:id` of a product with stock movements returns `409` and deletes nothing, also when its stock level is 0.
- [ ] An unknown product returns `404`. Without a session `401`.
- [ ] README lists the new endpoints.
- [ ] Tests through HTTP.
- [ ] `npm test`, `npm run typecheck`, `npm run lint` and `npm run format:check` pass.
