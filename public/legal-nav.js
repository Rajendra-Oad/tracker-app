/* global document, window, history */
(function () {
  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  const panels = Array.from(document.querySelectorAll('[role="tabpanel"]'));
  if (!tabs.length || !panels.length) return;

  const HASH_TO_TAB = {
    privacy: "privacy",
    data: "privacy",
    storage: "privacy",
    rights: "privacy",
    terms: "terms",
    cookies: "cookies",
    services: "cookies",
    business: "business",
    contact: "business",
  };

  function activateTab(tabId, updateHash) {
    const targetId = HASH_TO_TAB[tabId] || "privacy";
    tabs.forEach((tab) => {
      const selected = tab.dataset.tab === targetId;
      tab.setAttribute("aria-selected", selected ? "true" : "false");
      tab.tabIndex = selected ? 0 : -1;
    });
    panels.forEach((panel) => {
      const active = panel.dataset.panel === targetId;
      panel.hidden = !active;
    });
    if (updateHash && window.location.hash !== "#" + targetId) {
      history.replaceState(null, "", "#" + targetId);
    }
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => {
      activateTab(tab.dataset.tab, true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    tab.addEventListener("keydown", (event) => {
      let nextIndex = -1;
      if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
      else if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === "Home") nextIndex = 0;
      else if (event.key === "End") nextIndex = tabs.length - 1;
      if (nextIndex >= 0) {
        event.preventDefault();
        tabs[nextIndex].focus();
        activateTab(tabs[nextIndex].dataset.tab, true);
      }
    });
  });

  const initialHash = window.location.hash.replace(/^#/, "").toLowerCase();
  activateTab(initialHash || "privacy", false);

  window.addEventListener("hashchange", () => {
    const nextHash = window.location.hash.replace(/^#/, "").toLowerCase();
    activateTab(nextHash || "privacy", false);
  });
})();
