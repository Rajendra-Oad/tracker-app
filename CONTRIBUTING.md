# Contributing to HTF

## Git Hooks (Husky & lint-staged)

This repository uses **Husky** and **lint-staged** to keep commits and pushes healthy across Windows, macOS, and Linux:

- **`pre-commit`**: Runs `npx lint-staged` (`eslint --fix` and `prettier --write` on staged JS/TS files, `prettier --write` on staged CSS/JSON/Markdown/HTML files) followed by `npm run typecheck`.
- **`pre-push`**: Runs `npm test` (Vitest single run) and `npm run build` (Vite + PWA bundle).

Hook installation is skipped automatically in CI (`CI=true`), production installs (`NODE_ENV=production`), or when `HUSKY=0` is set.
