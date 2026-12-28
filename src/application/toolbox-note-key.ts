import type { ToolboxNoteKind } from '../domain/toolbox-note'

export type { ToolboxNoteKind }

/**
 * Canonical note key (ADR-0013, Decisão #37). Single source of truth for the
 * identity of a Toolbox note, shared by the UI, the service and the backup.
 *
 * A section is always scoped to its tab so keys never collide across tabs and
 * never collide with the scrollspy id (which uses only the section id) or with
 * labels. When there is no active section the section key is `null` — there is
 * no canonical key to write to.
 */
export function resolveToolboxNoteKey(
  kind: ToolboxNoteKind,
  tabId: string,
  sectionId?: string | null,
): string | null {
  switch (kind) {
    case 'general':
      return 'general'
    case 'tab':
      return `tab/${tabId}`
    case 'section':
      if (sectionId === null || sectionId === undefined || sectionId === '') {
        return null
      }
      return `section/${tabId}/${sectionId}`
  }
}
