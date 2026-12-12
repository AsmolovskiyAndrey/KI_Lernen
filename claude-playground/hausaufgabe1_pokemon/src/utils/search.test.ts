import { describe, expect, it } from 'vitest'
import { filterByName, filterByType } from './search'

const entries = [
  { name: 'charmander' },
  { name: 'charmeleon' },
  { name: 'charizard' },
  { name: 'squirtle' },
  { name: 'chimchar' },
  { name: 'mr-mime' },
]

const names = (list: { name: string }[]) => list.map((entry) => entry.name)

const fire = new Set(['charmander', 'charmeleon', 'charizard', 'chimchar', 'vulpix'])
const water = new Set(['squirtle', 'psyduck'])

describe('filterByType', () => {
  it('returns all entries when no type is selected', () => {
    expect(filterByType(entries, null)).toEqual(entries)
  })

  it('keeps only entries of the type, in their original order', () => {
    expect(names(filterByType(entries, fire))).toEqual(['charmander', 'charmeleon', 'charizard', 'chimchar'])
  })

  it('returns nothing for a type without Pokémon', () => {
    expect(filterByType(entries, new Set())).toEqual([])
  })
})

describe('filterByName + filterByType', () => {
  it('finds fire Pokémon whose name contains "char"', () => {
    expect(names(filterByType(filterByName(entries, 'char'), fire))).toEqual([
      'charmander',
      'charmeleon',
      'charizard',
      'chimchar',
    ])
  })

  it('finds nothing for water Pokémon whose name contains "char"', () => {
    expect(filterByType(filterByName(entries, 'char'), water)).toEqual([])
  })
})

describe('filterByName', () => {
  it('returns all entries for an empty query', () => {
    expect(filterByName(entries, '')).toEqual(entries)
  })

  it('ignores case', () => {
    expect(names(filterByName(entries, 'SQUIRT'))).toEqual(['squirtle'])
  })

  it('ignores spaces, hyphens and punctuation', () => {
    expect(names(filterByName(entries, 'Mr. Mime'))).toEqual(['mr-mime'])
  })

  it('matches nothing for a query made only of punctuation', () => {
    expect(filterByName(entries, '.-!')).toEqual([])
  })
})
