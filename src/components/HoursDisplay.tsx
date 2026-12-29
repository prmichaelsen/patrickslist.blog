/*
 * @scry.entry
 * id: code.patrickslist-hours-display~ef568b06
 * kind: code
 * status: active
 * weight: 0.4
 * tags: ["topic:patrickslist", "patrickslist"]
 * summary: >
 *   Opening hours on a place page, with today's row in bold. Also: patrickslist, hours_json.
 * rationale: >
 *   Fix from the patrickslist.blog bugfinder audit of 2026-12-28.
 * applies: changing how opening hours are shown
 * seeded_questions:
 *   - "Where are opening hours rendered?"
 *   - "patrickslist-hours-display"
 * @scry.entry.end
 */
import React from 'react'
import { tempeDayKey } from '~/utils/tempe-day'

const DAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
const DAY_LABELS: Record<string, string> = {
  mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu',
  fri: 'Fri', sat: 'Sat', sun: 'Sun',
}

export function HoursDisplay({ hoursJson }: { hoursJson: string | null }) {
  if (!hoursJson) return null
  let hours: Record<string, string>
  try { hours = JSON.parse(hoursJson) } catch { return null }
  const days = DAY_ORDER.filter(d => hours[d] !== undefined)
  if (days.length === 0) return null
  const todayKey = tempeDayKey(new Date())
  return (
    <div className="detail-meta-row">
      {/* clock icon */}
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }}>
        <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeWidth="1.2" fill="none" />
        <path d="M7 4v3l2 1.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div>
        {days.map(day => {
          const isToday = day === todayKey
          const val     = hours[day]
          const isClosed = val === 'closed'
          return (
            <div key={day} style={{
              display:    'flex',
              gap:        '8px',
              fontWeight: isToday ? 700 : undefined,
              color:      isToday ? 'var(--ink)' : 'var(--muted)',
            }}>
              <span style={{ width: '32px' }}>{DAY_LABELS[day]}</span>
              <span style={{ color: isClosed ? 'var(--muted)' : (isToday ? 'var(--ink)' : 'var(--muted)') }}>
                {val}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
