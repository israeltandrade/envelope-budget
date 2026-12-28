import {
  TOOLBOX_NOTE_MAX_LENGTH,
  type ToolboxNote,
} from '../domain/toolbox-note'
import type { ToolboxNoteRepository } from './ports'

/**
 * Seam A: application service for the persistent Toolbox notes (ADR-0013,
 * Decisão #37). Owns the note rules and delegates storage to the
 * `ToolboxNoteRepository` port (Dexie in Seam C, in-memory in tests):
 *
 * - normalizes the body: trims the ends while preserving internal newlines,
 *   then caps it at {@link TOOLBOX_NOTE_MAX_LENGTH};
 * - discards empties: a body that is empty/whitespace after normalization
 *   removes the row instead of storing a blank record;
 * - last-write-wins: `set` is an idempotent upsert with no version guard
 *   (local-first, single user).
 */
export class ToolboxNotesService {
  constructor(private readonly notes: ToolboxNoteRepository) {}

  /** The stored note text for a key; `''` when no note exists. */
  async get(key: string): Promise<string> {
    const note = await this.notes.get(key)
    return note?.text ?? ''
  }

  /** The raw notes (for backup and advanced surfaces). */
  async listAll(): Promise<ToolboxNote[]> {
    return this.notes.listAll()
  }

  /**
   * Persist a note body under `key`. Normalizes (trim + cap) and discards
   * empties; otherwise upserts. Resolves the (possibly trimmed/capped) text
   * that was stored, or `null` when the body was discarded as empty.
   */
  async set(key: string, text: string): Promise<string | null> {
    const normalized = text.trim().slice(0, TOOLBOX_NOTE_MAX_LENGTH)
    if (normalized === '') {
      await this.notes.remove(key)
      return null
    }

    await this.notes.save({ key, text: normalized })
    return normalized
  }

  /** Remove a note outright. */
  async remove(key: string): Promise<void> {
    await this.notes.remove(key)
  }
}
