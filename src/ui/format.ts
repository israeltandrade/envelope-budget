/**
 * Produces a `dd/mm/aaaa às HH:mm` string (no seconds, pt-BR convention).
 * Used for the "Última exportação/restauração" display (BACKUP-11) and the
 * modal's "Gerado em" key-value row, so both read the same date language.
 */
export function formatDateTimeLocal(date: Date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0')
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const yyyy = date.getFullYear()
  const hh = String(date.getHours()).padStart(2, '0')
  const min = String(date.getMinutes()).padStart(2, '0')
  return `${dd}/${mm}/${yyyy} às ${hh}:${min}`
}
