/**
 * Adaptador browser do BackupFilePort.
 * Preserva o comportamento observável de hoje:
 * - Salvar: picker quando disponível, fallback anchor honesto ("conclusão/cancelamento não detectável")
 * - Abrir: picker de abrir quando disponível (AbortError → cancelled), fallback input com seleção vazia = cancelled
 * O erro de cancelamento atual (DownloadCancelledError / AbortError) é mapeado **dentro** do adaptador.
 * Serviços e consumidores não veem a exceção.
 */

import type { BackupFilePort, FileOperationResult } from '../ports'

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

interface OpenFilePickerWindow {
  showOpenFilePicker?: (options?: {
    types?: { description?: string; accept: Record<string, string[]> }[]
    multiple?: boolean
  }) => Promise<
    Array<{
      getFile: () => Promise<File>
    }>
  >
}

/**
 * Fallback honesto para salvar: Blob URL + anchor.
 * Não detecta cancelamento/conclusão — documentado no contrato.
 */
function downloadViaAnchor(
  filename: string,
  content: string,
  mimeType: string,
): void {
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

function baseMimeType(mimeType: string): string {
  return mimeType.split(';')[0]!.trim()
}

function extensionFromFilename(filename: string): string | undefined {
  if (!filename.includes('.')) return undefined
  const ext = filename.split('.').pop()
  return ext ? `.${ext}` : undefined
}

export class BrowserBackupFileAdapter implements BackupFilePort {
  async saveTextFile(options: {
    suggestedName: string
    content: string
    mimeType: string
  }): Promise<FileOperationResult> {
    const picker = (window as SaveFilePickerWindow).showSaveFilePicker
    if (typeof picker !== 'function') {
      // Fallback honesto: não detecta cancelamento nem conclusão
      downloadViaAnchor(
        options.suggestedName,
        options.content,
        options.mimeType,
      )
      return { status: 'completed', delivery: 'unconfirmed' }
    }

    const baseMime = baseMimeType(options.mimeType)
    const ext = extensionFromFilename(options.suggestedName)
    let handle: Awaited<
      ReturnType<NonNullable<SaveFilePickerWindow['showSaveFilePicker']>>
    >
    try {
      handle = await picker({
        suggestedName: options.suggestedName,
        types: ext
          ? [
              {
                accept: {
                  [baseMime]: [ext],
                },
              },
            ]
          : undefined,
      })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        // Mapeia cancelamento do picker para resultado tipado
        return { status: 'cancelled' }
      }
      throw err
    }

    const writable = await handle.createWritable()
    await writable.write(
      new Blob([options.content], { type: options.mimeType }),
    )
    await writable.close()
    return { status: 'completed', delivery: 'confirmed' }
  }

  async openTextFile(options: {
    accept: { description?: string; accept: Record<string, string[]> }[]
  }): Promise<
    FileOperationResult & {
      content?: string
      filename?: string
    }
  > {
    const picker = (window as OpenFilePickerWindow).showOpenFilePicker
    if (typeof picker === 'function') {
      try {
        const handles = await picker({
          types: options.accept,
          multiple: false,
        })
        if (handles.length === 0) {
          // Seleção vazia (teoricamente não ocorre com picker nativo, mas por segurança)
          return { status: 'cancelled' }
        }
        const file = await handles[0]!.getFile()
        const content = await file.text()
        return {
          status: 'completed',
          delivery: 'confirmed',
          content,
          filename: file.name,
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          // Cancelamento do picker de abrir mapeado dentro do adaptador.
          return { status: 'cancelled' }
        }
        throw err
      }
    }

    // Fallback: input type=file
    // Seleção vazia = cancelled (semântica documentada no contrato:
    // o input não detecta cancelamento de outra forma).
    return new Promise((resolve, reject) => {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = options.accept
        .map((t) => Object.keys(t.accept).join(','))
        .join(',')
      input.style.display = 'none'
      input.addEventListener('change', async () => {
        const file = input.files?.[0]
        input.remove()
        if (!file) {
          resolve({ status: 'cancelled' })
          return
        }
        try {
          const content = await file.text()
          resolve({
            status: 'completed',
            delivery: 'confirmed',
            content,
            filename: file.name,
          })
        } catch (err) {
          // Falha de leitura é erro operacional — nunca cancelled.
          reject(err)
        }
      })
      input.addEventListener('cancel', () => {
        input.remove()
        resolve({ status: 'cancelled' })
      })
      // Em alguns browsers, o evento 'cancel' não dispara; confiamos no change com files vazio
      document.body.appendChild(input)
      input.click()
    })
  }
}
