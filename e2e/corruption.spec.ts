import { expect, test } from "@playwright/test";

test("handles invalid JSON and wrong types in localStorage without crashing", async ({ page }) => {
  await page.goto("/");

  // Corrupt JSON in localStorage
  await page.evaluate(() => {
    localStorage.setItem("bw-tracker-v2", "{not-valid-json!!!");
  });
  await page.reload();
  await expect(page.getByRole("heading", { name: /Health & local data notice/i })).toBeVisible();

  // Wrong types in stored state
  await page.evaluate(() => {
    localStorage.setItem(
      "bw-tracker-v2",
      JSON.stringify({
        _version: 2,
        disclaimerAccepted: true,
        theme: 999,
        track: "INVALID",
        profile: { name: "" },
        log: ["bad-entry", { d: "not-a-date" }],
      }),
    );
  });
  await page.reload();
  await expect(page.getByRole("heading", { name: /What should we call you/i })).toBeVisible();
});
