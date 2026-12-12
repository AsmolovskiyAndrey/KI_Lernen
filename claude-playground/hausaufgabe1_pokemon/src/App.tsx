import { useMemo, useState } from 'react'
import { EmptyState } from './components/EmptyState'
import { ErrorMessage } from './components/ErrorMessage'
import { PokemonGrid } from './components/PokemonGrid'
import { SearchBar } from './components/SearchBar'
import { Spinner } from './components/Spinner'
import { ThemeToggle } from './components/ThemeToggle'
import { TypeSelect } from './components/TypeSelect'
import { usePokemonIndex } from './hooks/usePokemonIndex'
import { usePokemonTypes } from './hooks/usePokemonTypes'
import { useTypeMembers } from './hooks/useTypeMembers'
import { filterByName, filterByType } from './utils/search'

export default function App() {
  const { state, retry } = usePokemonIndex()
  const { state: types, retry: retryTypes } = usePokemonTypes()
  const [query, setQuery] = useState('')
  const [type, setType] = useState('')
  const { state: typeMembers, retry: retryTypeMembers } = useTypeMembers(type)

  const matches = useMemo(() => {
    if (state.status !== 'success' || typeMembers.status !== 'success') return []
    return filterByType(filterByName(state.data, query), typeMembers.names)
  }, [state, typeMembers, query])

  const ready = state.status === 'success' && typeMembers.status === 'success'

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
      <div className="mx-auto max-w-6xl px-4 py-8">
        <header className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Покедекс</h1>
            <p className="text-slate-500 dark:text-slate-400">Каталог покемонів з PokeAPI</p>
          </div>
          <ThemeToggle />
        </header>

        <div className="mb-6 flex flex-col gap-3 sm:flex-row">
          <div className="sm:flex-1">
            <SearchBar onSearch={setQuery} />
          </div>
          <div className="sm:w-56">
            <TypeSelect types={types} value={type} onChange={setType} onRetry={retryTypes} />
          </div>
        </div>

        <main>
          {state.status === 'loading' && <Spinner label="Завантажуємо список покемонів…" />}

          {state.status === 'error' && (
            <ErrorMessage message="Не вдалося завантажити список покемонів" details={state.error} onRetry={retry} />
          )}

          {state.status === 'success' && typeMembers.status === 'loading' && (
            <Spinner label={`Завантажуємо покемонів типу «${type}»…`} />
          )}

          {state.status === 'success' && typeMembers.status === 'error' && (
            <ErrorMessage
              message={`Не вдалося завантажити покемонів типу «${type}»`}
              details={typeMembers.error}
              onRetry={retryTypeMembers}
            />
          )}

          {ready && matches.length === 0 && <EmptyState query={query} type={type} />}

          {ready && matches.length > 0 && <PokemonGrid key={`${query}|${type}`} entries={matches} />}
        </main>
      </div>
    </div>
  )
}
