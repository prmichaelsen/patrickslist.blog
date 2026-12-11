/**
 * useChatState — shared Ask Pat chat state hook.
 *
 * Encapsulates message/session state, localStorage hydration,
 * the send() function, and new-chat reset. Used by both the
 * desktop panel (Chat.tsx) and the mobile page (ask.tsx).
 */

import { useState, useEffect } from 'react'
import { buildChatRequestBody } from '~/utils/chat-history'
import {
  loadMessages,
  saveMessages,
  loadSession,
  saveSession,
  clearStorage,
} from './chat-storage'
import type { Message, RecRef } from './chat-storage'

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

    try {
      const res = await fetch('/api/chat', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildChatRequestBody({ text, messages, sessionId })),
      })
      const data = await res.json() as {
        reply?:          string
        refs?:           RecRef[]
        error?:          string
        session_id?:     string
        rate_limited?:   boolean
        capped?:         boolean
        session_capped?: boolean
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
        setError(data.error)
        setMessages(messages)
        saveMessages(messages)
      }
    } catch {
      setError('Could not reach the chat. Check your connection and try again.')
      setMessages(messages)
      saveMessages(messages)
    } finally {
      setLoading(false)
    }
  }

  function handleNewChat(): void {
    clearStorage()
    setMessages([])
    setSessionId(null)
    setError(null)
    setInput('')
  }

  return { messages, sessionId, input, setInput, loading, error, send, handleNewChat }
}
