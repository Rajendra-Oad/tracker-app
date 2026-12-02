import { expect, test } from "@playwright/test";

test("persists profile, workout log, and theme across reload", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "bw-tracker-v2",
      JSON.stringify({
        _version: 2,
        disclaimerAccepted: true,
        profile: {
          name: "Sam",
          age: 28,
          height: 178,
          weight: 74,
          goalW: 78,
          goal: "gain",
          gender: "male",
          frequency: 3,
          objective: "muscle",
          planStartedAt: Date.now(),
        },
        theme: "light",
        tab: "today",
        mobileView: "home",
        track: "A",
        planIds: ["push-ups"],
        sessionPlans: { 0: ["push-ups"] },
        log: [],
      }),
    );
  });
  await page.reload();

  // Complete a workout
  await page
    .getByRole("navigation", { name: "Primary navigation" })
    .getByRole("button", { name: "Plan" })
    .click();
  await page.getByRole("button", { name: "Start workout" }).click();
  await page.getByRole("button", { name: /Push-ups/i }).click();
  await page.getByRole("button", { name: "Log set" }).click();
  await page.getByRole("button", { name: "Skip rest" }).click();
  await page.getByRole("button", { name: "Log set" }).click();
  await page.getByRole("button", { name: "Skip rest" }).click();
  await page.getByRole("button", { name: "Log set" }).click();
  await page.getByRole("button", { name: "Finish workout" }).click();
  await page.getByRole("button", { name: "Done" }).click();

  // Reload and verify profile, log, and light theme persist
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.getByText(/Good (morning|afternoon|evening), Sam/i)).toBeVisible();
  await expect(page.getByText(/1\s*\/\s*3 sessions/i)).toBeVisible();
});
