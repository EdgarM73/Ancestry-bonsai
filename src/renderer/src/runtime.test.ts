import { describe, expect, it } from 'vitest'
import { findPlace, isAndroidApp, isDesktopApp } from './runtime'

describe('Laufzeitumgebung', () => {
  it('unterscheidet Desktop-Anwendung und Browser', () => {
    const chrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/150.0.0.0'
    expect(isDesktopApp(`${chrome} Electron/45.8.2 Safari/537.36`)).toBe(true)
    expect(isDesktopApp(`${chrome} Safari/537.36`)).toBe(false)
    expect(findPlace(`${chrome} Electron/45.8.2 Safari/537.36`, undefined)).toBe('desktop')
    expect(findPlace(`${chrome} Safari/537.36`, undefined)).toBe('browser')
    expect(findPlace(`${chrome} Safari/537.36`, 'server')).toBe('server')
    expect(isAndroidApp(`${chrome} Safari/537.36`)).toBe(false)
    expect(isAndroidApp(`${chrome} Mobile Safari/537.36 AncestryBonsaiAndroid`)).toBe(true)
  })
})
