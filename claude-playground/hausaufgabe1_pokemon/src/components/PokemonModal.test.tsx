// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchByUrl, makePokemon, pikachuChain, pikachuSpecies } from '../test/fixtures'
import { PokemonModal } from './PokemonModal'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// Species and chains are cached per name, so every test uses its own species name.
function renderModal(speciesName: string, routes: Record<string, unknown>, onClose = vi.fn()) {
  vi.stubGlobal('fetch', vi.fn(fetchByUrl(routes)))
  render(<PokemonModal pokemon={makePokemon({ speciesName })} onClose={onClose} />)
  return { onClose, dialog: screen.getByRole('dialog') }
}

const pikachuRoutes = (speciesName: string) => ({
  [`/pokemon-species/${speciesName}`]: pikachuSpecies,
  '/evolution-chain/10/': pikachuChain,
})

describe('PokemonModal', () => {
  it('shows the card data and the species details', async () => {
    const { dialog } = renderModal('pikachu', pikachuRoutes('pikachu'))

    expect(within(dialog).getByRole('heading', { level: 2 })).toHaveProperty('textContent', '#025Pikachu')
    expect(await within(dialog).findByText('Mouse Pokémon')).toBeTruthy()
    expect(within(dialog).getByText('It stores electricity.')).toBeTruthy()
    expect(within(dialog).getByText('Static')).toBeTruthy()
    expect(within(dialog).getByText('(прихована)')).toBeTruthy()
    expect(within(dialog).getByText('Forest')).toBeTruthy()
    expect(within(dialog).getByText('190 / 255')).toBeTruthy()
    expect(within(dialog).getByText('Pichu')).toBeTruthy()
    expect(within(dialog).getByText('Raichu')).toBeTruthy()
  })

  it('closes with the close button', () => {
    const { onClose } = renderModal('close-button', pikachuRoutes('close-button'))
    fireEvent.click(screen.getByRole('button', { name: 'Закрити' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('closes with the Escape key', () => {
    const { onClose } = renderModal('close-escape', pikachuRoutes('close-escape'))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('closes with a click outside the window, but not with a click inside it', () => {
    const { onClose, dialog } = renderModal('close-outside', pikachuRoutes('close-outside'))

    const heading = within(dialog).getByRole('heading', { level: 2 })
    // In a browser every click is preceded by mousedown on the same spot.
    fireEvent.mouseDown(dialog)
    fireEvent.click(dialog)
    fireEvent.mouseDown(heading)
    fireEvent.click(heading)
    expect(onClose).not.toHaveBeenCalled()

    const backdrop = screen.getByTestId('modal-backdrop')
    fireEvent.mouseDown(backdrop)
    fireEvent.click(backdrop)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('stays open when a press inside the window is released over the backdrop', () => {
    const { onClose, dialog } = renderModal('drag-out', pikachuRoutes('drag-out'))

    // Selecting text: press on the description, drag out, release over the backdrop.
    // The browser then fires click on the common ancestor: the backdrop.
    fireEvent.mouseDown(within(dialog).getByRole('heading', { level: 2 }))
    fireEvent.click(screen.getByTestId('modal-backdrop'))
    expect(onClose).not.toHaveBeenCalled()
  })

  it('makes the rest of the page inert while open and gives the focus back after closing', () => {
    const page = document.createElement('div')
    const opener = document.createElement('button')
    page.append(opener)
    document.body.append(page)
    opener.focus()

    vi.stubGlobal('fetch', vi.fn(fetchByUrl(pikachuRoutes('inert'))))
    const { unmount } = render(<PokemonModal pokemon={makePokemon({ speciesName: 'inert' })} onClose={vi.fn()} />)

    expect(page.hasAttribute('inert')).toBe(true)
    expect(screen.getByTestId('modal-backdrop').hasAttribute('inert')).toBe(false)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Закрити' }))

    unmount()
    expect(page.hasAttribute('inert')).toBe(false)
    expect(document.activeElement).toBe(opener)
    page.remove()
  })

  it('shows no undefined, null or empty fields when the API has gaps', async () => {
    const { dialog } = renderModal('gaps', {
      '/pokemon-species/gaps': {
        genera: [],
        flavor_text_entries: [],
        generation: null,
        habitat: null,
        egg_groups: [],
        capture_rate: null,
        is_legendary: false,
        is_mythical: false,
        evolution_chain: null,
      },
    })
    await vi.waitFor(() => expect(within(dialog).queryByRole('status')).toBeNull())

    expect(dialog.textContent).not.toMatch(/undefined|null|NaN/)
    expect(within(dialog).queryByText('Місце проживання')).toBeNull()
    expect(within(dialog).queryByText('Покоління')).toBeNull()
    expect(within(dialog).queryByText('Еволюція')).toBeNull()
    for (const value of dialog.querySelectorAll('dd')) {
      expect(value.textContent?.trim()).not.toBe('')
    }
  })

  it('keeps the card data and shows no error when the details fail to load', async () => {
    const { dialog } = renderModal('broken', {})
    await vi.waitFor(() => expect(within(dialog).queryByRole('status')).toBeNull())

    expect(within(dialog).getByText('Static')).toBeTruthy()
    expect(within(dialog).queryByRole('alert')).toBeNull()
    expect(dialog.textContent).not.toMatch(/undefined|null|HTTP/)
  })
})
