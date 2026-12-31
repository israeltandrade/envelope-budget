/**
 * Money is always represented as an integer number of cents (ADR-0003).
 * Formatting and parsing happen only at the UI edge.
 */
export type Cents = number

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
})

export function formatBRL(cents: Cents): string {
  return brlFormatter.format(cents / 100)
}

/**
 * Parses a pt-BR friendly amount ("1.234,56", "1234,56", "1234.56")
 * into integer cents. Returns null when the text is not a valid,
 * non-negative amount with at most two decimal places.
 */
export function parseAmountToCents(text: string): Cents | null {
  const cleaned = text
    .replace(/R\$/gi, '')
    .replace(/[\s\u00a0]/g, '')
    .trim()

  if (cleaned === '') {
    return null
  }

  let normalized: string
  if (cleaned.includes(',')) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.')
  } else {
    const parts = cleaned.split('.')
    normalized =
      parts.length === 2 && parts[1] !== undefined && parts[1].length <= 2
        ? cleaned
        : parts.join('')
  }

  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    return null
  }

  const [whole, fraction = ''] = normalized.split('.')
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))

  return Number.isSafeInteger(cents) ? cents : null
}

/**
 * Formats cents for an editable money input, including the BRL prefix so
 * every amount field shows the same masked value on blur and when prefilled.
 */
export function formatCentsForInput(cents: Cents): string {
  return formatBRL(cents)
}

export interface AmountTextNormalization {
  text: string
  truncated: boolean
}

function cleanAmountText(raw: string): string {
  let text = raw
    .replace(/R\$/gi, '')
    .replace(/[\s\u00a0]/g, '')
    .replace(/[^\d.,]/g, '')

  if (text === '') {
    return ''
  }

  const lastComma = text.lastIndexOf(',')
  if (lastComma !== -1) {
    const whole = text.slice(0, lastComma).replace(/,/g, '')
    const decimals = text.slice(lastComma + 1).replace(/,/g, '')
    text = `${whole},${decimals}`
  }

  return text.replace(/^[.,]+/, '').replace(/[.,]+$/, '')
}

export interface NormalizedAmountInput {
  text: string
  cents: Cents | null
  truncated: boolean
}

/**
 * Normalizes free-form amount input at the UI edge: removes stray
 * characters and separators, keeps at most two decimal places and
 * parses the result into integer cents.
 */
export function normalizeAmountInput(raw: string): NormalizedAmountInput {
  const cleaned = cleanAmountText(raw)
  const truncated = truncateExtraAmountDecimals(cleaned)

  return {
    text: truncated.text,
    cents: parseAmountToCents(truncated.text),
    truncated: truncated.truncated,
  }
}

/**
 * Amounts have at most two decimal places. When someone types more than
 * that (for example "0,000500"), keep the first two decimal digits and
 * report that the text was adjusted. Other invalid shapes are left alone
 * so the caller can show a blocking validation error.
 */
export function truncateExtraAmountDecimals(
  text: string,
): AmountTextNormalization {
  const cleaned = text
    .replace(/R\$/gi, '')
    .replace(/[\s\u00a0]/g, '')
    .trim()

  if (!cleaned.includes(',')) {
    return { text: cleaned, truncated: false }
  }

  const match = /^(\d{1,3}(?:\.\d{3})*|\d+),(\d{3,})$/.exec(cleaned)
  if (match === null) {
    return { text: cleaned, truncated: false }
  }

  const whole = match[1] ?? ''
  const decimals = match[2] ?? ''

  return {
    text: `${whole},${decimals.slice(0, 2)}`,
    truncated: true,
  }
}
