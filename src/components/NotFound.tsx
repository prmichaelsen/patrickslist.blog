/** 404 view: unknown URLs and unknown place slugs. */

import { Link } from '@tanstack/react-router'
import { Layout } from './Layout'

export function NotFound({ title }: { title: string }) {
  return (
    <Layout>
      <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '28px', fontWeight: 400, margin: '40px 0 12px' }}>
        {title}
      </h1>
      <p>
        <Link to="/" style={{ textDecoration: 'underline wavy var(--fluo)' }}>Back to the list</Link>
      </p>
    </Layout>
  )
}
