import { act, render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'

import {
  restoreSectionPageMocks,
  setWindowHeight,
  setWindowWidth,
} from '../test/sectionPageMocks'
import {
  COMPACT_TOOLBOX_WIDTH_BREAKPOINT,
  resolveViewportProfile,
  useViewportProfile,
} from './useViewportProfile'

function ViewportProbe() {
  const { width, height, isShort, isExtraShort, isCompactToolbox } =
    useViewportProfile()
  return createElement('output', {
    'data-testid': 'viewport-profile',
    'data-width': width,
    'data-height': height,
    'data-short': String(isShort),
    'data-extra-short': String(isExtraShort),
    'data-compact': String(isCompactToolbox),
  })
}

function readProfile() {
  const element = screen.getByTestId('viewport-profile')
  return {
    width: Number(element.dataset.width),
    height: Number(element.dataset.height),
    isShort: element.dataset.short === 'true',
    isExtraShort: element.dataset.extraShort === 'true',
    isCompactToolbox: element.dataset.compact === 'true',
  }
}

afterEach(restoreSectionPageMocks)

describe('perfil de viewport — critério compacto (#160)', () => {
  it('exporta o teto de largura 1872 do acesso compacto', () => {
    expect(COMPACT_TOOLBOX_WIDTH_BREAKPOINT).toBe(1872)
  })

  it('marca compacto por largura em 1871 mesmo com altura alta', () => {
    expect(resolveViewportProfile(900, 1871).isCompactToolbox).toBe(true)
  })

  it('em largura 1872 só marca compacto quando a altura é ≤ 720', () => {
    expect(resolveViewportProfile(721, 1872).isCompactToolbox).toBe(false)
    expect(resolveViewportProfile(720, 1872).isCompactToolbox).toBe(true)
  })

  it('marca compacto por altura em 720 e 719 mesmo com largura larga', () => {
    expect(resolveViewportProfile(720, 1900).isCompactToolbox).toBe(true)
    expect(resolveViewportProfile(719, 1900).isCompactToolbox).toBe(true)
  })

  it('não marca compacto em 1900×721', () => {
    expect(resolveViewportProfile(721, 1900).isCompactToolbox).toBe(false)
  })

  it('mantém o perfil curto e extra-curto inalterados ao receber largura', () => {
    expect(resolveViewportProfile(720, 1024)).toMatchObject({
      width: 1024,
      height: 720,
      isShort: true,
      isExtraShort: false,
      isCompactToolbox: true,
    })
    expect(resolveViewportProfile(640, 1900)).toMatchObject({
      width: 1900,
      height: 640,
      isShort: true,
      isExtraShort: true,
      isCompactToolbox: true,
    })
  })

  it('sem largura explícita, não marca compacto por largura (compatibilidade)', () => {
    expect(resolveViewportProfile(721).isCompactToolbox).toBe(false)
    expect(resolveViewportProfile(720).isCompactToolbox).toBe(true)
  })
})

describe('helper setWindowWidth (#160)', () => {
  it('força window.innerWidth e é restaurado por restoreSectionPageMocks', () => {
    const originalWidth = window.innerWidth
    setWindowWidth(1280)
    expect(window.innerWidth).toBe(1280)
    setWindowWidth(1900)
    expect(window.innerWidth).toBe(1900)
    restoreSectionPageMocks()
    expect(window.innerWidth).toBe(originalWidth)
  })
})

describe('hook reativo useViewportProfile (#160)', () => {
  it('acompanha largura e altura em resize e expõe isCompactToolbox', () => {
    setWindowWidth(1900)
    setWindowHeight(900)
    render(createElement(ViewportProbe))

    expect(readProfile()).toEqual({
      width: 1900,
      height: 900,
      isShort: false,
      isExtraShort: false,
      isCompactToolbox: false,
    })

    act(() => {
      setWindowWidth(1024)
      window.dispatchEvent(new Event('resize'))
    })
    expect(readProfile()).toEqual({
      width: 1024,
      height: 900,
      isShort: false,
      isExtraShort: false,
      isCompactToolbox: true,
    })

    act(() => {
      setWindowWidth(1900)
      setWindowHeight(720)
      window.dispatchEvent(new Event('resize'))
    })
    expect(readProfile()).toEqual({
      width: 1900,
      height: 720,
      isShort: true,
      isExtraShort: false,
      isCompactToolbox: true,
    })

    act(() => {
      setWindowWidth(1900)
      setWindowHeight(640)
      window.dispatchEvent(new Event('resize'))
    })
    expect(readProfile()).toEqual({
      width: 1900,
      height: 640,
      isShort: true,
      isExtraShort: true,
      isCompactToolbox: true,
    })
  })
})
