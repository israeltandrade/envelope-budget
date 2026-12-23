import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { Disclosure } from './Disclosure'
import { SECTION_SCROLL_MARGIN_TOP } from './sectionNavigation'

describe('Disclosure', () => {
  it('starts expanded by default', () => {
    const { container } = render(
      <Disclosure title="Resumo do plano">conteúdo</Disclosure>,
    )

    expect(container.querySelector('details')).toHaveAttribute('open')
  })

  it('starts collapsed when defaultOpen is false', () => {
    const { container } = render(
      <Disclosure title="Resumo do plano" defaultOpen={false}>
        conteúdo
      </Disclosure>,
    )

    expect(container.querySelector('details')).not.toHaveAttribute('open')
  })

  it('renders the action as a strip inside the collapsible body, below the header and above the content', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <Disclosure
        title="Fontes de Saldo"
        action={<button type="button">Nova Fonte</button>}
      >
        <p>conteúdo</p>
      </Disclosure>,
    )

    const details = container.querySelector('details') as HTMLDetailsElement
    const summary = container.querySelector('summary') as HTMLElement
    const action = screen.getByRole('button', { name: 'Nova Fonte' })

    // O cabeçalho termina na pílula do toggle: nenhuma ação fora do summary.
    expect(summary.contains(action)).toBe(false)
    expect(container.querySelector('.absolute')).toBeNull()

    // A faixa vive dentro do corpo colapsável, abaixo do header…
    expect(details.contains(action)).toBe(true)
    expect(
      summary.compareDocumentPosition(action) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    // …e acima do conteúdo (incluindo a mensagem de lista vazia).
    const content = screen.getByText('conteúdo')
    expect(
      action.compareDocumentPosition(content) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()

    // Recolher a seção esconde faixa e conteúdo juntos: apenas o header
    // permanece (em jsdom o corpo de details fechado segue no DOM, então
    // "escondido" é afirmado pelo atributo open nativo).
    await user.click(screen.getByText('Ocultar'))
    expect(details).not.toHaveAttribute('open')
    expect(summary.textContent).toContain('Fontes de Saldo')
  })

  it('labels the content region with ariaLabel when provided', () => {
    render(
      <Disclosure id="extrato" title="Extrato" ariaLabel="Movimentações ativas">
        conteúdo
      </Disclosure>,
    )

    expect(
      screen.getByRole('region', { name: 'Movimentações ativas' }),
    ).toBeInTheDocument()
  })

  it('assenta o alvo de seção na altura real do cabeçalho + respiro (scroll-margin-top sincronizado)', () => {
    const { container } = render(
      <Disclosure id="income-list" title="Receitas">
        conteúdo
      </Disclosure>,
    )

    const section = container.querySelector(
      '[data-section-id="income-list"]',
    ) as HTMLElement
    expect(section.style.scrollMarginTop).toBe(SECTION_SCROLL_MARGIN_TOP)
    expect(SECTION_SCROLL_MARGIN_TOP).toBe(
      'calc(var(--app-header-offset, 64px) + 24px)',
    )
    expect(section).not.toHaveClass('scroll-mt-8', 'scroll-mt-16')
  })

  it('mescla o estilo externo (folga final dinâmica) preservando o scroll-margin-top', () => {
    const { container } = render(
      <Disclosure
        id="envelope-list"
        title="Envelopes"
        style={{ marginBottom: '480px' }}
      >
        conteúdo
      </Disclosure>,
    )

    const section = container.querySelector(
      '[data-section-id="envelope-list"]',
    ) as HTMLElement
    expect(section.style.marginBottom).toBe('480px')
    expect(section.style.scrollMarginTop).toBe(SECTION_SCROLL_MARGIN_TOP)
    expect(section).not.toHaveClass('min-h-screen')
  })
})
