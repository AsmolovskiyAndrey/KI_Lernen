import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { artworkUrl, type EvolutionStage, type Pokemon, type PokemonSpecies } from '../api/pokeapi'
import { usePokemonDetails } from '../hooks/usePokemonDetails'
import { formatName, formatNumber } from '../utils/format'
import { SizeFacts, StatList, TypeBadges } from './PokemonParts'

interface PokemonModalProps {
  pokemon: Pokemon
  onClose: () => void
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{title}</h3>
      {children}
    </section>
  )
}

/** `generation-iv` -> `IV` */
function formatGeneration(generation: string) {
  return generation.replace(/^generation-/, '').toUpperCase()
}

/** Rows of the reference block: only the ones that have a value. */
function referenceRows(pokemon: Pokemon, species: PokemonSpecies | undefined): [string, string][] {
  const rows: [string, string | undefined][] = [
    ['Покоління', species?.generation && formatGeneration(species.generation)],
    ['Місце проживання', species?.habitat && formatName(species.habitat)],
    ['Групи яєць', species?.eggGroups.map(formatName).join(', ')],
    ['Шанс зловити', species?.captureRate !== undefined ? `${species.captureRate} / 255` : undefined],
    ['Базовий досвід', pokemon.baseExperience !== null ? String(pokemon.baseExperience) : undefined],
    [
      'Статус',
      [species?.isLegendary && 'Легендарний', species?.isMythical && 'Міфічний'].filter(Boolean).join(', '),
    ],
  ]
  return rows.filter((row): row is [string, string] => Boolean(row[1]))
}

function EvolutionStageView({ stage, current }: { stage: EvolutionStage; current: boolean }) {
  const [imageFailed, setImageFailed] = useState(false)
  return (
    <li
      className={`flex w-24 flex-col items-center rounded-xl p-2 text-center text-xs ${
        current ? 'bg-red-50 font-semibold ring-2 ring-red-400 dark:bg-red-950/40' : ''
      }`}
      aria-current={current ? 'true' : undefined}
    >
      {!imageFailed && (
        <img
          src={artworkUrl(stage.id)}
          alt=""
          loading="lazy"
          onError={() => setImageFailed(true)}
          className="h-16 w-16 object-contain"
        />
      )}
      <span className="mt-1">{formatName(stage.name)}</span>
    </li>
  )
}

function Evolution({ levels, current }: { levels: EvolutionStage[][]; current: string }) {
  return (
    <ol className="flex flex-wrap items-center justify-center gap-2">
      {levels.map((level, index) => (
        <li key={index} className="flex items-center gap-2">
          {index > 0 && (
            <span aria-hidden="true" className="text-xl text-slate-400">
              →
            </span>
          )}
          <ul className="flex flex-wrap justify-center gap-1">
            {level.map((stage) => (
              <EvolutionStageView key={stage.name} stage={stage} current={stage.name === current} />
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}

export function PokemonModal({ pokemon, onClose }: PokemonModalProps) {
  const details = usePokemonDetails(pokemon.speciesName)
  const titleId = useId()
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const backdropRef = useRef<HTMLDivElement>(null)
  const pressStartedOnBackdrop = useRef(false)

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null

    // Everything else on the page becomes inert: Tab cannot leave the window, and screen readers skip the page.
    const madeInert = [...document.body.children].filter(
      (element) => element !== backdropRef.current && !element.hasAttribute('inert'),
    )
    for (const element of madeInert) element.setAttribute('inert', '')

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeButtonRef.current?.focus()

    return () => {
      for (const element of madeInert) element.removeAttribute('inert')
      document.body.style.overflow = previousOverflow
      // Only now, with the page no longer inert, can the focus go back to the card.
      previouslyFocused?.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  function handleBackdropMouseDown(event: MouseEvent) {
    pressStartedOnBackdrop.current = event.target === event.currentTarget
  }

  function handleBackdropClick(event: MouseEvent) {
    // A press inside the window that is released over the backdrop (for example while selecting text)
    // also fires click on the backdrop: close only when the press started on the backdrop too.
    const startedOnBackdrop = pressStartedOnBackdrop.current
    pressStartedOnBackdrop.current = false
    if (startedOnBackdrop && event.target === event.currentTarget) onClose()
  }

  const species = details.status === 'success' ? details.data.species : undefined
  const evolution = details.status === 'success' ? details.data.evolution : []
  const rows = referenceRows(pokemon, species)
  const hasEvolution = evolution.flat().length > 1

  return createPortal(
    <div
      ref={backdropRef}
      data-testid="modal-backdrop"
      onMouseDown={handleBackdropMouseDown}
      onClick={handleBackdropClick}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 text-slate-900 shadow-xl dark:bg-slate-800 dark:text-slate-100"
      >
        <button
          ref={closeButtonRef}
          type="button"
          onClick={onClose}
          aria-label="Закрити"
          title="Закрити"
          className="absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-full text-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-red-500 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100"
        >
          ✕
        </button>

        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <div className="flex h-44 w-44 shrink-0 items-center justify-center rounded-2xl bg-slate-50 dark:bg-slate-700/50">
            {pokemon.image ? (
              <img src={pokemon.image} alt={pokemon.name} className="h-40 w-40 object-contain" />
            ) : (
              <span className="text-sm text-slate-400 dark:text-slate-500">Немає зображення</span>
            )}
          </div>

          <div className="w-full text-center sm:text-left">
            <h2 id={titleId} className="text-2xl font-bold">
              <span className="mr-1 text-slate-400 dark:text-slate-500">{formatNumber(pokemon.id)}</span>
              {formatName(pokemon.name)}
            </h2>
            {species?.genus && <p className="text-slate-500 dark:text-slate-400">{species.genus}</p>}
            <div className="[&>ul]:justify-center sm:[&>ul]:justify-start">
              <TypeBadges types={pokemon.types} />
            </div>
            {species?.description && <p className="mt-3 text-sm leading-relaxed">{species.description}</p>}
          </div>
        </div>

        <div className="grid gap-x-6 sm:grid-cols-2">
          <Section title="Характеристики">
            <SizeFacts heightM={pokemon.heightM} weightKg={pokemon.weightKg} />
            <StatList stats={pokemon.stats} />
          </Section>

          <div>
            {pokemon.abilities.length > 0 && (
              <Section title="Здібності">
                <ul className="flex flex-wrap gap-1.5 text-sm">
                  {pokemon.abilities.map((ability) => (
                    <li key={ability.name} className="rounded-lg bg-slate-100 px-2.5 py-1 dark:bg-slate-700">
                      {formatName(ability.name)}
                      {ability.hidden && <span className="text-slate-500 dark:text-slate-400"> (прихована)</span>}
                    </li>
                  ))}
                </ul>
              </Section>
            )}

            {rows.length > 0 && (
              <Section title="Довідка">
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                  {rows.map(([label, value]) => (
                    <div key={label} className="contents">
                      <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
                      <dd className="font-medium">{value}</dd>
                    </div>
                  ))}
                </dl>
              </Section>
            )}
          </div>
        </div>

        {details.status === 'loading' && (
          <p role="status" className="mt-5 flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-200 border-t-red-500 dark:border-slate-700 dark:border-t-red-500" />
            Завантажуємо додаткові дані…
          </p>
        )}

        {hasEvolution && (
          <Section title="Еволюція">
            <Evolution levels={evolution} current={pokemon.speciesName} />
          </Section>
        )}
      </div>
    </div>,
    document.body,
  )
}
