import type { Pokemon, RawChainLink, RawEvolutionChain, RawSpecies } from '../api/pokeapi'

const lang = (name: string) => ({ name, url: '' })

export function makePokemon(overrides: Partial<Pokemon> = {}): Pokemon {
  return {
    id: 25,
    name: 'pikachu',
    image: null,
    types: ['electric'],
    heightM: 0.4,
    weightKg: 6,
    stats: [{ name: 'hp', value: 35 }],
    abilities: [
      { name: 'static', hidden: false },
      { name: 'lightning-rod', hidden: true },
    ],
    baseExperience: 112,
    speciesName: 'pikachu',
    ...overrides,
  }
}

export const pikachuSpecies: RawSpecies = {
  genera: [{ genus: 'Mouse Pokémon', language: lang('en') }],
  flavor_text_entries: [{ flavor_text: 'It stores\felectricity.', language: lang('en') }],
  generation: { name: 'generation-i', url: '' },
  habitat: { name: 'forest', url: '' },
  egg_groups: [{ name: 'ground', url: '' }],
  capture_rate: 190,
  is_legendary: false,
  is_mythical: false,
  evolution_chain: { url: 'https://pokeapi.co/api/v2/evolution-chain/10/' },
}

const link = (name: string, id: number, evolvesTo: RawChainLink[] = []): RawChainLink => ({
  species: { name, url: `https://pokeapi.co/api/v2/pokemon-species/${id}/` },
  evolves_to: evolvesTo,
})

export const pikachuChain: RawEvolutionChain = {
  chain: link('pichu', 172, [link('pikachu', 25, [link('raichu', 26)])]),
}

/** A fetch stub that answers by URL; unknown URLs get HTTP 404. */
export function fetchByUrl(routes: Record<string, unknown>) {
  return async (input: RequestInfo | URL) => {
    const url = String(input)
    const match = Object.keys(routes).find((key) => url.endsWith(key))
    return match === undefined
      ? new Response('Not found', { status: 404 })
      : new Response(JSON.stringify(routes[match]), { status: 200 })
  }
}
