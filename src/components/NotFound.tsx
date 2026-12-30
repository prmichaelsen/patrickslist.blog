/* @scry.entry
id: code.patrickslist-not-found~aa5b8ad8
kind: code
status: active
weight: 0.2
tags: ["topic:patrickslist", "patrickslist", "topic:a11y", "a11y"]
summary: >
  The 404 view with an h1 and a link home, used for unknown URLs and unknown place slugs. Also: NotFound, notFoundComponent, Page not found, Place not found.
applies: changing the patrickslist 404 page
seeded_questions:
  - "Where is the patrickslist 404 page?"
@scry.entry.end */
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
