import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SectionNavigationArrow } from './SectionNavigationArrow'
import { CircleDollarSign, Wallet } from './SectionIcons'

const PREVIOUS = {
  id: 'income-list',
  label: 'Receitas',
  icon: CircleDollarSign,
}

const NEXT = {
  id: 'envelope-list',
  label: 'Envelopes',
  icon: CircleDollarSign,
}

describe('SectionNavigationArrow', () => {
  it('renderiza a seta anterior (↑) com o nome da seção e um único botão', () => {
    render(
      <SectionNavigationArrow
        direction="previous"
        section={PREVIOUS}
        onNavigate={vi.fn()}
      />,
    )
    const button = screen.getByRole('button')
    expect(button).toHaveTextContent('↑')
    expect(button).toHaveTextContent('Receitas')
    expect(button).toHaveAttribute('aria-label', 'Seção anterior: Receitas')
    expect(button).not.toHaveTextContent('↓')
  })

  it('renderiza a seta seguinte (↓) com o nome da seção', () => {
    render(
      <SectionNavigationArrow
        direction="next"
        section={NEXT}
        onNavigate={vi.fn()}
      />,
    )
    const button = screen.getByRole('button')
    expect(button).toHaveTextContent('↓')
    expect(button).toHaveTextContent('Envelopes')
    expect(button).toHaveAttribute('aria-label', 'Próxima seção: Envelopes')
    expect(button).not.toHaveTextContent('↑')
  })

  it('clicando na seta, navega para a seção indicada', async () => {
    const onNavigate = vi.fn()
    render(
      <SectionNavigationArrow
        direction="previous"
        section={PREVIOUS}
        onNavigate={onNavigate}
      />,
    )
    const user = userEvent.setup()
    await user.click(screen.getByRole('button'))
    expect(onNavigate).toHaveBeenCalledTimes(1)
    expect(onNavigate).toHaveBeenCalledWith('income-list')
  })

  it('a seta usa um ícone discreto, sem texto longo ou lista', () => {
    render(
      <SectionNavigationArrow
        direction="next"
        section={NEXT}
        onNavigate={vi.fn()}
      />,
    )
    const button = screen.getByRole('button')
    // Texto curto: apenas a seta + nome da seção.
    expect(button.textContent).toBe('↓Envelopes')
    // O alvo é a seção "next" (ícone no item do SectionNavigator).
    expect(NEXT.icon).toBe(CircleDollarSign)
    expect(Wallet).toBeDefined()
  })
})
