import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { Disclosure } from './Disclosure'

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

  it('keeps the header action outside the summary, reachable when collapsed', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <Disclosure
        title="Fontes de Saldo"
        action={<button type="button">Nova Fonte</button>}
      >
        conteúdo
      </Disclosure>,
    )

    const details = container.querySelector('details') as HTMLDetailsElement
    await user.click(screen.getByText('Ocultar'))

    expect(details).not.toHaveAttribute('open')
    expect(
      screen.getByRole('button', { name: 'Nova Fonte' }),
    ).toBeInTheDocument()
    expect(
      container
        .querySelector('summary')
        ?.contains(screen.getByRole('button', { name: 'Nova Fonte' })),
    ).toBe(false)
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
})
