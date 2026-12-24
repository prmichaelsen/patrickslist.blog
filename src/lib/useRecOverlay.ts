/**
 * The rec-detail overlay opened from a chat answer, used by the desktop panel
 * and the /ask page. Opening pushes a history entry, so the browser back
 * button (and the overlay's close button, which calls history.back()) closes
 * the overlay first.
 */

import { useEffect, useState } from 'react'
import { fetchRec } from '~/lib/chat-storage'
import type { OpenRecData } from '~/lib/chat-storage'

export function useRecOverlay() {
  const [openRecData, setOpenRecData] = useState<OpenRecData | null>(null)

  useEffect(() => {
    function onPop() { setOpenRecData(null) }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  async function handleOpenRec(slug: string, name: string) {
    setOpenRecData({ slug, name, rec: null, loading: true, error: false })
    history.pushState({ layer: 'rec', slug }, '')
    // A fetch that settles after the overlay was closed must not reopen it.
    const settle = (next: OpenRecData) => setOpenRecData(cur => (cur?.slug === slug ? next : cur))
    try {
      const rec = await fetchRec(slug)
      settle({ slug, name, rec, loading: false, error: false })
    } catch {
      settle({ slug, name, rec: null, loading: false, error: true })
    }
  }

  return { openRecData, handleOpenRec }
}
