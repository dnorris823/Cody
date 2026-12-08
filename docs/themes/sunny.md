# Sunny: design plan

Part of [Six themes, each with light and dark](https://github.com/dnorris823/Cody/issues/150).

Sunny is the theme for the kids. The subject is a playground and a box of
crayons. Light mode is a sunny day at the park. Dark mode is a night light in a
kid's bedroom: navy with a warm yellow glow.

The theme has two jobs, in this order:

1. A seven-year-old can read every word and hit every button.
2. Ticking a chore off feels like a reward.

The mock is in `docs/themes/sunny-mock.html`. It shows the chore list and the
Add a chore sheet in light and dark.

## References

| Reference | What I take from it |
|---|---|
| [Kompan colour card](https://kompan.com/en/us/products/colors) | Playground frames come in yellow, light blue and green powder coat. The colours are flat and solid, with no gradients and no gloss. Sunny takes those three hues and keeps every fill flat. |
| [A 1985 Crayola box](https://museum.library.uni.edu/node/325424), University of Northern Iowa museum | The box is yellow with dark green on it. Dark ink sits on yellow, never white on yellow. Sunny's yellow buttons carry navy text for the same reason. |
| [Avery reward stickers](https://www.avery.co.uk/uses/family-kids/reward-stickers) | A sticker chart has empty spaces waiting for stickers. Sunny shows points you can still earn as a sticker, and points that are paid or not open yet as the empty space. |
| [Lexend and readability](https://design.google/library/lexend-readability), Google Design | Young and struggling readers do better with more space between letters. Sunny opens the letter spacing on body text and raises the base size to 18px. |
| [Lasseter, Principles of traditional animation applied to 3D computer animation](https://courses.cs.washington.edu/courses/cse557/08wi/projects/animator/linkedItems/lasseter.pdf) | Squash on impact, stretch on the rebound, and keep the volume the same. The done check follows this: when it gets wider it gets shorter. |

## Colour

Six named colours per mode. Every other value in the token table derives from
these.

### Light: a sunny day

| Name | Hex | Role |
|---|---|---|
| Sky wash | `#E6F2FC` | Page background |
| Paper | `#FFFFFF` | Cards, sheets, inputs |
| Crayon navy | `#1A2B4C` | Text, outlines, sticker shadows |
| Sun | `#FFC82E` | Accent fill: primary buttons, active tab, points stickers |
| Grass | `#2FA85A` | The done check |
| Bubblegum | `#C2185B` | The Cody tint |

### Dark: a night light

| Name | Hex | Role |
|---|---|---|
| Night | `#121D38` | Page background |
| Bunk | `#1C2A4D` | Cards, sheets, inputs |
| Moonlight | `#FFF3D1` | Text |
| Night light | `#FFD447` | Accent fill |
| Grass | `#3FBF69` | The done check |
| Bubblegum | `#D23A7E` | The Cody tint |

### Token table

| Role | Light | Dark |
|---|---|---|
| Page | `#E6F2FC` | `#121D38` |
| Surface | `#FFFFFF` | `#1C2A4D` |
| Sunk (tags, segmented controls) | `#EEF4FA` | `#16223F` |
| Text | `#1A2B4C` | `#FFF3D1` |
| Muted text | `#4C5D7D` | `#B3BFDA` |
| Line between rows | `#D9E6F2` | `#2C3C66` |
| Outline on controls | `#1A2B4C` | `#7F93C4` |
| Card edge | `#1A2B4C` | `#33457A` |
| Offset shadow, cards | `#BFD9F0` | `#0A1124` |
| Offset shadow, buttons | `#1A2B4C` | `#0A1124` |
| Accent fill | `#FFC82E` | `#FFD447` |
| Text on accent | `#1A2B4C` | `#121D38` |
| Accent soft | `#FFF1BF` | `#3A3420` |
| Accent as text (links) | `#1567B0` | `#8CCBFF` |
| Good text | `#17733A` | `#6BDB8C` |
| Done check fill | `#2FA85A` | `#3FBF69` |
| Bad | `#C62828` | `#FF8A80` |
| Sky (high five sticker) | `#4BA8E8` | `#8CCBFF` |
| Cody fill | `#C2185B` | `#D23A7E` |
| Text on Cody | `#FFFFFF` | `#FFFFFF` |
| Cody soft | `#FCE3EE` | `#3A1E3A` |
| Cody as text | `#C2185B` | `#FF8FC0` |
| `theme-color` | `#E6F2FC` | `#121D38` |
| Confetti | Sun, sky, grass, bubblegum, `#FF8A3D` | Same, dark values |

Red is not a playground colour here. It appears only for errors, so a kid never
reads a waiting chore as a telling-off.

### Contrast

WCAG ratios, computed from the hex values. AA needs 4.5 for body text and 3 for
large text and controls.

| Text | Light page | Light surface | Light sunk | Dark page | Dark surface | Dark sunk |
|---|---|---|---|---|---|---|
| Text | 12.4 | 14.1 | 12.7 | 15.1 | 12.8 | 14.2 |
| Muted text | 5.8 | 6.6 | 6.0 | 9.0 | 7.7 | 8.5 |
| Links | 5.1 | 5.8 | 5.3 | 9.6 | 8.1 | 9.1 |
| Good text | 5.2 | 5.9 | 5.3 | 9.6 | 8.2 | 9.1 |
| Bad | 4.9 | 5.6 | 5.1 | 7.3 | 6.2 | 6.9 |

| Pair | Light | Dark |
|---|---|---|
| Text on accent fill | 9.1 | 11.7 |
| Text on accent soft | 12.4 | 11.2 |
| Text on Cody fill | 5.9 | 4.5 |
| Cody text on Cody soft | 4.9 | 7.0 |
| Text on sky sticker | 5.4 | 9.6 |
| Done check fill against surface (control, needs 3) | 3.1 | 6.0 |
| Outline against surface (control, needs 3) | 14.1 | 4.6 |
| Cody fill against accent fill | 3.8 | 3.2 |

### The Cody tint

Bubblegum is a magenta crayon. Its hue sits about 70 degrees from the yellow
accent, and its lightness is far from it: 3.8 to 1 in light and 3.2 to 1 in
dark. A Cody button is dark pink with white text. A plain primary button is
yellow with navy text. Nobody will mix them up, even at a glance. Bubblegum is
also clear of the banned purple and indigo, so the spark keeps a colour that is
its own.

## Type

| Role | Face | Weights | Size |
|---|---|---|---|
| Headings, chore titles, buttons, tabs, stickers | Baloo 2 | 600, 800 | h1 34px, h2 22px, chore title 20px, button 18px |
| Body, form labels, tags, meta | Andika | 400, 700 | base 18px, small 15px, tags 15px |

Both are OFL. Fontsource packages them as `@fontsource-variable/baloo-2` and
`@fontsource/andika`. Sunny loads Baloo 2's variable file and Andika's 400 and
700, Latin subset only.

Baloo 2 is round and heavy. It reads like the lettering on a crayon box, and it
stays legible at 800 because the counters stay open. Andika comes from SIL and
was made for children learning to read. It uses the single-storey a and g that
kids learn to write, and it tells I, l and 1 apart. Body text gets
`letter-spacing: 0.01em` and `line-height: 1.45`.

Nothing in Sunny is smaller than 15px. Labels stay in sentence case.

## Shape, density and shadow

| Thing | Value |
|---|---|
| Radius, large (cards, sheet top, folder) | 22px |
| Radius, medium (buttons, inputs, selects) | 16px |
| Radius, small (tags) | 10px |
| The done check | a circle, 56px |
| Smallest touch target | 52px tall |
| Row padding | 14px top and bottom |
| Card padding | 16px |
| Bottom bar | 72px tall, 13px Baloo 2 labels |

Outlines are thick, like the line around a colouring-book picture. Cards get a
2px card edge. Buttons, inputs and the check get a 2.5px outline.

Shadows are solid offsets with no blur, the way a sticker sits on a page:

- Buttons: `0 4px 0` in the button shadow colour. A press moves the button
  down 4px and the shadow goes to zero, so the button looks pushed in.
- Cards: `0 6px 0` in the card shadow colour. In light mode that is a darker
  sky, so the card looks lifted off the page.
- Tags have no outline and no shadow. They stay quiet so the stickers stand out.

## Motion

| What | Duration | Easing | Reduced motion |
|---|---|---|---|
| Done check, press (squash) | 90ms | `cubic-bezier(0.2, 0.8, 0.4, 1)` | No transform |
| Done check, release (stretch and settle) | 380ms | `cubic-bezier(0.3, 2.2, 0.5, 1)` | No transform |
| Done check, fill turns grass | 160ms | `ease-out` | Kept, it is a state change |
| Done check, tick draws in | 240ms, 80ms delay | `ease-out` | Shown at once |
| Button press | 70ms down, 120ms up | `ease-out` | Kept, no transform |
| Sticker lands with the points line | 180ms | `cubic-bezier(0.2, 0.9, 0.3, 1)` | Shown at once |
| Confetti | 1500ms, as today | `ease-in` | Off, as today |

The squash is `scale(1.14, 0.84)` while the finger is down. On release a single
transition runs back to `scale(1, 1)` with an overshoot curve. The overshoot
carries the check past round into a tall shape, about `scale(0.94, 1.07)`,
before it settles. Width times height stays close to 1, as Lasseter says it
should. This is the only overshoot curve in the theme.

It runs on the press, so it never plays when a page loads with chores already
done. CSS transitions do not run on first paint.

Nothing fades in, slides up or lifts on hover.

## The special touch: stickers

Points and high fives are stickers on a sticker chart.

- **Points you can earn.** The points chip becomes a die-cut sticker. It has a
  Sun fill, navy Baloo 2 text, a 3px Paper border like the white edge of a
  die-cut sticker, a 1.5px navy ring outside that, and a small offset shadow. It
  tilts by -3 degrees.
- **Points paid, or not open yet.** The chip becomes the empty space on the
  chart: a dashed outline, no fill, muted text, no tilt. "Paid" and "5 pts from
  Thursday" both read as "no sticker here right now".
- **High fives.** The high-five tag becomes a round sky-blue sticker with the
  same die-cut border, tilted 4 degrees the other way.
- **Points earned.** The "+5 points" in the surprise line becomes a large
  sticker that lands at -4 degrees. The rest of the line sits beside it.
- **Confetti stays.** It uses the crayon colours, and each piece is a short
  rounded crayon chip of 10px by 14px.

All of this is CSS on classes that exist today: `.points-chip`,
`.points-chip.muted`, `.tag.high-five`, `.points-earned` and `.confetti-piece`.
Sunny needs no JavaScript from the special-touch hook if the groundwork moves
the confetti colours to tokens, as the issue says it will.

## What the groundwork needs to provide

Today `--accent` is both a fill and a text colour. Links, the active tab in the
bottom bar, `.pill.on`, `.tag.minimum` and the focus ring all use it as text or
as a line. Yellow on white is 1.5 to 1, so Sunny cannot use its accent as text.
Sunny needs a separate role for accent as text, and the same for Cody: Cody as
text on Cody soft. The issue names `--accent` and `--cody` but not these. I
will ask the groundwork thread to add them rather than rework it myself.

### The chore row at 390px

The mock keeps the app's row layout. With an 18px base, a 56px check, Start and
the details arrow, the text column is about 150px wide. The tags stack one per
line and the details arrow wraps onto its own line. Today's theme wraps the
arrow too, but Sunny's bigger sizes make the row much taller. A fix needs one
of these, and both are outside Sunny's own CSS:

- a density token for the row, such as the flex basis of the text column, so a
  theme can move Start and the arrow onto a second line;
- a layout change to the row that every theme gets.

## Check against the ban list

| Ban | Sunny |
|---|---|
| Cream with terracotta | Sky wash and Paper. No terracotta. |
| Near-black with acid green or vermilion | Dark is navy `#121D38` with yellow. |
| Broadsheet layout | No. Thick outlines and large radii. |
| One radius, one soft grey shadow | Three radii by size. Solid offset shadows with no blur, in two colours. |
| Purple, indigo, gradients | None. Cody is magenta, not purple. No gradients anywhere. |
| ALL CAPS eyebrows, middle dots, arrows on buttons | None added. The points chip copy comes from the app and is unchanged. |
| Monospace data labels | None. |
| Banned faces | Baloo 2 and Andika. |
| Fade-and-slide-up, hover lift, decorative bounce | None. Overshoot only on the done check, which the brief allows. |
| Emoji icons, sparkles | None. The Cody spark stays. |

Against the other five themes: Garden owns green, so Sunny keeps green to the
done check. Pastel owns butter yellow on cream, so Sunny's yellow is a
saturated Sun on a cool sky. Ink owns zero radius. Nordic owns slate blue, so
Sunny's blue is a bright sky that only appears in stickers and links.

## What I changed after the review

I wrote a first pass, then asked what I would build for "a fun theme for kids"
with no brief. That answer was Fredoka, primary red, yellow and blue, a rainbow
gradient header, star emoji for points, soft blurred shadows and springy
buttons. My first pass was closer to it than I liked.

| First pass | Changed to | Why |
|---|---|---|
| Lexend for everything | Baloo 2 headings, Andika body | Lexend was the obvious pick from the brief. Andika's single-storey letters match how kids learn to write, which is a reason tied to this family. Baloo 2 gives the crayon-box voice that Lexend lacks. |
| Primary red, yellow and blue | Sun, sky and grass, red only for errors | Primary red is the default kids' palette. The playground colour card has no red, and a red chore list reads as a telling-off. |
| White text on a yellow accent | Navy text on yellow | White on yellow fails contrast. The crayon box puts dark ink on yellow. |
| Yellow links and active tab | A separate accent-as-text role | Yellow text on white is 1.5 to 1. This needs a new token from the groundwork. |
| Springy overshoot on every button | Buttons press straight down. Overshoot only on the check. | Bounce is banned except on the check. A press with no overshoot also reads as more solid. |
| Star emoji for points | Die-cut stickers in CSS | Emoji icons are banned. The sticker chart is the real object kids know. |
| Soft blurred card shadows | Solid offset shadows | Blurred shadows are the SaaS card kit. A solid offset reads as a sticker on paper. |
| Purple Cody tint carried over | Bubblegum magenta | The old purple sits on the ban list's purple and indigo. |

## Changes during the build

The plan above is unchanged. The token contract in `app/DESIGN.md` forced these
departures, and the build follows them.

| Plan | Built | Why |
|---|---|---|
| `--accent` is Sun yellow | `--accent` is the link blue, `#1567B0` light and `#8CCBFF` dark. Sun lives in `--sunny-sun`. | The contract uses `--accent` for links and checks it as text at 4.5 to 1. Yellow on white is 1.5 to 1. Theme rules put Sun back on the primary button, the active tab, `.pill.on`, the chat button, checkboxes and the stickers. |
| Dark Cody `#D23A7E` with white text | Dark Cody `#F76BA8` with `#2B0A1C` text | The contract checks `--cody` as text on `--cody-soft` at 4.5 to 1. `#D23A7E` reaches 3.7 even on the page colour. `#F76BA8` reaches 5.3 on Cody soft, and sits 0.30 from the yellow in OKLab. |
| Good text and the done check share one colour | `--good` is the text colour, `#17733A` light. The check fill is `--sunny-grass`. | The contract checks `--good` as text, and Grass on white is 3.1 to 1. |
| Bottom bar 72px tall | 64px, as today | `--bar-h` is layout, and themes leave it alone. |
| Baloo 2, Latin subset only | Baloo 2's `wght.css`, which lists every subset | The variable package has no Latin-only file. Each subset has a `unicode-range`, so a browser downloads only Latin. |

One thing the plan did not cover: a button you can't press yet, such as
"17 to go" on a perk, shows as the dashed empty space on a sticker chart
instead of a half-faded button.

The chore row at 390px still wraps its details arrow onto its own line. Sunny
leaves the row as it is, because themes do not change layout.
