/** Description is optional; keep empty rows readable in lists and dialogs. */
export function movementDescriptionText(description: string): string {
  return description.trim() === '' ? 'Sem descrição' : description
}
