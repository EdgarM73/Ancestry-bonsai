import { createContext, useContext } from 'react'
import type { Place } from './runtime'
import type { Session } from './server-api'

/**
 * Rechte für die Anzeige; abgelehnt wird im Server. Nur dort gibt es eine Anmeldung: Ohne sie, also in der Desktop-App
 * und im Browser, ist alles erlaubt, ebenso in der Demo.
 */
export const canManage = (session: Session | undefined): boolean =>
  session === undefined || session.demo || session.role === 'admin'

export const canEdit = (session: Session | undefined): boolean => canManage(session) || session?.role === 'editor'

/** Ob die Seiten Schaltflächen zum Ändern zeigen. */
export const EditingContext = createContext(true)
export const useEditing = (): boolean => useContext(EditingContext)

/** Hochladen geht nur im Browser auf dem Server, nicht in der Demo; ob jemand ändern darf, entscheidet „EditingContext“. */
export const canUpload = (place: Place, session: Session | undefined): boolean => place === 'server' && !session?.demo
export const UploadContext = createContext(false)
