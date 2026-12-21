import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { formatBRL } from '../domain/money'
import {
  ProgressListSection,
  type ProgressListItem,
} from './ProgressListSection'

const brl = (cents: number) => formatBRL(cents).replace(/\u00a0/g, ' ')

const baseItems: ProgressListItem[] = [
  { id: 'a', name: 'Alpha', planned: 100_000, realized: 60_000 },
  { id: 'b', name: 'Beta', planned: 200_000, realized: 220_000 }, // acima
  { id: 'c', name: 'Gamma', planned: 0, realized: 0 }, // previsto zerado
  { id: 'd', name: 'Delta', planned: 50_000, realized: 25_000 },
]

const baseTotals = {
  planned: baseItems.reduce((total, item) => total + item.planned, 0),
  realized: baseItems.reduce((total, item) => total + item.realized, 0),
}

const pagedItems: ProgressListItem[] = Array.from(
  { length: 15 },
  (_, index) => ({
    id: `i${index + 1}`,
    name: `Item ${String(index + 1).padStart(2, '0')}`,
    planned: 10_000,
    realized: 5_000,
  }),
)

interface RenderOverrides {
  title?: string
  subtitle?: string
  totals?: { planned: number; realized: number }
  realizedLabel?: string
  items?: ProgressListItem[]
  emptyMessage?: string
}

function renderSection(overrides: RenderOverrides = {}) {
  const props = {
    title: 'Receitas',
    subtitle: 'Planejado vs. realizado de cada receita no período.',
    totals: baseTotals,
    realizedLabel: 'Realizado',
    items: baseItems,
    emptyMessage: 'Nenhuma receita cadastrada',
    ...overrides,
  }
  return render(<ProgressListSection {...props} />)
}

describe('ProgressListSection', () => {
  it('renders the column header with subtitle and the totalizer of the whole set', () => {
    renderSection()

    expect(
      screen.getByRole('heading', { name: 'Receitas' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Planejado vs. realizado de cada receita no período.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        `Previsto ${brl(baseTotals.planned)} · Realizado ${brl(baseTotals.realized)}`,
      ),
    ).toBeInTheDocument()
  })

  it('renders every item with a progress bar, including zero-planned ones', () => {
    renderSection()

    for (const name of ['Alpha', 'Beta', 'Gamma', 'Delta']) {
      expect(screen.getByText(name)).toBeInTheDocument()
    }
    expect(screen.getAllByRole('progressbar')).toHaveLength(4)
  })

  it('calcula percentuais, limita a barra a 100% e exibe detalhe "realizado de previsto"', () => {
    renderSection()

    // Ordem pt-BR: Alpha (60%), Beta (110%), Delta (50%), Gamma (—)
    const bars = screen.getAllByRole('progressbar')
    expect(bars[0]).toHaveAttribute('aria-valuetext', '60,0%')
    expect(bars[1]).toHaveAttribute('aria-valuetext', '110,0%')
    // Barra limitada a 100%
    expect((bars[1]!.firstElementChild as HTMLElement).style.width).toBe('100%')
    expect(bars[2]).toHaveAttribute('aria-valuetext', '50,0%')
    expect(bars[3]).toHaveAttribute('aria-valuetext', '—')

    // Detalhe em texto continua visível
    const alpha = screen.getByText('Alpha').closest('li')!
    expect(alpha).toHaveTextContent(`${brl(60_000)} de ${brl(100_000)}`)
  })

  it('usa escala única para Envelopes e marca estouro em rosa (Estourou)', () => {
    renderSection({
      title: 'Envelopes',
      subtitle: 'Planejado vs. gasto efetivo de cada envelope no período.',
      realizedLabel: 'Gasto',
    })

    const bars = screen.getAllByRole('progressbar')
    // Alpha 60% -> neutro (slate); Beta 110% -> rose (Estouro); Delta 50% -> neutro
    expect(bars[0]!.firstElementChild).toHaveClass('bg-slate-400')
    expect(bars[1]!.firstElementChild).toHaveClass('bg-rose-600')
    expect(bars[2]!.firstElementChild).toHaveClass('bg-slate-400')

    const beta = screen.getByText('Beta').closest('li')!
    expect(within(beta as HTMLElement).getByText('Estourou')).toHaveClass(
      'text-rose-600',
    )
    expect(
      within(beta as HTMLElement).queryByText('Excedente'),
    ).not.toBeInTheDocument()
  })

  it('usa escala única para Receitas e marca excedente em esmeralda escuro (Excedente)', () => {
    renderSection()

    const bars = screen.getAllByRole('progressbar')
    expect(bars[0]!.firstElementChild).toHaveClass('bg-slate-400') // 60% neutro
    expect(bars[1]!.firstElementChild).toHaveClass('bg-emerald-700') // 110% excedente
    expect(bars[2]!.firstElementChild).toHaveClass('bg-slate-400') // 50% neutro

    const beta = screen.getByText('Beta').closest('li')!
    expect(within(beta as HTMLElement).getByText('Excedente')).toHaveClass(
      'text-emerald-700',
    )
    expect(
      within(beta as HTMLElement).queryByText('Estourou'),
    ).not.toBeInTheDocument()
  })

  it('marca Excedente quando realizado é exatamente igual ao previsto', () => {
    renderSection({
      items: [{ id: 'x', name: 'Igual', planned: 10_000, realized: 10_000 }],
      totals: { planned: 10_000, realized: 10_000 },
    })

    expect(screen.getByText('100,0%')).toHaveClass('text-emerald-700')
    const row = screen.getByText('Igual').closest('li')!
    expect(within(row as HTMLElement).getByText('Excedente')).toHaveClass(
      'text-emerald-700',
    )
    const value = within(row as HTMLElement).getByText(
      `${brl(10_000)} de ${brl(10_000)}`,
    )
    expect(value).toHaveClass('text-emerald-700')
  })

  it('trata previsto zero com realizado > 0 como 100,0%+ e sem marcador', () => {
    renderSection({
      items: [{ id: 'x', name: 'Extra', planned: 0, realized: 10_000 }],
      totals: { planned: 0, realized: 10_000 },
    })

    expect(screen.getByText('100,0%+')).toHaveClass('text-emerald-700')
    const row = screen.getByText('Extra').closest('li')!
    expect(
      within(row as HTMLElement).queryByText(/Estourou|Excedente/),
    ).not.toBeInTheDocument()
  })

  it('previsto zero e realizado zero exibe "—" discreto', () => {
    renderSection({
      title: 'Envelopes',
      subtitle: 'Planejado vs. gasto efetivo de cada envelope no período.',
      realizedLabel: 'Gasto',
      items: [{ id: 'x', name: 'Sem teto', planned: 0, realized: 0 }],
      totals: { planned: 0, realized: 0 },
    })

    expect(screen.getByText('—')).toHaveClass('text-slate-500')
  })

  it('shows the empty message when the list is empty', () => {
    renderSection({ items: [], totals: { planned: 0, realized: 0 } })

    expect(screen.getByRole('status').textContent).toBe(
      'Nenhuma receita cadastrada',
    )
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(screen.queryByText(/Mostrando/)).not.toBeInTheDocument()
  })

  it('exibe a lista em altura natural, sem rolagem interna (decisão #31)', () => {
    renderSection()

    const list = screen.getByRole('list')
    expect(list).not.toHaveClass('max-h-[48rem]')
    expect(list).not.toHaveClass('overflow-y-auto')
  })

  it('pagina a lista em 10 itens por página com a faixa compacta', async () => {
    const items: ProgressListItem[] = Array.from(
      { length: 15 },
      (_, index) => ({
        id: `i${index + 1}`,
        name: `Item ${String(index + 1).padStart(2, '0')}`,
        planned: 10_000,
        realized: 5_000,
      }),
    )
    renderSection({ items, totals: { planned: 150_000, realized: 75_000 } })

    expect(screen.getAllByRole('listitem')).toHaveLength(10)
    expect(screen.getByText('Mostrando 1–10 de 15')).toBeInTheDocument()

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Página 2' }))

    expect(screen.getAllByRole('listitem')).toHaveLength(5)
    expect(screen.getByText('Mostrando 11–15 de 15')).toBeInTheDocument()
    expect(screen.getByText('Item 15')).toBeInTheDocument()
  })

  it('mostra a faixa "Mostrando" sem navegação numerada quando há 10 itens ou menos', () => {
    const items: ProgressListItem[] = Array.from(
      { length: 10 },
      (_, index) => ({
        id: `i${index + 1}`,
        name: `Item ${index + 1}`,
        planned: 10_000,
        realized: 5_000,
      }),
    )
    renderSection({ items, totals: { planned: 100_000, realized: 50_000 } })

    expect(screen.getByText('Mostrando 1–10 de 10')).toBeInTheDocument()
    expect(screen.queryByRole('nav')).not.toBeInTheDocument()
  })

  it('mantém o marcador visível fora do nome truncado', () => {
    renderSection({
      title: 'Envelopes',
      subtitle: 'Planejado vs. gasto efetivo de cada envelope no período.',
      realizedLabel: 'Gasto',
      items: [
        {
          id: 'x',
          name: 'Plano de Saúde (Rita, Sara e Débora)',
          planned: 100_000,
          realized: 150_000,
        },
      ],
      totals: { planned: 100_000, realized: 150_000 },
    })

    const name = screen.getByText('Plano de Saúde (Rita, Sara e Débora)')
    const marker = screen.getByText('Estourou')
    expect(marker).toBeInTheDocument()
    // O marcador é sibling do span truncado, não descendente dele: um nome
    // elipsado nunca corta o marcador.
    expect(name.contains(marker)).toBe(false)
  })

  it('alinha o valor à direita na linha da coluna', () => {
    renderSection()

    const value = screen.getByText(`${brl(60_000)} de ${brl(100_000)}`)
    expect(value).toHaveClass('ml-auto', 'whitespace-nowrap', 'tabular-nums')
  })

  it('recolher a coluna oculta a lista e a faixa; tÃ­tulo, subtÃ­tulo e totalizador permanecem visÃ­veis', async () => {
    renderSection({
      items: pagedItems,
      totals: { planned: 150_000, realized: 75_000 },
    })

    const user = userEvent.setup()
    const toggle = screen.getByRole('button', { name: 'Receitas' })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')

    await user.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(document.getElementById('progress-receitas-list')).toHaveAttribute(
      'hidden',
    )
    expect(screen.getByText('Mostrando 1–10 de 15')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Receitas' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Planejado vs. realizado de cada receita no período.'),
    ).toBeInTheDocument()
    expect(
      screen.getByText(`Previsto ${brl(150_000)} · Realizado ${brl(75_000)}`),
    ).toBeInTheDocument()
  })

  it('recolher e reabrir a coluna preservam a página atual', async () => {
    renderSection({
      items: pagedItems,
      totals: { planned: 150_000, realized: 75_000 },
    })

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Página 2' }))
    expect(screen.getByText('Mostrando 11–15 de 15')).toBeInTheDocument()

    const toggle = screen.getByRole('button', { name: 'Receitas' })
    await user.click(toggle)
    expect(document.getElementById('progress-receitas-list')).toHaveAttribute(
      'hidden',
    )

    // Reabrir: volta à última página
    await user.click(toggle)
    expect(
      document.getElementById('progress-receitas-list'),
    ).not.toHaveAttribute('hidden')
    expect(screen.getByText('Mostrando 11–15 de 15')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Página 2' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('não renderiza o controle de recolher quando a lista está vazia', () => {
    renderSection({ items: [], totals: { planned: 0, realized: 0 } })

    expect(screen.getByRole('status').textContent).toBe(
      'Nenhuma receita cadastrada',
    )
    expect(
      screen.queryByRole('button', { name: 'Receitas' }),
    ).not.toBeInTheDocument()
    expect(document.getElementById('progress-receitas-list')).toBeNull()
  })
})
