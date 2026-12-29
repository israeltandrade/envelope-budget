import { act, render, renderHook, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactNode } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { FocusModeContext, useFocusMode } from './focusMode'
import { Toolbox } from './Toolbox'
import { ThemeProvider } from './theme'

afterEach(() => {
  localStorage.removeItem('envelope-budget-theme')
  document.documentElement.classList.remove('dark')
  document.documentElement.style.colorScheme = ''
})

function FocusModeProviderHarness({ children }: { children: ReactNode }) {
  const [focusMode, setFocusMode] = useState(false)
  return (
    <FocusModeContext.Provider value={{ focusMode, setFocusMode }}>
      {children}
    </FocusModeContext.Provider>
  )
}

function ToolboxHarness() {
  return (
    <FocusModeProviderHarness>
      <Toolbox
        activeTabLabel="Aba"
        activeSectionLabel={null}
        activeTabId="plan"
        activeSectionId={null}
      />
    </FocusModeProviderHarness>
  )
}

describe('FocusModeContext (T1 Modo foco)', () => {
  it('assume desligado quando não há provider (fallback seguro)', () => {
    const { result } = renderHook(() => useFocusMode())

    expect(result.current.focusMode).toBe(false)
    expect(() => act(() => result.current.setFocusMode(true))).not.toThrow()
    expect(result.current.focusMode).toBe(false)
  })

  it('reflete o valor do provider e escreve pelo setFocusMode', () => {
    const { result } = renderHook(() => useFocusMode(), {
      wrapper: FocusModeProviderHarness,
    })

    expect(result.current.focusMode).toBe(false)
    act(() => result.current.setFocusMode(true))
    expect(result.current.focusMode).toBe(true)
    act(() => result.current.setFocusMode((pressed) => !pressed))
    expect(result.current.focusMode).toBe(false)
  })

  it('o ícone do botão Modo foco alterna entre desligado e ligado e volta', async () => {
    const user = userEvent.setup()
    render(<ToolboxHarness />)

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    const button = within(toolbox).getByRole('button', { name: 'Modo foco' })
    const icon = () => button.querySelector('svg[aria-hidden="true"]')!

    const offIcon = icon().innerHTML
    expect(button).toHaveAttribute('aria-pressed', 'false')

    await user.click(button)
    expect(button).toHaveAttribute('aria-pressed', 'true')
    expect(icon().innerHTML).not.toBe(offIcon)

    await user.click(button)
    expect(button).toHaveAttribute('aria-pressed', 'false')
    expect(icon().innerHTML).toBe(offIcon)
  })

  it('alternar Tema escuro não interfere no estado do Modo foco', async () => {
    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <ToolboxHarness />
      </ThemeProvider>,
    )

    const toolbox = screen.getByRole('complementary', { name: 'Toolbox' })
    const button = (name: string) =>
      within(toolbox).getByRole('button', { name })

    const focusIcon = button('Modo foco').querySelector(
      'svg[aria-hidden="true"]',
    )
    expect(focusIcon).not.toBeNull()
    const offIcon = focusIcon!.innerHTML

    await user.click(button('Tema escuro'))
    expect(button('Tema escuro')).toHaveAttribute('aria-pressed', 'true')
    expect(document.documentElement).toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(localStorage.getItem('envelope-budget-theme')).toBe('dark')
    // Independência: o estado do Modo foco não é afetado pelo tema.
    expect(button('Modo foco')).toHaveAttribute('aria-pressed', 'false')
    expect(focusIcon!.innerHTML).toBe(offIcon)

    await user.click(button('Tema escuro'))
    expect(button('Tema escuro')).toHaveAttribute('aria-pressed', 'false')
    expect(document.documentElement).not.toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('light')
    expect(button('Modo foco')).toHaveAttribute('aria-pressed', 'false')
    expect(focusIcon!.innerHTML).toBe(offIcon)
  })
})
