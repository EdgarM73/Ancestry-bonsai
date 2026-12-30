import { MobileBuffer } from './buffer'

/** Muss der erste Import des Workers sein: Manche Module legen schon beim Laden einen Buffer an. */
Object.assign(globalThis, { Buffer: MobileBuffer })
