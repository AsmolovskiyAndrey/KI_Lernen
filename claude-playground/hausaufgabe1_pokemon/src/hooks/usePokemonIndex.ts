import { useCallback, useEffect, useState } from 'react'
import { fetchPokemonIndex, type PokemonIndexEntry } from '../api/pokeapi'

export type IndexState =
  | { status: 'loading' }
  | { status: 'error'; error: string }
  | { status: 'success'; data: PokemonIndexEntry[] }

export function usePokemonIndex() {
  const [state, setState] = useState<IndexState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetchPokemonIndex(controller.signal)
      .then((data) => setState({ status: 'success', data }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setState({ status: 'error', error: error instanceof Error ? error.message : String(error) })
      })
    return () => controller.abort()
  }, [attempt])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((n) => n + 1)
  }, [])

  return { state, retry }
}
