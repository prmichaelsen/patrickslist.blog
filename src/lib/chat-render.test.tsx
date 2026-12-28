import { describe, it, expect } from 'vitest'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { renderTextWithRefs } from './chat-render'

const refs = [{ slug: 'casey-moores', name: 'Casey Moores' }]
const html = (text: string) => renderToStaticMarkup(<>{renderTextWithRefs(text, refs, () => {})}</>)

describe('renderTextWithRefs', () => {
  it('keeps a ref name inside bold bold, with no literal asterisks', () => {
    const out = html('Try **Casey Moores** tonight.')
    expect(out).not.toContain('**')
    expect(out).toMatch(/<strong><button[^>]*>Casey Moores<\/button><\/strong>/)
  })

  it('renders bold that only holds a ref name in part', () => {
    const out = html('**Casey Moores patio**\nGo.')
    expect(out).not.toContain('**')
    expect(out).toContain('patio</strong><br/>Go.')
  })
})
