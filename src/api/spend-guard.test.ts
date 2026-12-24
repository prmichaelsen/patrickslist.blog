import { describe, it, expect } from 'vitest'
import { monthlyCapUsd, checkMonthlyBudget } from './spend-guard'
import { makeKv } from './test-helpers'
import { DEFAULT_MONTHLY_CAP } from './constants'

const MONTH = new Date().toISOString().slice(0, 7)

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
  it('still trips when MONTHLY_SPEND_CAP_USD is an empty string', async () => {
    const KV = makeKv({ [`chat:monthly_cost:${MONTH}`]: '1000' })
    const env = { KV, MONTHLY_SPEND_CAP_USD: '' } as unknown as Env
    expect(await checkMonthlyBudget(env)).toEqual({ exceeded: true, monthlyCost: 1000 })
  })

  it('trips at 90 % of the cap', async () => {
    const env = (cost: string) => ({ KV: makeKv({ [`chat:monthly_cost:${MONTH}`]: cost }), MONTHLY_SPEND_CAP_USD: '10' }) as unknown as Env
    expect((await checkMonthlyBudget(env('8.99'))).exceeded).toBe(false)
    expect((await checkMonthlyBudget(env('9'))).exceeded).toBe(true)
  })
})
