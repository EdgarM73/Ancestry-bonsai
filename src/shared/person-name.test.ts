import { describe, expect, it } from 'vitest'
import { assertHasName, displayName, hasName } from './person-name'

describe('Personennamen', () => {
  it('verlangt mindestens einen Namensteil', () => {
    expect(hasName({ firstName: 'Anna', lastName: '' })).toBe(true)
    expect(hasName({ firstName: ' ', lastName: 'Muster' })).toBe(true)
    expect(() => assertHasName({ firstName: ' ', lastName: '' })).toThrow('mindestens einen')
  })

  it('zeigt unvollständige Namen ohne überflüssige Leerzeichen', () => {
    expect(displayName({ firstName: 'Anna', lastName: 'Muster' })).toBe('Anna Muster')
    expect(displayName({ firstName: '', lastName: 'Muster' })).toBe('Muster')
    expect(displayName({ firstName: '', lastName: '' })).toBe('Ohne Namen')
  })
})
