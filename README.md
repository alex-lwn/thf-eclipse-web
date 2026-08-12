# Tempelhof eclipse web

Phone-friendly map of recommended viewing areas on Tempelhofer Feld for the 12 Aug 2026 partial solar eclipse.

## Setup

Requires Node 20+ (`.nvmrc` pins **22** for local `nvm use`; GitHub Actions uses the same major).

```bash
nvm use   # optional, if you use nvm
npm ci
```

## Run locally

```bash
npm start
```

Open `http://127.0.0.1:4173/` (or the printed URL).

For a path matching GitHub Pages, serve the parent folder and open `/thf-eclipse-web/`.

## Location query params

| Query | Behavior |
|-------|----------|
| `?mock=1` | Mock location (no browser GPS). Defaults to an inside-R4 fixture. |
| `?mock=1&lat=…&lon=…` | Mock those coordinates. |
| `?lat=…&lon=…` | Use those coordinates (no GPS). |
| _(none)_ | Browser `watchPosition` (needs **HTTPS** or localhost). |

Bad coordinates → status chip `data-state="error"` and “Location unavailable”.

## Tests

```bash
npm test
npm run e2e
```

E2E serves the app under `/thf-eclipse-web/`.

## Live site

After Pages deploy: `https://alex-lwn.github.io/thf-eclipse-web/?mock=1`
