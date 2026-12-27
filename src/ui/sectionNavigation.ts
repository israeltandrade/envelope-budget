export const WHEEL_COOLDOWN_MS = 30
export const SCROLL_LOCK_FALLBACK_MS = 30
export const WHEEL_THRESHOLD_PX = 24
/**
 * Degrau de intensidade após o limiar: cada `WHEEL_STEP_PX` (100px) adiciona 1 passo.
 * Com 100px, um notch padrão de mouse (100–120px) permanece em 1 passo e
 * apenas gestos mais intensos (>= 124px) alcançam 2 seções.
 */
export const WHEEL_STEP_PX = 100
/** Teto de seções por gesto: até `MAX_WHEEL_STEPS` (4) seções, nunca a página inteira. */
export const MAX_WHEEL_STEPS = 4
export const SECTION_ANCHOR_OFFSET_PX = 64
export const SECTION_ANCHOR_GAP_PX = 24
/** Reserva vertical do footer unificado compacto (descontada da folga final). */
export const COMPACT_FOOTER_RESERVE_PX = 64
export const HEADER_OFFSET_CSS_VAR = '--app-header-offset'
export const SECTION_SCROLL_MARGIN_TOP = `calc(var(${HEADER_OFFSET_CSS_VAR}, ${SECTION_ANCHOR_OFFSET_PX}px) + ${SECTION_ANCHOR_GAP_PX}px)`
export const SECTION_PAGE_CLASS = 'space-y-8 pb-24 min-[1872px]:pb-0'
export const SECTION_PAGE_CLASS_SHORT = 'space-y-8 pb-16 min-[1872px]:pb-0'

/**
 * Altura real do cabeçalho fixo em px; medidas inválidas ou ausentes caem no
 * fallback único `SECTION_ANCHOR_OFFSET_PX`.
 */
export function resolveHeaderOffset(measuredHeightPx?: number | null): number {
  if (
    typeof measuredHeightPx === 'number' &&
    Number.isFinite(measuredHeightPx) &&
    measuredHeightPx > 0
  ) {
    return Math.round(measuredHeightPx)
  }
  return SECTION_ANCHOR_OFFSET_PX
}

export interface TrailingSectionSpaceInput {
  /** Posição do topo da última seção renderizada, em px a partir do topo do documento. */
  lastSectionTop: number
  /** Posição do fim do conteúdo natural (sem a folga), em px a partir do topo do documento. */
  contentBottom: number
  viewportHeight: number
  /** Altura real do cabeçalho fixo (fallback `SECTION_ANCHOR_OFFSET_PX`). */
  headerOffset?: number
  /** Desconto da reserva do footer compacto da altura útil da viewport (default 0). */
  footerOffsetPx?: number
  /** Respiro alvo acima do cartão (default `SECTION_ANCHOR_GAP_PX`). */
  gapPx?: number
}

/**
 * Folga inferior mínima (px) para que o topo da última seção renderizada
 * alcance o alvo do `scroll-margin-top` (altura real do cabeçalho + respiro),
 * sem esticar o cartão com `min-h`. Retorna 0 quando o conteúdo natural
 * restante já permite rolar até esse alinhamento.
 */
export function computeTrailingSectionSpace({
  lastSectionTop,
  contentBottom,
  viewportHeight,
  headerOffset,
  footerOffsetPx = 0,
  gapPx = SECTION_ANCHOR_GAP_PX,
}: TrailingSectionSpaceInput): number {
  if (!(viewportHeight > 0)) return 0
  if (!Number.isFinite(lastSectionTop) || !Number.isFinite(contentBottom)) {
    return 0
  }
  const effectiveViewportHeight = Math.max(0, viewportHeight - footerOffsetPx)
  const targetTop = resolveHeaderOffset(headerOffset) + gapPx
  const requiredScroll = lastSectionTop - targetTop
  if (requiredScroll <= 0) return 0
  const missing = requiredScroll + effectiveViewportHeight - contentBottom
  if (missing <= 0) return 0
  return Math.ceil(missing)
}

const LINE_DELTA_PX = 16
const ACTIVATION_BAND_TOP_RATIO = 0.2
const ACTIVATION_BAND_BOTTOM_RATIO = 0.3
const PAGE_END_EPSILON_PX = 2

export interface NormalizedWheelDelta {
  x: number
  y: number
}

export function normalizeWheelDelta(
  deltaX: number,
  deltaY: number,
  deltaMode: number,
  viewportHeight: number,
): NormalizedWheelDelta {
  if (deltaMode === 1) {
    return { x: deltaX * LINE_DELTA_PX, y: deltaY * LINE_DELTA_PX }
  }
  if (deltaMode === 2) {
    return { x: deltaX * viewportHeight, y: deltaY * viewportHeight }
  }
  return { x: deltaX, y: deltaY }
}

export interface WheelActionInput {
  deltaX: number
  deltaY: number
  deltaMode: number
  viewportHeight: number
  ctrlKey: boolean
  metaKey: boolean
  atStart: boolean
  atEnd: boolean
  cooldownActive: boolean
  scrollLocked: boolean
  accumulated: number
}

export type WheelAction =
  | { type: 'ignore' }
  | { type: 'release' }
  | { type: 'consume' }
  | { type: 'accumulate'; accumulated: number }
  | { type: 'navigate'; direction: 'previous' | 'next'; steps: number }

export function resolveWheelAction(input: WheelActionInput): WheelAction {
  if (input.ctrlKey || input.metaKey) return { type: 'ignore' }

  const { x, y } = normalizeWheelDelta(
    input.deltaX,
    input.deltaY,
    input.deltaMode,
    input.viewportHeight,
  )
  if (Math.abs(x) > Math.abs(y)) return { type: 'ignore' }
  if (y === 0) return { type: 'ignore' }

  // Extremos liberam a rolagem normal da página; não há wrap-around.
  if (y > 0 && input.atEnd) return { type: 'release' }
  if (y < 0 && input.atStart) return { type: 'release' }

  if (input.cooldownActive || input.scrollLocked) return { type: 'consume' }

  const accumulated =
    Math.sign(input.accumulated) === Math.sign(y) ? input.accumulated : 0
  const next = accumulated + y
  if (Math.abs(next) < WHEEL_THRESHOLD_PX) {
    return { type: 'accumulate', accumulated: next }
  }

  const steps = Math.min(
    Math.max(
      1,
      1 + Math.floor((Math.abs(next) - WHEEL_THRESHOLD_PX) / WHEEL_STEP_PX),
    ),
    MAX_WHEEL_STEPS,
  )
  return { type: 'navigate', direction: next > 0 ? 'next' : 'previous', steps }
}

export interface SectionPosition {
  id: string
  top: number
  bottom: number
}

export interface ActiveSectionInput {
  sections: readonly SectionPosition[]
  viewportHeight: number
  scrollTop: number
  scrollHeight: number
  /** Altura do cabeçalho fixo descontada da viewport (default 0). */
  offsetTop?: number
}

export function isAtPageEnd({
  scrollTop,
  viewportHeight,
  scrollHeight,
}: Pick<
  ActiveSectionInput,
  'scrollTop' | 'viewportHeight' | 'scrollHeight'
>): boolean {
  return (
    viewportHeight > 0 &&
    scrollTop + viewportHeight >= scrollHeight - PAGE_END_EPSILON_PX
  )
}

export function computeActiveSection({
  sections,
  viewportHeight,
  scrollTop,
  scrollHeight,
  offsetTop = 0,
}: ActiveSectionInput): string | null {
  if (sections.length === 0) return null
  const visibleHeight = viewportHeight - offsetTop
  if (visibleHeight <= 0 || scrollHeight <= visibleHeight) {
    return sections[0]!.id
  }
  if (isAtPageEnd({ scrollTop, viewportHeight, scrollHeight })) {
    return sections[sections.length - 1]!.id
  }

  const bandTop = offsetTop + visibleHeight * ACTIVATION_BAND_TOP_RATIO
  const bandBottom = offsetTop + visibleHeight * ACTIVATION_BAND_BOTTOM_RATIO
  const crossing = sections.find(
    (section) => section.top <= bandBottom && section.bottom >= bandTop,
  )
  if (crossing) return crossing.id

  for (let index = sections.length - 1; index >= 0; index -= 1) {
    if (sections[index]!.top <= bandTop) return sections[index]!.id
  }
  return sections[0]!.id
}

/**
 * Preserva a seção ativa quando a lista muda; se ela sumiu (ex.: "Itens
 * arquivados" com zero arquivados), recua para a seção restante mais próxima
 * no índice anterior e, sem nenhuma anterior, usa a primeira.
 */
export function resolveActiveAfterSectionsChange(
  previousIds: readonly string[],
  previousActiveId: string | null,
  nextIds: readonly string[],
): string | null {
  if (nextIds.length === 0) return null
  if (previousActiveId !== null && nextIds.includes(previousActiveId)) {
    return previousActiveId
  }
  const previousIndex =
    previousActiveId === null ? -1 : previousIds.indexOf(previousActiveId)
  if (previousIndex >= 0) {
    for (let index = previousIndex; index >= 0; index -= 1) {
      const candidate = previousIds[index]
      if (candidate !== undefined && nextIds.includes(candidate)) {
        return candidate
      }
    }
  }
  return nextIds[0]!
}

export function findSectionTarget(
  id: string,
  scope: ParentNode = document,
): HTMLElement | null {
  const targets = scope.querySelectorAll<HTMLElement>('[data-section-id]')
  for (const target of targets) {
    if (target.dataset.sectionId === id) return target
  }
  return null
}

/**
 * Regra para Disclosure: abrir o `<details>` antes de rolar, para que o alvo
 * tenha a altura real quando o scroll acontecer.
 */
export function openSectionDisclosure(target: HTMLElement): void {
  const details = target.querySelector<HTMLDetailsElement>('details')
  if (details !== null && !details.open) {
    details.open = true
  }
}

export function prefersReducedMotion(win: Window = window): boolean {
  return (
    typeof win.matchMedia === 'function' &&
    win.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export interface NavigateToSectionOptions {
  reducedMotion?: boolean
  doc?: Document
}

function scrollBehaviorFor(
  reducedMotion: boolean | undefined,
  win: Window,
): ScrollBehavior {
  return (reducedMotion ?? prefersReducedMotion(win)) ? 'auto' : 'smooth'
}

/**
 * Helper único de navegação. O clique já chama `preventDefault`: não há
 * roteador neste app, então `#hash` e histórico não são alterados.
 */
export function navigateToSection(
  id: string,
  options: NavigateToSectionOptions = {},
): HTMLElement | null {
  const doc = options.doc ?? document
  const target = findSectionTarget(id, doc)
  if (target === null) return null

  openSectionDisclosure(target)
  const behavior = scrollBehaviorFor(options.reducedMotion, window)
  if (typeof target.scrollIntoView === 'function') {
    target.scrollIntoView({ behavior, block: 'start' })
  }
  return target
}

export interface NavigateToPageTopOptions {
  reducedMotion?: boolean
  doc?: Document
  win?: Window
}

/**
 * Primeiro item do `SectionNavigator`: rola a página ao topo para que o `<h2>`
 * (e seu `InfoHint`) fique sempre visível abaixo do cabeçalho fixo, em vez de
 * encostar a primeira seção no topo. Abre o Disclosure da primeira seção, se
 * estiver fechado, antes de rolar.
 */
export function navigateToPageTop(
  firstSectionId: string,
  options: NavigateToPageTopOptions = {},
): HTMLElement | null {
  const doc = options.doc ?? document
  const win = options.win ?? window
  const target = findSectionTarget(firstSectionId, doc)
  if (target !== null) openSectionDisclosure(target)

  const behavior = scrollBehaviorFor(options.reducedMotion, win)
  if (typeof win.scrollTo === 'function') {
    win.scrollTo({ top: 0, behavior })
  }
  return target
}
