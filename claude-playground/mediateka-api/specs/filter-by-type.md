# Spec: filter the media list by type

Roadmap task: filter the media list by type.

## Goal

A user sees only their books, movies, series or games in `GET /media`, while every client that does not ask for this filter keeps today's list.

## Done when

### Requesting the filter

- Without `type` in the request, the list stays as it is now: all types.
- The client asks for one type with `type`: `book`, `movie`, `series` or `game` (PRD rule 2). The list then holds only items of that type.
- One request filters by one type only.

### Combining with the rest of the list

The type filter behaves like the `status` filter:

- With both `type` and `status`, the list holds only items that match both.
- The filter works together with the rating sort (`sort`, `order`) and with pagination (`page`, `perPage`).
- `totalItems` and `totalPages` count only the items that match the filter.
- The response shape does not change.
- The list holds only the user's own items (PRD rule 1).

### Invalid requests

Each case answers 400 in the usual shape, `{ message, errors: { field: [messages] } }`, with the error on `type`, the same as for `status`:

- A value other than `book`, `movie`, `series` or `game`.
- An empty value (`type=`).
- A value in another letter case (`Book`).
- A repeated parameter (`type=book&type=movie`, `type=book&type=book`).

### Project docs

- `docs/openapi.yaml` describes the `type` filter, its values, how it combines with `status`, the sort and pagination, and its 400 cases.
- The Features section of `PRD.md` lists the type filter for the media list.

## Edge cases

- **No items of the requested type**: 200 with an empty `items` list, not 404.
- **No items match both `type` and `status`**: 200 with an empty `items` list.
- **Unknown query parameters** stay ignored, as now.

## Out of scope

- Several types in one request.
- Excluding a type, such as "everything but games".
- Counts per type, such as "how many books I have".
- Any change to the `status` filter, the rating sort or the rating rules.
- The open questions in `PRD.md`, including ignored unknown query parameters.

## Open questions

None. The owner answered all of them on 2026-12-13.
