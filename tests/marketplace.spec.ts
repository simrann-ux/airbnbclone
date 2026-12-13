import { test, expect, type Page } from '@playwright/test';

async function preparePhotos(page: Page) {
  await page.evaluate(async () => {
    const images = Array.from(document.querySelectorAll<HTMLImageElement>('img')).filter(image => image.src.includes('/stay-images/'));
    images.forEach(image => { image.loading = 'eager'; });
    await Promise.all(images.map(image => image.decode()));
    await document.fonts.ready;
  });
}

function futureDate(days: number) {
  const d = new Date(); d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

test('homepage, destination search, filters, pagination and wishlist', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Popular homes in Goa' })).toBeVisible();
  await expect(page.locator('.listing-card')).toHaveCount(36);
  await expect(page.locator('.card-photo').first()).toBeVisible();
  await preparePhotos(page);
  await page.screenshot({ path: 'screenshots/home-desktop.png', fullPage: true });
  const heart = page.locator('.heart-button').first();
  const initial = await heart.getAttribute('aria-pressed');
  await heart.click();
  await expect(heart).toHaveAttribute('aria-pressed', initial === 'true' ? 'false' : 'true');
  await heart.click();
  await expect(heart).toHaveAttribute('aria-pressed', initial || 'false');
  await page.getByLabel('Where', { exact: true }).fill('Goa');
  await page.getByRole('button', { name: 'Search stays' }).click();
  await expect(page.getByRole('heading', { name: 'Stays in Goa' })).toBeVisible();
  await expect(page.locator('.results-grid .listing-card')).toHaveCount(8);
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByLabel('Maximum', { exact: true }).fill('5000');
  await page.getByRole('button', { name: 'Show homes' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.results-grid .listing-card').first()).toBeVisible();
  await page.goto('/?guests=1');
  await expect(page.locator('.results-grid .listing-card')).toHaveCount(12);
  await page.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Results pages' }).getByRole('button', { name: '2', exact: true })).toHaveClass('selected');
  expect(errors).toEqual([]);
});

test('listing gallery, calendar, checkout, persisted trip and cancellation', async ({ page, request }) => {
  const checkIn = futureDate(160), checkOut = futureDate(163);
  await page.goto('/rooms/1');
  await expect(page.getByRole('heading', { name: 'What this place offers' })).toBeVisible();
  await page.getByRole('button', { name: 'Show all photos' }).click();
  await expect(page.getByRole('dialog', { name: 'Photo gallery' })).toBeVisible();
  await page.getByRole('button', { name: 'Next photo', exact: true }).click();
  await expect(page.locator('.gallery-overlay-top')).toContainText('2 / 5');
  await page.keyboard.press('Escape');
  await page.locator('.reserve-button').click();
  await expect(page.getByRole('dialog', { name: 'Choose your dates' })).toBeVisible();
  await page.getByRole('button', { name: 'Next month' }).last().click();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await page.goto(`/rooms/1?check_in=${checkIn}&check_out=${checkOut}&guests=2`);
  await expect(page.locator('.reservation-card')).toContainText('× 3 nights');
  await preparePhotos(page);
  await page.screenshot({ path: 'screenshots/listing-desktop.png', fullPage: true });
  await page.locator('.reserve-button').click();
  await expect(page).toHaveURL(/\/book\/1/);
  await expect(page.getByRole('heading', { name: 'Confirm and pay' })).toBeVisible();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Confirm and pay', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'You’re going to Goa!' })).toBeVisible();
  const code = await page.locator('.confirmation-code strong').innerText();
  await preparePhotos(page);
  await page.screenshot({ path: 'screenshots/booking-confirmed.png', fullPage: true });
  const detail = await (await request.get('/api/listings/1')).json();
  expect(detail.unavailable_dates).toContain(checkIn);
  await page.getByRole('link', { name: 'View my trips' }).click();
  await expect(page.getByRole('heading', { name: 'Trips', exact: true })).toBeVisible();
  await page.reload();
  const trip = page.locator('.trip-card').filter({ hasText: code });
  await expect(trip).toContainText('Confirmed');
  await trip.getByRole('button', { name: 'Cancel reservation' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel reservation' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.trip-card').filter({ hasText: code })).toContainText('Cancelled');
  const after = await (await request.get('/api/listings/1')).json();
  expect(after.unavailable_dates).not.toContain(checkIn);
});

test('host creates, edits and deletes a persisted listing', async ({ page }) => {
  const title = `Browser test retreat ${Date.now()}`;
  await page.goto('/hosting');
  await page.getByRole('button', { name: 'New listing', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Create a new listing' });
  await dialog.locator('[name="title"]').fill(title);
  await dialog.locator('[name="description"]').fill('A beautifully designed test retreat with sunny rooms and a peaceful garden.');
  await dialog.locator('[name="location"]').fill('Assagao village');
  await dialog.locator('[name="city"]').fill('Goa');
  await dialog.locator('[name="state"]').fill('Goa');
  await dialog.locator('[name="latitude"]').fill('15.6');
  await dialog.locator('[name="longitude"]').fill('73.77');
  await dialog.locator('[name="price_per_night"]').fill('4800');
  await dialog.locator('[name="photos"]').fill('https://images.unsplash.com/photo-1600596542815-ffad4c1539a9');
  await dialog.getByRole('button', { name: 'Publish listing' }).click();
  await expect(dialog).toHaveCount(0);
  let card = page.locator('.host-listing-card').filter({ hasText: title });
  await expect(card).toBeVisible();
  await page.reload();
  card = page.locator('.host-listing-card').filter({ hasText: title });
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: `Edit ${title}`, exact: true }).click();
  await page.getByRole('dialog').locator('[name="price_per_night"]').fill('5200');
  await page.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(card).toContainText('₹5,200');
  await card.getByRole('button', { name: `Delete ${title}`, exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete listing', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.host-listing-card').filter({ hasText: title })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Reservations' }).click();
  await expect(page.getByRole('tabpanel')).toBeVisible();
});

test('profile switching shows owned host listings and bookings', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open account menu' }).click();
  await page.getByRole('button', { name: 'Switch demo profile' }).click();
  const secondProfile = page.locator('.profile-options > button').nth(1);
  await secondProfile.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goto('/hosting');
  await expect(page.locator('.host-listing-card').first()).toBeVisible();
  await page.getByRole('tab', { name: 'Reservations' }).click();
  await expect(page.locator('.host-reservation').first()).toBeVisible();
  await preparePhotos(page);
  await page.screenshot({ path: 'screenshots/host-reservations.png', fullPage: true });
});

test('mobile explore and listing remain within viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Popular homes in Goa' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Mobile navigation' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await preparePhotos(page);
  await page.screenshot({ path: 'screenshots/home-mobile.png', fullPage: true });
  await page.locator('.card-photo-link').first().click();
  await expect(page.locator('.mobile-reserve')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.locator('.mobile-reserve .primary-button').click();
  await expect(page.getByRole('dialog', { name: 'Choose your dates' })).toBeVisible();
  await preparePhotos(page);
  await page.screenshot({ path: 'screenshots/calendar-mobile.png' });
});
