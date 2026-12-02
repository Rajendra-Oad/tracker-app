<div align="center">

# HTF

**Train smarter with bodyweight.**

[![React](https://img.shields.io/badge/React-19-20232a?style=flat-square&logo=react&logoColor=61dafb)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8-20232a?style=flat-square&logo=vite&logoColor=646cff)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-20232a?style=flat-square&logo=tailwindcss&logoColor=38bdf8)](https://tailwindcss.com/)
[![PWA](https://img.shields.io/badge/PWA-Offline_Ready-20232a?style=flat-square)](public/manifest.webmanifest)
[![CI](https://github.com/Rajendra-Oad/tracker-app/actions/workflows/ci.yml/badge.svg)](https://github.com/Rajendra-Oad/tracker-app/actions/workflows/ci.yml)

[Live Demo](https://htf-beryl.vercel.app) · [Features](#features) · [Getting Started](#getting-started)

</div>

---

## About

HTF (formerly Skinny to Strong Tracker) is a local-first, mobile-first Progressive Web App (PWA) for guided home and bodyweight strength training. Built primarily for beginners training at home, it turns a simple setup flow into a structured weekly routine without requiring accounts, logins, or a backend server. All profile settings, custom workout splits, and training history remain in your browser's `localStorage`, supported by progressive exercise variations, built-in timers, and offline caching. Because it runs as an installable web app, you can use it in any modern desktop or mobile browser or install it directly to your home screen.

---

## Screenshots

|                                   Train                                    |                                 Plan                                  |                                          Workout player                                           |                                   Progress                                    |
| :------------------------------------------------------------------------: | :-------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------: |
| <img src="docs/screenshots/train.png" alt="Train dashboard" width="210" /> | <img src="docs/screenshots/plan.png" alt="Plan editor" width="210" /> | <img src="docs/screenshots/player.png" alt="Workout player with 3D Push-ups guide" width="210" /> | <img src="docs/screenshots/progress.png" alt="Progress charts" width="210" /> |

---

## Features

### Onboarding and personalization

- Health and local-data notice confirming general fitness guidance for users aged 13+ before setup begins.
- Six-step setup capturing name, gender option, weekly frequency (3–6 sessions), training focus (`Build muscle`, `Burn fat`, `Get stronger`, `Improve fitness`), age/height (`cm` or `ft / in`), current/goal weight (`kg` or `lbs` with a minimum safe BMI check), and starting track (`Beginner`, `Intermediate`, `Advanced`, or `Ultra`).
- Animated plan-creation transition (powered by GSAP) that generates tailored weekly session splits, default set counts, and rest durations.
- Theme switcher supporting `System`, `Light`, and `Dark` modes, plus full profile editing from the Profile sheet.

### Training and plans

- 19 exercises across `Upper body`, `Lower body`, and `Core`, filterable by 6 body-part groups (`Chest`, `Back`, `Shoulders`, `Arms`, `Core`, `Legs`).
- 3–6 customizable sessions per week with **Add**, **Swap** (muscle-matched replacement), **Move up/down**, **Remove** (with undo), **Edit** volume (sets, reps/hold seconds, rest), and **Easier / Harder** progression steps.
- Train dashboard featuring a 7-day weekly selector, scheduled-today reminder pill, weekly streak counter, sets total, weekly muscle-mix breakdown, quick body-part sessions, and a smooth skeleton-reveal transition on load.

### Workout player

- Expandable 4-step warm-up checklist (`Arm circles`, `Wall push-ups`, `Bodyweight squats`, `Plank`) with a 2:30 (`150s`) countdown timer and skip/reset controls.
- Segmented set pills, rep/hold-time stepper, timed-hold countdown timer for isometric holds like Plank, active session duration tracking (10-minute gap cap), and Screen Wake Lock support.
- Automatic rest timer between sets and exercises with `-15s` / `+15s` adjustments, `Skip rest`, and optional audio tone and vibration cues.
- Interactive 3D demos loaded lazily for **Push-ups** (`/models/push-up.glb`) and **Squats** (`/models/squats.glb`, with a `2D guide` toggle and fallback), plus animated 2D SVG vector guides and a step-by-step Form guide modal for all other exercises. Uncompressed source assets are preserved in `assets-src/` (`push-up.original.glb`, `squats.original.glb`), with Meshopt compression via `gltf-transform`.
- Swipe-dismissible 5-second **Undo** toast after logging a set, optional effort rating (`Easy`, `Good`, `Hard`), and save-and-pause / stale-session recovery prompts.

### Progress tracking

- Post-workout summary screen showing completed sets, reps, active time, streak badge, new personal records (PRs), muscles trained, and per-exercise or full-track level-up suggestions.
- Progress tab with weekly goal completion segments, total workouts and sets logged, and an interactive chart switching between weekly **Workout consistency** (sessions) and **Training volume** (reps).
- **Body weight** section with an interactive scale ruler bottom sheet for logging weight entries and optional notes alongside a weight trend chart.
- Top-5 **Training focus** muscle bars and clickable **Training history** logs with entry inspection and deletion.

### Privacy and offline/PWA

- 100% local persistence in browser `localStorage` (`bw-tracker-v2`) with no user accounts, analytics trackers, or external API calls.
- Installable PWA configured via `vite-plugin-pwa` (Workbox precaching for app assets and self-hosted fonts, plus `CacheFirst` runtime caching for `/models/*.glb`), paired with a startup asset preloader (`AssetLoadingScreen`) and optional warm-boot cache preference.
- Built-in JSON **Export data** and **Import data** backup/restore and permanent **Reset local data** action inside the Profile dialog.

---

## Tech Stack

| Technology                                            | Purpose                                                                                 |
| :---------------------------------------------------- | :-------------------------------------------------------------------------------------- |
| React 19 + TypeScript                                 | Strict TypeScript UI components and reducer-driven application state                    |
| Zod                                                   | Runtime validation and schema-derived types for `localStorage`, forms, and JSON backups |
| Vite 8                                                | Development server, module bundler, and static build pipeline                           |
| Tailwind CSS v4 + Base UI / shadcn                    | Utility styling with theme tokens and accessible UI primitives                          |
| React Three Fiber + Drei + Three.js                   | Lazy-loaded 3D `.glb` rendering for exercise demonstrations (Push-ups and Squats)       |
| GSAP                                                  | Plan-generation transition animations (`PlanGenerationScreen`)                          |
| Express + Helmet + Compression                        | Production static server (`server.js`) with CSP headers, gzip/brotli, and cache rules   |
| `vite-plugin-pwa` (Workbox)                           | Service worker generation, offline precaching, and runtime asset caching                |
| `vite-plugin-mkcert`                                  | Local HTTPS certificates for the Vite dev server                                        |
| `@fontsource/geist` & `@fontsource/plus-jakarta-sans` | Self-hosted typography bundled for offline use                                          |
| Vitest, Playwright, ESLint, Prettier, Husky           | Unit & mobile E2E testing, linting, formatting, and git hooks                           |

---

## Getting Started

### Prerequisites

- **Node.js**: `^20.19.0` or `>=22.12.0` (per [`package.json`](package.json))
- **npm**: bundled with Node.js

### Installation & Local Development

1. Clone the repository and enter the project directory:

   ```sh
   git clone https://github.com/Rajendra-Oad/tracker-app.git
   cd tracker-app
   ```

2. Install dependencies:

   ```sh
   npm install
   ```

3. Start the Vite development server (runs on port `3000` with HTTPS enabled via `vite-plugin-mkcert` and `host: true` in [`vite.config.ts`](vite.config.ts)):

   ```sh
   npm run dev
   ```

4. Build the production static bundle into `dist/` and serve it via the Express server (`server.js`):

   ```sh
   npm run build
   npm start
   ```

5. Run typechecking, linting, unit tests, E2E tests, and formatting checks:

   ```sh
   npm run typecheck
   npm run lint
   npm test
   npm run test:e2e
   npm run format
   ```

> **Port note:** Vite dev (`npm run dev`) is configured for port `3000` over HTTPS in [`vite.config.ts`](vite.config.ts). `npm start` runs [`server.js`](server.js) on `PORT` (default `3000`). To override the port for `vite` or `vite preview`, pass `--port <number>` (for example, `npm run preview -- --port 4173`).

---

## Project Structure

```text
.
├── .github/
│   ├── dependabot.yml              # Weekly grouped npm & GitHub Actions dependency updates
│   └── workflows/ci.yml            # GitHub Actions CI: lint, typecheck, test, build, and Playwright E2E
├── .husky/                         # Pre-commit (lint-staged + typecheck) and pre-push (test + build) hooks
├── assets-src/                     # Uncompressed 3D source assets (push-up.original.glb, squats.original.glb)
├── docs/screenshots/               # App screenshots used in README
├── e2e/                            # Playwright mobile E2E test suite
├── index.html                      # App shell entry, boot splash, theme bootstrap, and PWA icons
├── netlify.toml                    # Netlify build config, SPA redirects, and /sw.js headers
├── package.json                    # Dependencies, Node engine constraints, and npm scripts
├── playwright.config.ts            # Playwright config (Pixel 7 & 360x640 mobile viewports against server.js)
├── server.js                       # Production Express server with Helmet CSP, compression, and cache headers
├── transitions/                    # Motion & transition docs (skeleton-reveal, tabs-sliding)
├── vercel.json                     # Vercel SPA rewrites and service-worker cache headers
├── vite.config.ts                  # Vite, Tailwind CSS v4, mkcert HTTPS, and PWA Workbox config
├── public/
│   ├── _redirects                  # Static SPA fallback rules for Cloudflare Pages / Netlify
│   ├── fonts/geist-variable.woff2  # Preloaded Geist Variable webfont
│   ├── legal.html                  # Privacy notice and terms of use page
│   ├── manifest.webmanifest        # PWA metadata and icon definitions
│   ├── theme-init.js               # Externalized initial theme script (CSP-compatible)
│   └── models/                     # Meshopt-compressed 3D models (push-up.glb, squats.glb)
└── src/
    ├── App.tsx                     # Top-level app orchestration, persistence, and navigation
    ├── index.css                   # Theme tokens, Tailwind v4 setup, and component styles
    ├── main.tsx                    # React 19 entry point, self-hosted fonts, and ErrorBoundary
    ├── app/                        # State defaults, localStorage migration, backup parsing, tests
    ├── components/                 # Shared navigation, loading screen, onboarding steps, UI primitives, dialogs
    ├── data/                       # 19 exercises, warm-up steps, progressions, media & asset manifests, tests
    ├── domain/                     # Pure workout reducer, set-logging, and summary engine + tests
    ├── features/                   # Dashboard utils, 2D SVG & 3D Three.js views, body-weight & session helpers
    ├── hooks/                      # Asset preloader, browser history, live clock, rubber-band, swipe hooks
    ├── lib/                        # Cookie consent, warm-boot cache, and utility helpers
    ├── schemas/                    # Zod runtime validation schemas + tests
    ├── screens/                    # Train, Plan, SessionExercises, ExercisePlayer, Progress, Profile
    └── types/                      # Shared TypeScript types
```

---

## Data and Privacy

- **Where data is stored:** All profile details, active session progress, customized routines, and workout history are stored locally in your browser's `localStorage` under the key `bw-tracker-v2` (with automatic migration from `bw-tracker-v1`). Offline app assets are cached in browser storage by Workbox.
- **What is not collected:** HTF has no user accounts, backend database, or analytics SDKs. It never asks for or transmits emails, passwords, or workout logs to an application server.
- **Backups and deletion:** Open **Profile** to download a JSON backup (**Export data**), restore a previous backup (**Import data**), or permanently erase all locally stored data from the current browser (**Reset local data**).
- **Details:** See [`public/legal.html`](public/legal.html) for the full privacy notice and terms.

---

## Deployment

HTF compiles to a static site in `dist/` (`npm run build`). Any static host or CDN that serves `dist/` with SPA fallback to `index.html` and no-cache headers for `/sw.js` can host it:

- **Vercel:** Connect the repository or run `vercel`. [`vercel.json`](vercel.json) configures Vite builds, SPA rewrites (excluding `/assets/*`, `/models/*`, `/manifest.webmanifest`, and `/sw.js`), and `Cache-Control: public, max-age=0, must-revalidate` for `/sw.js`.
- **Netlify:** Connect the repository or run `netlify deploy --prod`. [`netlify.toml`](netlify.toml) sets `command = "npm run build"`, `publish = "dist"`, `/* -> /index.html` SPA redirects, and `/sw.js` cache headers.
- **Cloudflare Pages:** Connect the repository with build command `npm run build` and output directory `dist`. [`public/_redirects`](public/_redirects) is copied into `dist/` for SPA routing.
- **Render / Node.js server:** Build with `npm run build` and start [`server.js`](server.js) with `npm start`. It serves `dist/` and `public/` with `compression()`, `helmet()` CSP headers, immutable caching for `/assets/*`, `no-cache` for `index.html`, `/sw.js`, and `/manifest.webmanifest`, `404` for unknown file extensions, and SPA fallback routing.

---

## Roadmap

Planned improvements not yet implemented in the repository:

- [x] **TypeScript migration:** Convert `.js`/`.jsx` source modules to strict TypeScript with Zod runtime validation.
- [x] **End-to-end tests:** Automated Playwright mobile E2E coverage (`e2e/`) alongside Vitest unit tests.
- [x] **Body-weight log:** Track historical body-weight entries and trends over time alongside workout progress.
- [ ] **Additional 3D exercise models:** Add `.glb` animations to `public/models/` for exercises beyond Push-ups and Squats.
- [x] **Expanded plan generator:** Support richer multi-week periodization and equipment-filtered routine generation.

---

## Contributing

Contributions and bug reports are welcome. See [`CONTRIBUTING.md`](CONTRIBUTING.md) for local setup, git hook details, and required checks (`npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and `npm run test:e2e`).

---

## License

Licensed under the [MIT License](LICENSE).

---

## Author & Contact

- **Author:** Rajendra Oad
- **GitHub:** https://github.com/Rajendra-Oad
- **LinkedIn:** https://www.linkedin.com/in/rajendra-oad

---

## Disclaimer

HTF provides general bodyweight fitness information and workout tracking for educational and personal use only. It is not medical advice, diagnosis, or individualized professional training. Consult a qualified healthcare professional before starting a new exercise program, and stop immediately if you experience pain, dizziness, or unusual shortness of breath.
