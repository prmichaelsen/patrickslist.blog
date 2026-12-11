const DEFAULT_DESCRIPTION = "Patrick's list of favorite places near Priest & University in Tempe, AZ."
const SITE_NAME = "Patrick's List"

export function seo(opts: {
  title: string
  description?: string
  /** Absolute og:image URL. When provided, Twitter card becomes summary_large_image. */
  image?: string
  /** Alt text for og:image */
  imageAlt?: string
  /** Canonical URL for this page, e.g. "https://patrickslist.blog/r/cartel-coffee" */
  url?: string
  /** OG type — defaults to "website" */
  type?: string
}) {
  const desc      = opts.description ?? DEFAULT_DESCRIPTION
  const twtCard   = opts.image ? 'summary_large_image' : 'summary'
  const imageMeta = opts.image
    ? [
        { property: 'og:image',        content: opts.image },
        { property: 'og:image:width',  content: '1200' },
        { property: 'og:image:height', content: '630' },
        { property: 'og:image:type',   content: 'image/png' },
        ...(opts.imageAlt ? [{ property: 'og:image:alt', content: opts.imageAlt }] : []),
        { name: 'twitter:image',       content: opts.image },
      ]
    : []

  return [
    { title: opts.title },
    { name: 'description',         content: desc },
    { property: 'og:title',        content: opts.title },
    { property: 'og:description',  content: desc },
    { property: 'og:site_name',    content: SITE_NAME },
    { property: 'og:type',         content: opts.type ?? 'website' },
    ...(opts.url ? [{ property: 'og:url', content: opts.url }] : []),
    ...imageMeta,
    { name: 'twitter:card',        content: twtCard },
    { name: 'twitter:title',       content: opts.title },
    { name: 'twitter:description', content: desc },
  ]
}

/** Canonical origin for the site. No trailing slash. */
export const SITE_ORIGIN = 'https://patrickslist.blog'
