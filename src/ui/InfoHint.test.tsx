import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { InfoHint } from './InfoHint'

function renderHint() {
  render(
    <InfoHint label="Sobre Teste">
      <p>Primeira frase.</p>
      <p>Segunda frase.</p>
    </InfoHint>,
  )
  const button = screen.getByRole('button', { name: 'Sobre Teste' })
  return button.parentElement as HTMLElement
}

describe('InfoHint', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('opens after a short hover and closes when the pointer leaves', () => {
    const root = renderHint()

    fireEvent.mouseEnter(root)
    expect(screen.queryByRole('note')).not.toBeInTheDocument()

    act(() => vi.advanceTimersByTime(699))
    expect(screen.queryByRole('note')).not.toBeInTheDocument()

    act(() => vi.advanceTimersByTime(1))
    expect(screen.getByRole('note')).toHaveTextContent('Primeira frase.')
    expect(screen.getByRole('note')).toHaveTextContent('Segunda frase.')

    fireEvent.mouseLeave(root)
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
  })

  it('opens on click, stays pinned after the pointer leaves, and closes on the next click', () => {
    const root = renderHint()
    const button = screen.getByRole('button', { name: 'Sobre Teste' })

    fireEvent.click(button)
    expect(screen.getByRole('note')).toBeInTheDocument()

    fireEvent.mouseLeave(root)
    expect(screen.getByRole('note')).toBeInTheDocument()

    fireEvent.click(button)
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
  })

  it('callout usa fundo sólido opaco (surface) com texto off-white no escuro', () => {
    renderHint()
    fireEvent.click(screen.getByRole('button', { name: 'Sobre Teste' }))

    const note = screen.getByRole('note')
    expect(note).toHaveClass('border-sky-200', 'bg-sky-50', 'text-sky-900')
    expect(note).toHaveClass(
      'dark:border-[#38BDF8]/40',
      'dark:bg-[#111827]',
      'dark:text-[#E2E8F0]',
    )
  })

  it('gatilho do hint usa anel de foco sky no escuro', () => {
    renderHint()
    const trigger = screen.getByRole('button', { name: 'Sobre Teste' })
    expect(trigger).toHaveClass(
      'focus-visible:ring-slate-300',
      'dark:focus-visible:ring-[#38BDF8]',
    )
  })

  it('closes on Escape', () => {
    renderHint()
    fireEvent.click(screen.getByRole('button', { name: 'Sobre Teste' }))
    expect(screen.getByRole('note')).toBeInTheDocument()

    act(() => {
      fireEvent.keyDown(document, { key: 'Escape' })
    })
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
  })
})
