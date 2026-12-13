import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { ArchivedSection } from './ArchivedSection'

describe('ArchivedSection', () => {
  it('shows the count in the title and the hint, collapsed by default', () => {
    const { container } = render(
      <ArchivedSection
        label="Movimentações arquivadas"
        count={3}
        hint="Fora do saldo, com histórico preservado."
      >
        <p>conteúdo da seção</p>
      </ArchivedSection>,
    )

    expect(
      screen.getByText('Movimentações arquivadas (3)'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Fora do saldo, com histórico preservado.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Mostrar')).toBeInTheDocument()
    expect(container.querySelector('details')?.hasAttribute('open')).toBe(
      false,
    )
  })

  it('exposes an aria-label on the section when given', () => {
    const { container } = render(
      <ArchivedSection
        ariaLabel="Movimentações arquivadas"
        label="Movimentações arquivadas"
        count={1}
        hint="hint"
      >
        <p>conteúdo</p>
      </ArchivedSection>,
    )

    expect(
      container.querySelector('section')?.getAttribute('aria-label'),
    ).toBe('Movimentações arquivadas')
  })

  it('toggles the section via the summary and flips Mostrar/Ocultar', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <ArchivedSection label="Fontes arquivadas" count={2} hint="hint">
        <p>conteúdo da seção</p>
      </ArchivedSection>,
    )

    const summary = screen
      .getByText('Mostrar')
      .closest('summary') as HTMLElement
    await user.click(summary)

    expect(container.querySelector('details')?.hasAttribute('open')).toBe(true)
    expect(screen.getByText('Ocultar')).toBeInTheDocument()
    expect(screen.getByText('conteúdo da seção')).toBeInTheDocument()
  })
})
