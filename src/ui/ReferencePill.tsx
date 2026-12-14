import { InfoPopover } from './InfoPopover'
import { REFERENCE_KIND_INFO, type ReferenceKind } from './referenceKind'

/**
 * Pastel pill with the type sigla (FNT/REC/ENV). Hovering (after a short
 * pause) or clicking opens the same help callout in every tab: the term in
 * full plus its glossary definition.
 */
export function ReferencePill({ kind }: { kind: ReferenceKind }) {
  const info = REFERENCE_KIND_INFO[kind]

  return (
    <InfoPopover
      label={`O que significa ${kind}`}
      triggerClassName={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ring-1 ring-inset transition hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 ${info.pillClassName}`}
      trigger={kind}
    >
      <p>
        <strong className="font-semibold">{info.term}</strong>: {info.help}
      </p>
    </InfoPopover>
  )
}
