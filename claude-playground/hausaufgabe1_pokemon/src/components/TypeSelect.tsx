import type { TypesState } from '../hooks/usePokemonTypes'

interface TypeSelectProps {
  types: TypesState
  value: string
  onChange: (type: string) => void
  onRetry: () => void
}

export function TypeSelect({ types, value, onChange, onRetry }: TypeSelectProps) {
  return (
    <div className="flex items-center gap-2">
      <label className="relative block w-full">
        <span className="sr-only">Тип</span>
        {/* The native arrow ignores padding, so it is hidden (appearance-none) and drawn here instead. */}
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          fill="currentColor"
          className="pointer-events-none absolute top-1/2 right-3.5 h-5 w-5 -translate-y-1/2 text-slate-500 dark:text-slate-400"
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06z"
            clipRule="evenodd"
          />
        </svg>
        <select
          value={types.status === 'success' ? value : ''}
          onChange={(event) => onChange(event.target.value)}
          disabled={types.status !== 'success'}
          className="w-full appearance-none rounded-xl border border-slate-300 bg-white py-3 pr-11 pl-4 text-base shadow-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-200 disabled:text-slate-400 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:focus:ring-red-900 dark:disabled:text-slate-500"
        >
          {types.status === 'loading' && <option value="">Завантаження типів…</option>}
          {types.status === 'error' && <option value="">Типи недоступні</option>}
          {types.status === 'success' && (
            <>
              <option value="">Усі типи</option>
              {types.data.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </>
          )}
        </select>
      </label>
      {types.status === 'error' && (
        <button
          type="button"
          onClick={onRetry}
          title={types.error}
          className="shrink-0 rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700"
        >
          Повторити
        </button>
      )}
    </div>
  )
}
