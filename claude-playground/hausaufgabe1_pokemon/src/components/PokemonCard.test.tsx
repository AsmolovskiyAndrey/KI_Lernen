// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchByUrl, pikachuChain, pikachuSpecies } from '../test/fixtures'
import { PokemonCard } from './PokemonCard'

const rawPikachu = {
  id: 25,
  name: 'pikachu',
  height: 4,
  weight: 60,
  sprites: { front_default: null },
  types: [{ slot: 1, type: { name: 'electric' } }],
  stats: [{ base_stat: 35, stat: { name: 'hp' } }],
  abilities: [{ slot: 1, is_hidden: false, ability: { name: 'static' } }],
  base_experience: 112,
  species: { name: 'pikachu' },
}

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      fetchByUrl({
        '/pokemon/pikachu': rawPikachu,
        '/pokemon-species/pikachu': pikachuSpecies,
        '/evolution-chain/10/': pikachuChain,
      }),
    ),
  )
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function renderCard() {
  render(<PokemonCard name="pikachu" />)
  return screen.findByRole('button', { name: 'Pikachu: докладніше' })
}

describe('PokemonCard', () => {
  it('opens the modal on click and removes it after closing', async () => {
    const card = await renderCard()
    expect(screen.queryByRole('dialog')).toBeNull()

    // A browser focuses the card on mousedown; jsdom does not, so focus it here.
    card.focus()
    fireEvent.click(card)
    expect(screen.getByRole('dialog')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Закрити' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(card)
  })

  it('opens the modal with the Enter key and closes it with Escape', async () => {
    const card = await renderCard()

    fireEvent.keyDown(card, { key: 'Enter' })
    expect(screen.getByRole('dialog')).toBeTruthy()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('closes the modal with a click outside the window', async () => {
    const card = await renderCard()
    fireEvent.click(card)

    const backdrop = screen.getByTestId('modal-backdrop')
    fireEvent.mouseDown(backdrop)
    fireEvent.click(backdrop)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('does not open with Space after mouse focus, so Space still scrolls the page', async () => {
    const card = await renderCard()
    fireEvent.mouseMove(card, { movementX: 3, movementY: 1 })

    const space = fireEvent.keyDown(card, { key: ' ' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(space).toBe(true) // not prevented: the browser scrolls

    fireEvent.keyDown(card, { key: 'Enter' })
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('opens with Space after keyboard focus', async () => {
    const card = await renderCard()
    card.focus() // as with Tab: no mouse involved

    fireEvent.keyDown(card, { key: ' ' })
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('takes the focus when the mouse moves over it, so Enter opens it', async () => {
    const card = await renderCard()

    fireEvent.mouseMove(card, { movementX: 3, movementY: 1 })
    expect(document.activeElement).toBe(card)

    fireEvent.keyDown(document.activeElement!, { key: 'Enter' })
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('keeps the focus in the search field when the layout moves under a resting cursor', async () => {
    const card = await renderCard()
    const search = document.createElement('input')
    document.body.append(search)
    search.focus()

    fireEvent.mouseMove(card, { movementX: 0, movementY: 0 })
    expect(document.activeElement).toBe(search)
    search.remove()
  })
})
