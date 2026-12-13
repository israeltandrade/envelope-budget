import { renderHook, waitFor, act } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { useEntityList } from './useEntityList'

describe('useEntityList', () => {
  it('exposes the loaded data once the promise resolves', async () => {
    const { result } = renderHook(() =>
      useEntityList(async () => ({ items: ['a', 'b'] }), []),
    )

    expect(result.current.isLoading).toBe(true)
    expect(result.current.data).toBeNull()

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.data).toEqual({ items: ['a', 'b'] })
    expect(result.current.loadError).toBeNull()
  })

  it('surfaces load failures through loadError', async () => {
    const { result } = renderHook(() =>
      useEntityList(async () => {
        throw new Error('falha de carga')
      }, []),
    )

    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(result.current.loadError).toBe('falha de carga')
    expect(result.current.data).toBeNull()
  })

  it('refetches on demand and keeps the previous data while loading', async () => {
    let value = 1
    const { result } = renderHook(() => useEntityList(async () => value, []))

    await waitFor(() => expect(result.current.data).toBe(1))

    value = 2
    act(() => {
      result.current.refetch()
    })
    expect(result.current.isLoading).toBe(true)
    expect(result.current.data).toBe(1)

    await waitFor(() => expect(result.current.data).toBe(2))
    expect(result.current.isLoading).toBe(false)
  })

  it('keeps the previous data when a reload fails', async () => {
    let shouldFail = false
    const { result } = renderHook(() =>
      useEntityList(async () => {
        if (shouldFail) {
          throw new Error('recarga falhou')
        }
        return 'dado'
      }, []),
    )

    await waitFor(() => expect(result.current.data).toBe('dado'))

    shouldFail = true
    act(() => {
      result.current.refetch()
    })

    await waitFor(() => expect(result.current.loadError).toBe('recarga falhou'))
    expect(result.current.data).toBe('dado')
  })

  it('reloads when the declared deps change', async () => {
    const { result, rerender } = renderHook(
      ({ period }: { period: string }) =>
        useEntityList(async () => `plano:${period}`, [period]),
      { initialProps: { period: '2026-12' } },
    )

    await waitFor(() => expect(result.current.data).toBe('plano:2026-12'))

    rerender({ period: '2027-01' })
    await waitFor(() => expect(result.current.data).toBe('plano:2027-01'))
  })

  it('does not reload just because the load closure changed identity', async () => {
    let calls = 0
    const { result, rerender } = renderHook(
      ({ label }: { label: string }) =>
        useEntityList(async () => {
          calls += 1
          return `${label}:${calls}`
        }, []),
      { initialProps: { label: 'a' } },
    )

    await waitFor(() => expect(result.current.data).toBe('a:1'))

    // The closure was recreated with a new label; the deps did not change,
    // so no reload happens and the previous data stands.
    rerender({ label: 'b' })
    expect(result.current.data).toBe('a:1')
    expect(calls).toBe(1)
  })
})
