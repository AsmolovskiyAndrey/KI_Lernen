# Pokédex catalog

React 19 + Vite + Tailwind CSS v4 + TypeScript, yarn 4 (`nodeLinker: node-modules`). Data comes from PokeAPI in the browser; there is no backend and no database.

## Docs

- `PRD.md`: what the product does, for whom, its features, business rules and open questions. Read it before you change what a user sees or how search, filters, the modal or the theme behave, and when a request conflicts with a rule there.
- `NOTES.md`: per-feature log of prompts, approved plans, review findings and browser checks. Read it when you need the reason behind an existing decision. Each new feature gets a section here with the structure the feature prompt asks for.
- `ROADMAP.md`: planned tasks in priority order. Read it when you pick the next task or when asked what is planned.

## Checks

Run from this folder. All of them passed on 2026-12-13.

- `yarn lint`: oxlint.
- `yarn tsc -p tsconfig.app.json` and `yarn tsc -p tsconfig.node.json`: type-check without writing files.
- `yarn test`: Vitest, 30 tests. One file: `yarn test src/utils/search.test.ts`.

## Reuse before you add

- **API access** goes through `src/api/pokeapi.ts`: `getJson` + `API_BASE`, an `AbortSignal` parameter, and a module-level `Map` cache per endpoint (`pokemonCache`, `typeMembersCache`, `speciesCache`, `evolutionCache`).
- **Data shapes** live in `src/api/pokeapi.ts`: `Raw*` interfaces describe the API response; domain types (`Pokemon`, `PokemonSpecies`, `EvolutionStage`) are what components use. Map raw to domain in a pure function (`toSpecies`, `toEvolutionStages`): absent values become `undefined`, never `null` or an empty string. Artwork by id: `artworkUrl(id)`.
- **Loading hooks** follow `src/hooks/usePokemonIndex.ts`: state `loading | error | success`, `retry()` via an `attempt` counter, `AbortController` aborted in the effect cleanup, and a `signal.aborted` check in both `.then` and `.catch`.
- **Names and search**: `formatName`, `formatNumber` in `src/utils/format.ts`; `normalizeName`, `filterByName`, `filterByType` in `src/utils/search.ts`.
- **UI parts**: `ErrorMessage` (with `compact` for cards), `Spinner`, `EmptyState`, and `TypeBadges` / `StatList` / `SizeFacts` from `src/components/PokemonParts.tsx`, shared by the card and the modal.
- **Test helpers** in `src/test/fixtures.ts`: `makePokemon(overrides)`, `fetchByUrl(routes)` as a `fetch` stub (unknown URL → 404), `pikachuSpecies`, `pikachuChain`.

## Traps

- **Test environment** is `node`. A test that renders components starts with `// @vitest-environment jsdom`.
- **Module caches survive between tests** in one file. Give each test its own species or Pokémon name, as `PokemonModal.test.tsx` does.
- **jsdom does not focus on mousedown.** Call `element.focus()` in the test where a browser would focus.
- **Theme logic exists twice**: the inline script in `index.html` (runs before React, prevents a light flash) and `src/hooks/useTheme.ts`. Change both together. The storage key is `theme`.
- **Dark mode is class-based** (`@custom-variant dark` in `src/index.css`, class `dark` on `<html>`). Every new colored element needs its `dark:` classes.
- **The modal is a `div` in a portal**, not `<dialog>`. While it is open, the other children of `body` get `inert`; backdrop close needs `mousedown` and `click` both on the backdrop.
- **`GET /type` returns only 20 types without `?limit=100`.** Types with no Pokémon are removed by the fixed set `TYPES_WITHOUT_POKEMON`.
- **UI text is Ukrainian; data from the API stays English** (names, types, descriptions, abilities).
- **Deploy**: `.github/workflows/deploy-pokemon.yml` lives at the git root `KI_Lernen/`, two levels up. It runs on push to `main` with Node 24 (local is Node 26) and runs only `yarn build --base=/KI_Lernen/`, not lint or tests. Keep `base` out of `vite.config.ts`. In Git Bash, prefix a local base build with `MSYS_NO_PATHCONV=1`.
- **`vite:command-lock` on `yarn dev`** means a dev server for this project already runs on `http://localhost:5173/`. Use that one.
