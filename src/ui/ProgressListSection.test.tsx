import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ProgressListSection } from './ProgressListSection'
import { formatBRL } from '../domain/money'

const brl = (cents: number) => formatBRL(cents).replace(/\u00a0/g, ' ')

describe('ProgressListSection', () => {
  const baseItems = [
    { id: 'a', name: 'Alpha', planned: 100_000, realized: 60_000 },
    { id: 'b', name: 'Beta', planned: 200_000, realized: 220_000 }, // over
    { id: 'c', name: 'Gamma', planned: 0, realized: 0 }, // zero planned -> hidden by default
    { id: 'd', name: 'Delta', planned: 50_000, realized: 25_000 },
  ]

  it('renders list with progress bars for each item', () => {
    render(
      <ProgressListSection
        title="Receitas"
        items={baseItems}
        hideZeroPlanned={true}
        emptyMessage="Nenhuma receita cadastrada"
      />,
    )

    expect(screen.getByText('Alpha')).toBeInTheDocument()
    expect(screen.getByText('Beta')).toBeInTheDocument()
    expect(screen.getByText('Delta')).toBeInTheDocument()
    expect(screen.queryByText('Gamma')).not.toBeInTheDocument() // hidden
    expect(screen.getAllByRole('progressbar')).toHaveLength(3)
  })

  it('calcula percentuais, limita a barra a 100% e exibe detalhe "realizado de previsto"', () => {
    render(
      <ProgressListSection
        title="Envelopes"
        items={baseItems}
        hideZeroPlanned={true}
        emptyMessage="Nenhum envelope"
      />,
    )

    // Alpha: 60/100 = 60%; Beta: 220/200 = 110% (over); Delta: 25/50 = 50%
    const bars = screen.getAllByRole('progressbar')
    expect(bars).toHaveLength(3)
    expect(bars[0]).toHaveAttribute('aria-valuetext', '60,0%')
    expect(bars[1]).toHaveAttribute('aria-valuetext', '110,0%')
    // Barra limitada a 100%
    expect((bars[1]!.firstElementChild as HTMLElement).style.width).toBe('100%')
    expect(bars[2]).toHaveAttribute('aria-valuetext', '50,0%')

    // Detalhe em texto continua visível
    const alpha = screen.getByText('Alpha').closest('li')!
    expect(alpha).toHaveTextContent(`${brl(60_000)} de ${brl(100_000)}`)
  })

  it('usa escala única para Envelopes e marca estouro em rosa', () => {
    render(
      <ProgressListSection
        title="Envelopes"
        items={baseItems}
        hideZeroPlanned={true}
        emptyMessage="Nenhum envelope"
      />,
    )

    const bars = screen.getAllByRole('progressbar')
    // Alpha 60% -> amber (50–75)
    expect(bars[0]!.firstElementChild).toHaveClass('bg-amber-500')
    // Beta 110% -> rose (Estouro)
    expect(bars[1]!.firstElementChild).toHaveClass('bg-rose-600')
    // Delta 50% -> amber
    expect(bars[2]!.firstElementChild).toHaveClass('bg-amber-500')

    const beta = screen.getByText('Beta').closest('li')!
    expect(
      within(beta as HTMLElement).getByText('(acima do orçamento)'),
    ).toHaveClass('text-rose-600')
  })

  it('usa escala única para Receitas e marca excedente em esmeralda escuro', () => {
    render(
      <ProgressListSection
        title="Receitas"
        items={baseItems}
        hideZeroPlanned={true}
        emptyMessage="Nenhuma receita"
      />,
    )

    const bars = screen.getAllByRole('progressbar')
    expect(bars[0]!.firstElementChild).toHaveClass('bg-amber-500') // 60% amber
    expect(bars[1]!.firstElementChild).toHaveClass('bg-emerald-700') // 110% excedente
    expect(bars[2]!.firstElementChild).toHaveClass('bg-amber-500') // 50% amber

    const beta = screen.getByText('Beta').closest('li')!
    expect(
      within(beta as HTMLElement).getByText('(acima do previsto)'),
    ).toHaveClass('text-emerald-700')
  })

  it('não marca excedente quando realizado é exatamente igual ao previsto', () => {
    render(
      <ProgressListSection
        title="Receitas"
        items={[{ id: 'x', name: 'Igual', planned: 10_000, realized: 10_000 }]}
        hideZeroPlanned={false}
        emptyMessage="Nenhuma receita"
      />,
    )

    expect(screen.getByText('100,0%')).toHaveClass('text-emerald-700')
    expect(screen.queryByText('(acima do previsto)')).not.toBeInTheDocument()
  })

  it('trata previsto zero com realizado > 0 como 100,0%+', () => {
    render(
      <ProgressListSection
        title="Receitas"
        items={[{ id: 'x', name: 'Extra', planned: 0, realized: 10_000 }]}
        hideZeroPlanned={false}
        emptyMessage="Nenhuma receita"
      />,
    )

    expect(screen.getByText('100,0%+')).toHaveClass('text-emerald-700')
    expect(screen.queryByText(/(acima do previsto)/)).not.toBeInTheDocument()
  })

  it('previsto zero e realizado zero exibe "—" discreto', () => {
    render(
      <ProgressListSection
        title="Envelopes"
        items={[{ id: 'x', name: 'Sem teto', planned: 0, realized: 0 }]}
        hideZeroPlanned={false}
        emptyMessage="Nenhum envelope"
      />,
    )

    expect(screen.getByText('—')).toHaveClass('text-slate-500')
  })

  it('shows empty message when all items hidden', () => {
    const zeroItems = [
      { id: 'a', name: 'Alpha', planned: 0, realized: 0 },
      { id: 'b', name: 'Beta', planned: 0, realized: 10_000 },
    ]
    render(
      <ProgressListSection
        title="Envelopes"
        items={zeroItems}
        hideZeroPlanned={true}
        emptyMessage="Nenhum envelope"
      />,
    )

    expect(screen.getByText('Nenhum envelope')).toBeInTheDocument()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
  })

  it('shows zero-planned items when hideZeroPlanned=false', () => {
    render(
      <ProgressListSection
        title="Envelopes"
        items={baseItems}
        hideZeroPlanned={false}
        emptyMessage="Nenhum envelope"
      />,
    )

    expect(screen.getByText('Gamma')).toBeInTheDocument()
    expect(screen.getAllByRole('progressbar')).toHaveLength(4)
  })

  it('orders items by name pt-BR', () => {
    const unordered = [
      { id: 'c', name: 'Gama', planned: 100_000, realized: 50_000 },
      { id: 'a', name: 'Alpha', planned: 100_000, realized: 50_000 },
      { id: 'b', name: 'Beta', planned: 100_000, realized: 50_000 },
    ]
    render(
      <ProgressListSection
        title="Teste"
        items={unordered}
        hideZeroPlanned={true}
        emptyMessage="Vazio"
      />,
    )

    const items = screen.getAllByRole('listitem')
    const names = items.map(
      (item) => within(item).getByText(/Alpha|Beta|Gama/).textContent,
    )
    expect(names[0]).toContain('Alpha')
    expect(names[1]).toContain('Beta')
    expect(names[2]).toContain('Gama')
  })

  it('applies max-height 48rem and overflow scroll', () => {
    render(
      <ProgressListSection
        title="Envelopes"
        items={baseItems}
        hideZeroPlanned={true}
        emptyMessage="Nenhum envelope"
      />,
    )

    const list = screen.getByRole('list')
    expect(list).toHaveClass('max-h-[48rem]')
    expect(list).toHaveClass('overflow-y-auto')
  })
})
