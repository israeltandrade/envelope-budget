import { render } from '@testing-library/react'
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
})
