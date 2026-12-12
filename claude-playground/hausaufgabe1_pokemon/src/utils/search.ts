/**
 * Normalizes a Pokémon name or a search query for comparison, so that
 * spaces, hyphens and punctuation do not affect the match:
 *   "Mr. Mime" -> "mrmime"   (API: "mr-mime")
 *   "Farfetch'd" -> "farfetchd" (API: "farfetchd")
 *   "Type: Null" -> "typenull" (API: "type-null")
 *   "Nidoran♀" -> "nidoranf"  (API: "nidoran-f")
 *   "Flabébé" -> "flabebe"    (API: "flabebe")
 * Letters of any script are kept, so a Cyrillic query does not become empty.
 */
export function normalizeName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '') // drop diacritics
    .replace(/♀/g, 'f')
    .replace(/♂/g, 'm')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '') // drop spaces, hyphens and punctuation
}

/**
 * Returns the entries whose name contains the query, ignoring case,
 * spaces, hyphens and punctuation. An empty query returns all entries.
 * A query made only of spaces or punctuation matches nothing.
 */
export function filterByName<T extends { name: string }>(entries: T[], query: string): T[] {
  if (query.trim() === '') return entries
  const needle = normalizeName(query)
  if (needle === '') return []
  return entries.filter((entry) => normalizeName(entry.name).includes(needle))
}

/**
 * Returns the entries whose name is in `names`, keeping their order.
 * `null` means "all types" and returns all entries.
 */
export function filterByType<T extends { name: string }>(entries: T[], names: ReadonlySet<string> | null): T[] {
  if (names === null) return entries
  return entries.filter((entry) => names.has(entry.name))
}
