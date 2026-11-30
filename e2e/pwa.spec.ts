import { expect, test } from "@playwright/test";
import { seedCompletedProfile } from "./helpers";

test("registers service worker and loads offline after first visit", async ({ page, context }) => {
  await seedCompletedProfile(page);
  await page.goto("/");

  // Wait for service worker registration
  const swRegistered = await page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return false;
    const reg = await navigator.serviceWorker.ready;
    return Boolean(reg?.active);
  });
  expect(swRegistered).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText(/Good (morning|afternoon|evening), Alex/i)).toBeVisible();
  await context.setOffline(false);
});
