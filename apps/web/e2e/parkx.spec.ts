import { test, expect } from '@playwright/test';

test.describe('ParkX End-to-End Journey', () => {
  test('landing → login → explore → book → cancel → admin view', async ({ page }) => {
    // 1. Landing page
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Find Parking/i })).toBeVisible();

    // 2. Login as seeded driver
    await page.goto('/login');
    await page.getByLabel('Email address').fill('demo@parkx.in');
    await page.getByLabel('Password').fill('Demo@1234');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL(/\/dashboard/);

    // 3. Explore parking & open first listing
    await page.goto('/explore?q=MI%20Road');
    const reserveLink = page.getByRole('link', { name: 'Reserve Slot' }).first();
    await expect(reserveLink).toBeVisible();
    await reserveLink.click();
    await page.waitForURL(/\/parking\//);

    // 4. Confirm reservation
    await page.getByRole('button', { name: /Confirm Reservation/i }).click();
    await page.waitForURL(/\/booking\//);
    await expect(page.getByText('Simulated Entry QR Pass')).toBeVisible();

    // 5. Cancel booking
    await page.getByRole('button', { name: /Cancel Booking/i }).click();
    await expect(page.getByText('CANCELLED')).toBeVisible();

    // 6. Admin login & analytics
    await page.goto('/login');
    await page.getByLabel('Email address').fill('admin@parkx.in');
    await page.getByLabel('Password').fill('Admin@1234');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL(/\/admin/);
    await expect(page.getByText('Admin Operations Console')).toBeVisible();
  });
});
