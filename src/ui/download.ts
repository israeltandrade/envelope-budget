export interface DownloadOptions {
  filename: string
  content: string
  mimeType: string
}

/** Browser download at the UI edge: a Blob URL and a temporary anchor. */
export function downloadTextFile({
  filename,
  content,
  mimeType,
}: DownloadOptions): void {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}
