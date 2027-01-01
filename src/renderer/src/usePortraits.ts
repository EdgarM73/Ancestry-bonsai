import { useEffect, useState } from 'react'
import { errorMessage } from '../../shared/error-message'
import type { Portrait } from '../../shared/types'

/** So viele Personen je Anfrage; jede Antwort trägt die Bilder gleich mit. */
const batch = 50

type Cache = Map<string, Promise<Portrait | undefined>>

/** Fragt nur nach Personen, die noch nicht im Speicher sind. */
export async function loadPortraits(
  personIds: string[], cache: Cache, list: (ids: string[]) => Promise<Portrait[]>
): Promise<Map<string, Portrait>> {
  const unknown = personIds.filter((id) => !cache.has(id))
  for (let start = 0; start < unknown.length; start += batch) {
    const ids = unknown.slice(start, start + batch)
    const request = list(ids).then((found) => new Map(found.map((portrait) => [portrait.personId, portrait])))
    for (const id of ids) {
      cache.set(id, request.then((found) => found.get(id)))
      // Ein gescheiterter Versuch bleibt nicht im Speicher.
      cache.get(id)!.catch(() => cache.delete(id))
    }
  }
  const found = await Promise.all(personIds.map((id) => cache.get(id)))
  return new Map(found.flatMap((portrait) => portrait ? [[portrait.personId, portrait] as const] : []))
}

/** Je Stand des Bestands ein eigener Speicher; er verschwindet mit ihm. */
const caches = new WeakMap<object, Cache>()
const none: ReadonlyMap<string, Portrait> = new Map()

export interface Portraits {
  portraits: ReadonlyMap<string, Portrait>
  /** Alle gefragten Porträts sind geladen. */
  ready: boolean
  problem?: string
}

/** „revision“ ändert sich mit jeder Änderung am Bestand; ohne sie gibt es keine Porträts. */
export function usePortraits(personIds: string[], revision: object | undefined): Portraits {
  const key = personIds.join()
  const [loaded, setLoaded] = useState<{ key: string; revision?: object; portraits: ReadonlyMap<string, Portrait>; problem?: string }>(
    { key: '', portraits: none })

  useEffect(() => {
    if (!revision || personIds.length === 0) return
    let current = true
    const cache = caches.get(revision) ?? new Map()
    caches.set(revision, cache)
    loadPortraits(personIds, cache, (ids) => window.api.listPortraits(ids)).then(
      (portraits) => { if (current) setLoaded({ key, revision, portraits }) },
      (error) => { if (current) setLoaded({ key, revision, portraits: none, problem: errorMessage(error) }) })
    return () => {
      current = false
    }
  }, [key, revision])

  if (!revision || personIds.length === 0) return { portraits: none, ready: true }
  // Bis der neue Stand da ist, bleiben die bisherigen Bilder stehen.
  return { portraits: loaded.portraits, ready: loaded.key === key && loaded.revision === revision, problem: loaded.problem }
}

/** Das Porträt der Person, wenn es aus diesem Bild stammt. */
export async function portraitFrom(personId: string, mediaId: string): Promise<Portrait | undefined> {
  const [portrait] = await window.api.listPortraits([personId])
  return portrait?.mediaId === mediaId ? portrait : undefined
}

/** Ob Porträts erscheinen, gilt je Gerät und wird nicht abgeglichen. */
const switchKey = 'portraits'

export function readPortraitSwitch(): boolean {
  try {
    return localStorage.getItem(switchKey) !== 'off'
  } catch {
    return true
  }
}

export function storePortraitSwitch(shown: boolean): void {
  try {
    localStorage.setItem(switchKey, shown ? 'on' : 'off')
  } catch {
    // Dann gilt die Wahl nur, solange die Seite offen ist.
  }
}

export function usePortraitSwitch(): [boolean, (shown: boolean) => void] {
  const [shown, setShown] = useState(readPortraitSwitch)
  return [shown, (next) => {
    storePortraitSwitch(next)
    setShown(next)
  }]
}

/**
 * Fragt nach und löst die Zuordnungen. Stammt das Porträt der Person aus diesem Bild, geht es mit, und die Frage sagt es.
 * Ohne „personId“ bleibt jedes Porträt.
 */
export async function unlinkWithPortrait(
  personId: string | undefined, mediaId: string, linkIds: string[], question: string
): Promise<boolean> {
  const portrait = personId ? await portraitFrom(personId, mediaId) : undefined
  const also = portrait ? ' Auch das Porträt aus diesem Bild wird entfernt.' : ''
  if (!window.confirm(question + also)) return false
  for (const id of linkIds) await window.api.unlinkMedia(id)
  if (portrait) await window.api.deletePortrait(portrait.id)
  return true
}
