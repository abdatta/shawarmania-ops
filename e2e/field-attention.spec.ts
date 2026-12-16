import { expect, test } from './test'

/**
 * A refused save points at the field (a-refused-save-points-at-the-field, #90),
 * in the demo. Holds only with `field-attention` on; off, a refusal reads at
 * the foot of the form, as it always has.
 */

test(
  'a refused outlet points at the short code left blank, and lets go once it is typed',
  { tag: '@cg-on:field-attention' },
  async ({ page }) => {
    await page.goto('demo/owner/outlets')
    await page.getByTestId('add-outlet').click()
    await page.getByLabel('Name', { exact: true }).fill('Barrackpore')
    await page.getByLabel('Location label').fill('Barrackpore station')
    await page.getByRole('button', { name: 'Create outlet' }).click()

    const code = page.getByLabel('Short code')
    await expect(code).toHaveAttribute('aria-invalid', 'true')
    await expect(code).toBeFocused()
    await expect(code).toHaveAccessibleDescription(/needs a short code/)
    // One outline, on the box itself: no frame around label and message.
    await expect(page.locator('[data-attention-frame]')).toHaveCount(0)

    await code.fill('barrackpore')
    await expect(code).not.toHaveAttribute('aria-invalid')
  },
)

test(
  'a discount with no category outlines the list of categories',
  { tag: '@cg-on:field-attention' },
  async ({ page }) => {
    await page.goto('demo/owner/menu')
    await page.getByRole('button', { name: 'Add Discount' }).click()
    await page.getByLabel('Discount value').fill('10')
    await page.getByRole('button', { name: 'Start discount' }).click()

    const list = page.locator('[data-attention-box][aria-invalid="true"]')
    await expect(list).toHaveCount(1)
    await expect(list.getByRole('checkbox').first()).toBeFocused()
    await expect(page.getByText('Choose at least one category for this discount.')).toBeVisible()
  },
)
