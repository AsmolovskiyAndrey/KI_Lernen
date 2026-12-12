import { useEffect, useState } from 'react'
import { fetchEvolutionChain, fetchSpecies, type EvolutionStage, type PokemonSpecies } from '../api/pokeapi'

export interface PokemonDetails {
  species: PokemonSpecies
  evolution: EvolutionStage[][]
}

export type PokemonDetailsState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'success'; data: PokemonDetails }

/** Loads the species data and the evolution chain that the modal shows on top of the card data. */
export function usePokemonDetails(speciesName: string) {
  const [state, setState] = useState<PokemonDetailsState>({ status: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller

    async function load(): Promise<PokemonDetails> {
      const species = await fetchSpecies(speciesName, signal)
      let evolution: EvolutionStage[][] = []
      if (species.evolutionChainUrl) {
        try {
          evolution = await fetchEvolutionChain(species.evolutionChainUrl, signal)
        } catch (error) {
          if (signal.aborted) throw error
          // Without the chain the rest of the species data is still worth showing.
        }
      }
      return { species, evolution }
    }

    load()
      .then((data) => {
        if (!signal.aborted) setState({ status: 'success', data })
      })
      .catch(() => {
        if (!signal.aborted) setState({ status: 'error' })
      })
    return () => controller.abort()
  }, [speciesName])

  return state
}
