# Purple Star Astrology

Try it live: https://purple-star-openui.vercel.app
Burn The Chat entry, vote here: https://www.burnthechat.com/leaderboard/?project=129140f9-61d3-478d-a62a-4e0589b8bc64

Enter a birth date, double-hour block and city by tapping. A charting
engine computes the twelve Zi Wei Dou Shu palaces on the server, with
true-solar-time correction, and the answer arrives as interface: a
palace register grid, a verdict card with ranked contacts, a decade
timeline, a twelve-month calendar. There is no chat thread.

Monid powers the any-city birth lookup, returning the longitude and
the UTC offset in force on the birth date, so charts outside the
built-in cities still get true solar time.

The model writes OpenUI Lang from a nineteen-component Zi Wei library.
Chart facts come from the engine, never from the model. Answers lead
in plain English, name the classical pattern when one is present, and
every claim carries an evidence line naming its palace, star and
brightness. Computed screens render instantly. Free-text Ask is
model-backed; the indicator at the top of the app says whether a
screen was answered live or on this device. Tap "Show OpenUI Lang"
to read the lines behind any screen.

Traditional astrology is presented for reflection and entertainment.
It is not medical, financial, or guaranteed advice.

## What the app does

- Shows a twelve-palace birth chart with true-solar-time correction.
- Answers focused chart questions with dedicated screens, without a chat thread.
- Provides a daily almanac, monthly timing, decade drill-downs, love readings, and two-chart compatibility.
- Supports unknown birth times with an interactive double-hour comparison.
- Labels example inputs, local responses, provisional readings, and paid-readiness boundaries.

Nothing charges in this build. Saved people stay in the browser's local storage.

## Run locally

Requirements: Node.js 22 or newer and npm.

```bash
npm ci
npm run dev
```

Open http://localhost:3000. The example chart and built-in cities work without API keys, signup, or provider spend.

For a production build:

```bash
npm run build
npm start
```

Open http://localhost:3000.

## Optional server-only keys

Copy `.env.example` to `.env.local` and fill in either key locally. Real environment files remain ignored. Keep both keys on the server and never expose them through browser code or a `NEXT_PUBLIC_` variable.

- `THESYS_API_KEY` enables OpenUI Gateway and Autofix responses. Without it, the app uses its deterministic local composer and labels the response source as local.
- `LLM_PROVIDER` selects the free-text Ask model provider: `gateway` (default, OpenUI Gateway via `THESYS_API_KEY`), `nebius` (Nebius Token Factory via `NEBIUS_API_KEY`, model override `NEBIUS_MODEL`), or `mistral` (via `MISTRAL_API_KEY`, model override `MISTRAL_MODEL`). Computed chart screens never call a model. Ask falls back to the local composer when the selected provider has no key, errors, times out, or returns invalid Lang. `ASK_RATE_LIMIT_PER_MIN` caps Ask model calls per IP per minute (default 10); over the cap the local answer is served.
- `MONID_API_KEY` enables live lookup for additional birth cities. Built-in cities need no key. Without it, an additional-city lookup reports that it is not configured and preserves the selected built-in city rather than guessing coordinates.

Provider use can incur charges under your own provider accounts. No key is required for local chart calculation, local screen composition, or the included tests.

## Tests and checks

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

After changing the OpenUI component library, regenerate its component contract:

```bash
npm run generate
```

## Credits

- OpenUI packages provide the component model, streaming renderer, and Gateway integration.
- `iztro` and `lunar-javascript` provide chart and calendar calculations.
- The vendored chart engine and strict classical pattern detectors are derived from `Renhuai123/ziwei-doushu`, under its included MIT license. The upstream CC BY 4.0 interpretation dataset is not bundled; Ni Haixia quotations (CC BY-NC-SA, non-commercial) are not used.
- `tz-lookup` assists with historical timezone lookup.
- IBM Plex fonts are distributed under the SIL Open Font License.

See `THIRD_PARTY_NOTICES.md` and `src/engine/LICENSE` for third-party attribution and license details.
