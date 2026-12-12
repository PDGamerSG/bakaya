# Bakaya design system

The interface is modelled on an Indian *bahi-khata*, the red cloth-bound account book that small traders keep, and on the carbon-copy bill books they write invoices in.

## Palette

| Token | Hex | Use |
|---|---|---|
| `paper` | `#f2f3ec` | Page background. Cool ledger paper, not cream. |
| `paper-2` | `#e9ebe1` | Quiet panels, skeletons. |
| `ink` | `#1c2340` | Text. Blue-black fountain-pen ink. |
| `khata` | `#9b1c1f` | Brand colour, primary buttons, overdue, statutory interest. |
| `carbon` | `#2f46a6` | Handwritten values (amounts, names the owner said), focus ring. |
| `stamp` | `#1e6b47` | Paid, recovered, expected cash. |
| `haldi` | `#d99a1e` | Steps waiting on the owner. |
| `rule` / `margin` | `#cdd5e8` / `#e2a19c` | Ruled lines and the red margin line. |

## Type

- **Young Serif** (`font-display`) for headings and big money figures.
- **Instrument Sans** (`font-sans`) for everything else.
- **Kalam** (`.hand`) for values written into a bill or ledger, always in `carbon`.
- **Geist Mono** only for real identifiers: invoice numbers, Udyam numbers, section references.
- **Noto Sans Oriya** as the fallback for Odia script.

## Devices

- `.ruled` ruled paper, `.margin-rule` red double margin line, `.cloth` book-cloth texture for the khata red blocks.
- `Stamp` / `StatusStamp` (`src/components/brand/stamp.tsx`) for status: paid, overdue, promised, disputed.
- Totals sit on a line with a double underline, like the foot of an account page.

## Motion

- One orchestrated moment per page. On the landing page it is the bill slip that writes itself and the interest meter counting up (GSAP timeline).
- Lenis smooth scroll on the landing page only; the app scrolls natively.
- NumberFlow for money that changes. Motion for small responses to user actions.
- `prefers-reduced-motion` shows end states with no animation.

## Copy

Sentence case. Plain verbs from the owner's point of view. No all-caps eyebrow labels. Numbered markers only for real sequences (the reminder ladder, ODR sections a–h).
