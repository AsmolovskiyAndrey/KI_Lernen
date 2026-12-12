import { useCallback, useEffect, useState } from 'react'
import { fetchPokemonNamesByType } from '../api/pokeapi'

/** `names` is `null` when no type is selected ("all types"). */
export type TypeMembersState =
  | { status: 'loading' }
  | { status: 'error'; error: string }
  | { status: 'success'; names: ReadonlySet<string> | null }

interface Result {
  type: string
  attempt: number
  state: TypeMembersState
}

/** Loads the names of all Pokémon of `type`. An empty `type` means "all types". */
export function useTypeMembers(type: string) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Result | null>(null)

  useEffect(() => {
    if (type === '') return
    const controller = new AbortController()
    fetchPokemonNamesByType(type, controller.signal)
      .then((names) => {
        // A late answer for a type that is no longer selected must not overwrite the current result.
        if (controller.signal.aborted) return
        setResult({ type, attempt, state: { status: 'success', names: new Set(names) } })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setResult({
          type,
          attempt,
          state: { status: 'error', error: error instanceof Error ? error.message : String(error) },
        })
      })
    return () => controller.abort()
  }, [type, attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  let state: TypeMembersState
  if (type === '') state = { status: 'success', names: null }
  else if (result && result.type === type && result.attempt === attempt) state = result.state
  else state = { status: 'loading' }

  return { state, retry }
}
