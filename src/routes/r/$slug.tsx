import React from 'react'
import { createFileRoute, Link, notFound } from '@tanstack/react-router'
import { CATEGORY_LABELS } from '~/utils/types'
import type { Recommendation } from '~/utils/types'
import { Layout } from '~/components/Layout'
import { seo, SITE_ORIGIN } from '~/utils/seo'
import { getRecBySlugFn } from '~/utils/serverFns'

type DetailLoaderData = { rec: Recommendation; mapsKey: string | null }

export const Route = createFileRoute('/r/$slug')({
  head: ({
    loaderData,
    params,
  }: {
    loaderData?: { rec?: { name?: string; excerpt?: string | null } | null }
    params: { slug: string }
  }) => {
    const url = `${SITE_ORIGIN}/r/${params.slug}`
    return loaderData?.rec?.name
      ? {
          meta:  seo({ title: `${loaderData.rec.name} — Patrick's List`, description: loaderData.rec.excerpt ?? undefined, url, type: 'website' }),
          links: [{ rel: 'canonical', href: url }],
        }
      : {
          meta:  seo({ title: "Not found — Patrick's List" }),
        }
  },
  loader: async ({ params }): Promise<DetailLoaderData> => {
    const result = await getRecBySlugFn({ data: { slug: params.slug } })
    if (!result.rec) throw notFound()
    return { rec: result.rec, mapsKey: result.mapsKey }
  },
  notFoundComponent: () => (
    <Layout>
      <p style={{ color: 'var(--muted)' }}>Place not found. <Link to="/">Back to the list</Link></p>
    </Layout>
  ),
  component: DetailPage,
})

// ── Structured data ──────────────────────────────────────────────────────────

/** Map patrickslist category to the most specific schema.org LocalBusiness type. */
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

  // Build the structured data object — only include fields we have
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
      // Safe: JSON.stringify escapes all HTML-unsafe characters
      // eslint-disable-next-line react/no-danger
      dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }}
    />
  )
}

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

const DAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
const DAY_LABELS: Record<string, string> = {
  mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu',
  fri: 'Fri', sat: 'Sat', sun: 'Sun',
}

/**
 * Displays structured hours from the hours_json field.
 * Highlights today's day. Shows nothing if hours_json is absent or malformed.
 */
function HoursDisplay({ hoursJson }: { hoursJson: string | null }) {
  if (!hoursJson) return null
  let hours: Record<string, string>
  try {
    hours = JSON.parse(hoursJson)
  } catch {
    return null
  }
  const days = DAY_ORDER.filter(d => hours[d] !== undefined)
  if (days.length === 0) return null
  // js Date().getDay(): 0=Sun, 1=Mon ... 6=Sat → map to our keys
  const jsDay = new Date().getDay()
  const todayKey = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][jsDay]
  return (
    <div style={{ fontSize: '0.875rem', color: 'var(--muted)', display: 'flex', gap: '6px', alignItems: 'flex-start' }}>
      {/* clock icon */}
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }}>
        <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeWidth="1.2" fill="none"/>
        <path d="M7 4v3l2 1.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
      <div>
        {days.map(day => {
          const isToday = day === todayKey
          const val = hours[day]
          const isClosed = val === 'closed'
          return (
            <div key={day} style={{
              display: 'flex',
              gap: '8px',
              color: isToday ? 'var(--ink)' : 'var(--muted)',
              fontWeight: isToday ? 600 : undefined,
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

/** Google Maps embed + "Open in Google Maps" link.
 *
 * When mapsKey is present: renders an iframe in Maps Embed API place mode,
 * free tier with no usage caps, followed by an "Open in Google Maps" link.
 * When mapsKey is absent: renders only the "Open in Google Maps" link.
 */
function MapsSection({ name, address, mapsKey }: { name: string; address: string | null; mapsKey: string | null }) {
  // Build the place query: "Name, Address" or "Name Tempe AZ" if no address.
  const q = address ? `${name}, ${address}` : `${name} Tempe AZ`
  const searchUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`

  return (
    <div style={{ marginTop: '24px' }}>
      {mapsKey && (
        <iframe
          title={`Map of ${name}`}
          src={`https://www.google.com/maps/embed/v1/place?key=${mapsKey}&q=${encodeURIComponent(q)}`}
          width="100%"
          height="240"
          style={{
            border: 0,
            borderRadius: '10px',
            display: 'block',
            width: '100%',
          }}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
        />
      )}
      <div style={{ marginTop: mapsKey ? '8px' : '0' }}>
        <a
          href={searchUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{ fontSize: '0.875rem', color: 'var(--balance)' }}
        >
          Open in Google Maps
        </a>
      </div>
    </div>
  )
}

function DetailPage() {
  const { rec, mapsKey } = Route.useLoaderData() as DetailLoaderData
  const { slug }         = Route.useParams()

  return (
    <Layout>
      {/* Structured data for search engines */}
      <LocalBusinessJsonLd rec={rec} slug={slug} />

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
            <HoursDisplay hoursJson={rec.hours_json ?? null} />
            {rec.external_url && (
              <div style={{ fontSize: '0.875rem' }}>
                <a
                  href={rec.external_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'var(--balance)' }}
                >
                  Website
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

        {/* Map */}
        <MapsSection name={rec.name} address={rec.address ?? null} mapsKey={mapsKey} />
      </article>
    </Layout>
  )
}
