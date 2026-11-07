# Frontend

React 19 + Vite 8 + react-router 7, styled with Tailwind 4 and shadcn-style primitives (`src/components/ui/`). One design language throughout: a light-first "paper" palette with a minimal dark mode (toggle in the top bar, remembered in `localStorage`), Geist for the UI, a serif reading face for document text. Graph: `react-force-graph-2d` (canvas, custom painters). Grid: `@tanstack/react-table`. Panes: `react-resizable-panels`. MUI is no longer used by any page.

The API base URL lives in `src/lib/api.js` (`API`, `getJSON`, `useApi`); pages never hard-code it.

## Run it

```sh
cd frontend
npm install
npm run dev      # http://localhost:5173  (use localhost, not 127.0.0.1)
npm run build
npm run lint
```

## Shell

`components/AppShell.jsx`: sidebar (Overview, Runs, Uploads, New analysis), breadcrumb top bar, theme toggle, and a **Ctrl/Cmd+K quick switcher** (`CommandPalette.jsx`) for pages, runs and, inside a run, its entities. Below `md` the sidebar collapses to icons in the top bar.

## Routes (`src/App.jsx`)

| Route | Page | What it shows |
|---|---|---|
| `/` | `Home.jsx` | KPI strip, extraction-quality trend from evalkit history (per dataset, hover shows the git sha), recent runs, latest evaluation per dataset |
| `/runs` | `Runs.jsx` | Sortable, filterable run table (cost, time, type mix); evaluation batches (`<batch>__<doc>`) group into expandable rows |
| `/runs/compare?a=&b=` | `Compare.jsx` | Diff of two runs: entities (matched on normalised name or alias) and relationships (matched endpoint pair, then type) as added / removed / retyped / unchanged, with cost and time deltas. Tick two runs on `/runs`, or use Compare in a run header |
| `/runs/:id` | `RunDetail.jsx` | Run header, composition bar, entities as a **Sheet** (grid) or **Cards**, entity inspector |
| `/runs/:id/relationships` | `Relationships.jsx` | Relationship **Sheet** and an **adjacency Matrix**, evidence panel |
| `/runs/:id/document` | `Document.jsx` | Outline / paper-style reader / inspector panes, per-type highlight toggles, citation minimap |
| `/runs/:id/graph` | `GraphView.jsx` | Layered (default) or force graph, filters, search, inspector, PNG export. Layered mode orders each type column by neighbour barycentre, picks rows per column from the canvas aspect ratio, spreads edge ends over per-node ports and fades edges until hover when the graph is dense |
| `/uploads`, `/uploads/new` | `Uploads.jsx`, `UploadNew.jsx` | File list and drop zone (`.txt .md .pdf .docx`) |
| `/runs/creating` | `RunCreating.jsx` | Progress stepper; polls the run and shows failures |

## Shared pieces

- `components/DataGrid.jsx`: spreadsheet grid. Sticky header and row numbers, sortable and resizable columns, per-column filters (text, numeric `>5 <=2 =3`, select), column visibility, cell cursor (arrows, Shift to extend, Enter opens the row), **Ctrl+C copies the selection as TSV**, CSV export. Column `meta`: `{ filter: "text"|"num"|"select", options, text, align }`.
- `components/EntityInspector.jsx`: aliases, every citation (links into the document), incoming/outgoing relationships. Used by entities, document and graph views.
- `components/RunHeader.jsx` / `RunNav.jsx` / `RunGate.jsx`: run title and provenance, the view tabs, and loading/failed/pending states.
- `components/kit.jsx`: `PageHeader`, `StatTile`, `Sparkline`, `TypeBadge`, `RelBadge`, `TypeBar`, `StatusPill`, `EmptyState`, skeletons.
- `lib/compare.js`: pure run-diff logic (`compareRuns`), independent of React.
- `lib/entities.js`: type and relationship palettes (`TYPE_STYLE`, `REL_STYLE`), citation helpers, formatters. `lib/useRun.js`: one run's payload with entity lookup and relationship degree.

## Data flow

`POST /api/uploads` -> router state -> `RunCreating` starts the run and polls -> `/runs/:id`. Result pages read `GET /api/runs/{id}` (entities, relationships) and `GET /api/runs/{id}/summary` (header metadata); the document page also reads `/document`. The home page reads `/api/overview` and `/api/runs`.

`tests/test_frontend_contract.py` checks every `/api` call in `src/` (fetch, `getJSON`, `useApi`, `${API}` links) against the FastAPI routes.

## Known rough edges

- Pages load lazily (route-level code splitting); the entry bundle is ~330 kB (gzip ~106 kB), the graph view ~200 kB.
- The document page highlights from citation offsets; runs with no anchored citations fall back to name matching.
- Lint reports pre-existing errors in the shadcn primitives, `main.jsx` and `vite.config.js`; the build passes. Details in [`tests/known-issues.md`](tests/known-issues.md).
