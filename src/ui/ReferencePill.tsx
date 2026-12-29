import { InfoPopover } from './InfoPopover'
import { REFERENCE_KIND_INFO, type ReferenceKind } from './referenceKind'

const PILL_BASE_CLASS =
  'inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ring-1 ring-inset'

/**
 * Pastel pill with the type sigla (FNT/REC/ENV). Hovering (after a short
 * pause) or clicking opens the same help callout in every tab: the term in
 * full plus its glossary definition. With `interactive={false}`, renders a
 * static pill for use inside another control (sort header, filter label).
 */
export function ReferencePill({
  kind,
  interactive = true,
}: {
  kind: ReferenceKind
  interactive?: boolean
}) {
  const info = REFERENCE_KIND_INFO[kind]
  const pillClassName = `${PILL_BASE_CLASS} ${info.pillClassName}`

  if (!interactive) {
    return (
      <span className={pillClassName} title={info.term}>
        {kind}
      </span>
    )
  }

  return (
    <InfoPopover
      label={`O que significa ${kind}`}
      triggerClassName={`${pillClassName} transition hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 dark:focus-visible:ring-[#38BDF8]`}
      trigger={kind}
    >
      <p>
        <strong className="font-semibold">{info.term}</strong>: {info.help}
      </p>
    </InfoPopover>
  )
}
