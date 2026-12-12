// Docs: https://pokeapi.co/docs/v2
const API_BASE = 'https://pokeapi.co/api/v2'

export interface PokemonIndexEntry {
  name: string
  url: string
}

export interface PokemonStat {
  name: string
  value: number
}

export interface Pokemon {
  id: number
  name: string
  image: string | null
  types: string[]
  heightM: number
  weightKg: number
  stats: PokemonStat[]
}

interface RawPokemon {
  id: number
  name: string
  height: number
  weight: number
  sprites: {
    front_default: string | null
    other?: { 'official-artwork'?: { front_default: string | null } }
  }
  types: { slot: number; type: { name: string } }[]
  stats: { base_stat: number; stat: { name: string } }[]
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal })
  if (!response.ok) {
    throw new Error(`PokeAPI: HTTP ${response.status}`)
  }
  return (await response.json()) as T
}

export async function fetchPokemonIndex(signal?: AbortSignal): Promise<PokemonIndexEntry[]> {
  const data = await getJson<{ results: PokemonIndexEntry[] }>(
    `${API_BASE}/pokemon?limit=100000`,
    signal,
  )
  return data.results
}

const pokemonCache = new Map<string, Pokemon>()

export function getCachedPokemon(name: string): Pokemon | undefined {
  return pokemonCache.get(name)
}

export async function fetchPokemon(name: string, signal?: AbortSignal): Promise<Pokemon> {
  const cached = pokemonCache.get(name)
  if (cached) return cached

  const raw = await getJson<RawPokemon>(`${API_BASE}/pokemon/${encodeURIComponent(name)}`, signal)
  const pokemon: Pokemon = {
    id: raw.id,
    name: raw.name,
    image: raw.sprites.other?.['official-artwork']?.front_default ?? raw.sprites.front_default,
    types: [...raw.types].sort((a, b) => a.slot - b.slot).map((t) => t.type.name),
    heightM: raw.height / 10, // decimetres -> metres
    weightKg: raw.weight / 10, // hectograms -> kilograms
    stats: raw.stats.map((s) => ({ name: s.stat.name, value: s.base_stat })),
  }
  pokemonCache.set(name, pokemon)
  return pokemon
}
