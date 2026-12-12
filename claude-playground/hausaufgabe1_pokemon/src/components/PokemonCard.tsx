import { usePokemon } from '../hooks/usePokemon'
import { ErrorMessage } from './ErrorMessage'

const TYPE_COLORS: Record<string, string> = {
  normal: 'bg-stone-400',
  fire: 'bg-orange-500',
  water: 'bg-blue-500',
  electric: 'bg-yellow-400 text-slate-900',
  grass: 'bg-green-500',
  ice: 'bg-cyan-300 text-slate-900',
  fighting: 'bg-red-700',
  poison: 'bg-purple-500',
  ground: 'bg-amber-600',
  flying: 'bg-indigo-300 text-slate-900',
  psychic: 'bg-pink-500',
  bug: 'bg-lime-500',
  rock: 'bg-yellow-700',
  ghost: 'bg-violet-700',
  dragon: 'bg-indigo-600',
  dark: 'bg-neutral-700',
  steel: 'bg-slate-400',
  fairy: 'bg-pink-300 text-slate-900',
}

const STAT_LABELS: Record<string, string> = {
  hp: 'HP',
  attack: 'Attack',
  defense: 'Defense',
  'special-attack': 'Sp. Atk',
  'special-defense': 'Sp. Def',
  speed: 'Speed',
}

const MAX_STAT = 255

function formatName(name: string) {
  return name
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

function CardSkeleton() {
  return (
    <div className="animate-pulse rounded-2xl bg-white p-4 dark:bg-slate-800 shadow-sm" aria-busy="true">
      <div className="mx-auto h-32 w-32 rounded-full bg-slate-200 dark:bg-slate-700" />
      <div className="mx-auto mt-4 h-5 w-32 rounded bg-slate-200 dark:bg-slate-700" />
      <div className="mx-auto mt-3 h-4 w-24 rounded bg-slate-200 dark:bg-slate-700" />
      <div className="mt-4 space-y-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-2.5 rounded bg-slate-200 dark:bg-slate-700" />
        ))}
      </div>
    </div>
  )
}

export function PokemonCard({ name }: { name: string }) {
  const { state, retry } = usePokemon(name)

  if (state.status === 'loading') return <CardSkeleton />

  if (state.status === 'error') {
    return (
      <div className="rounded-2xl bg-white p-4 shadow-sm dark:bg-slate-800">
        <p className="mb-2 text-center font-semibold">{formatName(name)}</p>
        <ErrorMessage compact message="Не вдалося завантажити покемона" details={state.error} onRetry={retry} />
      </div>
    )
  }

  const pokemon = state.data
  return (
    <article className="rounded-2xl bg-white p-4 shadow-sm transition hover:shadow-md dark:bg-slate-800">
      <div className="flex h-36 items-center justify-center">
        {pokemon.image ? (
          <img src={pokemon.image} alt={pokemon.name} loading="lazy" className="h-36 w-36 object-contain" />
        ) : (
          <span className="text-sm text-slate-400 dark:text-slate-500">Немає зображення</span>
        )}
      </div>

      <h2 className="mt-2 text-center text-lg font-semibold">
        <span className="mr-1 text-slate-400 dark:text-slate-500">#{String(pokemon.id).padStart(3, '0')}</span>
        {formatName(pokemon.name)}
      </h2>

      <ul className="mt-2 flex justify-center gap-1.5">
        {pokemon.types.map((type) => (
          <li
            key={type}
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize text-white ${TYPE_COLORS[type] ?? 'bg-slate-500'}`}
          >
            {type}
          </li>
        ))}
      </ul>

      <dl className="mt-3 grid grid-cols-2 gap-2 text-center text-sm">
        <div className="rounded-lg bg-slate-50 py-1 dark:bg-slate-700/50">
          <dt className="text-xs text-slate-500 dark:text-slate-400">Зріст</dt>
          <dd className="font-medium">{pokemon.heightM} м</dd>
        </div>
        <div className="rounded-lg bg-slate-50 py-1 dark:bg-slate-700/50">
          <dt className="text-xs text-slate-500 dark:text-slate-400">Вага</dt>
          <dd className="font-medium">{pokemon.weightKg} кг</dd>
        </div>
      </dl>

      <ul className="mt-3 space-y-1">
        {pokemon.stats.map((stat) => (
          <li key={stat.name} className="grid grid-cols-[4.5rem_2rem_1fr] items-center gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">{STAT_LABELS[stat.name] ?? stat.name}</span>
            <span className="text-right font-medium">{stat.value}</span>
            <span className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700">
              <span
                className="block h-full rounded-full bg-red-400"
                style={{ width: `${Math.min(100, (stat.value / MAX_STAT) * 100)}%` }}
              />
            </span>
          </li>
        ))}
      </ul>
    </article>
  )
}
