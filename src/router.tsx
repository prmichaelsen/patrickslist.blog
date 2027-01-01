import { createRouter } from '@tanstack/react-router'
import { parseSearch, stringifySearch, type ListFilter } from './lib/list-filter'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  const router = createRouter({
    routeTree,
    defaultPreload: 'intent',
    scrollRestoration: true,
    parseSearch,
    stringifySearch,
  })

  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
  interface HistoryState {
    /** Set by a card on the home list: the filter to go back to. */
    listFilter?: ListFilter
  }
}
