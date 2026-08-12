import { expect, test } from '@playwright/test';

test.describe('mock location smoke', () => {
  test('bare ?mock=1 shows inside R4', async ({ page }) => {
    await page.goto('./?mock=1');
    const chip = page.locator('#status-chip');
    await expect(chip).toHaveAttribute('data-state', 'inside', {
      timeout: 15_000,
    });
    await expect(chip).toContainText('In recommended area R4');
    await expect(page.locator('#map')).toBeVisible();
    await expect(page.locator('#hint')).toContainText(
      'Preferred areas: R4 > R2 > R3 > R1',
    );
    await expect(
      page.getByRole('note', {
        name: 'Approximate last visible time legend',
      }),
    ).toBeVisible();
    await expect(page.locator('img.last-visible-overlay')).toBeVisible();
  });

  test('mock outside shows outside chip', async ({ page }) => {
    await page.goto('./?mock=1&lat=52.48&lon=13.43');
    const chip = page.locator('#status-chip');
    await expect(chip).toHaveAttribute('data-state', 'outside', {
      timeout: 15_000,
    });
    await expect(chip).toContainText('Outside — nearest');
  });

  test('bad mock coords show error without silent GPS', async ({ page }) => {
    await page.goto('./?mock=1&lat=not-a-number&lon=13.4');
    const chip = page.locator('#status-chip');
    await expect(chip).toHaveAttribute('data-state', 'error', {
      timeout: 15_000,
    });
    await expect(chip).toHaveText('Location unavailable');
  });

  test('staged Pages assets are present', async ({ request }) => {
    for (const path of [
      './',
      './app.js',
      './styles.css',
      './info.html',
      './info.css',
      './src/geo.js',
      './src/location.js',
      './src/map.js',
      './data/regions.geojson',
      './data/last-visible-minutes.png',
      './data/region-4-ray-profile.png',
    ]) {
      const res = await request.get(path);
      expect(res.ok(), `${path} -> ${res.status()}`).toBeTruthy();
    }
  });

  test('info page loads from footer link', async ({ page }) => {
    await page.goto('./?mock=1');
    await page.getByRole('link', { name: 'How these areas were derived' }).click();
    // `serve` may rewrite info.html → /info
    await expect(page).toHaveURL(/\/info(\.html)?$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // Image may be lazy/offscreen; asset presence is covered by the staging test.
    await expect(
      page.locator('img[src*="region-4-ray-profile"]'),
    ).toHaveCount(1);
  });
});
