const DEFAULT_DESCRIPTION = "Patrick's list of favorite places near Priest & University in Tempe, AZ."
const SITE_NAME = "Patrick's List"

export function seo(opts: {
  title: string
  description?: string
  image?: string
  /** Canonical URL for this page, e.g. "https://patrickslist.blog/r/cartel-coffee" */
  url?: string
  /** OG type — defaults to "website" */
  type?: string
}) {
  const desc = opts.description ?? DEFAULT_DESCRIPTION
  return [
    { title: opts.title },
    { name: 'description', content: desc },
    ...(opts.image ? [{ property: 'og:image', content: opts.image }] : []),
    { property: 'og:title',       content: opts.title },
    { property: 'og:description', content: desc },
    { property: 'og:site_name',   content: SITE_NAME },
    { property: 'og:type',        content: opts.type ?? 'website' },
    ...(opts.url ? [{ property: 'og:url', content: opts.url }] : []),
    { name: 'twitter:card',        content: 'summary' },
    { name: 'twitter:title',       content: opts.title },
    { name: 'twitter:description', content: desc },
  ]
}

/** Canonical origin for the site. No trailing slash. */
export const SITE_ORIGIN = 'https://patrickslist.blog'
