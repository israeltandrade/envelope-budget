/** The three reference kinds shown as siglas, in the canonical display order. */
export type ReferenceKind = 'FNT' | 'REC' | 'ENV'

export const REFERENCE_KIND_ORDER: readonly ReferenceKind[] = [
  'FNT',
  'REC',
  'ENV',
]

export interface ReferenceKindInfo {
  /** Name in full, shown in bold in the help popover. */
  term: string
  /** Glossary-derived help sentence. */
  help: string
  /** Pastel pill classes, one step stronger than the summary-card tints. */
  pillClassName: string
}

export const REFERENCE_KIND_INFO: Record<ReferenceKind, ReferenceKindInfo> = {
  FNT: {
    term: 'Fonte de Saldo',
    help: 'onde o dinheiro está custodiado — banco, carteira ou reserva.',
    pillClassName:
      'bg-sky-100 text-sky-800 ring-sky-200 dark:bg-[#38BDF8]/10 dark:text-[#38BDF8] dark:ring-[#38BDF8]/40',
  },
  REC: {
    term: 'Receita',
    help: 'origem prevista de entrada de recursos, como salário ou vendas.',
    pillClassName:
      'bg-emerald-100 text-emerald-800 ring-emerald-200 dark:bg-[#34D399]/10 dark:text-[#34D399] dark:ring-[#34D399]/40',
  },
  ENV: {
    term: 'Envelope',
    help: 'teto de gasto planejado por categoria.',
    pillClassName:
      'bg-rose-100 text-rose-800 ring-rose-200 dark:bg-[#FB7185]/10 dark:text-[#FB7185] dark:ring-[#FB7185]/40',
  },
}

/** Sort rank matching the FNT/REC/ENV column order. */
export function referenceKindRank(kind: ReferenceKind): number {
  return REFERENCE_KIND_ORDER.indexOf(kind)
}
