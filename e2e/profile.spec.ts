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
  const storageCleared = await page.evaluate(async () => {
    const lsRaw = localStorage.getItem("bw-tracker-v2");
    if (lsRaw !== null) return false;
    return await new Promise<boolean>((resolve) => {
      const req = indexedDB.open("htf-db");
      req.onerror = () => resolve(true);
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("meta")) {
          db.close();
          resolve(true);
          return;
        }
        const tx = db.transaction("meta", "readonly");
        const getReq = tx.objectStore("meta").get("appCore");
        getReq.onsuccess = () => {
          db.close();
          resolve(getReq.result === undefined);
        };
        getReq.onerror = () => {
          db.close();
          resolve(true);
        };
      };
    });
  });
  expect(storageCleared).toBe(true);
});
