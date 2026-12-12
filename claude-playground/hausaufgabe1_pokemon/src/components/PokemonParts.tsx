import type { PokemonStat } from '../api/pokeapi'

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

export function TypeBadges({ types }: { types: string[] }) {
  return (
    <ul className="mt-2 flex justify-center gap-1.5">
      {types.map((type) => (
        <li
          key={type}
          className={`rounded-full px-2.5 py-0.5 text-xs font-medium capitalize text-white ${TYPE_COLORS[type] ?? 'bg-slate-500'}`}
        >
          {type}
        </li>
      ))}
    </ul>
  )
}

export function StatList({ stats }: { stats: PokemonStat[] }) {
  return (
    <ul className="mt-3 space-y-1">
      {stats.map((stat) => (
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
  )
}

export function SizeFacts({ heightM, weightKg }: { heightM: number; weightKg: number }) {
  return (
    <dl className="mt-3 grid grid-cols-2 gap-2 text-center text-sm">
      <div className="rounded-lg bg-slate-50 py-1 dark:bg-slate-700/50">
        <dt className="text-xs text-slate-500 dark:text-slate-400">Зріст</dt>
        <dd className="font-medium">{heightM} м</dd>
      </div>
      <div className="rounded-lg bg-slate-50 py-1 dark:bg-slate-700/50">
        <dt className="text-xs text-slate-500 dark:text-slate-400">Вага</dt>
        <dd className="font-medium">{weightKg} кг</dd>
      </div>
    </dl>
  )
}
