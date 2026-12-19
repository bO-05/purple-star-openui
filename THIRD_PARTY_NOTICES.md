# Third-party notices

Purple Star Astrology is built on open-source libraries. Each keeps its
own licence. Commercial use is permitted under every licence below.

## Chart engine

- **Renhuai123/ziwei-doushu**, vendored chart engine and classical
  pattern detectors under `src/engine/`, https://github.com/Renhuai123/ziwei-doushu,
  MIT License, Copyright (c) 2026 紫微研究. Full text in `src/engine/LICENSE`.
  Vendored modules include the true-solar-time chart entry, school tables,
  strict classical pattern tables (ding-gui, ding-fu, ding-pin, ding-za),
  named pattern detection, and twelve-spirits labels.
- The upstream interpretation dataset (CC BY 4.0) is not bundled in this
  build. If dataset text is added later, keep the CC BY attribution naming
  Ouranic, the dataset version, and the repository link.
- Ni Haixia Tianji quotations upstream are CC BY-NC-SA 4.0, non-commercial.
  They are not used in this app or the paid product.

- **iztro** 2.6.5, Zi Wei Dou Shu chart generation,
  https://github.com/SylarLong/iztro, MIT License,
  Copyright (c) 2023 All Contributors.
- **lunar-javascript** 1.7.9, lunar calendar conversion, MIT License.

MIT terms: use, copy, modify, merge, publish, distribute, sublicense,
and sell are all permitted, provided the copyright notice and permission
notice are included in copies or substantial portions of the software.
The software is provided as is, without warranty. Full text ships in
`node_modules/iztro/LICENSE` and in the upstream repository.

## Other runtime dependencies

- Next.js, React, React DOM, Zod, Zustand: MIT License.
- OpenUI packages (`@openuidev/*`): MIT License.
- Vercel AI SDK (`ai`, `@ai-sdk/openai`): Apache License 2.0.
- tz-lookup: CC0-1.0, public domain dedication.
- IBM Plex fonts via Fontsource: SIL Open Font License 1.1. Fonts may be
  used commercially and embedded, they may not be sold on their own.

## What this means for Purple Star

- Selling readings, subscriptions, and reports built on iztro and the MIT Renhuai engine is allowed.
  No royalty, no revenue share, no obligation to open-source our code.
- Keep this file, and the iztro copyright notice inside it, in any
  distributed copy of the app or its source.
- Do not use the iztro name or logo to imply endorsement. Credit as a
  library is fine and encouraged.
- The hosted iztro AI models and Chat API are separate commercial
  services. This app does not call them. If that changes, their API
  terms and pricing apply on top of the MIT library licence.
- Astrology content, star names, palace names, and chart rules are
  traditional material. Our reading text, interface, and product are
  our own work.
