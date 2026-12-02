import { expect, test } from "@playwright/test";
import { seedCompletedProfile } from "./helpers";

test("navigates across bottom tabs and supports browser back button", async ({ page }) => {
  await seedCompletedProfile(page);
  await page.goto("/");

  await expect(page.getByText(/Weekly plan/i)).toBeVisible();

  await page
    .getByRole("navigation", { name: "Primary navigation" })
    .getByRole("button", { name: "Plan" })
    .click();
  await expect(page.getByRole("heading", { name: "Exercises" })).toBeVisible();

  await page
    .getByRole("navigation", { name: "Primary navigation" })
    .getByRole("button", { name: "Progress" })
    .click();
  await expect(page.getByRole("heading", { name: "Training focus" })).toBeVisible();

  await page.goBack();
  await expect(page.getByRole("heading", { name: "Exercises" })).toBeVisible();

  await page.goBack();
  await expect(page.getByText(/Weekly plan/i)).toBeVisible();
});
