import React from 'react'
import { createFileRoute, Link, notFound } from '@tanstack/react-router'
import { CATEGORY_LABELS } from '~/utils/types'
import type { Recommendation } from '~/utils/types'
import { Layout } from '~/components/Layout'
import { seo, SITE_ORIGIN } from '~/utils/seo'
import { getRecBySlugFn } from '~/utils/serverFns'

// updated_at is a unix timestamp (ms); used as OG image version key.
type DetailLoaderData = { rec: Recommendation; mapsKey: string | null }

export const Route = createFileRoute('/r/$slug')({
  head: ({
    loaderData,
    params,
  }: {
    loaderData?: { rec?: Recommendation | null } | null
    params: { slug: string }
  }) => {
    const url = `${SITE_ORIGIN}/r/${params.slug}`
    if (loaderData?.rec?.name) {
      const rec      = loaderData.rec as Recommendation
      const ogImage  = `${SITE_ORIGIN}/og/r/${params.slug}?v=${rec.updated_at}`
      return {
        meta: seo({
          title:    `${rec.name} — Patrick's List`,
          description: rec.excerpt ?? undefined,
          url,
          type:     'website',
          image:    ogImage,
          imageAlt: rec.name,
        }),
        links: [{ rel: 'canonical', href: url }],
      }
    }
    return {
      meta: [
        ...seo({ title: "Not found — Patrick's List" }),
        { name: 'robots', content: 'noindex' },
      ],
    }
  },
  loader: async ({ params }): Promise<DetailLoaderData> => {
    const result = await getRecBySlugFn({ data: { slug: params.slug } })
    if (!result.rec) throw notFound()
    return { rec: result.rec, mapsKey: result.mapsKey }
  },
  notFoundComponent: () => (
    <Layout>
      <p style={{ color: 'var(--muted)', marginTop: '40px' }}>
        Place not found. <Link to="/" style={{ textDecoration: 'underline wavy var(--fluo)' }}>Back to the list</Link>
      </p>
    </Layout>
  ),
  component: DetailPage,
})

// ── Structured data ──────────────────────────────────────────────────────────

const SCHEMA_TYPE: Record<string, string> = {
  food:          'FoodEstablishment',
  drink:         'BarOrPub',
  coffee:        'CafeOrCoffeeShop',
  shopping:      'Store',
  entertainment: 'EntertainmentBusiness',
  outdoors:      'SportsActivityLocation',
  services:      'LocalBusiness',
  other:         'LocalBusiness',
}

function LocalBusinessJsonLd({ rec, slug }: { rec: Recommendation; slug: string }) {
  const type = SCHEMA_TYPE[rec.category] ?? 'LocalBusiness'
  const url  = `${SITE_ORIGIN}/r/${slug}`
  const ld: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type':    type,
    name:       rec.name,
    url,
  }
  if (rec.excerpt) ld.description = rec.excerpt
  else if (rec.body_md) ld.description = rec.body_md.slice(0, 200).trim()
  if (rec.address) ld.address = { '@type': 'PostalAddress', streetAddress: rec.address }
  if (rec.external_url) ld.sameAs = rec.external_url
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }}
    />
  )
}

/** Minimal Markdown renderer for body_md. */
function BodyText({ md }: { md: string }) {
  const paragraphs = md.split(/\n\n+/).map(p => p.trim()).filter(Boolean)
  if (paragraphs.length === 0) return null
  return (
    <>
      {paragraphs.map((para, i) => (
        <p key={i} style={{ margin: '0 0 14px', lineHeight: 1.65 }}>
          {para}
        </p>
      ))}
    </>
  )
}

const DAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
const DAY_LABELS: Record<string, string> = {
  mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu',
  fri: 'Fri', sat: 'Sat', sun: 'Sun',
}

function HoursDisplay({ hoursJson }: { hoursJson: string | null }) {
  if (!hoursJson) return null
  let hours: Record<string, string>
  try { hours = JSON.parse(hoursJson) } catch { return null }
  const days = DAY_ORDER.filter(d => hours[d] !== undefined)
  if (days.length === 0) return null
  const jsDay   = new Date().getDay()
  const todayKey = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][jsDay]
  return (
    <div className="detail-meta-row">
      {/* clock icon */}
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }}>
        <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeWidth="1.2" fill="none" />
        <path d="M7 4v3l2 1.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div>
        {days.map(day => {
          const isToday = day === todayKey
          const val     = hours[day]
          const isClosed = val === 'closed'
          return (
            <div key={day} style={{
              display:    'flex',
              gap:        '8px',
              fontWeight: isToday ? 700 : undefined,
              color:      isToday ? 'var(--ink)' : 'var(--muted)',
            }}>
              <span style={{ width: '32px' }}>{DAY_LABELS[day]}</span>
              <span style={{ color: isClosed ? 'var(--muted)' : (isToday ? 'var(--ink)' : 'var(--muted)') }}>
                {val}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function MapsSection({ name, address, mapsKey }: { name: string; address: string | null; mapsKey: string | null }) {
  const q          = address ? `${name}, ${address}` : `${name} Tempe AZ`
  const searchUrl  = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`

  return (
    <div style={{ marginTop: '24px' }}>
      {mapsKey && (
        <div style={{ border: '2px solid var(--ink)', marginBottom: '10px', boxShadow: '4px 4px 0 var(--ink)' }}>
          <iframe
            title={`Map of ${name}`}
            src={`https://www.google.com/maps/embed/v1/place?key=${mapsKey}&q=${encodeURIComponent(q)}`}
            width="100%"
            height="240"
            style={{ border: 0, display: 'block', width: '100%' }}
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
          />
        </div>
      )}
      <a href={searchUrl} target="_blank" rel="noopener noreferrer" className="detail-link-btn">
        Open in Google Maps
      </a>
    </div>
  )
}

function DetailPage() {
  const { rec, mapsKey } = Route.useLoaderData() as DetailLoaderData
  const { slug }         = Route.useParams()
  const catLabel         = CATEGORY_LABELS[rec.category] ?? rec.category

  return (
    <Layout>
      <LocalBusinessJsonLd rec={rec} slug={slug} />

      {/* Back link */}
      <Link
        to="/"
        style={{
          display:     'inline-flex',
          alignItems:  'center',
          gap:         '4px',
          marginTop:   '24px',
          marginBottom:'20px',
          fontFamily:  'var(--font-sans)',
          fontSize:    '12px',
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          color:       'var(--ink)',
          textDecoration: 'none',
        }}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <path d="M9 11L5 7L9 3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Back
      </Link>

      <article>
        {/* Header */}
        <div style={{ marginBottom: '24px' }}>
          <span className="detail-cat-badge">{catLabel}</span>
          <h1 className="detail-name">{rec.name}</h1>

          {rec.excerpt && (
            <p style={{ margin: '0 0 18px', fontSize: '1rem', lineHeight: 1.6, color: 'var(--muted)' }}>
              {rec.excerpt}
            </p>
          )}

          {/* Meta: address, hours, website */}
          <div>
            {rec.address && (
              <div className="detail-meta-row">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }}>
                  <path d="M7 1C4.79 1 3 2.79 3 5c0 3.5 4 8 4 8s4-4.5 4-8c0-2.21-1.79-4-4-4z" stroke="currentColor" strokeWidth="1.2" fill="none" />
                  <circle cx="7" cy="5" r="1.2" stroke="currentColor" strokeWidth="1.2" fill="none" />
                </svg>
                {rec.address}
              </div>
            )}
            <HoursDisplay hoursJson={rec.hours_json ?? null} />
            {rec.external_url && (
              <div style={{ marginTop: '6px' }}>
                <a href={rec.external_url} target="_blank" rel="noopener noreferrer" className="detail-link-btn">
                  Website
                </a>
              </div>
            )}
          </div>

          {rec.tags && rec.tags.length > 0 && (
            <div className="detail-tags">
              {(rec.tags ?? []).map((tag: string) => (
                <span key={tag}>{tag}</span>
              ))}
            </div>
          )}
        </div>

        {/* Body */}
        {rec.body_md && rec.body_md.trim() && (
          <div className="detail-body-block">
            <BodyText md={rec.body_md} />
          </div>
        )}

        {/* Map */}
        <MapsSection name={rec.name} address={rec.address ?? null} mapsKey={mapsKey} />
      </article>
    </Layout>
  )
}
