import { useCallback, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { usePokemon } from '../hooks/usePokemon'
import { formatName, formatNumber } from '../utils/format'
import { ErrorMessage } from './ErrorMessage'
import { PokemonModal } from './PokemonModal'
import { SizeFacts, StatList, TypeBadges } from './PokemonParts'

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
  const [open, setOpen] = useState(false)
  // True while the focus came from the mouse (hover or click): then Space keeps scrolling the page,
  // and only Enter opens the modal. Space opens it only after keyboard (Tab) focus.
  const focusedByMouse = useRef(false)
  // The modal gives the focus back to the card when it closes.
  const close = useCallback(() => setOpen(false), [])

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

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === 'Enter' || (event.key === ' ' && !focusedByMouse.current)) {
      event.preventDefault()
      setOpen(true)
    }
  }

  function handleMouseMove(event: MouseEvent<HTMLElement>) {
    // The browser also sends mousemove with zero movement when the layout shifts under a resting cursor
    // (for example while search results change): only a real move may take the focus from the search field.
    if (event.movementX === 0 && event.movementY === 0) return
    focusedByMouse.current = true
    if (document.activeElement !== event.currentTarget) event.currentTarget.focus({ preventScroll: true })
  }

  return (
    <>
      <article
        role="button"
        tabIndex={0}
        aria-haspopup="dialog"
        aria-label={`${formatName(pokemon.name)}: докладніше`}
        onClick={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        onMouseMove={handleMouseMove}
        onMouseDown={() => (focusedByMouse.current = true)}
        onBlur={() => (focusedByMouse.current = false)}
        className="cursor-pointer rounded-2xl bg-white p-4 shadow-sm transition hover:shadow-md focus:outline-2 focus:outline-offset-2 focus:outline-red-500 dark:bg-slate-800"
      >
        <div className="flex h-36 items-center justify-center">
          {pokemon.image ? (
            <img src={pokemon.image} alt={pokemon.name} loading="lazy" className="h-36 w-36 object-contain" />
          ) : (
            <span className="text-sm text-slate-400 dark:text-slate-500">Немає зображення</span>
          )}
        </div>

        <h2 className="mt-2 text-center text-lg font-semibold">
          <span className="mr-1 text-slate-400 dark:text-slate-500">{formatNumber(pokemon.id)}</span>
          {formatName(pokemon.name)}
        </h2>

        <TypeBadges types={pokemon.types} />
        <SizeFacts heightM={pokemon.heightM} weightKg={pokemon.weightKg} />
        <StatList stats={pokemon.stats} />
      </article>

      {open && <PokemonModal pokemon={pokemon} onClose={close} />}
    </>
  )
}
