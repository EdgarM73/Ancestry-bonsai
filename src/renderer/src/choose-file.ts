/** Muss unmittelbar aus einem Klick heraus aufgerufen werden, sonst öffnet der Browser keine Auswahl. */
export function chooseFile(image?: 'camera' | 'gallery'): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.hidden = true
    if (image) input.accept = 'image/*'
    if (image === 'camera') input.setAttribute('capture', 'environment')
    // Ohne Einschränkung auf .ged: Handys kennen die Endung nicht und würden die Datei sperren.
    const finish = (file: File | null): void => {
      input.remove()
      resolve(file)
    }
    input.addEventListener('change', () => finish(input.files?.[0] ?? null))
    input.addEventListener('cancel', () => finish(null))
    document.body.append(input)
    input.click()
  })
}
