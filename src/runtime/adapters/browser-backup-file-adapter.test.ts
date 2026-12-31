import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { BrowserBackupFileAdapter } from './browser-backup-file-adapter'

/**
 * Suíte de contrato do BackupFilePort (R4, spec #197) exercitada pelo
 * adaptador browser — a costura única nova desta fase. Cenários:
 * salvar concluído (picker confirmado / anchor não-confirmável), salvar
 * cancelado, abrir concluído, abrir cancelado (AbortError do picker E
 * seleção vazia do input) e falha de leitura/escrita como ERRO (nunca
 * `cancelled`).
 */

interface PickerCall {
  suggestedName?: string
  types?: { description?: string; accept: Record<string, string[]> }[]
  multiple?: boolean
}

interface WritableSpy {
  writes: Blob[]
  closed: boolean
}

function pickerWindow(): {
  showSaveFilePicker?: unknown
  showOpenFilePicker?: unknown
} {
  return window as unknown as {
    showSaveFilePicker?: unknown
    showOpenFilePicker?: unknown
  }
}

describe('BackupFilePort — contrato (BrowserBackupFileAdapter)', () => {
  const originalCreateObjectURL = URL.createObjectURL
  const originalRevokeObjectURL = URL.revokeObjectURL
  const originalWindow = pickerWindow()

  let adapter: BrowserBackupFileAdapter

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:mock-url')
    URL.revokeObjectURL = vi.fn()
    adapter = new BrowserBackupFileAdapter()
  })

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL
    URL.revokeObjectURL = originalRevokeObjectURL
    pickerWindow().showSaveFilePicker = originalWindow.showSaveFilePicker
    pickerWindow().showOpenFilePicker = originalWindow.showOpenFilePicker
    vi.restoreAllMocks()
  })

  function stubSavePicker(
    implementation?: (options?: PickerCall) => Promise<unknown>,
  ): { pickerCalls: PickerCall[]; writables: WritableSpy[] } {
    const pickerCalls: PickerCall[] = []
    const writables: WritableSpy[] = []
    pickerWindow().showSaveFilePicker = vi.fn(async (options?: PickerCall) => {
      pickerCalls.push(options ?? {})
      if (implementation) {
        return implementation(options)
      }
      const writable: WritableSpy = { writes: [], closed: false }
      writables.push(writable)
      return {
        createWritable: async () => ({
          write: async (data: Blob) => {
            writable.writes.push(data)
          },
          close: async () => {
            writable.closed = true
          },
        }),
      }
    })
    return { pickerCalls, writables }
  }

  function stubAnchorClick(): ReturnType<typeof vi.fn> {
    const clickSpy = vi.fn()
    const originalCreateElement = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      const element = originalCreateElement(tag)
      if (tag === 'a') {
        element.click = clickSpy
      }
      return element
    }) as typeof document.createElement)
    return clickSpy
  }

  describe('salvar', () => {
    it('picker disponível: concluído com delivery confirmed e conteúdo escrito', async () => {
      const { pickerCalls, writables } = stubSavePicker()

      const result = await adapter.saveTextFile({
        suggestedName: 'envelope-budget-backup-2026-12-30.json',
        content: '{"schemaVersion":2}',
        mimeType: 'application/json',
      })

      expect(result).toEqual({ status: 'completed', delivery: 'confirmed' })
      expect(pickerCalls).toHaveLength(1)
      expect(pickerCalls[0]!.suggestedName).toBe(
        'envelope-budget-backup-2026-12-30.json',
      )
      expect(pickerCalls[0]!.types).toEqual([
        { accept: { 'application/json': ['.json'] } },
      ])
      expect(writables).toHaveLength(1)
      expect(writables[0]!.writes).toHaveLength(1)
      expect(writables[0]!.closed).toBe(true)
    })

    it('picker indisponível: fallback anchor honesto — concluído com delivery unconfirmed', async () => {
      pickerWindow().showSaveFilePicker = undefined
      const clickSpy = stubAnchorClick()

      const result = await adapter.saveTextFile({
        suggestedName: 'backup.json',
        content: '{}',
        mimeType: 'application/json',
      })

      // Conclusão/cancelamento não detectáveis no anchor (semântica honesta,
      // documentada no contrato): completed, mas delivery unconfirmed.
      expect(result).toEqual({ status: 'completed', delivery: 'unconfirmed' })
      expect(clickSpy).toHaveBeenCalledTimes(1)
      expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-url')
    })

    it('AbortError do picker: cancelled — sem erro, sem sucesso falso', async () => {
      stubSavePicker(() => {
        throw new DOMException('user cancelled', 'AbortError')
      })

      const result = await adapter.saveTextFile({
        suggestedName: 'backup.json',
        content: '{}',
        mimeType: 'application/json',
      })

      expect(result).toEqual({ status: 'cancelled' })
    })

    it('falha de escrita: erro operacional lançado — nunca cancelled', async () => {
      stubSavePicker(() => {
        throw new Error('disco cheio')
      })

      await expect(
        adapter.saveTextFile({
          suggestedName: 'backup.json',
          content: '{}',
          mimeType: 'application/json',
        }),
      ).rejects.toThrow('disco cheio')
    })
  })

  describe('abrir', () => {
    const ACCEPT = [{ accept: { 'application/json': ['.json'] } }]

    function stubOpenPicker(
      implementation?: (options?: PickerCall) => Promise<unknown>,
    ): { pickerCalls: PickerCall[] } {
      const pickerCalls: PickerCall[] = []
      pickerWindow().showOpenFilePicker = vi.fn(
        async (options?: PickerCall) => {
          pickerCalls.push(options ?? {})
          if (implementation) {
            return implementation(options)
          }
          return []
        },
      )
      return { pickerCalls }
    }

    /** O input fallback é criado pelo adaptador; o teste o manipula direto. */
    function inputFallback(): HTMLInputElement {
      const input = document.querySelector<HTMLInputElement>(
        'body > input[type="file"]',
      )
      expect(input).not.toBeNull()
      return input!
    }

    function chooseFile(input: HTMLInputElement, file: File | null): void {
      if (file !== null) {
        Object.defineProperty(input, 'files', {
          value: { 0: file, length: 1 },
          configurable: true,
        })
      }
      input.dispatchEvent(new Event('change', { bubbles: true }))
    }

    it('picker de abrir disponível: concluído com conteúdo lido', async () => {
      const { pickerCalls } = stubOpenPicker(async () => [
        { getFile: async () => new File(['{"schemaVersion":2}'], 'b.json') },
      ])

      const result = await adapter.openTextFile({ accept: ACCEPT })

      expect(result).toEqual({
        status: 'completed',
        delivery: 'confirmed',
        content: '{"schemaVersion":2}',
        filename: 'b.json',
      })
      expect(pickerCalls).toHaveLength(1)
      expect(pickerCalls[0]!.types).toEqual(ACCEPT)
      expect(pickerCalls[0]!.multiple).toBe(false)
    })

    it('AbortError do picker de abrir: cancelled — sem erro, sem sucesso falso', async () => {
      stubOpenPicker(() => {
        throw new DOMException('user cancelled', 'AbortError')
      })

      const result = await adapter.openTextFile({ accept: ACCEPT })

      expect(result).toEqual({ status: 'cancelled' })
    })

    it('picker indisponível: fallback input concluído com conteúdo lido', async () => {
      pickerWindow().showOpenFilePicker = undefined

      const pending = adapter.openTextFile({ accept: ACCEPT })
      const input = inputFallback()
      expect(input.accept).toBe('application/json')
      chooseFile(input, new File(['{"ok":true}'], 'backup.json'))

      await expect(pending).resolves.toEqual({
        status: 'completed',
        delivery: 'confirmed',
        content: '{"ok":true}',
        filename: 'backup.json',
      })
    })

    it('fallback input com seleção vazia: cancelled (o input não detecta cancelamento de outra forma)', async () => {
      pickerWindow().showOpenFilePicker = undefined

      const pending = adapter.openTextFile({ accept: ACCEPT })
      const input = inputFallback()
      // change sem arquivo: o usuário fechou o seletor sem escolher nada.
      chooseFile(input, null)

      await expect(pending).resolves.toEqual({ status: 'cancelled' })
      expect(document.querySelector('input[type="file"]')).toBeNull()
    })

    it('falha de leitura: erro operacional lançado — nunca cancelled', async () => {
      pickerWindow().showOpenFilePicker = undefined

      const pending = adapter.openTextFile({ accept: ACCEPT })
      const input = inputFallback()
      const brokenFile = new File(['{}'], 'backup.json')
      vi.spyOn(brokenFile, 'text').mockRejectedValue(
        new Error('permissão negada'),
      )
      chooseFile(input, brokenFile)

      await expect(pending).rejects.toThrow('permissão negada')
      expect(document.querySelector('input[type="file"]')).toBeNull()
    })
  })
})
