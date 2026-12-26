# 5. Immutable stock movements

Date: 2026-12-26

## Status

Accepted

## Context

The API keeps products and the stock movements of each product: receipts and write-offs.
Requirements from the owner:

- The API shows the current stock level of every product and the movement history of one product.
- The stock level is never negative. A write-off cannot remove more than the current stock level.
- Every stock movement shows which worker recorded it.

Workers make mistakes, for example a receipt of 100 instead of 10.
If a movement can be edited or deleted, the history no longer shows what happened,
and removing an old receipt can make the stock level negative at a past point in time.

## Decision

- A stock movement never changes and is never deleted. The API has no endpoint for this.
- A mistake is fixed with an opposite movement, for example a write-off of 90 with a note.
- A movement has the time when the server recorded it. Clients cannot set a date, so there are no backdated movements.
- The stock level is the sum of all receipts minus all write-offs of the product.
- A write-off checks the stock level and inserts the movement in one database transaction.
  SQLite allows one writer at a time (ADR 0001), so two write-offs cannot both pass the check.
- Quantities are stored as integers in thousandths of the unit (2.5 kg is stored as 2500).
  This avoids floating-point rounding in sums. The API accepts and returns plain JSON numbers.
- A product that has movements cannot be deleted, and its unit cannot change.

## Consequences

- The history is complete and honest: it shows the mistake and its correction.
- A wrong movement stays visible. The note of the correcting movement must explain it.
- Only the current stock level is checked. Because there are no backdated movements, no past stock level can become negative.
- The sum is computed over all movements of a product. This is fast enough for one small shop.
  If it becomes slow, a stored stock level per product can be added without changing the API.
- Recording several products in one document (an invoice with many lines) is not supported. It needs a new decision.
