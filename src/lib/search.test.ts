/* @scry.entry
id: code.patrickslist-match-count-test~d84ecff4
kind: code
status: active
weight: 0.2
tags: ["topic:patrickslist", "patrickslist", "topic:a11y", "a11y"]
summary: >
  Tests the wording the home page announces to screen readers after a search or filter change. Also: matchCount, result count, WCAG 4.1.3, role status.
applies: changing the patrickslist search result announcement
seeded_questions:
  - "matchCount result count announcement test"
@scry.entry.end */
import { describe, it, expect } from 'vitest'
import { matchCount } from './search'

describe('matchCount', () => {
  it('words the announcement for none, one and many', () => {
    expect(matchCount(0)).toBe('No places match')
    expect(matchCount(1)).toBe('1 place')
    expect(matchCount(25)).toBe('25 places')
  })
})
