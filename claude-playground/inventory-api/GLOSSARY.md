# Glossary

## Worker

A warehouse employee who has an account in the API.
A worker signs in with an email and a password.
Only the server operator creates, changes and deactivates workers, with CLI commands.
All workers have the same rights. There are no roles.

Avoid: user, employee, account (when you mean the person).

## Deactivated worker

A worker who can no longer sign in, but whose record stays,
so that the stock movements they recorded still show who recorded them.
A worker is never deleted, only deactivated.

## Session

A record that proves a worker is signed in.
The server creates a session on login and sends its token in the `session` cookie.
A session lives 7 days from login. It is never extended.
Deleting the session from the database signs the worker out at once.
One worker can have many sessions (one per device or browser).

## Session token

The random secret in the `session` cookie. The database stores only its SHA-256 hash.

## Public endpoint

An endpoint that works without a session. Only `GET /health` and `POST /auth/login` are public.
Every other endpoint, including every new one, requires a session.

## Warehouse

The one place where the shop keeps its products. There is only one warehouse.

## Product

A kind of goods that the warehouse keeps, with a name, a SKU and a unit.
A product with stock movements cannot be deleted, and its unit cannot change.

Avoid: item, goods, article.

## SKU

The code that identifies a product. It is unique among all products; letter case does not matter.

Avoid: article, code.

## Unit

The unit of measure in which a product is counted: `pcs`, `kg`, `l` or `m`.
Quantities in `pcs` are whole numbers; other units allow up to 3 decimal places.

## Stock movement

A record that a quantity of one product came into or left the warehouse.
It also records the worker who recorded it and when.
A stock movement never changes and is never deleted. A mistake is fixed with an opposite stock movement.

Avoid: transaction, operation.

## Receipt

A stock movement that adds a quantity of a product to the warehouse.

Avoid: income, arrival.

## Write-off

A stock movement that removes a quantity of a product from the warehouse, for any reason, including a sale.
A write-off cannot remove more than the current stock level.

Avoid: issue, outflow, consumption.

## Stock level

The quantity of a product in the warehouse now: all its receipts minus all its write-offs.
It is never negative.

Avoid: balance, remainder.
