import { expect, test } from "@playwright/test";

test("completes 6-step onboarding with name validation and plan generation", async ({ page }) => {
  await page.goto("/");

  await page.getByLabel(/I understand that PREZIV is a fitness tracker/i).check();
  await page.getByRole("button", { name: /Accept & continue/i }).click();

  // Step 1: check empty name validation
  await page.getByRole("button", { name: /Continue/i }).click();
  await expect(page.getByText(/Enter your name/i)).toBeVisible();

  await page.getByLabel(/Your name/i).fill("Maya");
  await page.getByRole("button", { name: /Continue/i }).click();

  // Steps 2 -> 6
  await page.getByRole("button", { name: /Continue/i }).click();
  await page.getByRole("button", { name: /Continue/i }).click();
  await page.getByRole("button", { name: /Continue/i }).click();
  await page.getByRole("button", { name: /Continue/i }).click();
  await page.getByRole("button", { name: /Create my plan/i }).click();

  // Plan generation screen appears before transitioning to Train
  await expect(page.getByRole("heading", { name: "Creating your plan" })).toBeVisible();
  await expect(page.getByText(/Good (morning|afternoon|evening), Maya/i)).toBeVisible({
    timeout: 10_000,
  });
});
