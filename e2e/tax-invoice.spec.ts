import { expect, test } from './test'

/**
 * The bill detail's GST (the-receipt-is-a-tax-invoice, #87, D7), in the demo,
 * where every outlet is registered at 5%. Holds only with `tax-invoice` on; off,
 * the detail is today's, which every other billing-history test already walks.
 */

const KALYANI = 'd0000000-0000-4000-a000-000000000001'

test(
  'the owner reads the GST a paid bill includes, as its receipt states it',
  { tag: '@cg-on:tax-invoice' },
  async ({ page }) => {
    await page.goto(`demo/owner/billing-history?outlet=${KALYANI}`)
    const list = page.getByTestId('manager-bill-list')
    await expect(list).toBeVisible()

    const paid = list
      .locator(':scope > li')
      .filter({ hasNotText: /Cancelled/ })
      .first()
    await paid.getByRole('button').first().click()
    await expect(paid.getByTestId('paid-bill-notice')).toBeVisible()

    const gst = paid.getByTestId('bill-gst')
    await expect(gst).toContainText('GST included')
    await expect(gst).toContainText('Taxable value')
    await expect(gst).toContainText('CGST 2.5%')
    await expect(gst).toContainText('SGST 2.5%')
  },
)
