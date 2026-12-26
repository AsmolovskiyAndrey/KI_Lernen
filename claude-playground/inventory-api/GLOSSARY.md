# Glossary

## Worker

A warehouse employee who has an account in the API.
A worker signs in with an email and a password.
Only the server operator creates, changes and deletes workers, with CLI commands.
All workers have the same rights. There are no roles.

Avoid: user, employee, account (when you mean the person).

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
