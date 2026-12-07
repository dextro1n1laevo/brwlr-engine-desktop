# Brwlr-Engine Desktop

Cross-platform **Tauri v2** desktop application for **Brwlr-Engine** (Windows, macOS, and Linux).

## How It Works
- Launches the bundled **Nitro Node server** (`resources/brwlr-server/server/index.mjs`) on a dynamically assigned `127.0.0.1` port when the desktop app opens, preserving TanStack Start SSR and server-side APIs.
- Navigates the Tauri WebView directly to the local server once ready and cleanly terminates the server process on app exit.
- Supports pointing to an external server during development via `BRWLR_SERVER_URL`.

## Embedding the Private `Brwlr-Engine` Build in CI
Because this repository is public while `dinilmusick/Brwlr-Engine` is private, private source code is never committed here.

1. In this repository's **Settings → Secrets and variables → Actions**, add a read-only GitHub PAT with access to `dinilmusick/Brwlr-Engine` as `BRWLR_SOURCE_TOKEN`.
2. Run **Actions → Build Desktop App (Tauri v2) → Run workflow** (or push a `v*` tag).
3. The workflow checks out `dinilmusick/Brwlr-Engine`, builds its Nitro `.output/` bundle, packages it into the Tauri v2 desktop installers (`.dmg`, `.exe`/`.msi`, `.AppImage`/`.deb`), and publishes them to **GitHub Releases**.

Without `BRWLR_SOURCE_TOKEN`, CI builds a standalone desktop shell release so you can verify the Tauri v2 launcher pipeline immediately.

## Local Build
```bash
npm install
BRWLR_OUTPUT_DIR=/path/to/Brwlr-Engine/.output npm run bundle:server
npx tauri icon assets/icon.png
npm run tauri -- build
```
