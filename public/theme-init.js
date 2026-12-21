(() => {
  try {
    const directTheme = localStorage.getItem("htf-theme");
    const raw = localStorage.getItem("bw-tracker-v2") || localStorage.getItem("bw-tracker-v1");
    const parsed = raw ? JSON.parse(raw) : null;
    const pref =
      directTheme === "light" || directTheme === "dark" || directTheme === "system"
        ? directTheme
        : parsed && typeof parsed.theme === "string"
          ? parsed.theme
          : "system";
    const prefersDark =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    const theme = pref === "light" || pref === "dark" ? pref : prefersDark ? "dark" : "light";
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "light" ? "#FFFFFF" : "#1C1C1E");
  } catch {
    document.documentElement.dataset.theme = "dark";
    document.documentElement.style.colorScheme = "dark";
  }
})();
