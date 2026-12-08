# Warm paper

The design plan for the family default theme. It is one of six themes in
[Six themes, each with light and dark](https://github.com/dnorris823/Cody/issues/150).

Status: built in `app/src/themes/warm-paper.css`. See "As built" at the end for
where the build differs from this plan.

## The subject

A composition notebook on the kitchen counter, with a ballpoint pen tucked in
it. It has a black-and-white marble cover and a ribbon marking the page. People
tick things off in blue ink, scribble a reminder in the margin and, now and
then, mark something with a yellow highlighter.

Today's look is cream `#faf8f6` with an orange-red accent `#e4572e`. That pair is
the first item on the ban list. This theme keeps the warmth in dark mode and the
serif feel, and gives up the cream and the orange.

## References

| Reference | What I take from it |
|---|---|
| [Composition notebooks with blue rules and a red margin](https://www.lowes.com/pd/Roaring-Spring-Paper-Products-Roaring-Spring-Wide-Ruled-Hard-Cover-Composition-Book-100-Sheets-200-Pages-Ruled-Red-Margin-White-Paper/9079532), Roaring Spring | The paper is white, not cream. The rules are a light, slightly grey blue. That rule colour becomes `--line`, and it only appears between real rows. The black-and-white marble cover becomes a strip along the top of each page. |
| [Rhodia Webnotebook ruling](https://bloc-rhodia.com/gb/page/ruling), Clairefontaine | Faint blue lines at a 7 mm pitch on smooth paper. The lines sit back far enough that handwriting stays the loudest thing on the page. I copy that ratio: rules at about 1.5:1 against the paper. |
| [Bic Cristal](https://en.wikipedia.org/wiki/Bic_Cristal), Wikipedia | Ballpoint blue is a deep blue that leans a little toward violet, darker than a screen blue. It pools at the start and end of a stroke. The accent is that ink, and the done stroke is a ballpoint line, not a ruler-straight strike. |
| [Newsreader](https://productiontype.com/font/newsreader), Production Type | A text serif drawn for screens, with an optical size axis from 6 to 72. Small labels get the sturdy small cut, and headings can stay in a text cut instead of turning into a high-contrast display face. |
| [Kalam](https://fontsource.org/fonts/kalam/about), Indian Type Foundry | A handwriting face tuned for screen text, with a quick slant that reads like a ballpoint note. It sounds like someone wrote "start with the toaster crumbs" in a hurry. |

## Colour

Four to six named values per mode, then the supporting ones the app needs.

### Light: the notebook on the counter

| Name | Hex | Role |
|---|---|---|
| Leaf | `#F5F6F2` | Page background. Near-neutral white with a hint of grey-green, like school paper. |
| Sheet | `#FCFCFA` | Cards, the sheet, inputs. A fresher page laid on top. |
| Rule | `#C5D3E8` | Every divider, border and row rule. The faint blue line. |
| Print | `#22232A` | Text. Blue-black, so ink and print feel like one family. |
| Ballpoint | `#2A3FA0` | The accent. Links, primary buttons, the done check, the done stroke, handwritten notes. |
| Highlighter | `#F5DF3F` | The Cody tint. The fill of buttons that cost money. |

Supporting values:

| Token | Hex | Use |
|---|---|---|
| sunk | `#ECEEE8` | Tags, segmented controls, hover |
| muted | `#5F6168` | Secondary text. Pencil grey. |
| accent-soft | `#E4E9F7` | Selected pill, the chore a notification opened |
| cody-ink | `#22232A` | Text on a Highlighter fill or wash. The same as Print. |
| cody-soft | `#FAF0A8` | Small Cody buttons. A lighter highlighter wash. |
| cody-mark | `#735E00` | The spark, and any Cody-coloured text on paper. Mustard, because the yellow itself is too light to read. |
| good | `#256F45` | Fresh tags, points |
| bad | `#B0301C` | Errors, the offline banner |

### Dark: the same notebook on a desk at night, under a lamp

| Name | Hex | Role |
|---|---|---|
| Desk | `#1E1A16` | Page background. Warm brown-black, not `#111`. |
| Lamplit page | `#27221D` | Cards, the sheet, inputs |
| Rule | `#3D4250` | Dividers. The blue rule, dimmed, on brown. |
| Paper | `#EEE7DA` | Text. Paper-coloured, as if the page were the light source. |
| Ballpoint | `#97ABF2` | The accent, lifted so it reads on brown |
| Highlighter | `#E6D24A` | The Cody tint, a little dimmer under the lamp |

Supporting values:

| Token | Hex | Use |
|---|---|---|
| sunk | `#322B25` | Tags, segmented controls, hover |
| muted | `#A99F92` | Secondary text |
| accent-ink | `#161B36` | Text on a Ballpoint button |
| accent-soft | `#2C3150` | Selected pill, notification target |
| cody-ink | `#211D0E` | Text on a Highlighter button |
| cody-soft | `#3B3417` | Small Cody buttons. Their text is Paper. |
| cody-mark | `#EBD75A` | The spark. Yellow reads fine on a dark page. |
| good | `#74C496` | Fresh tags, points |
| bad | `#F2917E` | Errors |

`theme-color` is `#F5F6F2` in light and `#1E1A16` in dark, so the phone's status
bar matches the page.

### The Cody tint

Cody is the other pen in the kitchen drawer: a yellow highlighter. Ballpoint
sits at OKLCH hue 269. Highlighter sits at hue 101, almost opposite. In light
mode Ballpoint is dark (L 0.41) and Highlighter is light (L 0.90). Nobody will
mistake a Cody button for a plain primary button.

The purple Cody tint from today's look is gone in this theme. Purple sits 15 to
30 degrees from ballpoint blue, which breaks the rule in the issue. A pink
highlighter was the first draft. The family preferred yellow.

Yellow has one cost. On white paper it is too light for text or for the spark
icon: `#F5DF3F` on Sheet is 1.32:1. So the theme needs four Cody tokens instead
of three:

- `--cody` is the fill. Text on it is `--cody-ink`, never the yellow itself.
- `--cody-soft` is the wash on small Cody buttons. Its text is `--cody-ink`.
- `--cody-mark` colours the spark and any Cody text that sits on paper. In light
  it is mustard `#735E00`. In dark the yellow is legible, so it is `#EBD75A`.
- A filled Cody button gets a faint inset edge in `--cody-mark` at 30%, so a
  pale fill still reads as a button.

Cody buttons also get uneven corners, `3px 9px 4px 8px / 8px 4px 9px 3px`, so
they look like a highlighter swipe rather than a printed button.

### Contrast

WCAG 2.1 ratios, computed from the hex values above. AA needs 4.5 for body text
and 3 for large text and icons.

Light:

| Text | on Leaf | on Sheet | on sunk |
|---|---|---|---|
| Print | 14.42 | 15.24 | 13.39 |
| muted | 5.70 | 6.02 | 5.29 |
| Ballpoint | 8.35 | 8.82 | 7.75 |
| cody-mark | 5.81 | 6.14 | 5.39 |
| good | 5.63 | 5.95 | 5.22 |
| bad | 5.89 | 6.22 | 5.47 |

| Pair | Ratio |
|---|---|
| white on Ballpoint | 9.06 |
| cody-ink on Highlighter | 11.56 |
| cody-ink on cody-soft | 13.48 |
| cody-mark on cody-soft | 5.43 |
| Ballpoint on accent-soft | 7.47 |
| Highlighter on Sheet | 1.32, never used for text or icons |
| Rule on Sheet | 1.48, decorative only |

Dark:

| Text | on Desk | on Lamplit page | on sunk |
|---|---|---|---|
| Paper | 14.06 | 12.81 | 11.33 |
| muted | 6.64 | 6.05 | 5.35 |
| Ballpoint | 7.76 | 7.07 | 6.25 |
| cody-mark | 11.86 | 10.80 | 9.55 |
| good | 8.30 | 7.56 | 6.68 |
| bad | 7.51 | 6.85 | 6.05 |

| Pair | Ratio |
|---|---|
| accent-ink on Ballpoint | 7.57 |
| cody-ink on Highlighter | 10.97 |
| Paper on cody-soft | 10.11 |
| cody-mark on cody-soft | 8.52 |
| Ballpoint on accent-soft | 5.67 |
| Highlighter fill against Lamplit page | 10.27 |
| Rule on Lamplit page | 1.57, decorative only |

The rules never carry meaning on their own, so their low ratio is fine. Every
control still has a text label or a 3:1 outline.

## Type

| Role | Face | Setting |
|---|---|---|
| Everything people read | Newsreader, variable, `wght` and `opsz` | Base 17px, line height 1.55 |
| Notes in the margin | Kalam 400 | 17px, line height 1.35, in Ballpoint |

Newsreader runs smaller than `system-ui` at the same size, so the base goes from
16px to 17px. Serif body text gets a little more line height than the old sans.

Kalam is for things a person wrote by hand, and nothing else:

- a chore's first step ("Start with: open the dishwasher")
- an area's description
- empty states ("No chores yet. Add one, or tell Cody a few at once.")

Kalam never sets a heading, a button, a label or a number.

The scale is a classical one from The Elements of Typographic Style: 13, 15, 17,
20, 24, 32.

| Element | Size | Weight | Optical size |
|---|---|---|---|
| Page title, `h1` | 32 | 560 | 24, a text cut, not display |
| Card title, sheet title, `h2` | 20 | 600 | 18 |
| Chore title | 17 | 600 | auto |
| Body, inputs | 17 | 400 | auto |
| Meta, tags, labels | 13 to 15 | 500 | auto, so the small cut applies |
| Bottom bar labels | 12.5 | 600 | auto |

Numbers use lining tabular figures wherever they line up: points, health
values, stopwatches.

Fonts ship with the app through Fontsource: `@fontsource-variable/newsreader`
with `opsz.css` and its italic, and `@fontsource/kalam` weight 400 only. Both
are OFL-1.1. Latin subsets only.

## Shape, density and shadow

Paper has slightly rounded corners and almost no shadow. Radius changes with
size, so there is no single radius on everything.

| Thing | Radius |
|---|---|
| Tags, the points chip | 4px |
| The done check | 7px, a rounded square, like a box drawn in the margin |
| Buttons, inputs, selects, pills | 6px |
| Cards, folder tabs | 10px |
| The sheet's top corners | 16px |

Density stays where the app is today. Rows keep 10px of vertical padding, and the
rules between rows do the separating.

Shadows:

- Cards have no shadow. A 1px Rule border is enough, the way pages sit flat in a
  notebook.
- The sheet has one shadow, tinted toward Print instead of grey:
  `0 -1px 0 Rule, 0 -12px 32px rgb(34 35 42 / 0.16)`. In dark the tint is
  black at 0.45, because a lamp casts a harder shadow.
- The chat button keeps a small shadow, tinted the same way.

## Motion

| Moment | Duration | Easing |
|---|---|---|
| The done stroke drawn through a title | 420ms | `cubic-bezier(0.5, 0.05, 0.25, 1)`, quick start, slow lift like a pen |
| The check filling with ink | 140ms | `ease-out` |
| The sheet rising | 240ms | `cubic-bezier(0.2, 0.8, 0.2, 1)`, no overshoot |
| Hover and press colour changes | 120ms | `ease-out` |

There is no entrance animation on page load, no hover lift and no bounce.

The done stroke is the theme's one orchestrated moment. When a chore is marked
done, a blue ballpoint line draws from left to right through its title. The line
wobbles a little and runs past the last letter, like a real strike-through. It
stays on every chore that is done for now. A title on two lines gets a stroke on
each line.

Under `prefers-reduced-motion`, the stroke appears at once without drawing. It
is a state change the person needs to see, so it stays.

## The special touch: the notebook itself

The issue gives each theme one special touch. Warm paper's is the notebook as an
object, in three parts. The cover strip and the ribbon came from the family's
review of the first mock. All three are pure decoration. None of them takes a
tap, moves content or carries meaning.

### Paper grain

A light grain over the whole page, from an inline SVG `feTurbulence` filter.
It sits in one fixed layer over the content, with `pointer-events: none`, so
cards and the sheet get grain too.

- Light: Print-coloured noise, layer opacity 0.16, multiplied. The paper has
  tooth and text stays crisp.
- Dark: Paper-coloured noise, layer opacity 0.22, soft light. The lamp-lit page
  looks like matte paper rather than a screen.

The first mock had the light layer at 0.5. The page read as grey concrete, so I
cut it to a third.

### The marble cover edge

A 22px strip of composition-book marble runs across the top of every page, as if
the cover sat just above it. It is the same SVG technique as the grain: low
frequency `fractalNoise`, cut into hard black and off-white bands with a
discrete `feComponentTransfer`. The banding gives the irregular blotches of a
real cover.

- Light: near-black `#141417` and off-white `#F2F0E8`.
- Dark: the white drops to a lamp-lit grey `#999185` so the strip never glares
  on a dark page.
- The strip scrolls away with the page. It is not fixed, so it never covers a
  heading.

### The ribbon bookmark

A black satin ribbon, 18px wide and 70px long, hangs from under the cover strip
at the top right of the page. It has a V-cut end and a thin sheen line down one
edge. It does nothing when tapped, and `pointer-events: none` lets taps reach
anything beneath it.

- Light: `#1B1B1F`, matching the cover's black.
- Dark: `#0C0A09` with a fainter sheen. It reads as a darker shape on the desk
  rather than a bright one.
- It sits 14px from the right edge. On a phone the page title is short and
  left-aligned, so nothing sits under it. On a desktop it sits in the 40px
  gutter beside the content.

All three are data URIs and CSS in the theme's file. They load nothing from the
network.

## Against the ban list

| Ban | Warm paper |
|---|---|
| Cream with terracotta or clay | Clear. Leaf `#F5F6F2` has OKLCH chroma 0.005 at hue 118. The banned cream `#F4F1EA` has 0.010 at hue 87. The accent is blue. |
| Near-black with acid green or vermilion | Clear. Desk is a warm brown at L 0.22, and the accent is soft blue. |
| Broadsheet everywhere | Clear. Rules sit between list rows only, and corners are soft. |
| One radius and one grey shadow on every card | Clear. Five radii by size. Cards have no shadow. |
| Purple or indigo gradients, gradient text or buttons | Clear. No gradients anywhere. The ribbon's sheen is a flat inset line, not a gradient. |
| ALL CAPS eyebrows, middle-dot meta, `→` on buttons | Clear in the theme. One catch in the app's copy, below. |
| Monospace for small data labels | Clear. Labels are Newsreader. |
| Inter, Roboto, `system-ui` and friends as the only face | Clear. Newsreader and Kalam. |
| Fade-and-slide on every element, hover lift, decorative bounce | Clear. One moment, the done stroke. |
| Emoji as icons, sparkles | Clear. Only the Cody spark. |

The catch: the points chip says "Paid · again Sat", which is a middle-dot meta
string from `app/src/lib/points.ts`. That is copy, not theme, so this theme does
not change it. It should become "Paid, again Sat" in a separate change.

## What I changed after checking against my own defaults

I asked what I would build for "a notebook theme" with no brief. The answer was
cream paper, a high-contrast display serif such as Fraunces, Caveat for
handwriting, a red margin line, lined paper across the whole background, and a
purple Cody tint left as it was. Then I changed these:

1. **Paper colour.** With no brief I reach for something like `#F5F0E6`, which
   is the banned cream by another name. Leaf is near-neutral with a grey-green
   lean, closer to the composition notebook than to a café menu. The grain and
   the blue rules make it read as paper, not a yellow tint.
2. **Headings.** A display serif at 32px is the second half of the banned look.
   Headings use Newsreader's text optical size instead, so they read like a
   heading in a book, not a magazine cover.
3. **Handwriting.** Caveat is the font every generated notebook page uses. Kalam
   has a ballpoint slant, and it only sets things a person wrote.
4. **Lined background.** Rules across the whole page never line up with the
   content, and they fight the text. Rules appear only between real rows, so
   every line on screen means "next item".
5. **The red margin line.** It is the most notebook-like detail, and it was a
   third bold move next to the stroke and the grain. I removed it.
6. **A perforated top edge on the sheet.** Same reason. Removed.
7. **The Cody tint.** Purple sits next to ballpoint blue. The highlighter is a
   second real pen with a hue far from the accent.
8. **The done check.** The app fills it green. Here it fills with Ballpoint, so
   the tick and the stroke read as the same pen.

After the family reviewed the first mock:

9. **Pink highlighter to yellow.** Yellow is the highlighter everyone owns. It
   needs a fourth token, `--cody-mark`, because yellow cannot be text on paper.
10. **The marble cover strip, added.** I had dropped extra notebook details to
    keep one bold move. The cover is the one detail that says "composition
    notebook" at a glance, and as a thin strip it stays out of the content.
11. **The ribbon bookmark, added.** It is black so it belongs to the cover and
    does not add a fourth colour next to blue, yellow and green.

## Against the other five themes

- Nordic uses slate blue. Ballpoint is far more saturated (chroma 0.16 against
  slate's low chroma) and darker, and Nordic has no serif.
- Ink also uses a serif and print details. Warm paper has soft corners, no
  rules between sections, and a handwriting face. Ink has zero radius and a
  stamp.
- Sunny uses warm yellow and sky blue, the same pair of hues. The difference is
  where they sit. Sunny puts yellow on surfaces and uses a bright sky blue.
  Warm paper keeps yellow to Cody buttons only, and its blue is a dark ink. When
  Sunny is built, its Cody tint cannot be yellow. That is Sunny's constraint
  anyway, because its accent is yellow.
- Pastel has butter yellow on cream. Warm paper's yellow is a saturated
  highlighter, and only on Cody buttons.
- Garden shares nothing here beyond green for `good`.

## What the groundwork must expose

The theme is token values plus its own CSS file. It needs these from the
groundwork branch. If one is missing at build time, I will ask rather than
rework the shared structure.

- Radius tokens by size, including one for the done check.
- Tokens for the done check's fill and tick colour, separate from `good`.
- Font family tokens for body and for handwritten notes, and a hook that marks
  the first step, area descriptions and empty states as notes.
- Motion duration and easing tokens.
- A fourth Cody token, `--cody-mark`, for the spark and for Cody text on paper.
  The shared CSS colours both with `--cody` today. Small Cody buttons must take
  their text colour from `--cody-ink`.
- A radius token for Cody buttons, separate from other buttons, so they can
  take the uneven highlighter corners.
- The special-touch hook. It must be able to add a fixed grain layer, a strip
  and a ribbon at the top of the page content, and to target
  `.chore.done .chore-title`.

## The mock

[`warm-paper-mock.html`](warm-paper-mock.html) shows the top of the Chores page
with the cover strip and ribbon, the done rows further down, the "Add a chore"
sheet and the Cody buttons. Each is at 390px, light and dark side by side, with
invented data.
It loads the two fonts from the jsDelivr copy of Fontsource for preview only.
The app bundles them.

## As built

The build follows the plan except where the code or a measurement said
otherwise. Each difference and its reason:

| Plan | Built | Why |
|---|---|---|
| Base type 17px, because Newsreader "runs small" | Base 16px, h1 32px, h2 20px, notes 17px | Measured in the browser, Newsreader's x-height is 0.52 and Segoe UI's is 0.50, so Newsreader does not run small. At 17px the rem grows, and the chore row's `9rem` column pushed the details chevron onto its own line at 390px. |
| Four Cody tokens, with `--cody-mark` for the spark | The contract's three tokens. In light, `--cody` is the mustard `#735E00`, `--on-cody` is white and `--cody-soft` is the yellow wash. A theme rule paints the filled Cody button with the highlighter `#F5DF3F` and Print text | The groundwork has three Cody tokens, and its contrast test reads `--cody` as small-button text and as the spark. Mustard passes both. The rendered filled button, Print on yellow, is 11.56:1. In dark the yellow passes as is, so no override is needed. |
| Small Cody buttons with Print text | Mustard text on the yellow wash, 5.43:1 | Same reason. The shared CSS colours small-button text with `--cody`. |
| A done stroke drawn by a transition | A keyframe animation on `.just-done`, plus a static stroke on `.done` | The groundwork marks a chore `just-done` for 1.6 seconds. A transition would be lost when the list re-sorts and moves the row. |
| The stroke spans the title | The done title hugs its text (`justify-self: start`) | The title link stretches to the full column, so the stroke ran about 30px past the last letter. Due rows keep the full-width tap area. |

Screenshots of Summary, Chores, a chore sheet, Perks, Settings and the "Ask
Cody for perks" sheet, light beside dark at 390px, are in
[`warm-paper-screens`](warm-paper-screens). They came from two rounds of the
screenshot loop.
