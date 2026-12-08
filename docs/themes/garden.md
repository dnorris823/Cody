# Garden theme: design plan

Part of [Six themes, each with light and dark](https://github.com/dnorris823/Cody/issues/150).

## Brief

The issue's brief was a vegetable bed and a clay pot. The family redirected it
on 2026-12-07: Garden should look like Arnold Lobel's Frog and Toad books. The
theme keeps the name Garden and the issue's special touches: a sprout on a
finished chore, stems for progress bars, and leaves or fireflies for the
celebration.

The theme borrows how the books were printed, not what is in them. No frog or
toad drawings, no character names, no quotes and no traced art appear in the
app. Everything drawn is new.

## The idea

Lobel's first Frog and Toad book was printed from three plates: black, brown
and green. He painted each plate as a separate piece of art, and used tints
such as "10% brown instead of 100%" to get more shades from the same inks.
Every colour on the page is one of those inks, a tint of one, or two printed
over each other.

Garden follows the same rule. The page is paper. Text and outlines are the
black plate. Primary actions are the brown plate. Growth and done are the green
plate. Fills are flat tints, never gradients. Outlines are drawn by pen, so they
wobble a little.

Cody is the one exception. Cody is not part of the story, so the Cody tint is a
fourth ink the book never had: a dusty blue.

The plan spends its boldness on the drawn line. Cards and buttons get a
hand-drawn ink outline instead of a CSS border. Everything else stays flat and
quiet, like a page of an early reader.

## References

| Reference | What I take from it |
|---|---|
| [A history of Frog and Toad](https://bookriot.com/a-history-of-frog-and-toad/), Book Riot | The first book was printed in "standard separated 3-color": a black plate, a brown plate and a green plate. This sets the whole palette and the rule that colours come only from those inks. |
| [The art of production in the work of Arnold Lobel](https://picturebookbuilders.com/2022/06/the-art-of-production-in-the-work-of-arnold-lobel/), Picture Book Builders | Lobel painted "separate pieces of artwork for each color" and used tints like 10% brown. Soft fills in the app are flat tints of one ink, never a blend or gradient. Type was set, cut out and pasted onto the board, so text sits plainly on the page, apart from the art. |
| [University of Southern Indiana record for Frog and Toad Are Friends](https://library.usi.edu/record/74581) | Graphite, ink and watercolour "using a limited palette of grays, greens and browns". The drawn outline is a pen line, slightly uneven. Shading is hatching, so the empty part of a progress bar is hatched instead of grey. |
| [Frog and Toad Are Friends](https://www.icanread.com/books/9780061974106/frog-and-toad-are-friends), I Can Read | The book is an early reader, set for children learning to read. I take big body type and short plain headings from that. The sources I read do not name the typeface, so the pair below is my choice, not a match. |
| [Synchronous fireflies](https://www.nps.gov/grsm/learn/nature/fireflies.htm), National Park Service | Fireflies flash in short bursts, then go dark together. The dark celebration blinks three times and stops. |

## Colour

### Light: the printed page

| Name | Hex | Role |
|---|---|---|
| Green tint | `#EAEAD7` | Page background. The green plate at 12% on paper. |
| Paper | `#FBF8EE` | Cards and sheets. Unbleached book stock. |
| Black plate | `#2A2620` | Text and drawn outlines. A warm brown-black, not `#111`. |
| Umber | `#6B4524` | The brown plate at full strength. Accent: primary buttons, links, the active tab. |
| Leaf | `#4A6A22` | The green plate at full strength. Done, fresh, points, the sprout and stems. |
| Cody blue | `#3E5E8E` | The fourth ink, only for buttons that run Cody. |

Supporting tokens. Each one is a tint or an overprint of the inks above.

| Token | Hex | Made from |
|---|---|---|
| `--sunk` | `#EBE2D3` | Brown plate at 14% |
| `--text-muted` | `#646058` | Black plate at 72% |
| `--line` | `#CFBBA4` | Brown plate at 38%, for row rules and hatching |
| `--outline` | `#4A443A` | Black plate at 85%, the pen line around cards |
| `--accent-soft` | `#E7DFD2` | Umber at 14% |
| `--cody-soft` | `#DFE3EA` | Cody blue at 14% |
| `--bad` | `#962F1B` | A red-brown outside the three plates. Errors only, so they never look like an Umber button. |

### Dark: the same book read by lamplight

The black plate becomes the paper, and the paper colour becomes the text.

| Name | Hex | Role |
|---|---|---|
| Night page | `#1D1A14` | Page background. Brown-black, warmer and lighter than `#111`. |
| Night paper | `#28231B` | Cards and sheets. |
| Lamplight | `#EFE8D6` | Text and drawn outlines. |
| Tan | `#DDB98A` | Accent. The brown plate thinned out. |
| Leaf | `#A8C47A` | Done, fresh, points, sprout, stems. |
| Cody blue | `#A2B8F0` | Cody. Bluer than the first pick, `#A9BDEB`, which sat 0.143 from Tan and failed the contract's 0.15. |

| Token | Hex | Made from |
|---|---|---|
| `--sunk` | `#322B21` | |
| `--text-muted` | `#B5AB98` | |
| `--line` | `#4A3F31` | |
| `--outline` | `#8C806C` | Lamplight at about 50% |
| `--accent-soft` | `#41382B` | |
| `--cody-soft` | `#2E3445` | |
| `--bad` | `#EE9C96` | |
| `--firefly` | `#E9E07A` | Only in the celebration |

## Type

| Role | Face | Weight | Size |
|---|---|---|---|
| Page titles (`h1`) | Goudy Bookletter 1911 | 400 | 38px, line height 1.05 |
| Card and sheet titles (`h2`) | Goudy Bookletter 1911 | 400 | 23px |
| Chore titles in a list | Goudy Bookletter 1911 | 400 | 20px |
| Body, labels, inputs, buttons, tags | Gentium Book Plus | 400, 700 | 17px body, line height 1.5. 14px for tags and meta |

Goudy Bookletter 1911 is a revival of Kennerley Old Style, a book face from
1911. It has one weight, so headings get their
weight from size, not bold. Gentium Book Plus is a calm book serif with a large
x-height, made for reading at small sizes. It keeps an all-serif page legible on
a phone.

The body is 17px, one step up from today, because early readers set big type.
The mock tried 18px first. Gentium is wide, and at 18px the tags on a chore
row stacked one per line at 390px.
Everything is serif. No sans, no italics, no caps labels.

Fontsource packages: `@fontsource/goudy-bookletter-1911` at 400 and
`@fontsource/gentium-book-plus` at 400 and 700. Latin subset only. Both use the
SIL Open Font License.

## Shape, density and shadow

The page is a printed page. Nothing floats.

| Token | Value | Where |
|---|---|---|
| Drawn outline | A 9-slice SVG `border-image` of a hand-drawn rectangle: four pen strokes, 1.6px in `--outline`, that bow a little and cross past each corner | Cards, the folder body, the sheet's top edge, secondary buttons, the selected folder tab |
| `--radius-card` | `5px 8px 6px 9px` | Under the drawn outline. Almost square, like a framed picture. |
| `--radius-control` | `6px 9px 7px 10px` | Primary buttons: a flat brush fill, no outline |
| `--radius-field` | `6px` | Inputs and selects keep a plain 1px border. Typing needs a calm box. |
| `--radius-tag` | `3px` | Tags are flat tint swatches, like a colour bar on a press sheet |
| Check button | A hand-drawn circle in `--outline` | Filled with Leaf when done |

The drawn outline uses `border-image` with an inline SVG, not an SVG filter.
The SVG needs explicit `width` and `height`. Without them the browser stretches
the image to the box before slicing, and the line vanishes on tall cards.
Filters by URL do not work on iPhone Safari, and `border-image` does. The theme
file holds one SVG per mode, because a data URI cannot read a CSS variable.

Density is looser than today, to match the bigger type. Chore rows get 14px of
vertical padding. Cards get `20px 16px`.

Rows are split by a hatched rule: a 4px band of short diagonal pen strokes in
`--line`. The empty part of a progress bar uses the same hatching.

There are no drop shadows. The sheet separates from the page with its drawn top
edge and the backdrop alone.

## Motion

| Moment | Duration | Easing |
|---|---|---|
| Press and hover | 140ms | `cubic-bezier(.2, .7, .3, 1)` |
| Sprout: the stem draws | 320ms | `cubic-bezier(.22, .8, .3, 1)` |
| Sprout: the two leaves open, from 200ms | 300ms | same |
| Stem growth on a progress bar | 700ms | `cubic-bezier(.33, .9, .4, 1)` |
| Leaves fall | 2600ms, staggered up to 400ms | Fall `ease-in`, sway 700ms `ease-in-out` alternating |
| Fireflies | 2800ms, staggered up to 600ms | Drift `ease-in-out`, blink on `steps(1)` keyframes |

No overshoot. With `prefers-reduced-motion: reduce`, the sprout appears full
grown, bars set their width at once, and the celebration does not run.

## Special touches

### A sprout on a finished chore

When a chore is done, its drawn circle fills with Leaf and the tick shows in
Paper. A seedling 18px tall grows from the top right of the circle: a black
plate pen outline with a Leaf fill, like the books' line-and-wash drawings.
Every done chore keeps its sprout.

### Progress bars grow like stems

The track is a hatched band. The fill is a 4px Leaf stem with a small inked
leaf at its tip, growing from the left. As an area goes stale, the stem fades
toward the brown plate at 40%, a dry stalk, never a red.

### The celebration

Light mode drops 14 leaves in Umber, Leaf and their overprint, each with a pen
outline, swaying as they fall. Dark mode wakes 16 fireflies that blink three
times and go dark.

## Checked against the ban list

| Ban list item | Garden |
|---|---|
| Cream near `#F4F1EA` with terracotta near `#D97757` | This is the closest call. Paper `#FBF8EE` is near that cream, because book stock is. Three things keep it off the cluster. The page behind the cards is a green tint, not cream. The accent is Umber at L 0.43 and chroma 0.07 in OKLCH, against terracotta at L 0.67 and chroma 0.13: darker, browner and half as saturated. And the drawn outline and three-ink rule make it read as print, not as a warm SaaS page. |
| Near-black with one acid accent | Night page is `#1D1A14`, brown and above `#111`. Leaf in dark has chroma 0.10. |
| Broadsheet layout | No rules between sections, no dense columns. |
| One radius and one grey shadow on every card | No shadows at all. Cards, buttons, tags and fields each have their own shape. |
| Purple or blue-to-purple gradients | No gradients. Flat tints only, by the three-ink rule. |
| Caps labels, middle dots, arrows on buttons | None added. "Paid · again tomorrow" is the app's own copy. |
| Monospace for small data | No. |
| Banned fonts | Goudy Bookletter 1911 and Gentium Book Plus. |
| Fade-and-slide-up, hover lift, bounce | None. |
| Emoji or sparkle icons | None. The Cody spark stays. |

## What changed after the review

With no brief, "a storybook theme" gets me cream paper, a terracotta or mustard
accent, a rounded display serif such as Fraunces, and a watercolour texture
behind everything. The changes below push away from that.

1. **Three inks instead of a mood board.** The palette comes from the books'
   printing method. That rules out the terracotta and the mustard: neither is a
   plate.
2. **The page is a green tint, not cream.** The cards stay paper, so the cream
   only appears inside a drawn frame.
3. **I moved the accent from green to brown.** My first pass used the green
   plate for both the accent and done. They were 0.03 apart in OKLab, so a
   primary button and a done check looked the same. Umber now carries actions
   and Leaf carries growth, 0.12 apart.
4. **I cut the watercolour texture.** Lobel's wash is flat in print, and Warm
   paper already owns texture. Tints are flat fills.
5. **I cut an SVG filter for the wobble.** It does not work on iPhone Safari.
   The outline is a `border-image` instead.
6. **I avoided Ink's misregistration.** A wash printed a little off the line
   would be very Lobel, but Ink's special touch is misregistered colour. The
   Leaf fill sits inside the line.
7. **Goudy Bookletter over Fraunces.** Fraunces is the soft serif I reach for by
   default.

## Against the other five themes

- **Warm paper** is a notebook: blue ballpoint, ruled lines, paper grain, and a
  pen stroke through a done chore. Garden is a printed book: three inks, drawn
  frames, hatching, no grain, no strike-through.
- **Ink** is a newspaper: square, black, rules between sections, misregistered
  colour. Garden has no rules and keeps its colour in register.
- **Sunny** has thick outlines and solid offset shadows. Garden's outline is a
  thin pen line, and it has no shadow.
- **Pastel** tilts notes. Garden tilts nothing.
- **Nordic** is cool grey and slate. Garden is warm brown and green.

## The Cody tint

Cody blue sits at hue 258 in OKLCH. Umber sits at 60 and Leaf at 130. Cody blue
is 0.16 from Umber and 0.17 from Leaf in OKLab in light, and 0.16 and 0.18 in
dark. The contrast test in `tests/themes.test.ts` needs at least 0.15.

## Contrast

WCAG 2.1 ratios. AA needs 4.5 for body text.

### Light

| Text | On Green tint | On Paper | On sunk |
|---|---|---|---|
| Black plate (text) | 12.4 | 14.2 | 11.7 |
| Muted | 5.1 | 5.9 | 4.9 |
| Umber (accent) | 6.9 | 7.9 | 6.5 |
| Leaf (good) | 5.1 | 5.9 | 4.8 |
| Bad | 6.3 | 7.3 | 6.0 |
| Cody blue | 5.4 | 6.2 | 5.1 |

| Pair | Ratio |
|---|---|
| Paper on Umber, a primary button | 7.9 |
| Paper on Cody blue | 6.2 |
| Paper on Leaf, the done check | 5.9 |
| Umber on `--accent-soft` | 6.3 |
| Cody blue on `--cody-soft` | 5.1 |
| Leaf on its 16% tag tint | 4.7 |
| Muted on `--accent-soft` | 4.7 |

### Dark

| Text | On Night page | On Night paper | On sunk |
|---|---|---|---|
| Lamplight (text) | 14.2 | 12.8 | 11.4 |
| Muted | 7.6 | 6.9 | 6.1 |
| Tan (accent) | 9.4 | 8.5 | 7.6 |
| Leaf (good) | 9.0 | 8.1 | 7.2 |
| Bad | 8.1 | 7.3 | 6.5 |
| Cody blue | 8.8 | 7.9 | 7.1 |

| Pair | Ratio |
|---|---|
| `#231C12` on Tan | 9.1 |
| `#141C30` on Cody blue | 8.6 |
| `#1A2211` on Leaf | 8.5 |
| Tan on `--accent-soft` | 6.2 |
| Cody blue on `--cody-soft` | 6.3 |
| Leaf on its 16% tag tint | 5.7 |

## What the build changed

The build in `app/src/themes/garden.css` and `garden.tsx` follows this plan,
with these differences.

- **Cards have 16px of side padding, not 20px.** At 20px, a chore row's details
  arrow wrapped onto its own line at 390px. Vertical padding stays 20px.
- **The celebration fits in 1.8 seconds.** `Surprise.tsx` mounts every
  celebration for 1800ms, and the hook gives a theme that length rather than
  letting it choose. Leaves fall for 78% of it after a start of up to 20%.
  Fireflies live for 68% of it after a start of up to 30%.
- **The sprout is CSS only.** Every done check draws it with `::after`. The row's
  `just-done` class runs one 520ms reveal from the bottom, so the stem shows
  before the leaves. The theme needs no `DoneMark` component.
- **Rows use a 4px hatched top border.** The hatch is a `border-image` that
  multiplies the row's own top border, so a first row without one stays clear.
  Each hatched row is 3px taller than before.
- **No drop shadows, as planned.** The shadow tokens for floating things (the
  chat button, the done notice, the surprise line) draw a 1.5px pen ring with
  no blur. The sheet and the dialog have no shadow.
