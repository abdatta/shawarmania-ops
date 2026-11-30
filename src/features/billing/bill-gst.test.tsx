import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { AdaptersContext } from '@/data-access/adapters-context'
import type { BillTaxInvoice, DataAdapters } from '@/data-access/adapters'
import { ChangeGatesForTest, describeChangeGate } from '@/test/change-gates'

import { BillGst } from './bill-gst'

/**
 * The bill detail's GST block (the-receipt-is-a-tax-invoice, D7): asked for
 * only while `tax-invoice` is on, and drawn only for a bill whose tax invoice
 * carries a split.
 */

const INVOICE: BillTaxInvoice = {
  gstin: '19ABAFD3896L1ZV',
  legalName: 'De & Datta LLP',
  address: 'A-10/399, Kalyani, Nadia, West Bengal 741235',
  stateName: 'West Bengal',
  stateCode: '19',
  sac: '996331',
  rateBp: 500,
  cgstRateBp: 250,
  sgstRateBp: 250,
  split: { taxablePaise: 54286, cgstPaise: 1357, sgstPaise: 1357, taxPaise: 2714 },
}

function show(on: boolean, answer: BillTaxInvoice | null, status: 'settled' | 'void' = 'settled') {
  const billTaxInvoice = vi.fn().mockResolvedValue(answer)
  const adapters = { billing: { billTaxInvoice } } as unknown as DataAdapters
  render(
    <ChangeGatesForTest on={{ 'tax-invoice': on }}>
      <AdaptersContext.Provider value={adapters}>
        <BillGst bill={{ id: 'bill-1', status }} />
      </AdaptersContext.Provider>
    </ChangeGatesForTest>,
  )
  return billTaxInvoice
}

describeChangeGate('tax-invoice', (on) => {
  it(
    on
      ? 'states the GST the total includes, split into CGST and SGST'
      : 'draws nothing and asks for nothing',
    async () => {
      const read = show(on, INVOICE)
      if (on) {
        expect(await screen.findByTestId('bill-gst')).toBeInTheDocument()
        expect(read).toHaveBeenCalledWith('bill-1')
        expect(screen.getByText('GST included')).toBeInTheDocument()
        expect(screen.getByText('₹27.14')).toBeInTheDocument()
        expect(screen.getByText('Taxable value')).toBeInTheDocument()
        expect(screen.getByText('₹542.86')).toBeInTheDocument()
        expect(screen.getByText('CGST 2.5%')).toBeInTheDocument()
        expect(screen.getByText('SGST 2.5%')).toBeInTheDocument()
        expect(screen.getAllByText('₹13.57')).toHaveLength(2)
      } else {
        // Give a would-be request every chance to land before saying it did not.
        await new Promise((resolve) => setTimeout(resolve, 0))
        expect(read).not.toHaveBeenCalled()
        expect(screen.queryByTestId('bill-gst')).not.toBeInTheDocument()
      }
    },
  )
})

describe('the GST block, with tax-invoice on', () => {
  it('draws nothing for a bill with no tax invoice', async () => {
    const read = show(true, null)
    await waitFor(() => expect(read).toHaveBeenCalled())
    expect(screen.queryByTestId('bill-gst')).not.toBeInTheDocument()
  })

  it('draws nothing for a cancelled bill, whose invoice has no split', async () => {
    const read = show(true, { ...INVOICE, split: null }, 'void')
    await waitFor(() => expect(read).toHaveBeenCalled())
    expect(screen.queryByTestId('bill-gst')).not.toBeInTheDocument()
  })

  it('draws nothing when the read fails', async () => {
    const billTaxInvoice = vi.fn().mockRejectedValue(new Error('offline'))
    const adapters = { billing: { billTaxInvoice } } as unknown as DataAdapters
    render(
      <ChangeGatesForTest on={{ 'tax-invoice': true }}>
        <AdaptersContext.Provider value={adapters}>
          <BillGst bill={{ id: 'bill-1', status: 'settled' }} />
        </AdaptersContext.Provider>
      </ChangeGatesForTest>,
    )
    await waitFor(() => expect(billTaxInvoice).toHaveBeenCalled())
    expect(screen.queryByTestId('bill-gst')).not.toBeInTheDocument()
  })
})
