# Pastel theme: design plan

Part of [Six themes, each with light and dark](https://github.com/dnorris823/Cody/issues/150).

The subject is a stationery shop counter. Chores are sticky notes in peach, mint and blush. Section headers sit on strips of washi tape. A chore that is done peels off and leaves its outline behind. The celebration is a handful of soap bubbles.

The one bold thing is the sticky notes. Everything around them stays quiet: flat paper surfaces, thin warm lines, no shadows on cards.

## References

| Reference | What I take from it |
|---|---|
| [Post-it colour collections](https://post-it.com/3M/en_CA/post-it-ca/all-products/colour-collections), 3M | A sticky note is a flat, opaque colour with square corners. The only depth is where the bottom edge lifts off the surface. So notes get a 2px radius and a shadow under one corner only, never a soft shadow all round. |
| [mt Solids washi tape](https://www.findtape.com/MT-Washi-Paper-Masking-Tape-Solids/p781/), Kamoi Kakoshi | Washi tape is a plain matte strip about 15mm wide with torn ends, laid down slightly crooked. That gives the header strip: one solid colour, jagged ends, a tilt of about 1.5 degrees. |
| [mt Writing and drawing tape](https://bungu.store/collections/tapes/products/mt-masking-tape-writing-drawing-tape-kamoi-kakoshi), Kamoi Kakoshi | The colours are named Pastel Pink, Pastel Green, Smoky Blue, Smoky Yellow and Mocha. The "smoky" tones are pastels with grey in them. Dark mode uses that idea: the notes stay paper, with the colour pulled down as if under a desk lamp. |
| [Ginza Itoya](https://www.timeout.com/tokyo/shopping/g-itoya), Time Out Tokyo | The shop is plain and orderly, and the products carry the colour. The app chrome stays plain cream and paper so the notes are the only colour on the page. |
| [Colors of a soap bubble](https://webs.optics.arizona.edu/gsmith/BubbleColor.html), University of Arizona | A real bubble is clear. Its colour is a thin rim of gold, cyan and magenta from thin-film interference, plus one white highlight. So the bubbles are clear rings, not pastel dots. |

## Colour

### Light: a shop counter in daylight

| Name | Hex | Role |
|---|---|---|
| Counter | `#FBF6E4` | Page background |
| Paper | `#FFFDF5` | Cards, sheets, inputs |
| Graphite | `#2D2925` | Text |
| Peach note | `#FFD5BD` | Note and tape colour |
| Mint note | `#C8EAD9` | Note and tape colour |
| Blush note | `#F9D0D6` | Note and tape colour |
| Peacock teal | `#0B675E` | Accent: primary buttons, links, focus, active tab |
| Fountain-pen blue | `#24519F` | Cody tint |

Supporting values: sunk `#F3ECD4`, line `#E4D9BE`, muted text `#5F574D`, accent soft `#D4EFE6`, good `#3B6610`, bad `#A8281A`. Tape strips are a step deeper than the notes: peach `#FFC6A6`, mint `#B3E1CA`, blush `#F4BCC6`.

### Dark: the same desk at night

| Name | Hex | Role |
|---|---|---|
| Desk | `#24211E` | Page background, warm charcoal |
| Night paper | `#2E2A26` | Cards, sheets, inputs |
| Lamplight | `#F3ECDE` | Text |
| Peach note | `#D9AE96` | Note and tape colour |
| Mint note | `#A3CBB8` | Note and tape colour |
| Blush note | `#D5A9B0` | Note and tape colour |
| Peacock teal | `#7DD3C2` | Accent |
| Fountain-pen blue | `#8DBAF5` | Cody tint |

Supporting values: sunk `#3A352F`, line `#48413A`, muted text `#B8AE9F`, accent soft `#1F3A34`, good `#A6D877`, bad `#F49283`. Tape: peach `#C99A80`, mint `#8FBBA6`, blush `#C4959D`.

In dark mode the notes stay light. A sticky note is paper, and paper under a lamp is dimmer, not dark. So text on a note always uses the note inks below, in both modes:

| Note ink | Light | Dark |
|---|---|---|
| Text | `#2D2925` | `#24211E` |
| Muted | `#574F45` | `#463D35` |
| Accent | `#0B675E` | `#074B44` |
| Good | `#3B6610` | `#2A4A0B` |

Tags on a note are the note colour mixed 50% with paper `#FFFDF5`. A lighter tag keeps coloured text readable, where a darker tag did not.

### Blush instead of butter

The brief names butter yellow. The first mock used butter `#FAE69A`, and the family asked for a different third colour on 2026-12-07. Blush replaced it. Blush is close to Pink Salt from the Post-it Wanderlust Pastels set. Peach, mint and blush keep a warm, cool, warm rhythm.

I rejected two other options. Powder blue would blur the rule that blue means a Cody button. Kraft is too close to the dashed outline a done chore leaves.

### No lavender

The palette has no purple at all. Lavender would sit on the AI purple and next to the Cody tint in other themes. Pastel's Cody tint is fountain-pen blue instead of violet, for the same reason: in dark mode a readable violet becomes lavender.

The small Cody button uses a 1.5px blue outline on paper, not a pale tint fill. A pale blue-violet tint would read as lavender.

## The Cody tint

| Mode | Accent | Cody | OKLab hue apart | OKLab distance |
|---|---|---|---|---|
| Light | `#0B675E` | `#24519F` | 77 degrees (184 and 261) | 0.141 |
| Dark | `#7DD3C2` | `#8DBAF5` | 75 degrees (180 and 255) | 0.117 |

The accent is a green-leaning teal. Cody is a clear blue. No other blue appears in the theme, so blue means "this costs money".

One open point. The two have similar lightness, so the WCAG contrast ratio between them is only 1.13 in light and 1.14 in dark. If the groundwork test measures the Cody tint against the accent with a contrast ratio, this fails, and I will lighten or darken Cody. If it measures hue or colour distance, it passes.

Good `#3B6610` against the accent is 0.094 apart in OKLab, with hues 133 and 184. Good only marks done checks and earned points, so it never sits next to a primary button.

## Contrast

WCAG AA needs 4.5 for body text. Every pair below passes. A script computed the ratios with the WCAG 2.2 relative luminance formula.

### Light

| Text | On | Ratio |
|---|---|---|
| Graphite `#2D2925` | Counter `#FBF6E4` | 13.33 |
| Graphite | Paper `#FFFDF5` | 14.17 |
| Graphite | Sunk `#F3ECD4` | 12.20 |
| Graphite | Peach, mint, blush notes | 10.65, 11.15, 10.32 |
| Graphite | Peach, mint, blush tape | 9.54, 9.99, 8.83 |
| Muted `#5F574D` | Counter, paper, sunk | 6.56, 6.97, 6.01 |
| Note muted `#574F45` | Peach, mint, blush notes | 5.94, 6.22, 5.76 |
| Note muted | Tags on peach, mint, blush | 6.86, 7.05, 6.79 |
| Accent `#0B675E` | Counter, paper | 6.23, 6.62 |
| Accent | Accent soft `#D4EFE6` | 5.55 |
| Accent | Peach, mint, blush notes | 4.98, 5.21, 4.82 |
| Paper `#FFFDF5` | Accent (primary button) | 6.62 |
| Cody `#24519F` | Counter, paper | 7.05, 7.49 |
| Paper | Cody (Cody button) | 7.49 |
| Good `#3B6610` | Counter, paper | 6.27, 6.66 |
| Good | Tags on peach, mint, blush | 5.79, 5.94, 5.72 |
| Bad `#A8281A` | Counter, paper | 6.50, 6.91 |
| Bad | Peach, mint, blush notes | 5.20, 5.44, 5.03 |

### Dark

| Text | On | Ratio |
|---|---|---|
| Lamplight `#F3ECDE` | Desk `#24211E` | 13.62 |
| Lamplight | Night paper `#2E2A26` | 12.11 |
| Lamplight | Sunk `#3A352F` | 10.32 |
| Muted `#B8AE9F` | Desk, paper, sunk | 7.32, 6.50, 5.54 |
| Note text `#24211E` | Peach, mint, blush notes | 7.97, 8.99, 7.73 |
| Note text | Peach, mint, blush tape | 6.42, 7.49, 6.20 |
| Note muted `#463D35` | Peach, mint, blush notes | 5.28, 5.96, 5.12 |
| Note muted | Tags on peach, mint, blush | 7.58, 7.98, 7.46 |
| Note accent `#074B44` | Peach, mint, blush notes | 4.98, 5.62, 4.83 |
| Note good `#2A4A0B` | Peach, mint, blush notes | 5.01, 5.66, 4.86 |
| Accent `#7DD3C2` | Desk, paper | 9.13, 8.11 |
| Accent | Accent soft `#1F3A34` | 6.99 |
| `#18231F` | Accent (primary button) | 9.21 |
| Cody `#8DBAF5` | Desk, paper | 7.99, 7.10 |
| `#14202E` | Cody (Cody button) | 8.21 |
| Good `#A6D877` | Desk, paper | 9.69, 8.62 |
| Bad `#F49283` | Desk, paper | 7.08, 6.29 |

The tightest pair is teal text on the light blush note at 4.82. The line `#E4D9BE` on paper is 1.38. Lines are decoration, so they need no ratio, and inputs keep a 1.5px border so they still read as fields.

## Type

| Role | Face | Use |
|---|---|---|
| Written | Shantell Sans, variable, weights 500 to 700 | Page titles, chore titles on notes, section headers on tape, sheet titles |
| Printed | Zen Maru Gothic, weights 400, 500, 700 | Body, labels, tags, buttons, inputs, navigation |

The rule: what a person would write on a note or a tape strip is in Shantell Sans. Everything the app prints around it is in Zen Maru Gothic.

Shantell Sans is a marker hand with an open licence (OFL 1.1). Fontsource packages it as `@fontsource-variable/shantell-sans`. I leave its bounce and informality axes at their defaults. The bounce axis would be decoration.

Zen Maru Gothic is a rounded Japanese gothic from the same tradition as the stationery in the references. It has an OFL licence, and Fontsource packages it as `@fontsource/zen-maru-gothic`. Load the Latin subset only. The Japanese subset is several megabytes and the app has no Japanese text.

Scale, about a major third: 13 meta, 16 body, 17 chore title, 20 section and sheet titles, 30 page title. Body line height 1.55, because a rounded face looks cramped at 1.5. Shantell titles use line height 1.1 to 1.25.

## Shape, density and shadow

| Token | Value | Use |
|---|---|---|
| Note radius | 2px | Sticky notes. Paper is cut square. |
| Small radius | 6px | Inputs, selects, tags |
| Medium radius | 10px | Buttons, folder tabs |
| Large radius | 18px | Cards and the top of sheets |
| Pill | 999px | Start, Low battery, filter pills |

Density is the app's current density. Notes add 14px between rows and 12px of padding inside. Cards drop to 14px padding so a note row still fits a 390px screen.

Shadow:

- Cards have no shadow. A 1.5px warm line `#E4D9BE` marks their edge.
- A note has a 1px contact shadow and a curl shadow under its bottom right corner only. The curl is warm brown `rgb(120 84 40 / .22)` in light and black at .45 in dark.
- Sheets cast the curl colour upward, `0 -10px 28px`.

Tilt is fixed per position, so a re-render never moves a note. The pattern repeats every six notes: -0.9, 0.6, -0.3, 1.1, -1.2 and 0.4 degrees. Done notes have no tilt.

Note colour follows the chore's area, so all the kitchen notes are one colour. This needs the area on the row, as a `data-` attribute or through the special-touch hook. Without it, colour cycles by position.

## Motion

| Token | Value | Use |
|---|---|---|
| Quick | 120ms, `cubic-bezier(.2,.7,.2,1)` | Button press, check fill |
| Base | 220ms, `cubic-bezier(.2,.7,.2,1)` | Sheet open, toast in, outline settling in |
| Peel | 560ms, `cubic-bezier(.55,0,.8,.3)` | The note coming off |
| Bubbles | 2600 to 3800ms each, `cubic-bezier(.3,.6,.4,1)` | The celebration |

The peel is an ease-in, because pulling a note off starts slow and then lets go. The note lifts from the bottom edge first, with `rotateX`, then comes away up and to the right and fades. No bounce anywhere.

With `prefers-reduced-motion`, the peel and the bubbles are off. The done state still changes at once, because that is a state change the person needs to see. Tilt stays, because it does not move.

## Special touches

1. **Sticky-note chores.** Each chore row is a note in its area's colour, with the tilt and curl above.
2. **Washi tape on section headers.** Card headers and sheet titles sit on a strip of tape in Shantell Sans. The strip has torn ends, made with a `clip-path` zigzag, and a tilt of -1.4 degrees. Its colour cycles peach, mint, blush by card position.
3. **The peel.** When a chore is done, its note peels off. What stays is a dashed outline where the note was, with the title in muted text and the check filled green. This needs the special-touch hook to run the animation before the row re-renders as done.
4. **Soap bubbles.** The celebration releases 12 to 14 bubbles, 18 to 58px across. Each rises with a slow sideways sway and pops at the top with a quick grow and fade. A bubble is clear, with a thin rim from a conic gradient in gold `#F0C457`, cyan `#7FD0DB`, pink `#E99AB9` and green `#A8D89A`, and one white highlight. The rim is a picture of thin-film colour, not decoration. Bubbles replace confetti in this theme. The chime and the line surprises stay as they are.

The active item in the bottom bar gets a blush highlighter swipe behind its label, a flat band that starts halfway up the text.

## Theme colour

`theme-color` is `#FBF6E4` in light and `#24211E` in dark.

## Review against the ban list and a no-brief default

I asked what I would produce for "a pastel theme" with no brief. The answer was lavender, pink and baby blue on white, Nunito or Quicksand, 16px cards with a soft grey shadow, blob shapes, and pastel confetti. My first draft also had two defaults of its own. Here is what I changed.

| First idea | Problem | Change |
|---|---|---|
| A deep peach accent for links and buttons | On cream, deep peach is terracotta. That is the first cluster on the ban list. | The accent is peacock teal from the washi tape references. Peach stays a note colour only. |
| Cody keeps a violet tint | In dark mode a readable violet is lavender, which the brief bans. | Cody is fountain-pen blue. Nothing else in the theme is blue. |
| Nunito or Quicksand for body | The usual pick for "soft and friendly". Not tied to the subject. | Zen Maru Gothic, from the Japanese stationery tradition the references come from. |
| Chore cards with 16px radius and a soft grey shadow | Cluster four on the ban list. | Notes have 2px corners and a curl shadow under one corner. Cards have no shadow at all. |
| Pastel text on dark cards in dark mode | The generic dark mode. Loses the note as an object. | The notes stay paper under a lamp. Text on them stays dark. |
| Pastel confetti dots | Confetti in new colours is a palette swap. | Clear bubbles with a thin-film rim, drawn from how real bubbles look. |

Checked against each ban list item:

- **Cream with terracotta.** The brief asks for cream by name. The counter `#FBF6E4` is yellower and lighter than `#F4F1EA`, and the accent is teal, so the cluster does not match.
- **Near-black with one acid accent.** Dark is warm charcoal `#24211E`, and the notes carry three colours.
- **Broadsheet layout.** Not used. Lines are thin and warm, and radius varies by size.
- **One radius and one grey shadow.** Five radii by size. The only shadow is the note curl, in a warm tint.
- **Purple or gradients.** No purple. No gradient text or gradient buttons. Two gradients remain, and both draw a real object: the bubble rim and the highlighter swipe, which is a hard-edged band.
- **ALL CAPS labels, middle dots, arrows on buttons.** None added. The app's own points text "Paid · again Fri" stays as written, because themes do not change copy.
- **Monospace labels.** None.
- **Banned faces.** Shantell Sans and Zen Maru Gothic are not on the list.
- **Fade-and-slide-up, hover lift, bounce.** None. The peel is the only entrance or exit, and it answers a tap.
- **Emoji and sparkles.** None. The Cody spark stays unchanged.

Against the other five themes:

- **Warm paper** uses a handwriting face for small notes. Pastel uses Shantell for titles and has no ruled lines.
- **Sunny** uses solid offset sticker shadows. Pastel uses a corner curl.
- **Garden** owns green. Pastel's accent is teal, and its green appears only for done and points.

## Mock

A static HTML mock of the chore list and the Add a chore sheet, light and dark side by side, went to the family for approval before any app code. It uses invented data and the app's real copy and layout. The phase 2 screenshots replace it.

## Needs from the groundwork

- Tokens for note colours and note inks, or freedom to add them in `app/src/themes/pastel.css`.
- The chore's area on the row, so note colour can follow area.
- A special-touch hook that runs before a done chore re-renders, for the peel.
- A celebration hook that lets a theme replace confetti, for the bubbles.
