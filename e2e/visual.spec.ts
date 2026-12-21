import { expect, test, webkit } from "@playwright/test";
import { seedCompletedProfile } from "./helpers";

const executablePath = (globalThis as { process?: { env: Record<string, string> } }).process?.env
  .WEBKIT_PATH;
for (const engine of ["chromium", "webkit"]) {
  test("dashboard layout in " + engine, async ({ browser }, info) => {
    test.skip(info.project.name !== "pixel-7");
    test.setTimeout(120000);
    const instance = engine === "webkit" ? await webkit.launch({ executablePath }) : browser;
    try {
      for (const theme of ["dark", "light"] as const) {
        const page = await instance.newPage({
          isMobile: true,
          hasTouch: true,
          colorScheme: theme,
          reducedMotion: "reduce",
        });
        await seedCompletedProfile(page, "Alex", theme);
        await page.addInitScript((value) => {
          localStorage.setItem("htf-theme", value);
          localStorage.setItem("htf-cookie-consent", "accepted");
          localStorage.setItem("htf-assets-warm", "1");
        }, theme);
        await page.goto("http://localhost:4173/");
        await expect(page.getByText(/Weekly plan/i)).toBeVisible();
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await page.evaluate(() => document.fonts.ready.then(() => true));
        for (const width of [320, 360, 375, 390, 412, 430]) {
          await page.setViewportSize({ width, height: width === 320 ? 640 : 844 });
          await page.evaluate(
            () =>
              new Promise<void>((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
              ),
          );
          expect(
            await page.evaluate(() => {
              const nav = document.querySelector(".bottom-nav")!;
              const shell = document.querySelector(".app-shell")!;
              return (
                document.documentElement.scrollWidth <= innerWidth &&
                parseFloat(getComputedStyle(shell).paddingBottom) >=
                  innerHeight - nav.getBoundingClientRect().top
              );
            }),
          ).toBe(true);
          if ([320, 390, 430].includes(width)) {
            const prefix = engine === "webkit" ? "webkit" : "after";
            await page.screenshot({
              path: `docs/screenshots/${prefix}-${theme}-${width}.png`,
              animations: "disabled",
              fullPage: true,
            });
          }
        }
        await page.close();
      }
    } finally {
      if (instance !== browser) await instance.close();
    }
  });
}
