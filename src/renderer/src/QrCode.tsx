import { useMemo } from 'react'
import encodeQR from 'qr'

/** Der freie Rand gehört zum Code: Ohne ihn erkennen ihn manche Kameras nicht. */
const border = 4

/** Zeichnet den Code als Vektorbild, immer dunkel auf hell. */
export function QrCode({ text, label }: { text: string; label: string }) {
  const { size, path } = useMemo(() => {
    const rows = encodeQR(text, 'raw', { ecc: 'medium', border })
    return {
      size: rows.length,
      path: rows.flatMap((row, y) => row.flatMap((dark, x) => dark ? [`M${x} ${y}h1v1h-1z`] : [])).join('')
    }
  }, [text])
  return (
    <svg className="qr-code" role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  )
}
