import { expect, type Page } from "@playwright/test";

export async function completeOnboarding(page: Page, name: string = "Alex") {
  await page.goto("/");
  await page.getByLabel(/I understand that PREZIV is a fitness tracker/i).check();
  await page.getByRole("button", { name: /Accept & continue/i }).click();

  await page.getByLabel(/Your name/i).fill(name);
  await page.getByRole("button", { name: /Continue/i }).click(); // -> Step 2
  await page.getByRole("button", { name: /Continue/i }).click(); // -> Step 3
  await page.getByRole("button", { name: /Continue/i }).click(); // -> Step 4
  await page.getByRole("button", { name: /Continue/i }).click(); // -> Step 5
  await page.getByRole("button", { name: /Continue/i }).click(); // -> Step 6
  await page.getByRole("button", { name: /Create my plan/i }).click();

  await expect(
    page.getByText(new RegExp(`Good (morning|afternoon|evening), ${name}`, "i")),
  ).toBeVisible({
    timeout: 10_000,
  });
}

export async function seedCompletedProfile(page: Page, name: string = "Alex", theme = "dark") {
  await page.addInitScript(
    ({ userName, preference }) => {
      const state = {
        _version: 2,
        disclaimerAccepted: true,
        profile: {
          name: userName,
          age: 26,
          height: 175,
          weight: 72,
          goalW: 75,
          goal: "gain",
          gender: "male",
          frequency: 3,
          objective: "muscle",
          heightUnit: "cm",
          weightUnit: "kg",
          planStartedAt: Date.now(),
        },
        profileDraft: null,
        profileStep: null,
        theme: preference,
        tab: "today",
        mobileView: "home",
        activeSession: 0,
        mobileSessionIndex: 0,
        mobileBodyPartName: null,
        mobileExerciseId: null,
        workoutHistory: [],
        timerBase: 0,
        timerStartedAt: null,
        restEndsAt: null,
        restTotalSeconds: 90,
        restPendingFor: null,
        track: "A",
        progressionReady: false,
        planIds: ["push-ups", "table-rows", "squats"],
        sessionPlans: { 0: ["push-ups", "table-rows", "squats"] },
        planOverrides: {},
        exerciseLevels: {},
        effort: {},
        done: 0,
        sets: {},
        log: [],
        warmupSession: { done: {}, seconds: 150, skipped: false },
        start: null,
        activeDurationMs: 0,
        lastSetAt: null,
      };
      localStorage.setItem("bw-tracker-v2", JSON.stringify(state));
    },
    { userName: name, preference: theme },
  );
}
