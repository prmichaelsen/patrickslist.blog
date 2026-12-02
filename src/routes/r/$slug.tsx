import React from 'react'
import { createFileRoute, Link, notFound } from '@tanstack/react-router'
import { CATEGORY_LABELS } from '~/utils/types'
import { Layout } from '~/components/Layout'
import { seo } from '~/utils/seo'
import { getRecBySlugFn } from '~/utils/serverFns'

export const Route = createFileRoute('/r/$slug')({
  head: ({ loaderData }: { loaderData?: { name?: string; excerpt?: string | null } }) => ({
    meta: loaderData?.name
      ? seo({ title: `${loaderData.name} — Patrick's List`, description: loaderData.excerpt ?? undefined })
      : seo({ title: "Not found — Patrick's List" }),
  }),
  loader: async ({ params }) => {
    const rec = await getRecBySlugFn({ data: { slug: params.slug } })
    if (!rec) throw notFound()
    return rec
  },
  notFoundComponent: () => (
    <Layout>
      <p style={{ color: 'var(--muted)' }}>Place not found. <Link to="/">Back to the list</Link></p>
    </Layout>
  ),
  component: DetailPage,
})

/** Very minimal Markdown renderer for the body_md field. */
function BodyText({ md }: { md: string }) {
  const paragraphs = md.split(/\n\n+/).map(p => p.trim()).filter(Boolean)
  if (paragraphs.length === 0) return null
  return (
    <>
      {paragraphs.map((para, i) => (
        <p key={i} style={{ margin: '0 0 12px', lineHeight: 1.65, color: 'var(--ink)' }}>
          {para}
        </p>
      ))}
    </>
  )
}

function DetailPage() {
  const rec = Route.useLoaderData()!


  return (
    <Layout>
      {/* Back link */}
      <Link
        to="/"
        style={{ color: 'var(--muted)', fontSize: '0.875rem', display: 'inline-flex', alignItems: 'center', gap: '4px', marginBottom: '20px' }}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <path d="M9 11L5 7L9 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
        Back
      </Link>

      <article>
        {/* Header */}
        <div style={{ marginBottom: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
            <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 700, color: 'var(--ink)' }}>
              {rec.name}
            </h1>
            <span style={{
              fontSize: '0.75rem',
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: '0.07em',
              color: 'var(--draw)',
              paddingTop: '4px',
            }}>
              {CATEGORY_LABELS[rec.category] ?? rec.category}
            </span>
          </div>

          {rec.excerpt && (
            <p style={{ margin: '0 0 16px', fontSize: '1rem', color: 'var(--muted)', lineHeight: 1.5 }}>
              {rec.excerpt}
            </p>
          )}

          {/* Meta */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {rec.address && (
              <div style={{ fontSize: '0.875rem', color: 'var(--muted)', display: 'flex', gap: '6px', alignItems: 'flex-start' }}>
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }}>
                  <path d="M7 1C4.79 1 3 2.79 3 5c0 3.5 4 8 4 8s4-4.5 4-8c0-2.21-1.79-4-4-4z" stroke="currentColor" strokeWidth="1.2" fill="none"/>
                  <circle cx="7" cy="5" r="1.2" stroke="currentColor" strokeWidth="1.2" fill="none"/>
                </svg>
                {rec.address}
              </div>
            )}
            {rec.external_url && (
              <div style={{ fontSize: '0.875rem' }}>
                <a
                  href={rec.external_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'var(--balance)' }}
                >
                  Website / Maps
                </a>
              </div>
            )}
          </div>

          {rec.tags && rec.tags.length > 0 && (
            <div style={{ marginTop: '12px', display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
              {(rec.tags ?? []).map((tag: string) => (
                <span key={tag} style={{
                  fontSize: '0.72rem',
                  padding: '2px 10px',
                  borderRadius: '99px',
                  background: 'var(--surface)',
                  border: '1px solid var(--line)',
                  color: 'var(--muted)',
                }}>
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Body */}
        {rec.body_md && rec.body_md.trim() && (
          <div style={{
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: '10px',
            padding: '20px',
          }}>
            <BodyText md={rec.body_md} />
          </div>
        )}
      </article>
    </Layout>
  )
}
