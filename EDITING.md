# Manual Editing Guide

A practical guide for making content, garden, and scenery updates by hand without tripping over cross-file links or CI checks.

---

## 1. Content Updates

### Bio, "Now" line, and hero photos
- **File:** `src/data/profile.ts`
- **Static copy outside `src/data/`:** Intro kicker/greeting live in `src/components/About.tsx`, section headings in `src/App.tsx`, and the footer motto/verse in `src/components/Footer.tsx`.
- **Adding a slideshow photo:**
  1. Add both `.avif` and `.webp` versions of the photo to `src/assets/` (strip EXIF metadata first).
  2. Import both in `src/data/profile.ts` and add an entry to `profile.portraits` with `width`, `height`, `alt`, `caption`, and CSS `position` (`object-position`, e.g. `'50% 20%'`).

### Résumé
- Replace `public/resume.pdf` directly. It stays served at `/resume.pdf` and opens in a new tab from the introduction link.

### Work experience
Adding a role touches **2 files**:
1. **`src/data/experienceEntries.ts`** — Add the role object (listed **newest first**; the first 3 appear before clicking "Show all").
2. **`src/data/experience.ts`** — Add an SVG icon in `src/assets/experience/` and map `role.id` to it in `icons` (enforced by TypeScript).
- **Watch out for tests:** If you add a new role at the top or change the first 3 roles, update the hardcoded assertions in `tests/portfolio.spec.ts`.

### Projects
Adding or reordering a project touches **3 files** (plus garden snapshots):
1. **`src/data/projectEntries.ts`** — Add the project object with a unique `id` and a `plant` species (`'sunflower' | 'tulips' | 'lavender' | 'snowball' | 'mushrooms'`). The first 3 show before expanding.
2. **`src/data/projects.ts`** — Add an SVG icon in `src/assets/projects/` and map `project.id` to it in `icons` (enforced by TypeScript).
3. **`src/data/garden.ts`** — Each project grows a plant in `garden.bed.spots`. There are currently **6 spots** for 6 projects; adding a 7th project requires adding a 7th `{ x, y }` spot.
- **Watch out for tests:**
  - Update project names/IDs in `tests/portfolio.spec.ts` and `tests/garden-links.spec.ts`.
  - Adding/reordering projects changes the garden canvas, so you'll also need to refresh garden snapshots (see [Garden Visual Snapshots](#garden-visual-snapshots)).

### Hobbies & live stats
- **Copy & table tennis:** Edit `src/data/hobbies.ts` (table tennis uses static sample data; TETR.IO, MCSR Ranked, and speedcubing read from `src/data/generated/*.json`).
- **Usernames & cubing sessions:** Edit `config/hobbies.json` or `config/cubing.json`, then run `npm run stats:refresh`. To track a new csTimer event, add its exact session name to `events.<id>.sessionNames` in `config/cubing.json` and hit **Export to server** in csTimer before refreshing.

### Contact links & SEO metadata
- **File:** `src/data/contact.ts`
- **Keep `index.html` and `public/site.webmanifest` in sync:**
  - Updating email, LinkedIn, or GitHub requires updating `email` / `sameAs` in `index.html`'s JSON-LD (`tests/portfolio.spec.ts` checks this).
  - Updating your school year or graduation status in `profile.bio` also requires updating `index.html` (`meta description`, `og:description`, `twitter:description`, and JSON-LD `Person.description` / `affiliation`) and `description` in `public/site.webmanifest` (`tests/portfolio.spec.ts` checks both `affiliation.name` and manifest description parity).

---

## 2. Editing the Garden (`src/data/garden.ts`)

You don't need to guess isometric coordinates by hand—use the built-in dev tools with `npm run dev`.

### Visual editor (`/?garden=debug,edit`)
- **Hot reload:** Saving `src/data/garden.ts` updates the live canvas without losing scroll or editor state.
- **Debug overlay (`debug`):** Shows island radii, object anchors, world axes, link hitboxes, and lint warnings in red.
- **Interactive editing (`edit`):**
  - Click an object or island to select it; drag to move.
  - Keyboard shortcuts: Arrow keys move (`Shift` for larger steps), `[` / `]` scale or resize, `r` / `Shift+r` rotate, `m` mirror, `s` reroll seed, `e` explore seeds, `d` duplicate, `Delete` remove, `Ctrl+Z` undo, `Esc` deselect.
  - Click **Copy config** or **Copy palette** in the panel and paste into `src/data/garden.ts` (note: **Copy config** drops inline comments in that block).
- **Seed picker (`/?garden=seeds&object=<id>`):** Previews 12 random seeds for one object (e.g. `creek` or `oak`); clicking one copies its `seed: …` value.

### Colors, seasons & custom object types
- Palettes live in `gardenPalettes` / `gardenSeasons` in `src/data/garden.ts`.
- Evening palettes are derived via `atEvening(...)`, which dims lighting and turns on `glow` for windows, lamps, and portals.
- Preview any season live with `?season=spring|summer|autumn|winter` or the footer switcher.
- **New object types:** Adding a brand-new 3D voxel type (beyond existing ones like `oak`, `house`, `pond`) requires defining its params in `src/garden/types.ts` and adding a builder to `objectTypes` in `src/garden/objects.ts`.

### Garden lint rules
`src/garden/lint.ts` checks your layout in the dev console and during `npm test`. It catches:
- Objects placed off their island or over bare grid
- Overlapping object footprints (piled rocks are allowed)
- Unused links or links pointing to missing `#section` anchors
- `seed` properties on object types that don't use randomness

### Garden visual snapshots
Any visual change to the garden (moving an object, tweaking a color, adding a project plant) will fail `tests/garden.spec.ts`, which pixel-compares the canvas against PNG baselines in `tests/garden.spec.ts-snapshots/`.

1. Run `npm run test:e2e` and inspect the diff images in `test-results/` to confirm the visual change is intentional.
2. Refresh the baselines and commit the updated PNGs:
   ```sh
   npx playwright test tests/garden.spec.ts --update-snapshots
   ```
3. *(Optional)* `public/og-image.png` (1200 × 630 social preview) is a manual static screenshot—re-capture it if the summer daylight garden changes noticeably.

---

## 3. Editing Margin Scenery (`src/data/scenery.ts`)

- Each page section (`about`, `experience`, `work`, `hobbies`, `footer`) can define a `left` and/or `right` scene positioned by `down` (tiles below section top) and `out` (tiles away from the content column).
- Any garden object type works here. Add `opens: { label, detail }` or `opens: { label, href }` to make a scene or object clickable.
- **Built-in safety checks:** `npm test` runs `src/garden/scenery.test.ts` across viewport widths to ensure scenes never intrude into the text column, get clipped at the top, or have overlapping click hitboxes.

---

## 4. Before Pushing

CI (`.github/workflows/ci.yml`) runs every check on pushes to `main`. Run the full local verification pass first:

```sh
npm test && npm run lint && npm run build && npm run test:e2e
```
