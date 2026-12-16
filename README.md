# William Shen — Garden Portfolio

Personal site for William Shen (`uselessleaf`), live at **[williamrshen.com](https://williamrshen.com)**.

Built with React, TypeScript, Vite, CSS Modules, and the Canvas 2D API. All assets, fonts, and interactions run locally with zero runtime third-party requests—cubing, TETR.IO, and MCSR Ranked stats are bundled as build-time snapshots.

---

## Highlights

- **Interactive voxel garden** — Full-screen Canvas 2D scene with cached rendering layers, cursor glow, clickable landmarks/project plants, and a scroll transition that morphs the garden into the navbar.
- **Themes & seasons** — Daylight and evening palettes across all four seasons (auto-detected by date, or previewed with `?season=spring|summer|autumn|winter`), complete with seasonal particles and reduced-motion support.
- **Margin scenery** — Decorative and interactive side scenes appear along page margins on wide screens (`>= 1392px`) and aren't loaded on narrow viewports.
- **Routing & real 404s** — Single-page navigation via `#about`, `#experience`, `#work`, and `#hobbies`, plus `#experience/<id>` and `#work/<id>` deep links that open side panels. Unknown routes serve `404.html` with a true `404` status.
- **Build-time hobby stats** — Speedcubing (WCA official + csTimer practice with interactive PB progression charts), TETR.IO, and MCSR Ranked snapshots refreshed weekly via GitHub Actions.

---

## Quick Start

Requires **Node.js 22.12+**.

```sh
npm install
npm run dev
```

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start local Vite dev server |
| `npm run build` | Type-check (`tsc -b`) and build production bundle to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run Oxlint |
| `npm test` | Run unit tests (stats scripts, garden geometry, scenery, dev tools) |
| `npm run test:e2e` | Run Playwright browser, accessibility, and visual regression tests |
| `npm run stats:refresh` | Refresh cubing, TETR.IO, and MCSR Ranked snapshots |
| `npm run stats:refresh:hobbies` | Refresh TETR.IO and MCSR Ranked snapshots only |

---

## Project Structure

```text
src/
├── assets/               Portrait photos, project SVGs, and hobby icons
├── components/           UI sections, dialogs, cubing charts, and 404 page
├── data/                 Site copy, garden/scenery configs, and generated/*.json
├── garden/               Pure geometry builders, seasonal particles, Canvas 2D renderer, dev tools
└── hooks/                Scroll choreography and scenery layout hooks
public/                   Favicons, manifest, og-image.png, robots.txt, sitemap.xml, resume.pdf
config/                   WCA/csTimer mappings (cubing.json) and hobby usernames (hobbies.json)
scripts/                  Build-time stat fetchers for cubing, TETR.IO, and MCSR Ranked
tests/                    Playwright e2e suites and garden visual regression snapshots
.github/workflows/        CI checks (ci.yml) and weekly stat refresh (refresh-stats.yml)
```

---

## Customization & Dev Tools

For step-by-step instructions and test/CI gotchas when editing the site by hand, see **[EDITING.md](EDITING.md)**.

### Content & Styling

- **Profile & portraits:** `src/data/profile.ts` (headline in `src/components/About.tsx`, images in `src/assets/`)
- **Experience, projects, hobbies, contact:** `src/data/experience.ts`, `src/data/projectEntries.ts`, `src/data/projects.ts`, `src/data/hobbies.ts`, `src/data/contact.ts`
- **Garden & scenery:** `src/data/garden.ts` and `src/data/scenery.ts`
- **Theme tokens:** CSS custom properties in `src/index.css`
- **Résumé & SEO:** Replace `public/resume.pdf`; keep `index.html` JSON-LD metadata in sync with `src/data/contact.ts` (verified by `tests/portfolio.spec.ts`)

### Garden Dev Tools

Available in `npm run dev` (stripped from production builds) via the `?garden=` query param, e.g. `/?garden=debug,edit`:

- **Always on in dev:** Hot-reloads edits to `src/data/garden.ts` without losing state, logs config warnings (`src/garden/lint.ts`), and exposes `window.gardenDev`.
- **`debug`** — Draws island bounds, object anchors, axes, link hit areas, and warning highlights.
- **`edit`** — Interactive editor for moving, scaling, rotating, mirroring, re-seeding, and recoloring the garden, with clipboard export for pasting back into `src/data/garden.ts`.
- **`seeds`** — Compares 12 seed thumbnails for an object (e.g. `/?garden=seeds&object=creek`).

---

## Refreshing Stats

Snapshots are written to `src/data/generated/` (`cubing.json`, `tetrio.json`, `mcsr.json`). If an upstream API fails, the previous snapshot is preserved.

```sh
cp .env.example .env.local
# Set CSTIMER_ID to your csTimer server export ID (do not prefix with VITE_)
npm run stats:refresh
```

- **Sources:** Official cubing from the [WCA REST mirror](https://wca-rest-api.robiningelbrecht.be/), practice solves from csTimer (only PBs, counts, and milestone dates are published), plus [TETRA CHANNEL](https://tetr.io/about/api/) and [MCSR Ranked](https://docs.mcsrranked.com/).
- **Session mapping:** Configure `featuredEvent`, `sessionNames`, and include/exclude filters in `config/cubing.json`; set hobby usernames in `config/hobbies.json`.
- **Weekly automation:** `.github/workflows/refresh-stats.yml` runs Mondays at `04:17 UTC` (and via manual dispatch), runs all checks, and commits updated snapshots. Configure these GitHub Actions secrets:

| Secret | Purpose |
| --- | --- |
| `CSTIMER_ID` | csTimer server export ID for practice stats |
| `VERCEL_DEPLOY_HOOK` | Optional Vercel deploy hook URL targeting `main` |

---

## Testing & Deployment Notes

- **Playwright setup:** Run `npx playwright install chromium` once, or point to an existing binary with `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/google-chrome npm run test:e2e`.
- **Garden snapshots:** After an intentional visual change to the garden, update baselines with:
  ```sh
  npx playwright test tests/garden.spec.ts --update-snapshots
  ```
- **Vercel routing:** Vercel serves `dist/404.html` automatically for unmatched paths. Avoid adding a catch-all rewrite in `vercel.json`, which would return `200` on missing routes.
