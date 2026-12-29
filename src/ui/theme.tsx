import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

/** Tema visual do aplicativo: claro por padrão, escuro sob a classe `.dark`. */
export type Theme = 'light' | 'dark'

/** Chave canônica da preferência de tema no `localStorage` (anti-FOUC). */
export const THEME_STORAGE_KEY = 'envelope-budget-theme'

/**
 * Resolver puro do tema inicial: um valor salvo válido (`'light'` |
 * `'dark'`) vence; sem chave (ou valor inválido), segue a preferência de
 * sistema (`dark` ⇒ `'dark'`), senão default `'light'`. Não há listener
 * vivo de `matchMedia` — o sistema é apenas fallback inicial (ADR-0014).
 */
export function resolveInitialTheme(
  stored: string | null,
  systemPref: Theme,
): Theme {
  if (stored === 'light' || stored === 'dark') return stored
  return systemPref
}

/** Lê a chave salva validada (`'light'` | `'dark'`); valor ausente/inválido
 *  ou storage indisponível ⇒ `null` (cai no fallback). */
export function readStoredTheme(): Theme | null {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
    return stored === 'light' || stored === 'dark' ? stored : null
  } catch {
    return null
  }
}

/** Preferência de sistema como fallback inicial (somente leitura, sem
 *  listener vivo); sem `matchMedia` disponível ⇒ `'light'`. */
export function readSystemThemePref(): Theme {
  return typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

/** Aplica (ou reconcilia) o tema no `<html>`: classe `.dark` + `color-scheme`. */
function applyThemeToDom(theme: Theme) {
  const root = document.documentElement
  root.classList.toggle('dark', theme === 'dark')
  root.style.colorScheme = theme === 'dark' ? 'dark' : 'light'
}

/** Cada mudança grava a escolha; storage indisponível não quebra o tema. */
function writeStoredTheme(theme: Theme) {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    /* storage indisponível (ex.: modo privado): o tema segue em memória */
  }
}

export interface ThemeContextValue {
  /** Tema ativo: `'light'` (padrão) ou `'dark'`. */
  theme: Theme
  setTheme: (theme: Theme) => void
  toggleTheme: () => void
}

const FALLBACK_THEME: ThemeContextValue = {
  theme: 'light',
  setTheme: () => undefined,
  toggleTheme: () => undefined,
}

export const ThemeContext = createContext<ThemeContextValue | null>(null)

/**
 * Fallback seguro: sem provider na árvore (testes diretos de página), o tema
 * é `'light'` e as escritas são no-ops.
 */
export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext) ?? FALLBACK_THEME
}

/**
 * Fonte única do estado de tema: monta no raiz da árvore de UI, reconcilia
 * com a classe `.dark` já aplicada pelo script anti-FOUC no `<head>` e
 * grava cada mudança em `localStorage` (a escolha inicial, quando vem do
 * sistema, nunca é regravada: a primeira visita segue o sistema).
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() =>
    resolveInitialTheme(readStoredTheme(), readSystemThemePref()),
  )
  // O valor inicial nunca é regravado quando vem do sistema (primeira visita
  // sem chave salva: a semântica é "seguir o sistema" em cada recarga). A
  // partir da primeira mudança do usuário, cada valor é gravado — inclusive
  // ao voltar ao valor inicial.
  const initialThemeRef = useRef(theme)
  const lastWrittenRef = useRef<Theme | null>(readStoredTheme())

  useEffect(() => {
    applyThemeToDom(theme)
    const escolhaDoUsuario =
      theme !== initialThemeRef.current || lastWrittenRef.current !== null
    if (escolhaDoUsuario && theme !== lastWrittenRef.current) {
      writeStoredTheme(theme)
      lastWrittenRef.current = theme
    }
  }, [theme])

  const setTheme = useCallback((next: Theme) => setThemeState(next), [])
  const toggleTheme = useCallback(
    () => setThemeState((current) => (current === 'dark' ? 'light' : 'dark')),
    [],
  )

  const value = useMemo(
    () => ({ theme, setTheme, toggleTheme }),
    [theme, setTheme, toggleTheme],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
