# Third-party notices

Third-party code, fonts, icons and services that Bakaya uses, and their licenses. Packages come from `package.json`; the license is the `license` field of each package in `node_modules`.

## Fonts and glyphs

| Component | How it is used | License |
| --- | --- | --- |
| Geist and Geist Mono | UI and monospace type, loaded with `next/font/google` in `src/app/layout.tsx` and served from this site | SIL Open Font License 1.1 |
| Noto Sans Oriya | Odia script, loaded the same way | SIL Open Font License 1.1 |
| Noto Sans Devanagari (one glyph) | The outline of the letter ब in the logo mark and favicon (`src/components/brand/mark.tsx`, `src/app/icon.svg`, `src/app/favicon.ico`, `src/app/apple-icon.png`) | SIL Open Font License 1.1 |

## Bundled code

| Component | How it is used | License |
| --- | --- | --- |
| Next.js, React, React DOM | Framework and UI runtime | MIT |
| @electric-sql/pglite | Embedded Postgres for local runs and the container | Apache 2.0 |
| pg | Postgres client on Render | MIT |
| zod | Request validation and the OpenAPI schemas | MIT |
| @anthropic-ai/sdk | Claude client | Apache 2.0 |
| @base-ui/react, shadcn | Accessible UI primitives and component source | MIT |
| class-variance-authority | Component variants | Apache 2.0 |
| Tailwind CSS, tw-animate-css | Styling | MIT |
| lucide-react | Icons | ISC |
| motion, @number-flow/react | Animation and animated numbers | MIT |
| GSAP, @gsap/react | Scroll animation of the ladder on the landing page | GSAP standard "no charge" license, https://gsap.com/standard-license |
| Lenis | Smooth scrolling on the landing page | MIT |
| recharts | Report and simulation charts | MIT |
| qrcode | UPI payment QR codes | MIT |
| fflate | ZIP files for the ODR filing bundle | MIT |
| nanoid | Identifiers and tokens | MIT |
| next-themes, sonner | Theme handling and toasts | MIT |

## Services

These are called over HTTPS when their keys are set. None of their code is bundled.

| Service | Used for |
| --- | --- |
| Anthropic (Claude), through the Prune gateway | Extraction, reminder wording, call turns, the demand letter's courtesy line |
| Gnani | Speech to text, text to speech, voice cloning, the Evon text model |
| Sarvam | Speech and text backup when Gnani is down |
| Featherless | Second-opinion extraction |
| Razorpay | Test-mode payment links and signed payment webhooks |
| WhatsApp Cloud API (Meta) | Messages from the supplier's own WhatsApp Business number |
