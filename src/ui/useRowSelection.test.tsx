import { render, screen, fireEvent } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { useRowSelection } from './useRowSelection'

interface Row {
  id: string
  label: string
}

function makeRow(id: string): Row {
  return { id, label: `Linha ${id}` }
}

/** Harness que expõe o comportamento público do hook via DOM. */
function RowSelectionHarness({
  rows,
  pageRows,
  getId,
  selectionResetKey,
}: {
  rows: readonly Row[]
  pageRows?: readonly Row[]
  getId: (row: Row) => string
  selectionResetKey?: number
}) {
  const result = useRowSelection<Row>({
    rows,
    pageRows: pageRows ?? rows,
    getId,
    selectionResetKey,
  })

  const page = pageRows ?? rows

  return (
    <div>
      <input
        ref={result.headerCheckboxRef}
        type="checkbox"
        checked={result.allPageSelected}
        onChange={result.handleHeaderCheckboxChange}
        data-testid="header-checkbox"
        aria-label="Selecionar todas da página"
      />
      {page.map((row) => (
        <input
          key={getId(row)}
          type="checkbox"
          checked={result.selectedIds.has(getId(row))}
          onChange={() => result.toggleSelection(getId(row))}
          data-testid={`row-${getId(row)}`}
          aria-label={`Selecionar ${getId(row)}`}
        />
      ))}
      <button
        type="button"
        data-testid="clear-selection"
        onClick={result.clearSelection}
      >
        Limpar seleção
      </button>
      <div data-testid="selected-count">{result.selectedCount}</div>
      <div data-testid="anchor-id">{result.anchorId ?? '—'}</div>
    </div>
  )
}

function mount(props: Parameters<typeof RowSelectionHarness>[0]) {
  return render(<RowSelectionHarness {...props} />)
}

const baseRows = [makeRow('a'), makeRow('b'), makeRow('c')]

describe('useRowSelection', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('começa sem seleção, âncora nula e cabeçalho desmarcado e não indeterminado', () => {
    mount({ rows: baseRows, pageRows: baseRows, getId: (r) => r.id })

    const checkbox = screen.getByTestId('header-checkbox') as HTMLInputElement
    expect(checkbox.checked).toBe(false)
    expect(checkbox.indeterminate).toBe(false)
    expect(screen.getByTestId('selected-count')).toHaveTextContent('0')
    expect(screen.getByTestId('anchor-id')).toHaveTextContent('—')
  })

  it('toggleSelection adiciona um id, remove ao acionar de novo e define a âncora', () => {
    mount({ rows: baseRows, pageRows: baseRows, getId: (r) => r.id })

    fireEvent.click(screen.getByTestId('row-a'))
    expect(screen.getByTestId('selected-count')).toHaveTextContent('1')
    expect(screen.getByTestId('anchor-id')).toHaveTextContent('a')

    fireEvent.click(screen.getByTestId('row-a'))
    expect(screen.getByTestId('selected-count')).toHaveTextContent('0')
    expect(screen.getByTestId('anchor-id')).toHaveTextContent('a')
  })

  it('clearSelection zera a seleção e a âncora', () => {
    mount({ rows: baseRows, pageRows: baseRows, getId: (r) => r.id })

    fireEvent.click(screen.getByTestId('row-a'))
    fireEvent.click(screen.getByTestId('row-b'))
    expect(screen.getByTestId('selected-count')).toHaveTextContent('2')

    fireEvent.click(screen.getByTestId('clear-selection'))
    expect(screen.getByTestId('selected-count')).toHaveTextContent('0')
    expect(screen.getByTestId('anchor-id')).toHaveTextContent('—')
  })

  it('cabeçalho marcado quando todas as linhas da página estão selecionadas', () => {
    mount({ rows: baseRows, pageRows: baseRows, getId: (r) => r.id })

    fireEvent.click(screen.getByTestId('row-a'))
    fireEvent.click(screen.getByTestId('row-b'))
    fireEvent.click(screen.getByTestId('row-c'))

    const checkbox = screen.getByTestId('header-checkbox') as HTMLInputElement
    expect(checkbox.checked).toBe(true)
    expect(checkbox.indeterminate).toBe(false)
  })

  it('cabeçalho indeterminado quando apenas parte da página está selecionada', () => {
    mount({ rows: baseRows, pageRows: baseRows, getId: (r) => r.id })

    fireEvent.click(screen.getByTestId('row-a'))

    const checkbox = screen.getByTestId('header-checkbox') as HTMLInputElement
    expect(checkbox.checked).toBe(false)
    expect(checkbox.indeterminate).toBe(true)
  })

  it('cabeçalho desmarcado quando nada da página está selecionado', () => {
    mount({ rows: baseRows, pageRows: baseRows, getId: (r) => r.id })

    const checkbox = screen.getByTestId('header-checkbox') as HTMLInputElement
    expect(checkbox.checked).toBe(false)
    expect(checkbox.indeterminate).toBe(false)
  })

  it('handleHeaderCheckboxChange seleciona todas as linhas da página e depois as desmarca', () => {
    mount({ rows: baseRows, pageRows: baseRows, getId: (r) => r.id })

    fireEvent.click(screen.getByTestId('header-checkbox'))
    expect(screen.getByTestId('selected-count')).toHaveTextContent('3')

    fireEvent.click(screen.getByTestId('header-checkbox'))
    expect(screen.getByTestId('selected-count')).toHaveTextContent('0')
  })

  it('pruning remove ids selecionados que saem da lista ativa (refetch)', () => {
    const { rerender } = mount({
      rows: baseRows,
      pageRows: baseRows,
      getId: (r) => r.id,
    })

    fireEvent.click(screen.getByTestId('row-a'))
    fireEvent.click(screen.getByTestId('row-b'))
    expect(screen.getByTestId('selected-count')).toHaveTextContent('2')

    // O 'b' some da lista ativa na próxima renderização (refetch removeu).
    rerender(
      <RowSelectionHarness
        rows={[makeRow('a'), makeRow('c')]}
        pageRows={[makeRow('a'), makeRow('c')]}
        getId={(r) => r.id}
      />,
    )

    expect(screen.getByTestId('selected-count')).toHaveTextContent('1')
    expect(screen.queryByTestId('row-b')).not.toBeInTheDocument()
  })

  it('pruning limpa a âncora quando ela sai da lista ativa', () => {
    const { rerender } = mount({
      rows: baseRows,
      pageRows: baseRows,
      getId: (r) => r.id,
    })

    fireEvent.click(screen.getByTestId('row-a'))
    expect(screen.getByTestId('anchor-id')).toHaveTextContent('a')

    rerender(
      <RowSelectionHarness
        rows={[makeRow('b'), makeRow('c')]}
        pageRows={[makeRow('b'), makeRow('c')]}
        getId={(r) => r.id}
      />,
    )

    expect(screen.getByTestId('anchor-id')).toHaveTextContent('—')
  })

  it('selectionResetKey limpa a seleção ao mudar (ação concluída)', () => {
    const { rerender } = mount({
      rows: baseRows,
      pageRows: baseRows,
      getId: (r) => r.id,
      selectionResetKey: 0,
    })

    fireEvent.click(screen.getByTestId('row-a'))
    fireEvent.click(screen.getByTestId('row-b'))
    expect(screen.getByTestId('selected-count')).toHaveTextContent('2')

    rerender(
      <RowSelectionHarness
        rows={baseRows}
        pageRows={baseRows}
        getId={(r) => r.id}
        selectionResetKey={1}
      />,
    )

    expect(screen.getByTestId('selected-count')).toHaveTextContent('0')
    expect(screen.getByTestId('anchor-id')).toHaveTextContent('—')
  })

  it('cabeçalho reflete apenas a página atual mesmo com seleção em outra página', () => {
    const rowA = makeRow('a')
    const rowB = makeRow('b')
    const rowC = makeRow('c')
    const rowD = makeRow('d')
    const allRows = [rowA, rowB, rowC, rowD]
    const { rerender } = mount({
      rows: allRows,
      pageRows: [rowA, rowB],
      getId: (r) => r.id,
    })

    // Seleciona na página 1...
    fireEvent.click(screen.getByTestId('row-a'))
    fireEvent.click(screen.getByTestId('row-b'))
    expect(
      (screen.getByTestId('header-checkbox') as HTMLInputElement).checked,
    ).toBe(true)

    // ...e muda para a página 2: seleção persiste, mas o cabeçalho volta a
    // desmarcado (nenhuma linha desta página está selecionada).
    rerender(
      <RowSelectionHarness
        rows={allRows}
        pageRows={[rowC, rowD]}
        getId={(r) => r.id}
      />,
    )
    expect(screen.getByTestId('selected-count')).toHaveTextContent('2')
    const checkboxPagina2 = screen.getByTestId(
      'header-checkbox',
    ) as HTMLInputElement
    expect(checkboxPagina2.checked).toBe(false)
    expect(checkboxPagina2.indeterminate).toBe(false)

    // Uma linha da página 2: cabeçalho fica indeterminado.
    fireEvent.click(screen.getByTestId('row-c'))
    expect(
      (screen.getByTestId('header-checkbox') as HTMLInputElement).indeterminate,
    ).toBe(true)
    expect(screen.getByTestId('selected-count')).toHaveTextContent('3')
  })

  it('três instâncias independentes não compartilham estado', () => {
    const { container: first } = mount({
      rows: [makeRow('a'), makeRow('b')],
      getId: (r) => r.id,
    })
    const { container: second } = mount({
      rows: [makeRow('x'), makeRow('y')],
      getId: (r) => r.id,
    })
    const { container: third } = mount({
      rows: [makeRow('k')],
      getId: (r) => r.id,
    })

    fireEvent.click(
      first.querySelector('[data-testid="row-a"]') as HTMLInputElement,
    )
    fireEvent.click(
      second.querySelector('[data-testid="row-y"]') as HTMLInputElement,
    )

    expect(
      first.querySelector('[data-testid="selected-count"]'),
    ).toHaveTextContent('1')
    expect(
      second.querySelector('[data-testid="selected-count"]'),
    ).toHaveTextContent('1')
    expect(
      third.querySelector('[data-testid="selected-count"]'),
    ).toHaveTextContent('0')

    // Limpar em uma não afeta as outras.
    fireEvent.click(
      first.querySelector(
        '[data-testid="clear-selection"]',
      ) as HTMLButtonElement,
    )
    expect(
      first.querySelector('[data-testid="selected-count"]'),
    ).toHaveTextContent('0')
    expect(
      second.querySelector('[data-testid="selected-count"]'),
    ).toHaveTextContent('1')

    first.remove()
    second.remove()
    third.remove()
  })
})
