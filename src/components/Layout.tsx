import React from 'react'
import { Link } from '@tanstack/react-router'

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100dvh' }}>
      <header style={{
        background: 'var(--surface)',
        borderBottom: '1px solid var(--line)',
        position: 'sticky',
        top: 0,
        zIndex: 10,
      }}>
        <div style={{
          maxWidth: '720px',
          margin: '0 auto',
          padding: '0 16px',
          height: '52px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          <Link to="/" style={{ textDecoration: 'none' }}>
            <span style={{
              fontSize: '1.1rem',
              fontWeight: 700,
              color: 'var(--ink)',
              letterSpacing: '-0.01em',
            }}>
              Patrick's List
            </span>
          </Link>
          <nav style={{ display: 'flex', gap: '16px', fontSize: '0.875rem' }}>
            <Link
              to="/about"
              style={{ color: 'var(--muted)', textDecoration: 'none' }}
              activeProps={{ style: { color: 'var(--balance)' } }}
            >
              About
            </Link>
          </nav>
        </div>
      </header>

      <main style={{ flex: 1, maxWidth: '720px', margin: '0 auto', width: '100%', padding: '24px 16px' }}>
        {children}
      </main>

      <footer style={{
        borderTop: '1px solid var(--line)',
        padding: '16px',
        textAlign: 'center',
        fontSize: '0.8rem',
        color: 'var(--muted)',
      }}>
        Patrick's picks for the Priest &amp; University neighborhood, Tempe AZ.
      </footer>
    </div>
  )
}
