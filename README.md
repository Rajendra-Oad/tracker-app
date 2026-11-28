# Skinny to Strong Tracker

A mobile-first bodyweight training tracker centered in a phone-width layout. There are no accounts, passwords, sign-in screens, email fields, or phone numbers. A guided 6-step setup collects your name, gender selection, weekly session target, fitness goal, age, height (`cm` or `ft / in`), current and goal weight (`kg` or `lbs`), and starting exercise level.

## Technology

- React and Vite
- Tailwind CSS and CSS custom property themes (System / Light / Dark)
- React Three Fiber and Drei
- Three.js GLB animation (`/models/push-up.glb`)
- GSAP interface transitions

## What it includes

- **18 exercises** across upper body, lower body, and core in `src/data/training.js` (defaulting to an 8-exercise routine on the **Plan** tab, customizable with **Add**, **Swap**, **Move up/down**, and **Remove**).
- **3–6 session per week** scheduling on the **Train** tab with a day picker, muscle mix breakdown, weekly streak counter, scheduled-today reminder, and body-part exercise filtering.
- **Interactive warm-up & workout player**: 4-step warm-up checklist (`WARMUPS`), per-set rep or hold-time stepper (`+/−`), elapsed set timer, and an automatic `1:30` rest countdown timer between sets.
- **3D exercise demonstrations**: Uses the bundled animated `push-up.glb` model for Push-ups and procedural motion profiles for the other 17 exercises.
- **Workout summary & local progression**: Celebratory session summary showing sets, reps, duration, muscles trained, and local level-up suggestions (`Beginner` → `Intermediate` → `Advanced` → `Ultra`) when you hit the upper target reps on all sets.
- **Progress tab**: Standalone weekly goal progress cards, weekly consistency / training volume chart (`Sessions` / `Reps`), muscle training focus breakdown, and recent training history.

## Run locally

1. Install Node.js 18 or newer and npm.
2. Install dependencies:

   ```sh
   npm install
   ```

3. Start the app:

   ```sh
   npm start
   ```

4. Open [http://localhost:3000](http://localhost:3000).

Set `PORT` to use a different port. Express serves the static app files; the server does not provide account or data APIs.

## Data and privacy

- The app saves your profile, custom exercise list, active session sets, and workout history automatically in browser `localStorage` (`bw-tracker-v2`) after changes.
- Preloaded 3D model assets are cached locally using the versioned browser Cache API (`htf-critical-assets-v2`) and `localStorage` (`htf:critical-assets:v2`).
- Data stays in the current browser and device. It is not uploaded or synchronized, and it will not follow you to another device or browser.
- Clearing site data, using private browsing, or browser storage restrictions can erase or prevent saving progress.
- **Log out** in the Profile dialog permanently deletes your saved profile, workouts, and progress from the current browser.

See [Privacy & Terms](public/legal.html) for details.

## Project layout

```text
server.js                     Static Express server
index.html                    Vite application entry
src/
  App.jsx                     Tracker screens, mobile workout flow, and state actions
  main.jsx                    React bootstrap
  index.css                   Theme variables, Tailwind directives, and layout styles
  app/
    appState.js               State defaults, localStorage persistence, and ID normalization
  components/
    navigation/
      AppNavigation.jsx       Bottom tab bar and profile trigger
    onboarding/
      ProfileSetup.jsx        6-step onboarding flow with unit pickers
      PlanGenerationScreen.jsx Post-setup plan reveal animation
    ui/
      HTFPreloader.jsx        Startup preloader
      Icon.jsx                Inline SVG icons
  data/
    training.js               18 exercises and 4 warm-up steps
  features/
    dashboard/utils/
      dashboardUtils.js       Date, streak, unit formatting, and target helpers
    exercise/three/
      ExerciseScene.jsx       React Three Fiber 3D scene
      ExerciseModel.jsx       GLB animation mixer and procedural exercise poses
      CameraRig.jsx           Camera preset transitions
  services/
    assetPreloader.js         Versioned Cache API preloader for 3D model assets
public/
  legal.html                  Privacy notice and terms
  models/
    push-up.glb               Animated 3D push-up demonstration
package.json                  Scripts and dependencies
vite.config.js                Vite configuration
tailwind.config.js            Tailwind configuration synced to CSS variables
```

## Deploy

Deploy this repository to any Node.js host that supports `npm install` and `npm start`, or serve the built `dist/` output alongside `public/` as static files. If using a Node host, configure `PORT` if required by the provider. Since all user data is browser-local, no database or server-side session storage is required.
