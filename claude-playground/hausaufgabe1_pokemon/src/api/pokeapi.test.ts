import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchPokemonTypes, toEvolutionStages, toSpecies, type RawChainLink } from './pokeapi'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fetchPokemonTypes', () => {
  it('leaves out types that have no Pokémon', async () => {
    const results = ['normal', 'fire', 'stellar', 'unknown', 'shadow'].map((name) => ({ name }))
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ results }), { status: 200 })),
    )

    expect(await fetchPokemonTypes()).toEqual(['normal', 'fire'])
  })
})

const lang = (name: string) => ({ name, url: '' })

describe('toSpecies', () => {
  it('takes the newest English text and joins its line and page breaks', () => {
    const species = toSpecies({
      genera: [
        { genus: 'Maus-Pokémon', language: lang('de') },
        { genus: 'Mouse Pokémon', language: lang('en') },
      ],
      flavor_text_entries: [
        { flavor_text: 'Old\ntext.', language: lang('en') },
        { flavor_text: 'Neuer Text.', language: lang('de') },
        { flavor_text: 'It stores\felectricity\nin its  cheeks.', language: lang('en') },
      ],
      generation: { name: 'generation-i', url: '' },
      habitat: { name: 'forest', url: '' },
      egg_groups: [
        { name: 'ground', url: '' },
        { name: 'fairy', url: '' },
      ],
      capture_rate: 190,
      is_legendary: false,
      is_mythical: false,
      evolution_chain: { url: 'https://pokeapi.co/api/v2/evolution-chain/10/' },
    })

    expect(species).toEqual({
      genus: 'Mouse Pokémon',
      description: 'It stores electricity in its cheeks.',
      generation: 'generation-i',
      habitat: 'forest',
      eggGroups: ['ground', 'fairy'],
      captureRate: 190,
      isLegendary: false,
      isMythical: false,
      evolutionChainUrl: 'https://pokeapi.co/api/v2/evolution-chain/10/',
    })
  })

  it('turns missing and null values into undefined, never null', () => {
    const species = toSpecies({
      genera: [{ genus: 'ネズミ', language: lang('ja') }],
      flavor_text_entries: [{ flavor_text: '   ', language: lang('en') }],
      generation: null,
      habitat: null,
      egg_groups: [],
      capture_rate: null,
      evolution_chain: null,
    })

    expect(species).toEqual({
      genus: undefined,
      description: undefined,
      generation: undefined,
      habitat: undefined,
      eggGroups: [],
      captureRate: undefined,
      isLegendary: false,
      isMythical: false,
      evolutionChainUrl: undefined,
    })
    expect(Object.values(species)).not.toContain(null)
  })
})

const link = (name: string, id: number, evolvesTo: RawChainLink[] = []): RawChainLink => ({
  species: { name, url: `https://pokeapi.co/api/v2/pokemon-species/${id}/` },
  evolves_to: evolvesTo,
})

describe('toEvolutionStages', () => {
  it('lists a linear chain level by level', () => {
    const chain = link('pichu', 172, [link('pikachu', 25, [link('raichu', 26)])])
    expect(toEvolutionStages({ chain })).toEqual([
      [{ name: 'pichu', id: 172 }],
      [{ name: 'pikachu', id: 25 }],
      [{ name: 'raichu', id: 26 }],
    ])
  })

  it('puts branches of the same level side by side', () => {
    const chain = link('eevee', 133, [link('vaporeon', 134), link('jolteon', 135), link('sylveon', 700)])
    expect(toEvolutionStages({ chain })).toEqual([
      [{ name: 'eevee', id: 133 }],
      [
        { name: 'vaporeon', id: 134 },
        { name: 'jolteon', id: 135 },
        { name: 'sylveon', id: 700 },
      ],
    ])
  })

  it('returns one level for a Pokémon that does not evolve', () => {
    expect(toEvolutionStages({ chain: link('kartana', 798) })).toEqual([[{ name: 'kartana', id: 798 }]])
  })
})
