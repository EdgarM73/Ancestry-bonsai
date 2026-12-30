import { useEffect, useRef, useState } from 'react'
import decodeQR from 'qr/decode.js'

/** Größer braucht das Bild nicht zu sein; kleiner rechnet jedes Handy schnell genug. */
const maxSide = 800
const pauseMs = 120

/** Liefert den Text eines QR-Codes im Bild oder undefined. */
export function readQr(image: { width: number; height: number; data: Uint8ClampedArray }): string | undefined {
  try {
    return decodeQR(image) || undefined
  } catch {
    // So meldet die Bibliothek ein Bild ohne lesbaren Code.
    return undefined
  }
}

function describe(error: unknown): string {
  const { name } = error as DOMException
  if (name === 'NotAllowedError') {
    return 'Die App darf die Kamera nicht benutzen. Erlauben Sie es in den Einstellungen des Handys unter „Berechtigungen“ oder '
      + 'fügen Sie einen Verbindungscode ein.'
  }
  return name === 'NotFoundError' ? 'Auf diesem Gerät gibt es keine Kamera.' : 'Die Kamera lässt sich gerade nicht öffnen.'
}

/** Zeigt das Kamerabild, bis ein Code gelesen ist. Die Bilder bleiben im Speicher der App und werden nirgends abgelegt. */
export function QrScanner({ onRead, onCancel }: { onRead: (text: string) => void; onCancel: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const read = useRef(onRead)
  read.current = onRead
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let stream: MediaStream | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d', { willReadFrequently: true })!

    function look(): void {
      const { videoWidth, videoHeight } = video.current!
      if (videoWidth > 0) {
        const scale = Math.min(1, maxSide / Math.max(videoWidth, videoHeight))
        canvas.width = Math.round(videoWidth * scale)
        canvas.height = Math.round(videoHeight * scale)
        context.drawImage(video.current!, 0, 0, canvas.width, canvas.height)
        const text = readQr(context.getImageData(0, 0, canvas.width, canvas.height))
        if (text) {
          read.current(text)
          return
        }
      }
      timer = setTimeout(look, pauseMs)
    }

    async function start(): Promise<void> {
      try {
        const opened = await navigator.mediaDevices.getUserMedia({
          audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }
        })
        // Inzwischen kann schon abgebrochen sein; die Kamera darf dann nicht weiterlaufen.
        if (stopped) {
          for (const track of opened.getTracks()) track.stop()
          return
        }
        stream = opened
        video.current!.srcObject = stream
        await video.current!.play()
        look()
      } catch (reason) {
        if (!stopped) setError(describe(reason))
      }
    }
    void start()
    return () => {
      stopped = true
      clearTimeout(timer)
      for (const track of stream?.getTracks() ?? []) track.stop()
    }
  }, [])

  return (
    <div className="qr-scanner">
      {error ? <p role="alert" className="field-error">{error}</p> : (
        <>
          <p>Halten Sie die Kamera auf den QR-Code.</p>
          <video ref={video} muted playsInline aria-label="Kamerabild" />
        </>
      )}
      <button type="button" onClick={onCancel}>{error ? 'Schließen' : 'Abbrechen'}</button>
    </div>
  )
}
