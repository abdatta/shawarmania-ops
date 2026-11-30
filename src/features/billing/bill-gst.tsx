import { useEffect, useState } from 'react'

import { useChangeGate } from '@/change-gates/context'
import { Money } from '@/components/ui/money'
import { useAdapters } from '@/data-access'
import type { BillTaxInvoice, BillingBill } from '@/data-access/adapters'

/**
 * The GST a bill's total includes, as its receipt states it
 * (the-receipt-is-a-tax-invoice, D7).
 *
 * Read from the same database reader the receipt asks, so the owner sees what
 * the customer's invoice says without opening the link. Asked only while
 * `tax-invoice` is on: off, this draws nothing and asks nothing. Nothing is
 * drawn for a bill with no tax invoice, a cancelled bill, or until the answer
 * arrives — it is the last thing in its column, so appearing reflows nothing
 * above it.
 */
export function BillGst({ bill }: { bill: Pick<BillingBill, 'id' | 'status'> }) {
  return useChangeGate('tax-invoice') ? <BillGstRead bill={bill} /> : null
}

function BillGstRead({ bill }: { bill: Pick<BillingBill, 'id' | 'status'> }) {
  const { billing } = useAdapters()
  const [answer, setAnswer] = useState<{ key: string; invoice: BillTaxInvoice | null } | null>(null)
  const key = `${bill.id}:${bill.status}`

  useEffect(() => {
    let live = true
    billing.billTaxInvoice(bill.id).then(
      (invoice) => {
        if (live) setAnswer({ key, invoice })
      },
      // A failed read draws nothing: the receipt is the document, this is a view
      // of it, and an error box here would outshout the bill.
      () => {
        if (live) setAnswer({ key, invoice: null })
      },
    )
    return () => {
      live = false
    }
  }, [billing, bill.id, key])

  const split = answer?.key === key ? answer.invoice?.split : null
  const invoice = answer?.invoice
  if (!split || !invoice) return null

  const pct = (bp: number) => `${(bp / 100).toLocaleString('en-IN')}%`

  return (
    <div data-testid="bill-gst" className="mb-3 rounded-xl border border-border bg-surface p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-black text-content">GST included</p>
        <Money paise={split.taxPaise} className="text-sm font-black text-content" />
      </div>
      <dl className="mt-2 space-y-1 text-xs">
        <Row label="Taxable value" paise={split.taxablePaise} />
        <Row label={`CGST ${pct(invoice.cgstRateBp)}`} paise={split.cgstPaise} />
        <Row label={`SGST ${pct(invoice.sgstRateBp)}`} paise={split.sgstPaise} />
      </dl>
    </div>
  )
}

function Row({ label, paise }: { label: string; paise: number }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="font-semibold text-content-muted">{label}</dt>
      <dd className="font-semibold text-content">
        <Money paise={paise} />
      </dd>
    </div>
  )
}
