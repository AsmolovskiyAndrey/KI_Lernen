import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchPokemonTypes } from './pokeapi'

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
