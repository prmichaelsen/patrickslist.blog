/**
 * useChatState — shared Ask Pat chat state hook.
 *
 * Encapsulates message/session state, localStorage hydration,
 * the send() function, and new-chat reset. ChatProvider (chat-store.tsx)
 * calls it once; the desktop panel and /ask share that one state.
 */

import { useState, useEffect, useRef } from 'react'
import { buildChatRequestBody } from '~/utils/chat-history'
import {
  loadMessages,
  saveMessages,
  loadSession,
  saveSession,
  clearStorage,
} from './chat-storage'
import { getTurnstileToken } from './turnstile'
import type { Message, RecRef } from './chat-storage'

interface ChatResponse {
  reply?:           string
  refs?:            RecRef[]
  error?:           string
  session_id?:      string
  rate_limited?:    boolean
  capped?:          boolean
  session_capped?:  boolean
  needs_turnstile?: boolean
}

async function postChat(text: string, messages: Message[], turnstileToken?: string): Promise<ChatResponse> {
  const res = await fetch('/api/chat', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(buildChatRequestBody({ text, messages, turnstileToken })),
  })
  return await res.json() as ChatResponse
}

export interface ChatState {
  messages:   Message[]
  sessionId:  string | null
  input:      string
  setInput:   (v: string) => void
  loading:    boolean
  error:      string | null
  send:       (override?: string) => Promise<void>
  handleNewChat: () => void
}

export function useChatState(): ChatState {
  const [messages,  setMessages]  = useState<Message[]>([])
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [input,     setInput]     = useState('')
  const [loading,   setLoading]   = useState(false)
  const [error,     setError]     = useState<string | null>(null)

  // New chat bumps this, so a reply still in flight is dropped.
  const generation = useRef(0)

  // Hydrate from localStorage after mount (unavailable on server).
  // The mount-only [] effect is the correct SSR-safe pattern.
  useEffect(() => {
    setMessages(loadMessages())   // eslint-disable-line react-hooks/set-state-in-effect
    setSessionId(loadSession())   // eslint-disable-line react-hooks/set-state-in-effect
  }, [])

  // Persist messages on change
  useEffect(() => {
    if (messages.length > 0) saveMessages(messages)
  }, [messages])

  async function send(override?: string): Promise<void> {
    const text = override ?? input.trim()
    if (!text || loading) return
    if (!override) setInput('')
    setError(null)

    const newUserMsg: Message = { role: 'user', text }
    const nextMessages = [...messages, newUserMsg]
    setMessages(nextMessages)
    saveMessages(nextMessages)
    setLoading(true)

    const mine  = generation.current
    const stale = () => mine !== generation.current
    // A failed send leaves no bubble, so typed text goes back in the box.
    function fail(message: string) {
      setError(message)
      setMessages(messages)
      saveMessages(messages)
      if (!override) setInput(current => current || text)
    }

    try {
      let data = await postChat(text, messages)
      if (stale()) return
      // A visitor with no server-issued session must pass Turnstile once.
      if (data.needs_turnstile) {
        let token: string | null = null
        try { token = await getTurnstileToken() } catch { /* shown below */ }
        if (stale()) return
        if (!token) {
          fail('Could not verify you are human. Reload the page and try again.')
          return
        }
        data = await postChat(text, messages, token)
        if (stale()) return
      }

      if (data.session_id) {
        setSessionId(data.session_id)
        saveSession(data.session_id)
      }

      if (data.reply) {
        const aiMsg: Message = { role: 'assistant', text: data.reply, refs: data.refs ?? [] }
        const withReply = [...nextMessages, aiMsg]
        setMessages(withReply)
        saveMessages(withReply)
      } else if (data.error) {
        fail(data.error)
      }
    } catch {
      if (!stale()) fail('Could not reach the chat. Check your connection and try again.')
    } finally {
      if (!stale()) setLoading(false)
    }
  }

  function handleNewChat(): void {
    generation.current += 1
    setLoading(false)
    clearStorage()
    setMessages([])
    setSessionId(null)
    setError(null)
    setInput('')
  }

  return { messages, sessionId, input, setInput, loading, error, send, handleNewChat }
}
