import { describe, it, expect } from 'vitest'
import { matchCount } from './search'

describe('matchCount', () => {
  it('words the announcement for none, one and many', () => {
    expect(matchCount(0)).toBe('No places match')
    expect(matchCount(1)).toBe('1 place')
    expect(matchCount(25)).toBe('25 places')
  })
})
