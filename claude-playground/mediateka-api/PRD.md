# mediateka-api: product requirements

## Product

A REST API where a person keeps a personal list of books, movies, series and games. Each item has a title, a type, a status, an optional rating and a completion date. There is no frontend: clients use `curl` or any HTTP client.

## Users

Each user is one person who keeps their own list. Users never see each other's items. There are no roles, no sharing and no admin.

## Features

- **Account**: register with email and password, log in, log out, see the current user. Registration logs the user in.
- **Session**: an httpOnly cookie `session`, valid for 7 days from login.
- **Media list**: list own items, newest first, 20 per page by default (at most 100), with an optional filter by status, an optional filter by type and an optional sort by rating (highest or lowest first; items without a rating last).
- **Media item**: create, read, update (partial) and delete own items.
- **API documentation**: an OpenAPI description at `/openapi.yaml` and a Swagger UI page at `/docs` that sends real requests. Both open without a session.

There are no other features.

## Business rules

1. A user sees, changes and deletes only their own items. Another user's item answers 404, the same as a missing one.
2. Type is one of `book`, `movie`, `series`, `game`.
3. Status is one of `planned`, `in_progress`, `completed`. A new item without a status is `planned`.
4. Title is trimmed and has 1 to 100 characters. Titles do not have to be unique.
5. Rating is an integer from 1 to 5. Only completed items have a rating; a rating on any other item is rejected with 400.
6. When an item becomes completed, `completedAt` is set to the current time. The client cannot set it.
7. While an item stays completed, its `completedAt` does not change, and its rating changes only when a new one is sent.
8. When an item stops being completed, its rating and `completedAt` are cleared.
9. Email is stored in lower case and is unique. A password has at least 8 characters.
10. Login gives the same error for an unknown email and a wrong password.

## Open questions

The owner confirmed rules 1 and 5 and said there are no other rules. These details of the current behavior were not confirmed:

- **Clearing a rating**: should a completed item be able to drop its rating? Now it cannot: `rating: null` is rejected.
- **Leaving `completed`**: should the rating and `completedAt` be cleared silently, as now, or should the request fail or keep them?
- **Rating without status**: should a PATCH that sends only a rating to a non-completed item fail with 400, as now, or complete the item?
- **`completedAt`**: should the client be able to set a past date? Should completing an item again reset the date to now, as it does?
- **Duplicates**: should the same title and type be allowed twice in one list, as now?
- **Another user's item**: is 404 (not 403) intended?
- **Unknown query parameters**: ignored now, while unknown body keys give 400. Is that intended?
- **Passwords and sessions**: is a maximum password length needed (bcrypt uses only the first 72 bytes)? Should a session extend while the user is active? Should login end other sessions?
