# Stock keeping

Status: ready-for-agent

## Problem Statement

The shop's workers can sign in to the API, but the API does not know anything about the warehouse yet.
The shop cannot see which products it has, how much of each product is in the warehouse,
or how a stock level came to be. Workers count goods by hand, and nobody can tell who recorded
which change. A worker can also remove more goods on paper than the warehouse has.

When a worker leaves, the operator deletes the worker. Once stock movements exist, this would
erase the information who recorded them.

## Solution

The API keeps a list of **products**. Each product has a name, a **SKU** and a **unit**.
Goods come into the **warehouse** through a **receipt** and leave it through a **write-off**.
Both are **stock movements**. A stock movement records the product, the quantity, an optional note,
the worker who recorded it and the time the server recorded it.

The API shows the current **stock level** of every product and the movement history of one product.
The stock level is never negative: a write-off of more than the stock level is refused.
Stock movements never change and are never deleted. A mistake is fixed with an opposite movement (ADR 0005).

Workers are no longer deleted. The operator **deactivates** a worker instead: the worker can no longer sign in,
but their record stays, so the history still shows who recorded each movement (ADR 0004).

All terms are defined in `GLOSSARY.md`.

## User Stories

### Products

1. As a worker, I want to create a product with a name, a SKU and a unit, so that the warehouse can keep it.
2. As a worker, I want the unit to be one of `pcs`, `kg`, `l` or `m`, so that the same unit is never written in different ways.
3. As a worker, I want the API to refuse a SKU that another product already has, regardless of letter case, so that a SKU always identifies one product.
4. As a worker, I want leading and trailing spaces in the name and the SKU to be removed, so that a stray space does not create a different product.
5. As a worker, I want the API to refuse an empty name or SKU, so that every product can be found and recognised.
6. As a worker, I want the API to refuse a name longer than 200 characters and a SKU longer than 64 characters, so that lists stay readable.
7. As a worker, I want the API to refuse a SKU with control characters, so that SKUs can be typed and printed.
8. As a worker, I want to see one product with its current stock level, so that I can check it quickly.
9. As a worker, I want to rename a product, so that I can fix a typo or follow a new supplier name.
10. As a worker, I want to change the SKU of a product, so that I can follow a new coding scheme.
11. As a worker, I want to change the unit of a product that has no stock movements, so that I can fix a mistake made at creation.
12. As a worker, I want the API to refuse a unit change for a product with stock movements, so that "10 kg" in the history never turns into "10 pcs".
13. As a worker, I want to delete a product that has no stock movements, so that I can remove a product created by mistake.
14. As a worker, I want the API to refuse to delete a product with stock movements, so that its history is never lost.
15. As a worker, I want a clear `404` for a product that does not exist, so that I know the id is wrong.

### Stock levels

16. As a worker, I want a list of all products with their current stock levels, so that I know what the warehouse has.
17. As a worker, I want the list to include products with a stock level of 0, so that I can see what has run out.
18. As a worker, I want the list sorted by SKU, so that I can find a product fast.
19. As a worker, I want a new product to have a stock level of 0, so that nothing is in stock before a receipt.

### Receipts and write-offs

20. As a worker, I want to record a receipt of a quantity of a product, so that its stock level goes up.
21. As a worker, I want to record a write-off of a quantity of a product, so that its stock level goes down.
22. As a worker, I want to record a sale as a write-off, so that one kind of movement covers every way goods leave.
23. As a worker, I want the API to refuse a write-off of more than the stock level, so that the stock level is never negative.
24. As a worker, I want the refusal to tell me the current stock level, so that I can correct the quantity at once.
25. As a worker, I want to enter fractional quantities such as 2.5 kg, so that I can record goods sold by weight, volume or length.
26. As a worker, I want the API to refuse more than 3 decimal places, so that quantities stay exact.
27. As a worker, I want the API to refuse a fractional quantity for a product in `pcs`, so that nobody records half a piece.
28. As a worker, I want the API to refuse a quantity of 0, a negative quantity or a quantity over 1 000 000 000, so that typing mistakes do not reach the history.
29. As a worker, I want to add an optional note of up to 500 characters to a movement, so that I can record an invoice number or a reason.
30. As a worker, I want the server to set the time of a movement, so that nobody can record a movement in the past.
31. As a worker, I want my name recorded on every movement I make, so that colleagues know whom to ask about it.
32. As a worker, I want to fix a wrong movement by recording an opposite movement with a note, so that the history shows both the mistake and its correction.
33. As a worker, I want two write-offs at the same moment to never take the stock level below 0, so that concurrent work stays correct.

### Movement history

34. As a worker, I want to see the stock movements of one product, newest first, so that I can see how its stock level came to be.
35. As a worker, I want each movement in the history to show its type, quantity, note, time and the worker who recorded it, so that I can understand every change.
36. As a worker, I want the history in pages of 50 movements by default and up to 200 on request, so that a long history loads fast.
37. As a worker, I want the history to tell me how to load older movements, so that I can go back as far as I need.
38. As a worker, I want the history to still show the name of a deactivated worker, so that old movements keep their author.

### Access

39. As the shop owner, I want every stock endpoint to require a session, so that only workers can see and change stock.
40. As a worker, I want every worker to have the same rights on products and movements, so that nobody waits for a manager.

### Worker deactivation

41. As the server operator, I want to deactivate a worker with `worker:deactivate`, so that a former worker loses access at once.
42. As the server operator, I want deactivation to end all sessions of the worker, so that open browsers lose access too.
43. As the server operator, I want `worker:deactivate` to fail for an already deactivated worker and change nothing, so that I notice a mistake.
44. As the server operator, I want to give a deactivated worker access back with `worker:reactivate`, so that a returning worker keeps their history and password.
45. As the server operator, I want `worker:create` to refuse the email of a deactivated worker and to point me to `worker:reactivate`, so that one person never has two records.
46. As the server operator, I want `worker:reset-password` to work for a deactivated worker without giving access back, so that I can prepare a return.
47. As the shop owner, I want a deactivated worker's login to fail with the same answer as a wrong password, so that the API does not reveal that the account exists.
48. As the server operator, I want `worker:delete` to be gone, so that nobody erases the author of stock movements by mistake.

## Implementation Decisions

### Glossary and ADRs

- Use the terms of `GLOSSARY.md`: Product, SKU, Unit, Stock movement, Receipt, Write-off, Stock level, Warehouse, Deactivated worker.
- ADR 0004: workers are deactivated, never deleted. It supersedes the worker deletion part of ADR 0003.
- ADR 0005: stock movements are immutable; the stock level is the sum of movements; quantities are stored in thousandths.

### Schema changes

- `workers` gets a nullable deactivation timestamp. A worker is deactivated when it is set.
- New table `products`: id, name, SKU, unit, created time.
  - The SKU is unique without regard to letter case. The stored SKU keeps the letter case as typed.
  - The unit is one of `pcs`, `kg`, `l`, `m`.
- New table `stock_movements`: id, product id, type (`receipt` or `write-off`), quantity in thousandths (positive integer), optional note, worker id, recorded time.
  - The product and worker references do not cascade. A product with movements and a worker with movements cannot be deleted at database level either.
- One Drizzle migration per schema change: `0002` (worker deactivation), `0003` (products), `0004` (stock movements). Migrations still run as a separate step (ADR 0001).

### Modules

- **Products and stock module** (new, deep): one module owns products, stock movements and stock levels.
  Its interface: create, get, list with stock levels, update and delete a product; record a receipt; record a write-off;
  list the movement history of a product. It validates all input, converts quantities between JSON numbers and thousandths,
  and runs the write-off check and insert in one transaction. Errors are typed with a code, in the style of `WorkerAccountError`.
- **Products router** (new, thin): maps HTTP to the module and module errors to status codes. Mounted after `requireAuth`.
- **Worker accounts module** (changed): `deleteWorker` is replaced by `deactivateWorker` and `reactivateWorker`.
  `createWorker` refuses the email of a deactivated worker with its own error code.
  `verifyCredentials` treats a deactivated worker like a wrong password and keeps the same timing behaviour.
  `resetPassword` works for deactivated workers.
- **Session lookup** (changed): a session of a deactivated worker is not valid, as a second line of defence.
- **CLI**: `worker:delete` is removed. New commands `worker:deactivate` and `worker:reactivate` take `--email`, like the other worker commands.
- **README**: describes the stock endpoints and the new worker commands instead of `worker:delete`.

### API contract

All errors have the body `{ "error": "<message>" }`, as in the existing endpoints. All endpoints require a session.

| Endpoint                        | Success                               |
| ------------------------------- | ------------------------------------- |
| `POST /products`                | `201` product                         |
| `GET /products`                 | `200` list of products, sorted by SKU |
| `GET /products/:id`             | `200` product                         |
| `PATCH /products/:id`           | `200` product                         |
| `DELETE /products/:id`          | `204`                                 |
| `POST /products/:id/receipts`   | `201` stock movement                  |
| `POST /products/:id/write-offs` | `201` stock movement                  |
| `GET /products/:id/movements`   | `200` page of stock movements         |

- Product: `{ id, name, sku, unit, stockLevel }`. `stockLevel` is a JSON number.
- `POST /products` body: `{ name, sku, unit }`. `PATCH /products/:id` body: any non-empty subset of these fields. An empty body → `400`.
- SKU uniqueness and the list order use the SKU in NFC, lowercased for all letters (not only ASCII).
- Movement request body: `{ quantity, note? }`. `note: null` is accepted as no note.
- Stock movement: `{ id, productId, type, quantity, note, recordedAt, recordedBy: { id, name } }`.
  `type` is `receipt` or `write-off`. `note` is `null` when absent. `recordedAt` is an ISO 8601 string.
- History: `GET /products/:id/movements?limit=50&before=<movementId>`. Ordered by movement id, newest first.
  `limit` is 1 to 200, default 50. The response is `{ movements, nextBefore }`;
  `nextBefore` is the id to pass as `before` for older movements, or `null` when there are none.
- `before` is a position, not a reference. Any movement id is accepted, also one of another product or one that does not exist.
  The page holds this product's movements with a smaller id.

Validation and status codes:

- Name: 1 to 200 characters after trimming. SKU: 1 to 64 characters after trimming, no control characters. Note: up to 500 characters after trimming; an empty note is stored as no note.
- Quantity: a JSON number greater than 0 and at most 1 000 000 000, with at most 3 decimal places; a whole number for `pcs`.
- Invalid body, query or id → `400`. A body with an unknown field is invalid. An unknown query parameter is invalid.
- An id is a positive integer in canonical form: digits only, no leading zeros. Any other id → `400`.
- Unknown product → `404 {"error":"Product not found"}`. A canonical id beyond the safe-integer range is an unknown product.
- SKU already used by another product → `409`.
- Unit change or delete of a product with stock movements → `409`.
- Write-off of more than the stock level → `409 { "error": "Insufficient stock", "stockLevel": <number> }`.

## Testing Decisions

- Good tests check external behaviour only: HTTP status, response body, and what a later request returns.
  They do not check tables directly, except where a criterion is about stored data (for example the thousandths storage), as `worker-accounts.test.ts` already does.
- Seam 1: HTTP through `createApp` and `supertest` with an in-memory database (ADR 0002).
  Covers products, stock levels, receipts, write-offs, history, validation, `401` without a session, and login of a deactivated worker.
  Prior art: `auth-login.test.ts`, `auth-me.test.ts`, `require-auth.test.ts`, with the helpers `createTestDb`, `createAnna` and `loginAsAnna`.
- Seam 2: the functions of the worker accounts module. Covers deactivation, reactivation, `createWorker` with a deactivated email and `resetPassword` for a deactivated worker.
  Prior art: `worker-accounts.test.ts`.
- CLI scripts stay thin wrappers and are not tested directly, as today.
- Quantity rounding gets explicit cases, for example several receipts of 0.1 kg must sum to exactly 0.3 kg.

## Out of Scope

- More than one warehouse or storage place.
- Documents with several products (an invoice with many lines).
- Prices, costs, suppliers, customers and categories of write-off reasons.
- Backdated movements or a client-supplied movement date.
- Editing, deleting or cancelling a stock movement.
- Archiving products.
- Units other than `pcs`, `kg`, `l`, `m`, and conversion between units.
- Roles and permissions.
- Pagination, search or filtering of the product list.
- Rate limiting of login (still a known risk from ADR 0003).

## Further Notes

- The existing `worker:delete` command and `deleteWorker` function go away. Their tests move to deactivation.
- If summing all movements becomes slow, a stored stock level per product can be added later without an API change (ADR 0005).
