export interface DownloadOptions {
  filename: string
  content: string
  mimeType: string
}

/** How the browser delivered the file: confirmed picker vs unconfirmable anchor fallback. */
export type DownloadMethod = 'picker' | 'anchor'

/**
 * Injected download edge. `downloadTextFile` resolves to the delivery method;
 * tests may mock it as a plain async function that resolves without a value,
 * which is treated as `'picker'` by {@link downloadMethodOf}.
 */
export type DownloadFn = (
  options: DownloadOptions,
) =>
  | DownloadMethod
  | undefined
  | Promise<DownloadMethod | undefined>
  | Promise<void>

/** Normalizes an injected download result; only an explicit `'anchor'` falls back. */
export function downloadMethodOf(result: unknown): DownloadMethod {
  return result === 'anchor' ? 'anchor' : 'picker'
}

export class DownloadCancelledError extends Error {
  constructor() {
    super('Download cancelado pelo usuário.')
    this.name = 'DownloadCancelledError'
  }
}

interface SaveFilePickerWindow {
  showSaveFilePicker?: (options?: {
    suggestedName?: string
    types?: { description?: string; accept: Record<string, string[]> }[]
  }) => Promise<{
    createWritable: () => Promise<{
      write: (data: Blob) => Promise<void>
      close: () => Promise<void>
    }>
  }>
}

/** Fallback: a Blob URL and a temporary anchor. Cannot detect cancellation. */
function downloadViaAnchor({
  filename,
  content,
  mimeType,
}: DownloadOptions): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

/**
 * Browser download at the UI edge. Prefers the File System Access API
 * (showSaveFilePicker) when available so a cancelled save dialog can be
 * detected (AbortError -> DownloadCancelledError); falls back to the
 * anchor-based download otherwise.
 */
export async function downloadTextFile(
  options: DownloadOptions,
): Promise<DownloadMethod> {
  const picker = (window as SaveFilePickerWindow).showSaveFilePicker
  if (typeof picker !== 'function') {
    downloadViaAnchor(options)
    return 'anchor'
  }

  type SaveFileHandle = Awaited<
    ReturnType<NonNullable<SaveFilePickerWindow['showSaveFilePicker']>>
  >
  // The picker only accepts "type/subtype" keys — parameters such as
  // ";charset=utf-8" (CSV) are rejected by browsers with a TypeError.
  const baseMimeType = options.mimeType.split(';')[0]!.trim()
  const extension = options.filename.includes('.')
    ? `.${options.filename.split('.').pop()}`
    : undefined
  let handle: SaveFileHandle
  try {
    handle = await picker({
      suggestedName: options.filename,
      types: extension
        ? [
            {
              accept: {
                [baseMimeType]: [extension],
              },
            },
          ]
        : undefined,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new DownloadCancelledError()
    }
    throw err
  }

  const writable = await handle.createWritable()
  await writable.write(new Blob([options.content], { type: options.mimeType }))
  await writable.close()
  return 'picker'
}
