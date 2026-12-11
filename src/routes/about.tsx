import React from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Layout } from '~/components/Layout'
import { seo, SITE_ORIGIN } from '~/utils/seo'

export const Route = createFileRoute('/about')({
  head: () => ({
    meta: seo({
      title:    "About — Patrick's List",
      url:      SITE_ORIGIN + '/about',
      image:    `${SITE_ORIGIN}/og-home.png`,
      imageAlt: "Patrick's List — places near Priest & University, Tempe AZ",
    }),
    links: [{ rel: 'canonical', href: SITE_ORIGIN + '/about' }],
  }),
  component: AboutPage,
})

function AboutPage() {
  return (
    <Layout>
      <article style={{ maxWidth: '62ch', paddingTop: '24px' }}>
        <h1 style={{
          fontFamily: 'var(--font-display)',
          fontWeight: 400,
          fontSize:   'clamp(40px, 10vw, 64px)',
          lineHeight: 0.9,
          margin:     '0 0 32px',
          transform:  'rotate(-2deg)',
          display:    'inline-block',
        }}>
          About<br />
          <span style={{
            background: 'var(--fluo)',
            padding:    '0 0.1em',
            boxShadow:  '4px 4px 0 var(--ink)',
          }}>
            this list
          </span>
        </h1>

        {/* Tempe history preamble */}
        <section className="about-body-block" style={{ transform: 'rotate(-0.5deg)' }}>
          <p style={{ margin: '0 0 14px' }}>
            Tempe sits at the confluence of the Salt and Gila rivers, a place where the Akimel
            O'odham (Pima) and Piipaash (Maricopa) peoples have lived and gathered for thousands
            of years. The name "Tempe" is an Anglo-settler approximation of the name applied to
            Hayden Butte after Charles Hayden established a flour mill and ferry crossing at the
            site in 1871 — evoking the Vale of Tempe in ancient Greece, though the locals who gave
            it that name had been here for centuries before anyone thought to rename it.
          </p>
          <p style={{ margin: '0 0 14px' }}>
            The neighborhood around Priest and University is student territory anchored by Arizona
            State University — the largest public university in the United States by enrollment.
            Mill Ave runs a few blocks west, still carrying the bones of its honky-tonk past under
            a newer layer of chain restaurants and college bars. South of University, the grid
            opens into bungalows and apartment blocks that house a mix of students, service workers,
            and longtime Tempe residents who predate the university sprawl by decades.
          </p>
          <p style={{ margin: 0 }}>
            The best things in this neighborhood are rarely the ones you find by typing "best
            restaurants Tempe" into a search engine. They're the places that have survived long
            enough to become institutions — Haji-Baba, Spinato's, the Cornish Pasty — or the
            low-key spots that the regulars know without needing a review to tell them so.
          </p>
        </section>

        {/* What this site is */}
        <section style={{ marginBottom: '28px' }}>
          <h2 className="about-h2">What this is</h2>
          <p style={{ margin: '0 0 12px', lineHeight: 1.65 }}>
            Patrick's List is a personal directory of places worth visiting in the Priest and
            University neighborhood of Tempe, AZ — maintained by Patrick. No ads, no sponsored
            placements, no affiliate links. Just the places he actually goes to or sends people to.
          </p>
          <p style={{ margin: 0, lineHeight: 1.65 }}>
            The AI chat on the main page answers questions about the list using only the places on
            it — it won't hallucinate a restaurant that doesn't exist on this site.
          </p>
        </section>

        {/* Land acknowledgment */}
        <section>
          <h2 className="about-h2">Land acknowledgment</h2>
          <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.9rem', lineHeight: 1.65 }}>
            The Priest and University area sits on the traditional homelands of the Akimel O'odham
            (River People) and Piipaash (Maricopa) peoples, whose connection to this land predates
            Tempe's founding by millennia. We acknowledge their ongoing presence and sovereignty.
          </p>
        </section>
      </article>
    </Layout>
  )
}
