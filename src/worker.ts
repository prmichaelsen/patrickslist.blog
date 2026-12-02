// Custom Cloudflare Worker entry for patrickslist.blog
// Wraps TanStack Start's default entry to expose Cloudflare env
// to server functions via globalThis.__env__.

import serverEntry from '@tanstack/react-start/server-entry'
import { handleApi } from './api-handler'

declare global {
  // Module-scope env set before each request so server functions can read it.
  // Safe in Cloudflare Workers: each request is isolated.
  // eslint-disable-next-line no-var
  var __env__: Env | undefined
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)

    // /api/* routes handled directly (no TanStack Start overhead for data routes)
    if (url.pathname.startsWith('/api/')) {
      return handleApi(request, url, env, ctx)
    }

    // SSR pages via TanStack Start
    globalThis.__env__ = env
    return serverEntry.fetch(request)
  },
}
