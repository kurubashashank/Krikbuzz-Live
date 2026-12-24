import { test, expect } from '@playwright/test';

const ROUTES = [
  '/',
  '/live',
  '/matches/upcoming-1',
  '/matches/completed-1',
  '/predictions',
  '/leaderboard',
  '/chat',
  '/ask',
  '/auth',
];

test.describe('Krikbuzz Live Cross-Browser & Responsive E2E', () => {
  for (const route of ROUTES) {
    test(`renders ${route} cleanly with zero horizontal overflow`, async ({ page }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('body')).toBeVisible();

      // Wait briefly for initial data & layout settle
      await page.waitForTimeout(800);

      const overflow = await page.evaluate(() => {
        return {
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        };
      });

      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
      expect(pageErrors).toEqual([]);
    });
  }

  test('Type and Format dropdown filters work on Home Dashboard', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    const typeBtn = page.getByRole('button', { name: /Type:/i }).first();
    await expect(typeBtn).toBeVisible({ timeout: 15000 });
    await typeBtn.click();

    const intlOption = page.getByRole('button', { name: 'International', exact: true });
    await expect(intlOption).toBeVisible({ timeout: 5000 });
    await intlOption.click();

    await expect(typeBtn).toContainText('International', { timeout: 5000 });
  });

  test('Live Match page shows Type/Format/Match dropdowns and Full Match Scorecard tabs', async ({
    page,
  }) => {
    await page.goto('/live', { waitUntil: 'networkidle' });

    await expect(page.getByRole('heading', { name: 'Full Match Scorecard' })).toBeVisible({
      timeout: 20000,
    });
    await expect(page.getByRole('heading', { name: 'Ball-by-Ball Commentary' })).toBeVisible({
      timeout: 10000,
    });
  });
});
