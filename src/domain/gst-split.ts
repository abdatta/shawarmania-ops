import { NotPaiseError } from './money'

/**
 * The GST a GST-inclusive total carries (the-receipt-is-a-tax-invoice, D1).
 *
 * **The database is the authority.** `public.gst_included_split` answers every
 * receipt and every live bill detail; this twin exists only so the demo's bill
 * detail can say what the live one would, and `gst-split-cases.json` holds the
 * two to the same cases (the pgTAP file asserts the SQL against them).
 *
 * Integer paise in and out. One division, rounded once, half away from zero —
 * which for these non-negative magnitudes is `Math.round`. The three parts add
 * back to the total by construction, and the odd paisa is SGST's.
 */
export interface GstSplit {
  taxablePaise: number
  cgstPaise: number
  sgstPaise: number
  taxPaise: number
}

export function gstIncludedSplit(totalPaise: number, rateBp: number): GstSplit {
  if (!Number.isInteger(totalPaise)) throw new NotPaiseError(totalPaise)
  if (!Number.isInteger(rateBp) || rateBp <= 0 || rateBp % 2 !== 0) {
    throw new RangeError(`a GST rate is a positive even number of basis points, not ${rateBp}`)
  }
  if (totalPaise < 0) throw new RangeError('a bill total is never negative')
  const taxablePaise = Math.round((totalPaise * 10000) / (10000 + rateBp))
  const taxPaise = totalPaise - taxablePaise
  const cgstPaise = Math.floor(taxPaise / 2)
  return { taxablePaise, cgstPaise, sgstPaise: taxPaise - cgstPaise, taxPaise }
}
