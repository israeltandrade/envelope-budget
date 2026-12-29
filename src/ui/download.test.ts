import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  downloadMethodOf,
  downloadTextFile,
  DownloadCancelledError,
} from './download'

interface PickerCall {
  suggestedName?: string
  types?: { accept: Record<string, string[]> }[]
}

interface WritableSpy {
  writes: Blob[]
  closed: boolean
}

interface PickerSetup {
  pickerCalls: PickerCall[]
  writables: WritableSpy[]
  picker: ReturnType<typeof vi.fn>
}

describe('downloadTextFile', () => {
  const originalCreateObjectURL = URL.createObjectURL
  const originalRevokeObjectURL = URL.revokeObjectURL
  const originalPicker = (
    window as unknown as {
      showSaveFilePicker?: unknown
    }
  ).showSaveFilePicker

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:mock-url')
    URL.revokeObjectURL = vi.fn()
  })

  afterEach(() => {
    URL.createObjectURL = originalCreateObjectURL
    URL.revokeObjectURL = originalRevokeObjectURL
    ;(
      window as unknown as {
        showSaveFilePicker?: unknown
      }
    ).showSaveFilePicker = originalPicker
    vi.restoreAllMocks()
  })

  function stubPicker(
    implementation?: (options?: PickerCall) => Promise<unknown>,
  ): PickerSetup {
    const pickerCalls: PickerCall[] = []
    const writables: WritableSpy[] = []
    const picker = vi.fn(async (options?: PickerCall) => {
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
    ;(
      window as unknown as {
        showSaveFilePicker?: unknown
      }
    ).showSaveFilePicker = picker
    return { pickerCalls, writables, picker }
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

  it('uses the save picker when available and writes the file', async () => {
    const { pickerCalls, writables } = stubPicker()

    const method = await downloadTextFile({
      filename: 'envelope-budget-backup-2026-12-29.json',
      content: '{"ok":true}',
      mimeType: 'application/json',
    })

    expect(method).toBe('picker')
    expect(pickerCalls).toHaveLength(1)
    expect(pickerCalls[0]!.suggestedName).toBe(
      'envelope-budget-backup-2026-12-29.json',
    )
    expect(pickerCalls[0]!.types).toEqual([
      { accept: { 'application/json': ['.json'] } },
    ])
    expect(writables).toHaveLength(1)
    expect(writables[0]!.writes).toHaveLength(1)
    expect(writables[0]!.closed).toBe(true)
  })

  it('strips mime parameters from the picker accept key (CSV)', async () => {
    const { pickerCalls } = stubPicker()

    await downloadTextFile({
      filename: 'envelope-budget-transactions-2026-12-29.csv',
      content: 'id,name\r\n',
      mimeType: 'text/csv;charset=utf-8',
    })

    expect(pickerCalls[0]!.types).toEqual([
      { accept: { 'text/csv': ['.csv'] } },
    ])
  })

  it('maps an AbortError from the picker to DownloadCancelledError', async () => {
    stubPicker(() => {
      throw new DOMException('user cancelled', 'AbortError')
    })

    await expect(
      downloadTextFile({
        filename: 'backup.json',
        content: '{}',
        mimeType: 'application/json',
      }),
    ).rejects.toBeInstanceOf(DownloadCancelledError)
  })

  it('rethrows non-abort picker errors', async () => {
    stubPicker(() => {
      throw new Error('security')
    })

    await expect(
      downloadTextFile({
        filename: 'backup.json',
        content: '{}',
        mimeType: 'application/json',
      }),
    ).rejects.toThrow('security')
  })

  it('falls back to the anchor download when the picker is unavailable', async () => {
    ;(
      window as unknown as {
        showSaveFilePicker?: unknown
      }
    ).showSaveFilePicker = undefined
    const clickSpy = stubAnchorClick()

    const method = await downloadTextFile({
      filename: 'backup.json',
      content: '{}',
      mimeType: 'application/json',
    })

    expect(method).toBe('anchor')
    expect(clickSpy).toHaveBeenCalledTimes(1)
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-url')
  })
})

describe('downloadMethodOf', () => {
  it('keeps the explicit picker and anchor methods', () => {
    expect(downloadMethodOf('picker')).toBe('picker')
    expect(downloadMethodOf('anchor')).toBe('anchor')
  })

  it('treats missing results from injected mocks as picker', async () => {
    expect(downloadMethodOf(undefined)).toBe('picker')
    const result = await (async (): Promise<void> => undefined)()
    expect(downloadMethodOf(result)).toBe('picker')
  })
})
