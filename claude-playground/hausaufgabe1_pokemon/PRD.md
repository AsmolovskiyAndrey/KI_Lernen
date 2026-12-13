# PRD: Pokédex catalog

## Product

A single-page web catalog of Pokémon. It loads all data from the public PokeAPI (`https://pokeapi.co/api/v2`) in the browser and lets a user find a Pokémon by name and type and look at its details. The UI is in Ukrainian. It is deployed to GitHub Pages: https://asmolovskiyandrey.github.io/KI_Lernen/.

**For whom**: a learning project (homework). The target audience beyond that is not defined; see Open questions.

## Features

1. **Catalog**: a grid of cards. Each card shows the image, number, name, types, height, weight and the six base stats.
2. **Search by name**: a text field over the catalog.
3. **Filter by type**: a drop-down list next to the search field.
4. **Details modal**: a click on a card opens a window with category, Pokédex description, height, weight, stats, abilities, reference data (generation, habitat, egg groups, capture rate, base experience, legendary / mythical) and the evolution chain.
5. **Theme switch**: light, system and dark.
6. **Loading, empty and error states** for the list, the type filter, each card and the modal.

## Business rules

### Catalog

- The catalog contains every entry of the PokeAPI Pokémon list, alternative forms included (mega, gmax, regional forms), in API order (by number).
- The grid shows 20 cards, and «Показати ще» adds 20 more. A change of the name query or the type starts again from 20.
- Above the grid: «Показано N з M».
- Number format: `#` and at least three digits (`#025`, `#10168`).
- Name format: hyphens become spaces, each word starts with a capital letter (`mr-mime` → `Mr Mime`).
- Height is shown in metres, weight in kilograms (API decimetres and hectograms divided by 10).
- Image: the official artwork; if there is none, the default sprite; if there is none either, the text «Немає зображення».
- Stat bars use 255 as the maximum.

### Search and filter

- Name search finds names that contain the query. It ignores case, spaces, hyphens, punctuation and diacritics; `♀` counts as `f`, `♂` as `m` (`Mr. Mime` finds `mr-mime`).
- The search applies 300 ms after the last keystroke.
- An empty query shows everything. A query of only spaces or punctuation finds nothing.
- The type filter and the name search work together (both must match).
- The type list comes from the API, without the types that have no Pokémon (`stellar`, `unknown`, `shadow`). The first option «Усі типи» turns the filter off.
- With no match, the page shows a placeholder whose text names the active filters: the name only, the type only, or both.

### Details modal

- A card opens by mouse click or Enter. Space opens it only when the card got the focus from the keyboard; after mouse focus, Space scrolls the page. Moving the mouse over a card focuses it.
- The modal closes with the «✕» button, with Esc, and with a click on the dark backdrop. A click inside the window, or a press inside that ends over the backdrop (text selection), keeps it open.
- After closing, the focus returns to the card. While it is open, the page behind it does not scroll and cannot be reached with Tab.
- The modal never shows `undefined`, `null` or an empty field: a value the API does not have is not shown, and an empty block is hidden.
- For a form (for example `charizard-mega-x`), species data and evolution come from its base species.
- Category and description: English (the API has no Ukrainian). The description is the newest English Pokédex entry, with line and page breaks joined into spaces.
- Generation is shown as a Roman numeral (`generation-iv` → `IV`). Capture rate is shown as `N / 255`.
- Status «Легендарний» or «Міфічний» is shown only when it is true.
- A hidden ability is marked «(прихована)».
- The evolution block is shown only when the chain has more than one species. Branches are shown side by side; the current species is highlighted.
- If species data fails to load, the modal shows the card data only, without an error message. If only the evolution chain fails, the rest of the species data is still shown.

### Errors and loading

- The list, the type members and each card show a spinner or skeleton while loading, and on failure a message with «Повторити».
- If the type list fails, the drop-down is disabled with «Типи недоступні» and a «Повторити» button.
- Every loaded Pokémon, type, species and evolution chain is kept in memory for the visit and not loaded again.

### Theme

- Options: light, system, dark. Default when nothing is saved: system.
- The choice is saved in the browser (`localStorage` key `theme`) and applied before the page renders, so a reload shows no flash of the light theme.
- In system mode, the page follows an OS theme change without a reload.
- Dark theme: background slate-900, cards slate-800, light text. Type badge colors and red buttons are the same in both themes.

## Open questions

1. Who is the target user beyond the homework, and what should they achieve with the catalog?
2. Should alternative forms (mega, gmax, regional) stay in the catalog as separate cards?
3. Should a click on a species in the evolution chain open that Pokémon? Now it does nothing (a decision made without your input).
4. Should the search query, type and open modal be kept in the URL, so that a link or a reload restores them?
5. Should the types without Pokémon stay a fixed list (checked 2026-12-12), or be detected from the API?
6. Should the deploy workflow run `yarn lint` and `yarn test` before it deploys?
7. Which browsers and screen sizes must be supported?
