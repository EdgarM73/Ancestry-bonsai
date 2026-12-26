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

export function parseConnectionCode(code: string): Required<SyncPlace> {
  const text = code.trim()
  const url = URL.canParse(text) ? new URL(text) : undefined
  const access = url?.hash.slice(1) ?? ''
  if (!url || url.pathname !== exchangePath || !/^[\w-]{43}$/.test(access)) {
    throw new Error('Das ist kein vollständiger Verbindungscode. Bitte kopieren Sie ihn ganz aus den Einstellungen des Servers.')
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocal(url))) {
    throw new Error('Die Adresse des Servers muss mit https:// beginnen, sonst ginge der Zugang unverschlüsselt durchs Netz.')
  }
  return { folder: `${url.origin}${exchangePath}`, access }
}
