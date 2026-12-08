# Ink

The design plan for the Ink theme. Part of
[Six themes, each with light and dark](https://github.com/dnorris823/Cody/issues/150).

## The subject

A family bulletin pulled off a small letterpress. Black ink on grey newsprint,
one spot colour from a second pass through the press, and a rubber stamp with a
red pad on the desk for marking things done. The dark version is the night edition: white ink
on grey paper.

Ink uses the broadsheet look from the ban list, because its brief asks for it.
It earns that look with two print mechanisms that a generic newspaper theme
never has:

1. The spot colour prints 2px right and 1.5px down from the black, like a
   second plate that crept on the press bed.
2. A finished chore gets a rubber stamp, "Done", pressed at an angle.

## References

| Reference | What I take from it |
|---|---|
| [Printing registration](https://en.wikipedia.org/wiki/Printing_registration), Wikipedia | Misregistration moves a whole plate, so every spot element shifts by the same amount in the same direction. Ink uses one global offset, never a random one per element. It shows as a fringe at the edge of a shape, so the offset stays at 2px. |
| [What is letterpress](https://hatchshowprint.com/learn/what-is-letterpress), Hatch Show Print | Each colour is its own pass through the press, and the shop's type is mostly gothic wood type, chosen to be read from a distance. Ink takes flat spot fills with no gradient or shadow, and a condensed gothic for headings. |
| [Trapping](https://soma.sbcc.edu/users/Russotti/111/read_mes/111chpt18_trap.html), Santa Barbara City College print course notes | Printers trap spot colours because the plates never line up exactly. Black overprints the spot, so the black outline always sits on top of the colour fill. That decides the stacking order in the CSS. |
| [Chronicling America](https://chroniclingamerica.loc.gov/), Library of Congress | Historic American newspaper pages. Stories are separated by a thick rule over a thin rule, not by boxes. Headline decks are condensed gothic, set big and tight. Ink drops card boxes and uses the thick and thin rule between sections only. |
| [Rubber stamp](https://en.wikipedia.org/wiki/Rubber_stamp), Wikipedia | A stamp is a word inside a ruled frame, inked from a pad and pressed by hand. The angle is wherever the hand lands, and the ink is thinner at the edges. The Done stamp has a double frame, a tilt of minus 8 degrees, and a slight transparency so the paper shows through. |

## Colour

Six named values per mode. Good and bad are functional extras that every theme
needs.

### Light: the day edition

| Name | Hex | Role |
|---|---|---|
| Newsprint | `#E6E4DC` | Page background (`--bg`) |
| Press black | `#22211F` | Text, rules, outlines (`--text`) |
| Faded ink | `#5E5B54` | Muted text, input borders (`--text-muted`) |
| Bulletin blue | `#6592B0` fill, `#2B5C7E` text | The spot colour (`--accent`, `--accent-text`) |
| Stamp-pad red | `#953A45` | The Done stamp, and nothing else (`--stamp`) |
| Foil gold | `#7A5A12` | The Cody tint (`--cody`) |

Supporting values: Fresh sheet `#F0EFE9` for sheets, inputs and the tick box
(`--surface`), rule `#B9B5AA`, sunk `#DCD9D0`, accent soft `#D5DFE6`, Cody
soft `#E9DFC4`, good `#2D6B45`, bad `#A3241C`.

### Dark: the night edition

| Name | Hex | Role |
|---|---|---|
| Night paper | `#2C2D2F` | Page background |
| White ink | `#ECE9E1` | Text, rules, outlines |
| Faded white | `#AEABA2` | Muted text |
| Bulletin blue | `#7FA3BD` fill, `#9DBBD0` text | The spot colour |
| Stamp-pad red | `#D88C90` | The Done stamp |
| Foil gold | `#D8B25A` | The Cody tint |

Supporting values: Night sheet `#36373A`, rule `#55565A`, sunk `#232426`, input border `#8E8B83`,
accent soft `#2E3D48`, Cody soft `#45391F`, good `#7FC796`, bad `#F08A80`.

In light mode, text on a blue fill is Press black. In dark mode, it is Night
paper. White ink on light blue fails contrast, and real printers would not set
it.

### Why blue and gold

My first pick was a red spot on cream with `#111` text. That is the generic
newspaper theme, and it is two items on the ban list. Bulletin blue is a process
cyan pushed toward blue, which is the colour people already read as "printed"
when it slips off black. Foil gold is the Cody tint because foil is the finish a
printer charges extra for, and a Cody button costs money. In OKLCH, blue sits at a
hue of 238 and gold at 82, so the two never get confused.

The first version used a bright process blue, `#4BA3D6`. In review it was too
loud. Ink on uncoated newsprint soaks in and loses saturation, so the blue now
has less chroma: 0.067 instead of 0.113 in light, and 0.055 instead of 0.110 in
dark, in OKLCH. It still reads as blue next to the grey
paper and the gold.

### Why a red stamp

The stamp is not printed on the press. It comes from a second object, a rubber
stamp and its pad, so it gets its own ink. Red is the colour people expect on a
"Paid" or "Done" stamp. It is a muted crimson, so it sits with the soaked blue
and the grey paper instead of shouting over them.

| Colour | OKLCH lightness | Chroma | Hue |
|---|---|---|---|
| Stamp-pad red, light | 0.48 | 0.123 | 16 |
| Error red, light | 0.47 | 0.164 | 29 |
| Terracotta from the ban list, `#D97757` | 0.67 | 0.131 | 39 |
| Bulletin blue, light | 0.64 | 0.067 | 238 |
| Foil gold, light | 0.49 | 0.093 | 82 |

The stamp red is cooler and duller than the error red, and much darker and
cooler than the banned terracotta. It appears only inside the stamp, never as
text or a fill, so nobody reads a finished chore as an error.

## Paper texture

The page background is newsprint, not a flat colour. One inline SVG, tiled at
300px, draws three layers with `feTurbulence`:

| Layer | What it copies | Light | Dark |
|---|---|---|---|
| Formation | The cloudy look of cheap pulp, at a 0.012 base frequency | 25% | 60% |
| Fibres | Short streaks along the paper grain, at a `0.03 0.25` frequency | 12% | off |
| Flecks | Specks of recycled fibre, where the noise passes a hard threshold | 60% | 35% |

The texture is the `--paper-texture` token, layered over `--bg` on the page and
the bottom bar. Sheets, inputs and the tick box stay smooth. They are the fresh
sheet, a better paper than the newsprint under them. The dark version drops the
fibres, because light streaks on grey read as rain.

Warm paper also has a grain. Its grain is fine and even, like writing paper.
Ink's is cloudy and flecked, like pulp, so the two stay apart.

The texture never moves and does not respond to `prefers-reduced-motion`. It
costs one data URI of under 1KB per mode.

## Type

| Face | Fontsource package | Weights | Role |
|---|---|---|---|
| League Gothic | `@fontsource/league-gothic` | 400 | Page titles, section titles, sheet titles, the Done stamp |
| Libre Caslon Text | `@fontsource/libre-caslon-text` | 400, 400 italic, 700 | Everything else: body, chore titles, buttons, labels, tags, nav |

Both have the SIL Open Font License.

League Gothic is a revival of Alternate Gothic, which American Type Founders cut
in 1903 for newspaper headlines. The brief suggested Libre Franklin and Libre
Caslon. I kept Caslon for text and replaced Franklin with League Gothic, so the
pair is a real newspaper pairing of condensed gothic heads over a book face.
That keeps the app to two families.

| Use | Face | Size and leading |
|---|---|---|
| Page title (`h1`) | League Gothic | 46px / 1.0, tracking 0.01em |
| Section and sheet title (`h2`) | League Gothic | 28px / 1.05 |
| Body | Caslon 400 | 16px / 1.5 |
| Chore title | Caslon 700 | 17px / 1.3 |
| Meta, tags, hints | Caslon 400 | 13.5px / 1.35 |
| Form labels | Caslon 400 italic | 14px, sentence case |
| Buttons | Caslon 700 | 15px |
| Bottom bar | Caslon 700 | 11.5px |
| Done stamp | League Gothic | 24px, tracking 0.04em |

Numbers use `font-variant-numeric: lining-nums tabular-nums` where they line up,
such as points and timers. No monospace anywhere.

## Shape, density and shadow

- **Radius:** 0 on everything printed. Person dots stay round, because they are
  dots of colour and not boxes.
- **Sections:** no card boxes. Each section opens with a newspaper cutoff rule:
  3px of ink, a 2px gap, then 1px of ink. Rows inside a section are split by a
  1px rule in the rule colour.
- **Tags:** a 1px box in the rule colour with no fill. A tag reads like a small
  classified box, not a pill.
- **Buttons:** primary is a blue fill under a 1.5px ink outline, printed off
  register. Secondary is the outline alone. Ghost is underlined text.
- **The check:** a square tick box with a 2px ink border, like a printed form.
- **Density:** tighter than today. Rows have 8px of vertical padding instead of
  10px, and sections sit 22px apart. Every tap target stays at least 44px.
- **Focus:** a 2px ring in the text colour, 2px out from the control. That is
  Press black in light and White ink in dark, never the spot blue and never the
  browser's default. A focused field looks ruled round in ink. The caret is the
  text colour too. The ring is 12.64 on Newsprint and 11.36 on Night paper.
- **Shadow:** none. The sheet sits on a dimmed page and opens with a cutoff rule.
  The chat button loses its drop shadow and gains the off-register fill.

## Motion

| Moment | Duration | Easing | What moves |
|---|---|---|---|
| Done stamp | 150ms press, then 90ms settle | `cubic-bezier(.55, 0, .9, .4)` for the press, `ease-out` for the settle | The stamp drops from scale 1.5 to 1 at minus 8 degrees, then its blur goes from 0.6px to 0. It does not overshoot. A falling stamp speeds up, so the press eases in. |
| Button press | 80ms | `linear` | On `:active`, the blue fill slides into register under the outline. The plate meets the paper. |
| Sheet open | 220ms | `cubic-bezier(.2, .8, .2, 1)` | The sheet slides up like paper fed through the press. The backdrop fades in over 160ms. |

Nothing moves on page load. No hover lift and no fade-in on lists.

With `prefers-reduced-motion`, the stamp appears at rest with no press, because
the person needs to see that the chore is done. The button press and the sheet
slide are instant.

## The special touch

Two parts, both from the press.

**Off-register spot colour.** Every blue fill prints 2px right and 1.5px down
from its ink outline. A sliver of paper shows inside the top and left edges, and
a sliver of blue shows past the bottom and right. The CSS needs no extra
elements:

```css
background: linear-gradient(var(--accent), var(--accent)) 2px 1.5px / 100% 100% no-repeat;
box-shadow: 2px 1.5px 0 0 var(--accent);
border: 1.5px solid var(--text);
```

The offset applies to primary buttons, a pill that is on and the chat button. The
chosen bottom bar item gets a short ink rule with the blue printed off register
under it. It does not apply to text. Shifted text reads as a
rendering bug, not as print.

**The Done stamp.** A chore that is done carries "Done" in League Gothic inside a
double ruled frame. It is pressed over the tick box, where the person tapped,
tilted minus 8 degrees, in Stamp-pad red at 88% opacity. The tick box
fades to the rule colour under it, so the stamp is the mark. An SVG noise mask
leaves small specks where the rubber missed the pad. The stamp never covers the
chore title or a control. It is decoration, hidden from screen readers, because
the row already says "Done 2 h ago by Mae".

## The Cody tint

Foil gold, `#7A5A12` light and `#D8B25A` dark. Cody buttons are a solid gold fill
with paper-coloured text and the spark. They are never off register. That keeps
them apart from the blue buttons by shape as well as colour: a free action
looks printed, and a paid one looks foil-stamped.

## Contrast

WCAG ratios, computed from the hex values above. AA asks for 4.5 for text and
3 for large text and control borders.

### Light

The fourth column is the darkest patch of the paper texture, `#DBD9D1`.

| Text | Newsprint | Fresh sheet | Sunk | Darkest texture |
|---|---|---|---|---|
| Press black | 12.64 | 13.96 | 11.40 | 11.38 |
| Faded ink | 5.32 | 5.88 | 4.80 | 4.79 |
| Blue text `#2B5C7E` | 5.62 | 6.21 | 5.07 | 5.06 |
| Foil gold | 5.00 | 5.53 | 4.51 | 4.50 |
| Good | 5.00 | 5.52 | 4.51 | 4.50 |
| Bad | 5.84 | 6.45 | 5.26 | 5.26 |

| Pair | Ratio |
|---|---|
| Press black on blue fill `#6592B0` | 4.82 |
| Fresh sheet on foil gold | 5.53 |
| Foil gold on Cody soft | 4.79 |
| Press black on accent soft | 11.89 |
| Stamp-pad red on Newsprint, and on the darkest texture | 5.56, 5.00 |
| Blue text on accent soft | 5.29 |
| Input border, Faded ink on Fresh sheet | 5.88 |

### Dark

The texture only darkens Night paper, so it raises every ratio below.

| Text | Night paper | Night sheet | Sunk |
|---|---|---|---|
| White ink | 11.36 | 9.81 | 12.80 |
| Faded white | 6.00 | 5.18 | 6.77 |
| Blue text `#9DBBD0` | 6.86 | 5.92 | 7.73 |
| Foil gold | 6.85 | 5.91 | 7.72 |
| Good | 6.90 | 5.96 | 7.78 |
| Bad | 5.68 | 4.90 | 6.40 |

| Pair | Ratio |
|---|---|
| Night paper on blue fill `#7FA3BD` | 5.17 |
| Night paper on foil gold | 6.85 |
| Foil gold on Cody soft | 5.62 |
| White ink on accent soft | 9.22 |
| Stamp-pad red on Night paper | 5.30 |
| Blue text on accent soft | 5.57 |
| Input border on Night sheet | 3.50 |

The rule colour is 1.61 on Newsprint and 1.88 on Night paper. It only separates
rows, and no control relies on it. Inputs and buttons use Faded ink or Press
black for their borders.

## Review against the ban list

| Ban | Ink |
|---|---|
| Cream with terracotta | Newsprint is grey and darker than cream. The accent is a muted blue. |
| Near-black with one acid accent | Night paper is `#2C2D2F`, a mid grey. The blue is a soft, low-chroma print blue. |
| Broadsheet layout | Used on purpose, as the brief asks. Rules sit between sections only, and the two print mechanisms carry the theme. |
| One radius and one soft shadow | No shadows. Radius is zero, with round person dots. |
| Purple or gradients | None. The fill uses `linear-gradient` only as a flat colour block. |
| ALL CAPS eyebrows, middle dots, arrows on buttons | None in the theme. Labels are sentence case italic. See the note below on middle dots. |
| Monospace data labels | None. Numbers use Caslon lining figures. |
| Inter and friends as the only face | League Gothic and Libre Caslon Text. |
| Fade-and-slide on everything, hover lift, bounce | One stamp, one press, one sheet slide. No overshoot. |
| Emoji and sparkles | None. The Cody spark stays. |

One tell sits in shared copy, not in the theme. The points chip on a paid chore
reads "Paid · again tomorrow", from `pointsChip` in `app/src/lib/points.ts`. That
is a meta string joined with a middle dot. Ink cannot fix it, and it shows in
every theme. It belongs in its own issue.

## Review against my default

I wrote the newspaper theme I would make with no brief, then compared.

| My default | What Ink does instead | Why |
|---|---|---|
| Cream `#F4F1EA` paper | Newsprint `#E6E4DC` | Real newsprint is grey and darker. Cream is ban item 1. |
| `#111` text | Press black `#22211F` | The colour of ink on uncoated stock, chosen by eye against Newsprint. |
| Red spot colour | Bulletin blue | Red on cream is the default newspaper. Blue is the colour people read as print slipping off register. |
| Flat paper colour | Newsprint texture | A flat fill reads as a screen. Formation and flecks read as pulp. |
| Playfair or Libre Caslon Display heads | League Gothic heads | A real newspaper headline face. A high-contrast serif head is my reflex for "editorial". |
| Libre Franklin for UI | Caslon for all text | One fewer family, and Caslon 700 holds up at button sizes. |
| Hairline rules around every card | A cutoff rule above each section, no boxes | That is how a paper separates stories. |
| Tracked caps for filter labels | Caslon italic in sentence case | Caps eyebrows are ban item 6. |
| Mono for points and times | Caslon lining tabular figures | Mono is ban item 7. |
| A drop shadow under the sheet | No shadow, a cutoff rule | Paper on paper has no shadow at this distance. |

## The mock

`ink-mock.html` in this folder shows the chore list and the Add a chore sheet at
390px, light and dark side by side, with a close-up of the stamp and the
off-register fill. It uses the muted blue and the paper texture. All data in it is invented. It loads the fonts from
jsDelivr for the preview only. The app bundles them.

## What the groundwork must provide

Ink needs these from the shared structure. If the groundwork lacks one, I will
raise it rather than rework shared code.

- Font family tokens for display and body, and a type scale.
- Radius tokens by size, with a separate one for person dots.
- A token or hook for the section divider, so a theme can swap the card box for
  a rule.
- A hook for the fill treatment of primary buttons, pills that are on, the
  chosen nav item and the chat button, so the off-register fill applies there.
- The special-touch hook on a chore turning done, for the stamp.
- A page background token that takes an image layer as well as a colour, for
  the paper texture.
- A focus ring colour token. Today `styles.css` draws focus in `--accent`, and
  Ink wants the text colour.
