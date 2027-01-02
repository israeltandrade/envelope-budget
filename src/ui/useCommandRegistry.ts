import { useEffect } from 'react'
import { getCommandRegistry } from '../core/CommandRegistry'

/**
 * Hook que instala o handler global de teclado do CommandRegistry.
 * Segue o padrão canônico do repo: useEffect + addEventListener/removeEventListener
 * com cleanup no return (evita memory leaks e listeners duplicados no StrictMode).
 *
 * Deve ser chamado uma única vez na raiz da aplicação (ex.: `App.tsx`).
 */
export function useCommandRegistry(): void {
  const registry = getCommandRegistry()

  useEffect(() => {
    const handler = registry.handleKeyDown

    window.addEventListener('keydown', handler)

    return () => {
      window.removeEventListener('keydown', handler)
    }
  }, [registry])
}
