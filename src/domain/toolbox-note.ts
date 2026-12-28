/** Context kinds of a Toolbox note (global / per-tab / per-section). */
export type ToolboxNoteKind = 'general' | 'tab' | 'section'

/**
 * A Toolbox note: a durable free-text scratchpad keyed to a context
 * (global / per-tab / per-section). The note `kind` is derived from the
 * canonical `key`; no separate kind or timestamp fields are stored.
 * (ADR-0013, Decisão #37.)
 */
export interface ToolboxNote {
  key: string
  text: string
}

/** Maximum number of characters a note body may hold. */
export const TOOLBOX_NOTE_MAX_LENGTH = 2000
