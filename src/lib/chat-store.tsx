/*
 * @scry.entry
 * id: code.patrickslist-chat-store~0ebf898c
 * kind: code
 * status: active
 * weight: 0.4
 * tags: ["topic:patrickslist", "patrickslist"]
 * summary: >
 *   ChatProvider and useChat: one Ask Pat chat state shared by the desktop panel and /ask. Also: patrickslist, lost conversation, pl_messages_v2, useChatState.
 * rationale: >
 *   Fix from the patrickslist.blog bugfinder audit of 2026-12-28.
 * applies: changing the Ask Pat chat state, adding a chat surface
 * seeded_questions:
 *   - "Why does Ask Pat use one shared state?"
 *   - "patrickslist-chat-store"
 * @scry.entry.end
 */
/**
 * One Ask Pat chat state for the whole app. The desktop panel and the /ask page
 * both read it: two separate states would each save their own list and
 * overwrite the other's.
 */

import React, { createContext, useContext } from 'react'
import { useChatState, type ChatState } from './useChatState'

const ChatStore = createContext<ChatState | null>(null)

export function ChatProvider({ children }: { children: React.ReactNode }) {
  return <ChatStore.Provider value={useChatState()}>{children}</ChatStore.Provider>
}

export function useChat(): ChatState {
  const state = useContext(ChatStore)
  if (!state) throw new Error('useChat needs a ChatProvider above it')
  return state
}
