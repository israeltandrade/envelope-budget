/** Best-effort unique id for new records in the local-first app. */
export function generateDefaultId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random()}`
  )
}
