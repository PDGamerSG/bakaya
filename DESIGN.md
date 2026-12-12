# Bakaya design system

The interface follows recent YC fintech sites (Kita, Altur, Proximitty). It has a near-white page with crisp white cards and one deep indigo brand panel. Type is tight-tracked sans throughout, and the product's own screens serve as the illustration. The old bahi-khata ledger look (serif display, handwriting, ruled paper, tilted stamps) was retired in this redesign.

## Palette

The token names come from the ledger design and are kept so older screens still compile. Their meaning has changed.

| Token | Hex | Use |
|---|---|---|
| `paper` | `#f7f7f5` | Page background. |
| `paper-2` | `#efefec` | Tracks, skeletons, quiet fills. |
| `surface` | `#ffffff` | Cards. |
| `ink` / `ink-soft` | `#0d1017` / `#545966` | Text. Primary buttons are `ink`. |
| `khata` / `khata-deep` | `#2a36b8` / `#161d6b` | Brand indigo: logo tile, outgoing chat bubbles, the `.panel` gradient, button hover. |
| `carbon` | `#3b4fe0` | Links, focus ring, timeline progress, agent things. |
| `stamp` | `#157347` | Paid, recovered, live. |
| `haldi` | `#b26a00` | Waiting on the owner, disputed. |
| `danger` | `#c4372c` | Overdue, late days, interest owed, errors. |
| `marigold` | `#f5a524` | Warm glow in the panel and one icon. Use rarely. |
| `border` | `#e4e4e0` | Hairlines. |

Overdue and late money always use `danger`, never `khata`.

## Type

- **Geist** for everything. Headings are weight 500 with tight tracking (−0.03em to −0.045em). Display sizes run 40–72px on the landing page and 32–40px in the app.
- **Geist Mono** only for identifiers (invoice numbers, Udyam numbers, section references) and the `.eyebrow` card label.
- **Noto Sans Oriya** as the fallback for Odia script.
- Money is `font-medium tracking-[-0.04em] figures`.

## Devices

- `.surface-card` / `rounded-2xl border border-border bg-surface`: every app section is a card. Page-level groups use `rounded-[20px]`.
- `.float-card`: a white card with a deep shadow. Use it only on the indigo panel.
- `.panel`: deep indigo with film grain, an indigo glow top left and a marigold glow bottom right. At most one per page: the landing hero and closing CTA, the dashboard's guided demo, and the pay page header.
- `.eyebrow`: 11px mono uppercase label on product cards, as on Kita's credit memo.
- `.stamp` / `Stamp` / `StatusStamp`: a status pill with a coloured dot, tinted by `currentColor`. No rotation.
- Buttons are pills. Primary is `bg-ink text-white hover:bg-khata-deep`. Secondary is `border border-border bg-surface hover:border-ink/25`.
- Inputs are `h-10 rounded-xl border border-border`, with a focus border in `carbon`.

## Layout

- Landing: fixed blurred nav, then a plain headline with copy and CTAs beside it. Below that is the indigo product panel, where the voice note, invoice and call cards assemble, and a three-stat strip after it. The remaining sections use the same rhythm: a big tight headline, then the content.
- App: a 248px left sidebar on desktop holds the logo, business card, nav, demo clock and sign out. Below `lg` it becomes a top bar with a compact clock. The content column is at most 1180px wide.

## Motion

One orchestrated moment per page. On the landing page the hero cards rise in and the s.16 interest counts from day 0 to day 45, then the Overdue pill pops in. Everything respects `prefers-reduced-motion`.

## Copy

Plain sentences, sentence case, the owner's words. Name things by what the owner does ("Speak a new sale", "Run due steps"), not by system parts.
