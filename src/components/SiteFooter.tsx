// SiteFooter — rendered once from Layout, appears at the bottom of every
// Layout-wrapped page (/, /r/$slug, /about, not-found).
// Not rendered on /ask — that route owns its own full-screen layout.
//
// Bottom padding clears the floating Ask Pat button on mobile:
//   button = 86px height, bottom: 16px → top of button = 102px from bottom.
//   120px gives 18px of clearance above the button.

import React from 'react'

export function SiteFooter() {
  return (
    <footer
      style={{
        textAlign:    'center',
        padding:      '24px 18px 120px',
        fontFamily:   'var(--font-reading)',
        fontSize:     '14px',
        color:        'var(--muted)',
        lineHeight:   1.5,
      }}
    >
      <a
        href="https://buymeacoffee.com/prmichaelsen"
        target="_blank"
        rel="noopener"
        style={{
          color:          'inherit',
          textDecoration: 'underline',
          textDecorationColor: 'var(--fluo)',
        }}
      >
        buy me a coffee
      </a>
      {' • '}
      <a
        href="https://github.com/prmichaelsen/patrickslist.blog"
        target="_blank"
        rel="noopener"
        style={{
          color:          'inherit',
          textDecoration: 'underline',
          textDecorationColor: 'var(--fluo)',
        }}
      >
        github
      </a>
    </footer>
  )
}
