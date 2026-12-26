import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('mobile layout requirements', () => {
  it('provides touch targets and a single-column breakpoint', () => {
    const css = readFileSync(join(process.cwd(), 'src', 'renderer', 'src', 'styles.css'), 'utf8')
    expect(css).toContain('@media (max-width: 767px)')
    expect(css).toContain('min-height: 44px')
    expect(css).toContain('touch-action: manipulation')
  })

  it('keeps relationship and action controls usable on mobile', () => {
    const css = readFileSync(join(process.cwd(), 'src', 'renderer', 'src', 'styles.css'), 'utf8')
    expect(css).toContain('.relationship-panel')
    expect(css).toContain('.form-grid')
    expect(css).toContain('flex-direction: column')
  })
})
