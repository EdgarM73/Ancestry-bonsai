import { errorMessage } from '../../shared/error-message'
import { signOut } from './server-api'
import type { Session } from './server-api'

/** Wer angemeldet ist; nur bei der Docker-Version. */
interface SessionPanelProps {
  session: Session
  /** Fragt vor dem Abmelden nach nicht gespeicherten Eingaben. */
  mayLeave: () => boolean
  onStatus: (status: string) => void
}

export function SessionPanel({ session, mayLeave, onStatus }: SessionPanelProps) {
  if (!session.name && !session.guest) return null
  return (
    <div className="session">
      <span>{session.guest ? 'Nur ansehen' : session.name}</span>
      <button type="button" onClick={() => {
        if (session.invited && !window.confirm('Wirklich abmelden? Um wieder hineinzukommen, brauchen Sie eine neue Einladung.')) return
        if (!mayLeave()) return
        signOut().catch((error) => onStatus(`Abmelden fehlgeschlagen: ${errorMessage(error)}`))
      }}>Abmelden</button>
    </div>
  )
}
