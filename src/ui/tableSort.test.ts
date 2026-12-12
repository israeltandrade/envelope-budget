import { describe, expect, it } from 'vitest'

import { nextSortState, sortRows } from './tableSort'

type Key = 'name' | 'value'

const comparators = {
  name: (
    a: { name: string; value: number },
    b: { name: string; value: number },
  ) => a.name.localeCompare(b.name, 'pt-BR'),
  value: (
    a: { name: string; value: number },
    b: { name: string; value: number },
  ) => a.value - b.value,
} satisfies Record<
  Key,
  (
    a: { name: string; value: number },
    b: { name: string; value: number },
  ) => number
>

const rows = [
  { name: 'Mercado', value: 30 },
  { name: 'Aluguel', value: 10 },
  { name: 'Transporte', value: 20 },
]

describe('tableSort', () => {
  it('toggles asc <-> desc continuously on the same column', () => {
    const first = nextSortState<Key>(null, 'name')
    expect(first).toEqual({ key: 'name', direction: 'asc' })

    const second = nextSortState(first, 'name')
    expect(second).toEqual({ key: 'name', direction: 'desc' })

    const third = nextSortState(second, 'name')
    expect(third).toEqual({ key: 'name', direction: 'asc' })
  })

  it('restarts at ascending when another column is clicked', () => {
    expect(nextSortState({ key: 'name', direction: 'desc' }, 'value')).toEqual({
      key: 'value',
      direction: 'asc',
    })
  })

  it('sorts text alphabetically and numbers numerically', () => {
    expect(
      sortRows(rows, { key: 'name', direction: 'asc' }, comparators).map(
        (row) => row.name,
      ),
    ).toEqual(['Aluguel', 'Mercado', 'Transporte'])

    expect(
      sortRows(rows, { key: 'value', direction: 'desc' }, comparators).map(
        (row) => row.value,
      ),
    ).toEqual([30, 20, 10])
  })

  it('keeps the original order when no sort is active', () => {
    expect(sortRows(rows, null, comparators)).toBe(rows)
  })
})
