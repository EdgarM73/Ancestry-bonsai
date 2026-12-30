/** Ein Abgleich-Ort ist ein Ordner oder, ab Version 2.1, die Adresse eines eigenen Servers. */
export const exchangePath = '/abgleich/'

export interface SyncPlace {
  folder: string
  /** Zugang dieses Geräts; nur bei einem Server. */
  access?: string
}

export const isRemotePlace = (folder: string): boolean => /^https?:\/\//.test(folder)

const isLocal = ({ hostname }: URL): boolean => ['localhost', '127.0.0.1', '[::1]'].includes(hostname)

/** Adresse und Zugang in einem Text, damit nur einer zu kopieren ist. Der Teil nach „#“ geht nie als Adresse auf die Reise. */
export const formatConnectionCode = (origin: string, access: string): string => `${origin}${exchangePath}#${access}`

/** Seite hinter dem QR-Code für ein eigenes Gerät. Wer ihn mit der Kamera statt mit der App liest, erfährt dort, was zu tun ist. */
export const pairingPath = '/verbinden'
export const pairingMinutes = 10
/** Hier tauscht die App den einmaligen Code aus dem QR-Code gegen Zugang, Schlüssel und Einstellungen. */
export const redeemPath = 'einrichten'

export const formatPairingLink = (origin: string, token: string): string => `${origin}${pairingPath}#${token}`

export function isPairingLink(text: string): boolean {
  const link = text.trim()
  return URL.canParse(link) && new URL(link).pathname === pairingPath
}

export const parsePairingLink = (link: string): Required<SyncPlace> => parsePlace(link, pairingPath,
  'Das ist kein QR-Code zum Verbinden eines Geräts. Bitte legen Sie ihn in den Einstellungen des Servers unter „Geräte verbinden“ an.')

export const parseConnectionCode = (code: string): Required<SyncPlace> => parsePlace(code, exchangePath,
  'Das ist kein vollständiger Verbindungscode. Bitte kopieren Sie ihn ganz aus den Einstellungen des Servers.')

function parsePlace(code: string, path: string, problem: string): Required<SyncPlace> {
  const text = code.trim()
  const url = URL.canParse(text) ? new URL(text) : undefined
  const access = url?.hash.slice(1) ?? ''
  if (!url || url.pathname !== path || !/^[\w-]{43}$/.test(access)) throw new Error(problem)
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocal(url))) {
    throw new Error('Die Adresse des Servers muss mit https:// beginnen, sonst ginge der Zugang unverschlüsselt durchs Netz.')
  }
  return { folder: `${url.origin}${exchangePath}`, access }
}

/** Größer darf keine Datei des Abgleichs sein. */
export const maxFileBytes = 256 * 1024 * 1024

/** Unter diesem Pfad gibt der Server einem eigenen Gerät einzelne Bilder. Sie gehören nicht zu den Dateien des Abgleichs. */
export const picturePath = 'bilder/'

/** Hierhin sendet ein eigenes Gerät neue Fotos. Ein älterer Server kennt den Pfad nicht und antwortet mit 404. */
export const photoPath = 'fotos/'
