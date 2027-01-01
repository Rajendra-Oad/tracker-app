import { defineConfig, devices } from "@playwright/test";

const isCI = Boolean(
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.CI,
);

export default defineConfig({
  testDir: "./e2e",
  outputDir: "motion-evidence",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? "html" : "list",
  use: {
    baseURL: "http://localhost:4173",
    trace: "on",
    video: "on",
    reducedMotion: "no-preference",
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
    {
      name: "webkit-mobile",
      use: { ...devices["iPhone 13"] },
    },
  ],
  webServer: {
    command: "npm run build && npm start",
    url: "http://localhost:4173",
    env: {
      PORT: "4173",
    },
    reuseExistingServer: !isCI,
    timeout: 120_000,
  },
});
