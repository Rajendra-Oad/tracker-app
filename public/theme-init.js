(() => {
  const root = document.documentElement;
  const allowed = (value) => value === "light" || value === "dark" || value === "system";
  let preference = null;

  try {
    const bootPreference = localStorage.getItem("htf-theme");
    if (allowed(bootPreference)) preference = bootPreference;
    const raw = localStorage.getItem("bw-tracker-v2") || localStorage.getItem("bw-tracker-v1");
    const storedState = raw ? JSON.parse(raw) : null;
    if (!preference && storedState && allowed(storedState.theme)) {
      preference = storedState.theme;
    }
  } catch {
    const bootPreference = (() => {
      try {
        return localStorage.getItem("htf-theme");
      } catch {
        return null;
      }
    })();
    if (allowed(bootPreference)) preference = bootPreference;
  }

  preference ||= "system";
  root.dataset.themePreference = preference;

  const media = window.matchMedia?.("(prefers-color-scheme: dark)");
  const applyTheme = () => {
    const resolved = preference === "system" ? (media?.matches ? "dark" : "light") : preference;
    root.dataset.theme = resolved;
    root.style.colorScheme = resolved;

    const themeColor = document.querySelector('meta[name="theme-color"]');
    themeColor?.setAttribute("content", resolved === "light" ? "#FFFFFF" : "#1c1c1c");

    const statusBar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
    statusBar?.setAttribute("content", resolved === "light" ? "default" : "black-translucent");

    const manifest = document.querySelector('link[rel="manifest"]');
    if (manifest) {
      manifest.setAttribute(
        "href",
        resolved === "light" ? "/manifest-light.webmanifest" : "/manifest.json",
      );
    }
  };

  applyTheme();
  // React takes over in the app. Static pages keep using the boot preference.
  if (preference === "system") {
    media?.addEventListener("change", () => {
      if (root.dataset.themePreference === "system") applyTheme();
    });
  }
})();
