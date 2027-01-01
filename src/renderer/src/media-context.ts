import { createContext } from 'react'
import type { MediaPreview, MediaRecords, Person, Relationship } from '../../shared/types'
import type { OnChanged } from './forms'

export interface MediaData {
  records: MediaRecords
  people: Person[]
  relationships: Relationship[]
  onOpenPerson: (personId: string) => void
  onChanged: OnChanged
  onError: (message: string) => void
  /** Liest jede Vorschau nur einmal, auch wenn ein Bild an mehreren Stellen steht. */
  preview?: (mediaId: string) => Promise<MediaPreview>
}

/** Bestand für die Bilder an Belegen, Quellen und Ereignissen; ohne ihn zeigen diese Stellen nichts. */
export const MediaContext = createContext<MediaData | null>(null)
