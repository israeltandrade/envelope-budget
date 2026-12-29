import { render, renderHook, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  resolveInitialTheme,
  THEME_STORAGE_KEY,
  ThemeProvider,
  useTheme,
} from './theme'
import { Toolbox } from './Toolbox'
import { CompactToolboxToolbar } from './CompactToolboxToolbar'

/** Botão de teste: alterna o tema via `useTheme` (fora do escopo do `it`
 *  para respeitar a regra `noComponentHookFactories`). */
function ThemeToggleButton() {
  const { toggleTheme } = useTheme()
  return (
    <button type="button" onClick={toggleTheme}>
      alternar
    </button>
  )
}

/** jsdom não implementa `matchMedia`; os testes que precisam da preferência
 *  de sistema a definem explicitamente (padrão de `useSectionFade.test.ts`). */
function setSystemPref(dark: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: query === '(prefers-color-scheme: dark)' && dark,
    }),
  })
}

function resetDomTheme() {
  document.documentElement.classList.remove('dark')
  document.documentElement.style.colorScheme = ''
}

beforeEach(() => {
  localStorage.clear()
  resetDomTheme()
})

afterEach(() => {
  localStorage.clear()
  resetDomTheme()
  Reflect.deleteProperty(window, 'matchMedia')
})

/** Costura A: resolver inicial puro (precedente `movementTypeColors.test.ts`). */
describe('resolveInitialTheme', () => {
  it('segue o tema salvo no localStorage (escuro)', () => {
    expect(resolveInitialTheme('dark', 'light')).toBe('dark')
  })

  it('segue o tema salvo no localStorage (claro)', () => {
    expect(resolveInitialTheme('light', 'dark')).toBe('light')
  })

  it('sem chave salva, segue a preferência de sistema (sistema escuro)', () => {
    expect(resolveInitialTheme(null, 'dark')).toBe('dark')
  })

  it('sem chave salva, segue a preferência de sistema (sistema claro)', () => {
    expect(resolveInitialTheme(null, 'light')).toBe('light')
  })

  it('valor salvo inválido cai no default claro (sistema claro)', () => {
    expect(resolveInitialTheme('industrial', 'light')).toBe('light')
  })

  it('valor salvo inválido respeita a preferência de sistema', () => {
    expect(resolveInitialTheme('industrial', 'dark')).toBe('dark')
  })

  it('a chave de persistência é canônica', () => {
    expect(THEME_STORAGE_KEY).toBe('envelope-budget-theme')
  })
})

describe('useTheme (fallback seguro)', () => {
  it('sem provider assume light e setTheme/toggleTheme são no-op', () => {
    const { result } = renderHook(() => useTheme())

    expect(result.current.theme).toBe('light')
    expect(() => {
      result.current.setTheme('dark')
      result.current.toggleTheme()
    }).not.toThrow()
    expect(result.current.theme).toBe('light')
  })
})

/** Costura B: provider + superfícies no jsdom (padrão `focusMode.test.tsx`). */
describe('ThemeProvider', () => {
  it('aplica a classe .dark no <html> quando o tema escuro está salvo', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    resetDomTheme()

    render(
      <ThemeProvider>
        <span>app</span>
      </ThemeProvider>,
    )

    expect(document.documentElement).toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('dark')
  })

  it('segue a preferência de sistema quando a chave está ausente', () => {
    setSystemPref(true)
    resetDomTheme()

    render(
      <ThemeProvider>
        <span>app</span>
      </ThemeProvider>,
    )

    expect(document.documentElement).toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('dark')
    // Primeira visita (sem chave salva): o valor do sistema não é persistido.
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()
  })

  it('mantém light por padrão sem chave salva e sistema claro', () => {
    setSystemPref(false)
    resetDomTheme()

    render(
      <ThemeProvider>
        <span>app</span>
      </ThemeProvider>,
    )

    expect(document.documentElement).not.toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('light')
  })

  it('cada mudança aplica/remove a classe e grava em localStorage', async () => {
    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <ThemeToggleButton />
      </ThemeProvider>,
    )
    const button = screen.getByRole('button', { name: 'alternar' })

    await user.click(button)
    expect(document.documentElement).toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')

    await user.click(button)
    expect(document.documentElement).not.toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('light')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
  })

  it('Toolbox lateral e rodapé compacto ficam sincronizados (aria-pressed + html)', async () => {
    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <Toolbox
          activeTabLabel="Aba"
          activeSectionLabel={null}
          activeTabId="plan"
          activeSectionId={null}
        />
        <CompactToolboxToolbar
          activeTabLabel="Aba"
          activeSectionLabel={null}
          activeTabId="plan"
          activeSectionId={null}
          hasSections={false}
        />
      </ThemeProvider>,
    )

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    const toolboxDark = within(toolbox).getByRole('button', {
      name: 'Tema escuro',
    })
    const [toolboxButtonRaw, compactButtonRaw] = screen.getAllByRole('button', {
      name: 'Tema escuro',
    })
    const toolboxButton = toolboxButtonRaw!
    const compactButton = compactButtonRaw!
    expect(toolboxDark).toBe(toolboxButton)

    // Alterna na Toolbox lateral → reflete no rodapé compacto e no <html>.
    await user.click(toolboxButton)
    expect(toolboxButton).toHaveAttribute('aria-pressed', 'true')
    expect(compactButton).toHaveAttribute('aria-pressed', 'true')
    expect(document.documentElement).toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')

    // Alterna no rodapé compacto → reflete na Toolbox lateral e no <html>.
    await user.click(compactButton)
    expect(compactButton).toHaveAttribute('aria-pressed', 'false')
    expect(toolboxButton).toHaveAttribute('aria-pressed', 'false')
    expect(document.documentElement).not.toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('light')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light')
  })
})
