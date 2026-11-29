import { expect, test } from './test'

/**
 * The Customers list (the-customer-list-sorts-filters-and-picks, #86), walked
 * in the demo as the owner walked it. Every assertion holds only with
 * `customer-list-sorts-and-picks` on.
 */

const ON = { tag: '@cg-on:customer-list-sorts-and-picks' }

test(
  'the owner sorts, opens, renames and picks customers into a campaign',
  ON,
  async ({ page }) => {
    await page.goto('demo/owner/customers')
    await expect(page.getByTestId('customer-count')).toContainText('figures for last 30 days')

    // Each row says its points and what was spent over the range.
    const first = page.getByTestId('customer-list').locator('li').first()
    await expect(first).toContainText('Spent')

    // Billing's Filter: members only, then spend, flipped by a second tap.
    await page.getByTestId('customer-filter').click()
    const sheet = page.getByTestId('customer-filter-sheet')
    await sheet
      .getByRole('region', { name: 'Members' })
      .getByRole('radio', { name: 'Gold', exact: true })
      .click()
    await expect(sheet.getByRole('radio', { name: 'Gold since', exact: true })).toBeVisible()
    await sheet.getByRole('radio', { name: 'Spent', exact: true }).click()
    await sheet.getByRole('radio', { name: 'Spent, highest first' }).click()
    await expect(sheet.getByRole('radio', { name: 'Spent, lowest first' })).toBeVisible()
    await page.getByTestId('customer-filter-done').click()
    await expect(page.getByTestId('customer-filter-summary')).toHaveText('Gold · Spent, lowest')
    await page.getByTestId('customer-filter-clear').click()

    // A row opens in place onto its figures, dishes and bills; a dot reads its day.
    const moumta = page.getByTestId('customer-list').locator('li', { hasText: 'Moumta Ghosh' })
    await moumta.getByRole('button', { expanded: false }).click()
    const opened = moumta.getByTestId('customer-opened')
    await expect(opened.getByText(/×\d+/).first()).toBeVisible()
    await opened
      .getByTestId(/^bill-dot-/)
      .last()
      .click()
    await expect(
      opened.getByTestId('bill-timeline-open').getByTestId('customer-card-bill').first(),
    ).toBeVisible()

    // The pencil turns the header's own name into the box.
    await opened.getByTestId('customer-edit-name').click()
    await page.getByTestId('customer-rename-input').fill('Moumita Ghosh')
    await page.getByTestId('customer-rename-save').click()
    await expect(page.getByTestId('customer-list')).toContainText('Moumita Ghosh')

    // Pick two, and start a campaign with exactly them.
    await page.getByTestId('customer-select').click()
    const bar = page.getByTestId('customer-selection-bar')
    await page.getByTestId('customer-list').locator('li').nth(0).getByRole('checkbox').check()
    await page.getByTestId('customer-list').locator('li').nth(1).getByRole('checkbox').check()
    await expect(bar.getByRole('status')).toHaveText(/^2 of \d+$/)
    await bar.getByTestId('customer-start-campaign').click()
    await expect(page).toHaveURL(/campaigns\/new/)
    // The campaign counts them as any audience: anybody on the stopped list is left out.
    await expect(page.getByTestId('audience-count')).toHaveText(/^[12] customers?$/)
  },
)
