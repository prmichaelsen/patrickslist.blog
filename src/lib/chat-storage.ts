/**
 * Shared types, storage constants, and localStorage helpers for Ask Pat.
 *
 * Used by Chat.tsx (desktop panel) and ask.tsx (mobile page).
 * Server-side use: import from ~/utils/chat-history instead.
 */

import { sanitizeStoredMessage } from '~/utils/chat-history'
import type { StoredMessage } from '~/utils/chat-history'
import type { Recommendation } from '~/utils/types'

// ── Re-export StoredMessage as Message (the client-side alias) ────────────────

export type Message = StoredMessage

// ── Types ─────────────────────────────────────────────────────────────────────

export interface RecRef {
  slug: string
  name: string
}

export interface OpenRecData {
  slug:    string
  name:    string
  rec:     Recommendation | null
  loading: boolean
  error:   boolean
}

// ── Constants ─────────────────────────────────────────────────────────────────

export const STORAGE_MESSAGES = 'pl_messages_v2'
export const STORAGE_SESSION  = 'pl_session_v2'

export const WELCOME_TEXT =
  "Hi, I'm Pat. I can provide you local recommendations for Tempe, " +
  "just tell me what you like to do or ask for specific recommendations " +
  "and I'll help point you in the right direction!"

// ── localStorage helpers ──────────────────────────────────────────────────────

export function loadMessages(): Message[] {
  try {
    const raw  = localStorage.getItem(STORAGE_MESSAGES)
    const msgs = raw ? (JSON.parse(raw) as Message[]) : []
    // Sanitize stored assistant messages that may carry raw gateway JSON as text
    // (messages stored before commit ee917ca). sanitizeStoredMessage extracts
    // the "text" value from JSON-formatted bubbles so the user never sees raw JSON.
    return msgs.map(m => sanitizeStoredMessage(m) as Message)
  } catch {
    return []
  }
}

export function saveMessages(msgs: Message[]): void {
  try { localStorage.setItem(STORAGE_MESSAGES, JSON.stringify(msgs)) } catch { /* ignore */ }
}

export function loadSession(): string | null {
  try { return localStorage.getItem(STORAGE_SESSION) } catch { return null }
}

export function saveSession(id: string): void {
  try { localStorage.setItem(STORAGE_SESSION, id) } catch { /* ignore */ }
}

export function clearStorage(): void {
  try {
    localStorage.removeItem(STORAGE_MESSAGES)
    localStorage.removeItem(STORAGE_SESSION)
  } catch { /* ignore */ }
}

// ── Rec detail fetch helper ───────────────────────────────────────────────────

/**
 * Fetch a recommendation by slug. Returns the full Recommendation on
 * success, throws on network/404 errors.
 */
export async function fetchRec(slug: string): Promise<Recommendation> {
  const res = await fetch(`/api/recommendations/${slug}`)
  if (!res.ok) throw new Error('not found')
  return res.json() as Promise<Recommendation>
}
