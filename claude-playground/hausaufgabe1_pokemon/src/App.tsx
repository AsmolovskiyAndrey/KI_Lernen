import { useMemo, useState } from 'react'
import { EmptyState } from './components/EmptyState'
import { ErrorMessage } from './components/ErrorMessage'
import { PokemonGrid } from './components/PokemonGrid'
import { SearchBar } from './components/SearchBar'
import { Spinner } from './components/Spinner'
import { usePokemonIndex } from './hooks/usePokemonIndex'
import { filterByName } from './utils/search'

export default function App() {
  const { state, retry } = usePokemonIndex()
  const [query, setQuery] = useState('')

  const matches = useMemo(() => {
    if (state.status !== 'success') return []
    return filterByName(state.data, query)
  }, [state, query])

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <div className="mx-auto max-w-6xl px-4 py-8">
        <header className="mb-6">
          <h1 className="text-3xl font-bold">Покедекс</h1>
          <p className="text-slate-500">Каталог покемонів з PokeAPI</p>
        </header>

        <div className="mb-6">
          <SearchBar onSearch={setQuery} />
        </div>

        <main>
          {state.status === 'loading' && <Spinner label="Завантажуємо список покемонів…" />}

          {state.status === 'error' && (
            <ErrorMessage message="Не вдалося завантажити список покемонів" details={state.error} onRetry={retry} />
          )}

          {state.status === 'success' && matches.length === 0 && (
            <EmptyState query={query} />
          )}

          {state.status === 'success' && matches.length > 0 && <PokemonGrid key={query} entries={matches} />}
        </main>
      </div>
    </div>
  )
}
