/** The home URL's search params: what is kept, what is dropped, what stays text. */
import { describe, expect, it } from 'vitest'
import { MAX_QUERY, filterKey, parseSearch, readListFilter, stringifySearch } from './list-filter'

describe('readListFilter', () => {
  it('keeps text and a known category', () => {
    expect(readListFilter({ q: 'pizza ', category: 'food' })).toEqual({ q: 'pizza ', category: 'food' })
  })

  it.each([
    [{ q: '   ' }], [{ q: 7 }], [{ category: 'nope' }], [{ category: 'constructor' }], [{ other: 'x' }],
  ])('drops %j', (search) => {
    expect(readListFilter(search)).toEqual({ q: undefined, category: undefined })
  })

  it('cuts very long text', () => {
    expect(readListFilter({ q: 'a'.repeat(5000) }).q).toHaveLength(MAX_QUERY)
  })
})

it('filterKey treats blank and absent alike', () => {
  expect(filterKey({ q: ' ', category: '' })).toBe(filterKey({}))
  expect(filterKey({ q: 'a' })).not.toBe(filterKey({ category: 'food' }))
})

describe('search parser', () => {
  it.each(['1.10', '917e4825', 'true', '"quoted"', '[1]', 'a b&c=d', 'café'])('round-trips %s as text', (q) => {
    expect(parseSearch(stringifySearch({ q }))).toEqual({ q })
  })

  it('writes nothing for an empty filter', () => {
    expect(stringifySearch(readListFilter({}) as Record<string, unknown>)).toBe('')
  })
})
