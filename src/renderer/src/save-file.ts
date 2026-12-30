export function save(fileName: string, content: Uint8Array): void {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([content as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' }))
  link.download = fileName
  link.click()
  // Der Browser liest die Datei erst nach dem Klick.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}
