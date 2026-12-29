import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Pagination, PAGE_SIZES, pageItems } from './Pagination'

describe('Pagination', () => {
  it('does not render when there are no rows', () => {
    const { container } = render(
      <Pagination
        label="Test"
        page={1}
        totalPages={0}
        totalRows={0}
        pageStart={0}
        pageSize={10}
        onChange={() => {}}
      />,
    )
    expect(container.querySelector('nav')).not.toBeInTheDocument()
    expect(screen.queryByText(/Mostrando/)).not.toBeInTheDocument()
  })

  it('shows page info when there is at least one row', () => {
    render(
      <Pagination
        label="Test"
        page={1}
        totalPages={3}
        totalRows={25}
        pageStart={0}
        pageSize={10}
        onChange={() => {}}
      />,
    )

    expect(screen.getByText('Mostrando 1–10 de 25')).toBeInTheDocument()
  })

  it('renders numbered page buttons with accessibility attributes', () => {
    render(
      <Pagination
        label="Test"
        page={2}
        totalPages={3}
        totalRows={25}
        pageStart={10}
        pageSize={10}
        onChange={() => {}}
      />,
    )

    // Current page is marked as current via aria-current.
    const currentPageButton = screen.getByRole('button', { name: 'Página 2' })
    expect(currentPageButton).toHaveAttribute('aria-current', 'page')

    // Other pages are not marked as current.
    const page1Button = screen.getByRole('button', { name: 'Página 1' })
    expect(page1Button).not.toHaveAttribute('aria-current')

    const page3Button = screen.getByRole('button', { name: 'Página 3' })
    expect(page3Button).not.toHaveAttribute('aria-current')
  })

  it('destaque da página atual e anéis de foco usam tokens escuros', () => {
    render(
      <Pagination
        label="Test"
        page={2}
        totalPages={3}
        totalRows={25}
        pageStart={10}
        pageSize={10}
        onChange={() => {}}
      />,
    )

    const current = screen.getByRole('button', { name: 'Página 2' })
    expect(current).toHaveClass('bg-slate-900', 'text-white')
    expect(current).toHaveClass('dark:border-[#2563EB]', 'dark:bg-[#2563EB]')

    const arrow = screen.getByRole('button', { name: 'Próxima página' })
    expect(arrow).toHaveClass(
      'focus-visible:ring-slate-600',
      'dark:focus-visible:ring-[#38BDF8]',
      'dark:focus-visible:ring-offset-[#0B1120]',
    )
  })
})

describe('pageItems', () => {
  it('returns an empty array for zero total pages', () => {
    expect(pageItems(1, 0)).toEqual([])
  })

  it('returns all pages when total is 7 or fewer', () => {
    expect(pageItems(1, 5)).toEqual([1, 2, 3, 4, 5])
    expect(pageItems(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it('shows ellipses for larger page counts', () => {
    // 10 pages, current is 5 -> should show 1, ..., 4, 5, 6, ..., 10
    const items = pageItems(5, 10)
    expect(items).toContain(1)
    expect(items).toContain(10)
    expect(items).toContain('ellipsis')
    // 5 pages visible: 1, 4, 5, 6, 10 + 2 ellipses = 7 items total
    expect(items.length).toBe(7)
    expect(items.filter((i) => typeof i === 'number')).toHaveLength(5)
  })

  it('always shows first and last pages', () => {
    const items = pageItems(5, 20)
    expect(items[0]).toBe(1)
    expect(items[items.length - 1]).toBe(20)
  })
})

describe('PAGE_SIZES constant', () => {
  it('exports the expected page size values', () => {
    expect(PAGE_SIZES).toEqual([10, 20, 50, 100])
  })
})
