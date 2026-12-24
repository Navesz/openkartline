import { expect, test } from '@playwright/test'

test('uses the Python engine when the integrated API is requested', async ({ page }) => {
  test.skip(process.env.OPENKARTLINE_E2E_EXPECT_API !== '1', 'requires a FastAPI service on port 8000')
  await page.goto('./')
  await expect(page.getByText('Python engine connected')).toBeVisible()
  // Asked by itself once it answers, and again on request.
  await expect(page.getByText(/^Lap solved by the Python engine: \d:\d\d\.\d\d\.$/)).toBeVisible()
  await page.getByRole('button', { name: 'Simulate again' }).click()
  await expect(page.getByText(/^Lap solved by the Python engine/)).toBeVisible()
  await page.getByText('How this lap was solved').click()
  await expect(page.getByText(/^Solver: engine-/)).toBeVisible()
  // The engine is sent the margin that makes its finished line keep the user's.
  await expect(page.locator('.urgent-notes')).toHaveCount(0)
})
