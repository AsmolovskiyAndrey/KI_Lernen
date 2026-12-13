# Spec: API documentation

Roadmap task: an OpenAPI description in `docs/openapi.yaml` and a Swagger UI page.

## Goal

A client developer learns every endpoint of the API from one description and tries each endpoint from one page, without reading the code. The description stays true to the code: when an endpoint changes, its description changes in the same change.

## Done when

### Access

- The documentation page opens at `/docs` without a session, in every environment (`development`, `test`, `production`). `/docs` redirects (301) to `/docs/`, which serves the page.
- The OpenAPI description downloads as YAML from `/openapi.yaml` without a session, in every environment, so a client can generate code from it. There is no JSON version.
- The page works without internet access: this server serves all its assets, and the page loads nothing from other hosts.

### Coverage

- The description covers all 9 endpoints: `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `GET /media`, `POST /media`, `GET /media/{id}`, `PATCH /media/{id}`, `DELETE /media/{id}`.
- It describes the current behavior of the code, including behavior that `PRD.md` lists as an open question. Those places carry no "may change" note.
- Each endpoint lists every status code it can return, and the body of each one.
- Each error body has its shape: `{ message, errors: { field: [messages] } }` for 400, `{ message }` for any other code.
- Each 400 has one or two examples, such as a rating on an item that is not completed, or an unknown body field.
- 500 is described once, as a response common to all endpoints. So is the 400 for a malformed JSON body, which any endpoint can return.
- Every request and response has an example with realistic data.
- The login example uses the demo user from `README.md`: `demo@example.com` / `password123`.
- All text in the description is in English.

### Try it out

- Every endpoint can send a real request from the page.
- Requests go to the server that served the page. The page offers no other server.
- `POST /auth/login` sent from the page sets the `session` cookie in the browser. After it, `/media` requests from the page run as that user.
- The page shows an Authorize button for the `session` cookie. The introduction says it is not needed: the browser sends the cookie by itself.
- The introduction at the top of the page has one sentence, the same in every environment: "Requests sent from this page change real data of the logged-in user." Requests run without a confirmation step.

### Project docs

- `README.md` links to the documentation page at `/docs`.
- `CLAUDE.md` states the rule: a change to an endpoint updates its description in the same change.
- `PRD.md` lists the documentation page as a feature. It now says "There are no other features".

## Edge cases

- **No session**: a `/media` or `GET /auth/me` request from the page returns `401 {"message":"Unauthorized"}`. The description lists this 401.
- **Demo user missing**, as in `production` without the seed: the login example returns `401 {"message":"Invalid email or password"}`. If the demo user does exist there, anyone can log in as it, because its password is public. Accepted for this learning project.
- **Real data**: requests from the page change real data, in `production` too. `DELETE /media/{id}` deletes the item. A user can change only their own items (PRD rule 1).
- **Logout from the page**: `POST /auth/logout` clears the cookie; the next `/media` request from the page returns 401.
- **Unknown path**: the `404 {"message":"Route not found"}` for a path that is not an endpoint stays out of the description. `/docs` and `/openapi.yaml` no longer return it.
- **No internet access**: the page opens and "Try it out" works.
- **Another user's item**: documented as 404, the same as a missing item.

## Out of scope

- An automatic check that the description matches the code.
- Generating the description from the Zod schemas. The description is written by hand.
- Any change to API behavior: endpoints, validation, errors, authentication, CORS.
- Answers to the open questions in `PRD.md`.
- API versioning and a change history in the description.
- The roadmap tasks "sort by rating" and "filter by type". When they ship, the description changes with their code.

## Open questions

None. The owner answered all of them on 2026-12-13.
