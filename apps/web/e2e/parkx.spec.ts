import { test, expect } from '@playwright/test';

test.describe('ParkX End-to-End Journey', () => {
  test('landing → login → multi-city explore → hold → checkout → cancel → owner/admin portal', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /operating system for/i })).toBeVisible();

    await page.goto('/login');
    await page.getByLabel('Email address').fill('demo@parkx.in');
    await page.getByLabel('Password').fill('Demo@1234');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL(/\/dashboard/);

    await page.goto('/explore?city=Bengaluru');
    await expect(page.getByRole('button', { name: /Bengaluru/i })).toBeVisible();
    await page.getByRole('link', { name: 'Reserve Slot' }).first().click();
    await page.waitForURL(/\/parking\//);

    // Step 1: Hold bay (no charge yet)
    await page.getByRole('button', { name: /Reserve & Proceed to Checkout/i }).click();
    await page.waitForURL(/\/booking\//);
    await expect(page.getByText('Complete Checkout (Step 2 of 2)')).toBeVisible();
    await expect(page.getByText('PAYMENT: PENDING')).toBeVisible();

    // Release hold cleanly
    await page.getByRole('button', { name: /Release Hold/i }).click();
    await expect(page.getByText('CANCELLED')).toBeVisible();

    // Multi-tenant Owner login
    await page.goto('/login');
    await page.getByLabel('Email address').fill('owner@parkx.in');
    await page.getByLabel('Password').fill('Owner@1234');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL(/\/admin/);
    await expect(page.getByText('Lot Owner Portal')).toBeVisible();
  });
});
