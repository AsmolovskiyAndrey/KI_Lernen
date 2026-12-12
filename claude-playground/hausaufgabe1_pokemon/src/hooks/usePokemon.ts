import { useCallback, useEffect, useState } from 'react'
import { fetchPokemon, getCachedPokemon, type Pokemon } from '../api/pokeapi'

export type PokemonState =
  | { status: 'loading' }
  | { status: 'error'; error: string }
  | { status: 'success'; data: Pokemon }

function initialState(name: string): PokemonState {
  const cached = getCachedPokemon(name)
  return cached ? { status: 'success', data: cached } : { status: 'loading' }
}

export function usePokemon(name: string) {
  const [state, setState] = useState<PokemonState>(() => initialState(name))
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetchPokemon(name, controller.signal)
      .then((data) => setState({ status: 'success', data }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setState({ status: 'error', error: error instanceof Error ? error.message : String(error) })
      })
    return () => controller.abort()
  }, [name, attempt])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((n) => n + 1)
  }, [])

  return { state, retry }
}
