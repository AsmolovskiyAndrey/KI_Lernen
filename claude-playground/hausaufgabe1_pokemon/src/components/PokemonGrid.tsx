import { useState } from 'react'
import type { PokemonIndexEntry } from '../api/pokeapi'
import { PokemonCard } from './PokemonCard'

const PAGE_SIZE = 20

export function PokemonGrid({ entries }: { entries: PokemonIndexEntry[] }) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const visible = entries.slice(0, visibleCount)

  return (
    <>
      <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">
        Показано {visible.length} з {entries.length}
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {visible.map((entry) => (
          <PokemonCard key={entry.name} name={entry.name} />
        ))}
      </div>
      {visibleCount < entries.length && (
        <div className="mt-6 flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
            className="rounded-xl bg-red-600 px-6 py-2.5 font-medium text-white shadow-sm hover:bg-red-700"
          >
            Показати ще
          </button>
        </div>
      )}
    </>
  )
}
