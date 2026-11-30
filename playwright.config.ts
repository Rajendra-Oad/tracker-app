import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "html" : "list",
  use: {
    baseURL: "http://localhost:4173",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    launchOptions: {
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    },
  },
  projects: [
    {
      name: "pixel-7",
      use: { ...devices["Pixel 7"] },
    },
    {
      name: "small-mobile",
      use: {
        ...devices["Pixel 7"],
        viewport: { width: 360, height: 640 },
      },
    },
  ],
  webServer: {
    command: "npm run build && npm start",
    url: "http://localhost:4173",
    env: {
      PORT: "4173",
    },
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
