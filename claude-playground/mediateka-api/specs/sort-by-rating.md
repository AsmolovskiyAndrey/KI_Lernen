# Spec: sort the media list by rating

Roadmap task: sort the media list by rating.

## Goal

A user sees their best-rated (or worst-rated) items first in `GET /media`, while every client that does not ask for this sort keeps today's order.

## Done when

### Requesting the sort

- Without a sort in the request, the list order stays as it is now: newest first (`createdAt`, then `id`, both descending).
- The client asks for the rating sort explicitly. Rating is the only sort a client can request.
- The client can add a direction: descending (5 → 1) or ascending (1 → 5). With the rating sort and no direction, the direction is descending.

### Order

- Items with a rating come first, ordered by rating in the requested direction.
- Items without a rating come last, in both directions. They stay in the response, and `totalItems` counts them: the sort changes only the order, never the set of items.
- Items with the same rating, and the items without a rating, are ordered newest first (`createdAt`, then `id`, both descending), in both directions.
- The order is stable: while the data does not change, paging through the list shows each item exactly once.

### Combining with the rest of the list

- The rating sort works together with the `status` filter and with pagination (`page`, `perPage`).
- The response shape does not change.
- The list holds only the user's own items (PRD rule 1).

### Invalid requests

Each case answers 400 in the usual shape, `{ message, errors: { field: [messages] } }`, with the error on the named field:

- A sort value other than rating, including the default order (newest first) or its reverse requested explicitly: error on the sort field.
- A direction value other than descending or ascending: error on the direction field.
- A direction without the rating sort: error on the direction field.

### Project docs

- `docs/openapi.yaml` describes the sort, its direction, the default direction, the place of items without a rating, and each 400 above, with an example.
- The Features section of `PRD.md` lists the rating sort for the media list.

## Edge cases

- **No rated items**, for example with `status=planned` or `status=in_progress`: the whole list is ordered newest first, the same as without a sort.
- **Completed items without a rating**: they come last, also under `status=completed`.
- **All items share one rating**: the list is ordered newest first.
- **Empty list**: the response is the same as without a sort.
- **Unknown query parameters** stay ignored, as now.

## Out of scope

- The roadmap task "filter the media list by type".
- Sorting by any other field, and sorting by several fields at once.
- A filter on whether an item has a rating, or on the rating value (such as "4 and above").
- Any change to the rating rules, including the open questions in `PRD.md` about clearing a rating and about a rating without a status.

## Open questions

- **Parameter names and values**: what are the query parameter names for the sort and the direction, and the values for rating, descending and ascending? These become part of the public API.
- **Empty or repeated values**: is an empty value (such as a sort parameter with nothing after `=`) or a parameter sent twice an invalid value with a 400, or treated as absent?
- **Letter case**: is a value in another letter case (such as `Rating`) invalid, or the same value?
