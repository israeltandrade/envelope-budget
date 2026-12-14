import { describe, expect, it } from 'vitest'

import { listHeightClass } from './listHeight'

describe('listHeightClass', () => {
  it('returns zero height for 0 rows', () => {
    expect(listHeightClass(0)).toBe('h-0')
  })

  it('returns small height for 1 row', () => {
    expect(listHeightClass(1)).toBe('h-[4.8rem]')
  })

  it('grows linearly up to 10 rows', () => {
    expect(listHeightClass(2)).toBe('h-[9.6rem]')
    expect(listHeightClass(5)).toBe('h-[24rem]')
    expect(listHeightClass(10)).toBe('h-[48rem]')
  })

  it('saturates at 48rem for 11 or more rows', () => {
    expect(listHeightClass(11)).toBe('h-[48rem]')
    expect(listHeightClass(20)).toBe('h-[48rem]')
  })
})
