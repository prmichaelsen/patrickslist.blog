export function seo(opts: {
  title: string
  description?: string
  image?: string
}) {
  return [
    { title: opts.title },
    { name: 'description', content: opts.description ?? "Patrick's list of favorite places near Priest & University in Tempe, AZ." },
    ...(opts.image ? [{ property: 'og:image', content: opts.image }] : []),
    { property: 'og:title', content: opts.title },
    { property: 'og:description', content: opts.description ?? "Patrick's list of favorite places near Priest & University in Tempe, AZ." },
    { name: 'twitter:card', content: 'summary' },
  ]
}
