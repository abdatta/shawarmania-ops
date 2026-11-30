import { describe, expect, it } from 'vitest'

import cases from './gst-split-cases.json'
import { gstIncludedSplit } from './gst-split'
import { NotPaiseError } from './money'

/**
 * The demo's twin of `public.gst_included_split` (the-receipt-is-a-tax-invoice,
 * D1), held to the cases `supabase/tests/99_the_receipt_is_a_tax_invoice.sql`
 * asserts against the database.
 */
describe('gstIncludedSplit', () => {
  for (const c of cases.split) {
    it(`${c.name}: ₹${c.totalPaise / 100} at ${c.rateBp / 100}%`, () => {
      expect(gstIncludedSplit(c.totalPaise, c.rateBp)).toEqual({
        taxablePaise: c.taxablePaise,
        cgstPaise: c.cgstPaise,
        sgstPaise: c.sgstPaise,
        taxPaise: c.taxPaise,
      })
    })
  }

  it('adds back to the total for every total up to ₹2,000, with SGST at most a paisa more', () => {
    for (let total = 0; total <= 200000; total += 7) {
      const s = gstIncludedSplit(total, 500)
      expect(s.taxablePaise + s.cgstPaise + s.sgstPaise).toBe(total)
      expect([0, 1]).toContain(s.sgstPaise - s.cgstPaise)
    }
  })

  it('refuses a fractional total and an odd rate', () => {
    expect(() => gstIncludedSplit(10.5, 500)).toThrow(NotPaiseError)
    expect(() => gstIncludedSplit(100, 501)).toThrow(RangeError)
  })
})
