# coworker GUI (React + Tauri)

A thin client of the coworker server (OpenAI-compatible API + WS event/approval stream).
Same codebase runs in a browser (dev) and as the OpenWorker desktop app.

## First time: bootstrap the Python backend

A fresh checkout has no server to run — create the venv both flows below expect
(from the repo root):

```bash
bash packaging/setup_dev_env.sh   # → .venv (server + aisuite)
```

## Run it (browser, two terminals)

1. **Start the server** (needs a model key, e.g. `OPENAI_API_KEY`, in the environment —
   or add one later in the app's Settings), from the repo root:
   ```bash
   ./.venv/bin/openworker-server --cwd /path/to/your/project --port 8765
   ```
2. **Start the UI:**
   ```bash
   cd surfaces/gui
   npm install      # first time
   npm run dev      # → http://localhost:5173
   ```

Open http://localhost:5173. The UI talks to `http://127.0.0.1:8765` (override with
`VITE_COWORKER_HTTP` / `VITE_COWORKER_WS`). Start the server before Vite so the
UI can read its per-launch token from `<state-dir>/sidecar-8765.token`; restart
Vite if the server is restarted.

## Run the desktop app from source

The Tauri shell wraps the same UI and supervises the Python server itself — no separate
terminal. It needs the Rust toolchain (`rustup`) plus the venv from the bootstrap step;
in dev it finds the server at `.venv/bin/openworker-server` automatically (a
packaged sidecar binary is only produced by the release scripts in `packaging/`).

```bash
cd surfaces/gui
npm install        # first time
npm run tauri dev  # builds the shell, launches the window, starts the server
```

## Tests

```bash
npx tsc --noEmit && npx vitest run   # typecheck + unit
npx playwright test                  # hermetic e2e (mocked /v1 + WS, no Python needed)
```

## Icons and brand marks

Every visual mark in this surface comes from one of exactly three outlets — there is no fourth,
and nothing draws its own `<svg>` (ADR [0005](../../docs/adr/0005-icon-source-unification.md)):

| Outlet | For | Source |
| --- | --- | --- |
| `src/components/Icon.tsx` | interface icons | Iconify `solar`, one weight |
| `src/components/BrandMark.tsx` | third-party brand marks | Iconify `logos` (colour) / `simple-icons` (monochrome) |
| `src/components/AppMark.tsx` | our own product mark | `src/brand/mark.ts`, geometry only |

Add an icon by extending the outlet's name union and mapping table — never by pasting an SVG into
a feature component. Brand marks are looked up through `resolveBrand(connectorId)` rather than
hand-listed per connector, so a new connector gets its mark from the table or the neutral
fallback.

```bash
python3 scripts/icon_guard.py --dist dist   # from the repo root; run after `npm run build`
```

The guard enforces the table above (plus that the shipped app-icon family still carries the mark);
it runs in CI as the `icon-guard` job.
