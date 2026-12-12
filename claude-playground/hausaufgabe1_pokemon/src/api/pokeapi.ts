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

export interface PokemonAbility {
  name: string
  hidden: boolean
}

export interface Pokemon {
  id: number
  name: string
  image: string | null
  types: string[]
  heightM: number
  weightKg: number
  stats: PokemonStat[]
  abilities: PokemonAbility[]
  baseExperience: number | null
  speciesName: string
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
  abilities: { is_hidden: boolean; slot: number; ability: { name: string } }[]
  base_experience: number | null
  species: { name: string }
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
    abilities: [...raw.abilities]
      .sort((a, b) => a.slot - b.slot)
      .map((a) => ({ name: a.ability.name, hidden: a.is_hidden })),
    baseExperience: raw.base_experience ?? null,
    speciesName: raw.species.name,
  }
  pokemonCache.set(name, pokemon)
  return pokemon
}

// Types that PokeAPI lists but that have no Pokémon (checked 2026-12-12): choosing one would always be empty.
const TYPES_WITHOUT_POKEMON = new Set(['stellar', 'unknown', 'shadow'])

export async function fetchPokemonTypes(signal?: AbortSignal): Promise<string[]> {
  // Without a limit the endpoint returns only the first 20 of 21 types.
  const data = await getJson<{ results: { name: string }[] }>(`${API_BASE}/type?limit=100`, signal)
  return data.results.map((type) => type.name).filter((name) => !TYPES_WITHOUT_POKEMON.has(name))
}

const typeMembersCache = new Map<string, string[]>()

export async function fetchPokemonNamesByType(type: string, signal?: AbortSignal): Promise<string[]> {
  const cached = typeMembersCache.get(type)
  if (cached) return cached

  const data = await getJson<{ pokemon: { pokemon: { name: string } }[] }>(
    `${API_BASE}/type/${encodeURIComponent(type)}`,
    signal,
  )
  const names = data.pokemon.map((entry) => entry.pokemon.name)
  typeMembersCache.set(type, names)
  return names
}

export interface PokemonSpecies {
  genus?: string
  description?: string
  generation?: string
  habitat?: string
  eggGroups: string[]
  captureRate?: number
  isLegendary: boolean
  isMythical: boolean
  evolutionChainUrl?: string
}

interface NamedResource {
  name: string
  url: string
}

export interface RawSpecies {
  genera?: { genus: string; language: { name: string } }[]
  flavor_text_entries?: { flavor_text: string; language: { name: string } }[]
  generation?: NamedResource | null
  habitat?: NamedResource | null
  egg_groups?: NamedResource[]
  capture_rate?: number | null
  is_legendary?: boolean
  is_mythical?: boolean
  evolution_chain?: { url: string } | null
}

/** Joins the line and page breaks that Pokédex texts contain into single spaces. */
function cleanText(text: string | undefined): string | undefined {
  const cleaned = text?.replace(/\s+/g, ' ').trim()
  return cleaned ? cleaned : undefined
}

export function toSpecies(raw: RawSpecies): PokemonSpecies {
  const genus = raw.genera?.find((g) => g.language.name === 'en')?.genus
  const englishTexts = (raw.flavor_text_entries ?? []).filter((e) => e.language.name === 'en')
  return {
    genus: cleanText(genus),
    // The API lists texts from old to new games: take the newest one.
    description: cleanText(englishTexts.at(-1)?.flavor_text),
    generation: raw.generation?.name || undefined,
    habitat: raw.habitat?.name || undefined,
    eggGroups: (raw.egg_groups ?? []).map((g) => g.name).filter(Boolean),
    captureRate: typeof raw.capture_rate === 'number' ? raw.capture_rate : undefined,
    isLegendary: raw.is_legendary === true,
    isMythical: raw.is_mythical === true,
    evolutionChainUrl: raw.evolution_chain?.url || undefined,
  }
}

const speciesCache = new Map<string, PokemonSpecies>()

export async function fetchSpecies(name: string, signal?: AbortSignal): Promise<PokemonSpecies> {
  const cached = speciesCache.get(name)
  if (cached) return cached

  const raw = await getJson<RawSpecies>(`${API_BASE}/pokemon-species/${encodeURIComponent(name)}`, signal)
  const species = toSpecies(raw)
  speciesCache.set(name, species)
  return species
}

export interface EvolutionStage {
  name: string
  id: number
}

export interface RawChainLink {
  species: NamedResource
  evolves_to: RawChainLink[]
}

export interface RawEvolutionChain {
  chain: RawChainLink
}

function idFromUrl(url: string): number {
  return Number(url.match(/\/(\d+)\/?$/)?.[1])
}

/** Turns the evolution tree into levels: the base form, then everything it evolves into, and so on. */
export function toEvolutionStages(raw: RawEvolutionChain): EvolutionStage[][] {
  const levels: EvolutionStage[][] = []
  let current = [raw.chain]
  while (current.length > 0) {
    levels.push(current.map((link) => ({ name: link.species.name, id: idFromUrl(link.species.url) })))
    current = current.flatMap((link) => link.evolves_to)
  }
  return levels
}

const evolutionCache = new Map<string, EvolutionStage[][]>()

export async function fetchEvolutionChain(url: string, signal?: AbortSignal): Promise<EvolutionStage[][]> {
  const cached = evolutionCache.get(url)
  if (cached) return cached

  const stages = toEvolutionStages(await getJson<RawEvolutionChain>(url, signal))
  evolutionCache.set(url, stages)
  return stages
}

export function artworkUrl(id: number): string {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`
}
