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

  it('leaves pinching to the tree and room for the bottom bar', () => {
    const css = readFileSync(join(process.cwd(), 'src', 'renderer', 'src', 'styles.css'), 'utf8')
    const html = readFileSync(join(process.cwd(), 'src', 'renderer', 'server.html'), 'utf8')
    expect(css).toContain('touch-action: pan-x pan-y')
    expect(css).toContain('env(safe-area-inset-bottom)')
    expect(html).toContain('viewport-fit=cover')
  })

  it('shows search hits beside the field when a landscape keyboard leaves little height', () => {
    const css = readFileSync(join(process.cwd(), 'src', 'renderer', 'src', 'styles.css'), 'utf8').replace(/\r\n/g, '\n')
    const short = css.split('@media (max-height: 300px) {\n')[1]?.split('\n}\n')[0]
    expect(short).toMatch(/header:has\(\.person-search:focus-within \.search-hits\) \{[^}]*position: fixed;[^}]*inset: 0;/)
    expect(short).toMatch(/\.person-search:focus-within \.search-hits \{[^}]*position: static;[^}]*overflow-y: auto;/)
  })
})
