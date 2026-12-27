// @vitest-environment node
/** Spend counters and the monthly cap, run against real SQLite with the real migration. */

import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { describe, it, expect, vi } from 'vitest'
import { monthlyCapUsd, checkMonthlyBudget, getSpend, addSpend, monthSpendKey } from './spend-guard'
import { DEFAULT_MONTHLY_CAP } from './constants'

const MIGRATION = readFileSync('migrations/0012_ai_spend.sql', 'utf8')

/** The part of D1 the spend counters use, over an in-memory SQLite database. */
function sqliteD1(): D1Database {
  const db = new DatabaseSync(':memory:')
  db.exec(MIGRATION)
  return {
    prepare: (sql: string) => {
      let args: Array<string | number> = []
      const stmt = {
        bind: (...a: Array<string | number>) => { args = a; return stmt },
        first: async () => db.prepare(sql).get(...args) ?? null,
        run: async () => db.prepare(sql).run(...args),
      }
      return stmt
    },
  } as unknown as D1Database
}

describe('addSpend + getSpend', () => {
  it('starts at 0 for a key with no row', async () => {
    expect(await getSpend(sqliteD1(), monthSpendKey())).toBe(0)
  })

  it('keeps every increment when calls overlap, and keeps keys apart', async () => {
    const db = sqliteD1()
    await Promise.all(Array.from({ length: 20 }, () => addSpend(db, 'month:2026-12', 0.5)))
    await addSpend(db, 'session:abc', 0.25)
    expect(await getSpend(db, 'month:2026-12')).toBeCloseTo(10)
    expect(await getSpend(db, 'session:abc')).toBeCloseTo(0.25)
  })

  it('logs and swallows a failed write', async () => {
    const db = { prepare: () => { throw new Error('D1_ERROR') } } as unknown as D1Database
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    await expect(addSpend(db, 'month:2026-12', 0.001)).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalledOnce()
    warn.mockRestore()
  })
})

describe('monthlyCapUsd', () => {
  it('reads a number, including zero', () => {
    expect(monthlyCapUsd('12.5')).toBe(12.5)
    expect(monthlyCapUsd('0')).toBe(0)
  })

  it('falls back to the default for unset, empty, non-numeric or negative values', () => {
    for (const raw of [undefined, '', 'fifty', '-1', 'Infinity']) {
      expect(monthlyCapUsd(raw)).toBe(DEFAULT_MONTHLY_CAP)
    }
  })
})

describe('checkMonthlyBudget', () => {
  const envWith = async (spent: number, cap: string) => {
    const DB = sqliteD1()
    await addSpend(DB, monthSpendKey(), spent)
    return { DB, MONTHLY_SPEND_CAP_USD: cap } as unknown as Env
  }

  it('still trips when MONTHLY_SPEND_CAP_USD is an empty string', async () => {
    expect(await checkMonthlyBudget(await envWith(1000, ''))).toEqual({ exceeded: true, monthlyCost: 1000 })
  })

  it('trips at 90 % of the cap', async () => {
    expect((await checkMonthlyBudget(await envWith(8.99, '10'))).exceeded).toBe(false)
    expect((await checkMonthlyBudget(await envWith(9, '10'))).exceeded).toBe(true)
  })
})
