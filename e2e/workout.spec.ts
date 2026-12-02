import { expect, test } from "@playwright/test";
import { seedCompletedProfile } from "./helpers";

test("completes 3 sets of Push-ups and finishes workout", async ({ page }) => {
  await seedCompletedProfile(page);
  await page.goto("/");

  // Open Session 1 via Plan tab so it works on any day of the week
  await page
    .getByRole("navigation", { name: "Primary navigation" })
    .getByRole("button", { name: "Plan" })
    .click();
  await page.getByRole("button", { name: "Start workout" }).click();

  await page.getByRole("button", { name: /Push-ups/i }).click();
  await expect(page.getByRole("heading", { name: "Push-ups" })).toBeVisible();

  // Complete sets 1, 2, 3
  await page.getByRole("button", { name: "Log set" }).click();
  await page.getByRole("button", { name: "Skip rest" }).click();

  await page.getByRole("button", { name: "Log set" }).click();
  await page.getByRole("button", { name: "Skip rest" }).click();

  await page.getByRole("button", { name: "Log set" }).click();

  // Exercise progress shows 3 of 3 sets logged
  await expect(page.getByText("3 of 9 sets")).toBeVisible();

  // Go back to exercise list and finish workout
  await page.getByRole("button", { name: /Back to/i }).click();
  await page.getByRole("button", { name: /Finish workout/i }).click();

  await expect(page.getByRole("heading", { name: "Nice work!" })).toBeVisible();
  await page.getByRole("button", { name: "Done" }).click();

  // Week counter shows 1 / 3 sessions
  await expect(page.getByText(/1\s*\/\s*3 sessions/i)).toBeVisible();

  // Progress tab shows 1 workout
  await page
    .getByRole("navigation", { name: "Primary navigation" })
    .getByRole("button", { name: "Progress" })
    .click();
  await expect(page.getByText("1 completed workout recorded")).toBeVisible();
});
