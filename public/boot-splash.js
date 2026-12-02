/* global document, window, performance, requestAnimationFrame */
(() => {
  const splash = document.getElementById("htf-boot-splash");
  if (!splash) return;
  try {
    if (
      window.localStorage.getItem("htf-assets-warm") === "1" ||
      window.sessionStorage.getItem("htf-assets-warm") === "1"
    ) {
      splash.style.display = "none";
      return;
    }
  } catch {
    // Ignore storage errors
  }
  const wave = document.getElementById("htf-boot-wave");
  const pctEl = document.getElementById("htf-boot-pct");
  if (!wave || !pctEl) return;
  const calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const start = performance.now();
  let t = 0;
  let last = start;
  function step(now) {
    if (!document.body.contains(splash)) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    t += dt;
    const elapsed = (now - start) / 1000;
    const p = Math.min(0.28, 0.28 * (1 - Math.exp(-elapsed * 0.45)));
    window.__htfBootProgress = p;
    window.__htfBootTime = t;
    pctEl.textContent = Math.round(p * 100) + "%";
    const yBase = 88 - p * 56;
    const amp = calm ? 0 : 2.2 * Math.min(1, p / 0.04);
    let d = "";
    for (let x = -8; x <= 128; x += 4) {
      const y = yBase + Math.sin(x * 0.08 + t * 2.8) * amp;
      d += (x === -8 ? "M" : " L") + x + "," + y.toFixed(2);
    }
    wave.setAttribute("d", d + " L128,130 L-8,130 Z");
    requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
})();
