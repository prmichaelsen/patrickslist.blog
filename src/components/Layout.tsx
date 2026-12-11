import React from 'react'
import { Link } from '@tanstack/react-router'
import { SiteFooter } from './SiteFooter'

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100dvh' }}>
      <header style={{
        borderBottom: '2px solid var(--ink)',
        position:     'sticky',
        top:          0,
        zIndex:       10,
        background:   'var(--paper)',
        backgroundImage: 'inherit',
      }}>
        <div style={{
          maxWidth:       '1180px',
          margin:         '0 auto',
          padding:        '0 18px',
          height:         'var(--pl-header-h, 56px)',
          display:        'flex',
          alignItems:     'center',
          justifyContent: 'space-between',
        }}>
          {/* Logo — small-caps Archivo Black block label */}
          <Link to="/" style={{ textDecoration: 'none' }}>
            <span style={{
              fontFamily:    'var(--font-sans)',
              fontSize:      '13px',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              background:    'var(--ink)',
              color:         'var(--paper)',
              padding:       '3px 8px',
            }}>
              Patrick's List
            </span>
          </Link>

          {/* About — Permanent Marker with fluo underline */}
          <Link
            to="/about"
            style={{
              fontFamily:    'var(--font-display)',
              fontSize:      '20px',
              textDecoration: 'none',
              borderBottom:  '3px solid var(--fluo)',
              lineHeight:    1.1,
              color:         'var(--ink)',
            }}
          >
            About
          </Link>
        </div>
      </header>

      <main style={{
        flex:      1,
        maxWidth:  '1180px',
        margin:    '0 auto',
        width:     '100%',
        padding:   '0 18px 32px',
      }}>
        {children}
      </main>

      <SiteFooter />
    </div>
  )
}
