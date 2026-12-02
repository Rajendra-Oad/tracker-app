import { expect, test } from "@playwright/test";
import { seedCompletedProfile } from "./helpers";

test("edits profile, changes theme, and logs out clearing storage", async ({ page }) => {
  await seedCompletedProfile(page, "Alex");
  await page.goto("/");

  // Open profile dialog & switch theme to Light
  await page.getByRole("button", { name: /Open Alex's profile/i }).click();
  await page.getByRole("button", { name: "Light" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  // Edit profile name
  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByLabel("Name").fill("Jordan");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/Good (morning|afternoon|evening), Jordan/i)).toBeVisible();

  // Log out and delete data
  await page.getByRole("button", { name: /Open Jordan's profile/i }).click();
  await page.getByRole("button", { name: "Reset local data" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Reset local data" }).click();

  // Returns to health disclaimer onboarding with empty storage
  await expect(page.getByRole("heading", { name: /Health & local data notice/i })).toBeVisible();
  const stored = await page.evaluate(() => localStorage.getItem("bw-tracker-v2"));
  const parsed = stored ? JSON.parse(stored) : null;
  expect(parsed?.profile).toBeNull();
  expect(parsed?.disclaimerAccepted).toBe(false);
});
