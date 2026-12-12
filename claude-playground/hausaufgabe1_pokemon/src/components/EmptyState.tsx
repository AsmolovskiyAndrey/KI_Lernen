import { useState, type ReactNode } from 'react'

// Official artwork of Pikachu (#025) from the PokeAPI sprites repository, shown as a silhouette.
const SILHOUETTE_URL =
  'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/25.png'

function Value({ children }: { children: ReactNode }) {
  return <span className="font-medium text-slate-700 dark:text-slate-200">{children}</span>
}

export function EmptyState({ query, type }: { query: string; type: string }) {
  const [imageFailed, setImageFailed] = useState(false)

  return (
    <div className="flex flex-col items-center py-12 text-center">
      <div className="relative flex h-48 w-48 items-center justify-center rounded-full bg-white shadow-sm dark:bg-slate-800">
        {!imageFailed && (
          <img
            src={SILHOUETTE_URL}
            alt=""
            aria-hidden="true"
            onError={() => setImageFailed(true)}
            className="h-40 w-40 object-contain opacity-80 brightness-0 dark:invert"
          />
        )}
        <span
          aria-hidden="true"
          className="absolute text-7xl font-black text-red-500 drop-shadow-[0_2px_0_white] dark:drop-shadow-[0_2px_0_#1e293b]"
        >
          ?
        </span>
      </div>

      <h2 className="mt-6 text-xl font-semibold text-slate-800 dark:text-slate-100">Немає покемонів за вашим запитом</h2>
      <p className="mt-2 max-w-md text-slate-500 dark:text-slate-400">
        {query !== '' && type !== '' && (
          <>
            За запитом «<Value>{query}</Value>» і типом «<Value>{type}</Value>» нічого не знайдено. Змініть ім'я
            або оберіть інший тип.
          </>
        )}
        {query !== '' && type === '' && (
          <>
            За запитом «<Value>{query}</Value>» нічого не знайдено. Перевірте написання або спробуйте інше ім'я,
            наприклад <Value>pikachu</Value>.
          </>
        )}
        {query === '' && (
          <>
            Покемонів типу «<Value>{type}</Value>» немає. Оберіть інший тип.
          </>
        )}
      </p>
    </div>
  )
}
