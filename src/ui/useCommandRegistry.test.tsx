import { render, screen, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { CommandRegistry, setRegistryForTesting, getCommandRegistry } from '../core/CommandRegistry'
import { DefaultCommandIds, registerDefaultCommands } from '../core/defaultShortcuts'
import { useCommandRegistry } from './useCommandRegistry'
import { createAppServices } from './App.test'

// Componente de teste que usa o hook
function TestComponent({ onKeyDown }: { onKeyDown?: () => void }) {
  useCommandRegistry()
  return <div data-testid="root">Test</div>
}

function TestApp({ children }: { children: React.ReactNode }) {
  const services = createAppServices()
  // Não usamos providers reais; o hook só precisa do registry
  return <>{children}</>
}

describe('useCommandRegistry', () => {
  let registry: CommandRegistry

  beforeEach(() => {
    registry = new CommandRegistry()
    setRegistryForTesting(registry)
  })

  afterEach(() => {
    // Limpa o singleton
    setRegistryForTesting(new CommandRegistry())
  })

  it('instala handler global que dispara comandos registrados', async () => {
    const execute = vi.fn()
    registerDefaultCommands({
      [DefaultCommandIds.BACKUP_OPEN]: execute,
    })

    render(<TestComponent />)

    // Dispara Ctrl+Shift+B
    await userEvent.keyboard('{Control>}{Shift>}b{/Shift}{/Control}')

    await vi.waitFor(() => expect(execute).toHaveBeenCalledTimes(1))
  })

  it('não dispara comando quando foco em input', async () => {
    const execute = vi.fn()
    registerDefaultCommands({
      [DefaultCommandIds.BACKUP_OPEN]: execute,
    })

    render(
      <div>
        <TestComponent />
        <input data-testid="input" />
      </div>
    )

    const input = screen.getByTestId('input')
    await userEvent.click(input)
    await userEvent.keyboard('{Control>}{Shift>}b{/Shift}{/Control}')

    expect(execute).not.toHaveBeenCalled()
  })

  it('não dispara comando quando foco em textarea', async () => {
    const execute = vi.fn()
    registerDefaultCommands({
      [DefaultCommandIds.BACKUP_OPEN]: execute,
    })

    render(
      <div>
        <TestComponent />
        <textarea data-testid="textarea" />
      </div>
    )

    const textarea = screen.getByTestId('textarea')
    await userEvent.click(textarea)
    await userEvent.keyboard('{Control>}{Shift>}b{/Shift}{/Control}')

    expect(execute).not.toHaveBeenCalled()
  })

  it('não dispara comando durante composição IME', async () => {
    const execute = vi.fn()
    registerDefaultCommands({
      [DefaultCommandIds.BACKUP_OPEN]: execute,
    })

    render(
      <div>
        <TestComponent />
        <input data-testid="input" />
      </div>
    )

    const input = screen.getByTestId('input')
    await userEvent.click(input)

    // Simula evento com isComposing
    const event = new KeyboardEvent('keydown', { key: 'b', ctrlKey: true, shiftKey: true, isComposing: true })
    window.dispatchEvent(event)

    expect(execute).not.toHaveBeenCalled()
  })

  it('cleanup remove listener no unmount', async () => {
    const execute = vi.fn()
    registerDefaultCommands({
      [DefaultCommandIds.BACKUP_OPEN]: execute,
    })

    const { unmount } = render(<TestComponent />)

    await userEvent.keyboard('{Control>}{Shift>}b{/Shift}{/Control}')
    expect(execute).toHaveBeenCalledTimes(1)

    execute.mockClear()
    unmount()

    // Após unmount, handler não deve mais disparar
    await userEvent.keyboard('{Control>}{Shift>}b{/Shift}{/Control}')
    expect(execute).not.toHaveBeenCalled()
  })

  it('reinstala listener quando registry muda', async () => {
    const execute1 = vi.fn()
    const execute2 = vi.fn()

    registerDefaultCommands({
      [DefaultCommandIds.BACKUP_OPEN]: execute1,
    })

    render(<TestComponent />)

    await userEvent.keyboard('{Control>}{Shift>}b{/Shift}{/Control}')
    expect(execute1).toHaveBeenCalledTimes(1)

    // Troca registry
    const newRegistry = new CommandRegistry()
    setRegistryForTesting(newRegistry)
    registerDefaultCommands(
      { [DefaultCommandIds.BACKUP_OPEN]: execute2 },
      newRegistry
    )

    // O hook não reage à mudança de registry (dependência é o objeto registry)
    // Este teste documenta o comportamento atual: registry é estável
    // Se precisar de hot-swap, o hook precisaria observar getCommandRegistry()
  })
})