# Nordic theme: design plan

Part of [Six themes, each with light and dark](https://github.com/dnorris823/Cody/issues/150).
This is the plan from phase 1. No app code exists for it yet.

The brief: a fjord town in winter. Birch, slate and long light. Dark is polar
night, deep blue-grey and never black. The special touch is a header tint that
follows the time of day in the family's timezone.

Revision 2 adds four things the family asked for: a formal window theme, light
birch accents, a texture on the backgrounds, and a sky with clouds and a sun or
moon.

## The idea in one line

You are inside a quiet room, looking out of one window. The page is a
limewashed wall. The top of every page is a window onto the sky over the fjord,
with a birch sill under it. The sky changes through the day. One lamp is lit in
the whole theme, and it belongs to Cody.

## The window theme

Every part of the theme maps to one part of the room. Nothing is decoration
outside this table.

| Room | In the app | Material |
|---|---|---|
| Wall | The page background | Limewash: cool grey-white with a faint brushed texture |
| Window | The band behind the status bar and the page title | Sky: gradient air, clouds, sun or moon, stars at night in dark mode |
| Sill | A 9px strip under the window band | Pale birch with a fine grain and a soft shadow on the wall |
| Panes | Cards, sheets and inputs | Flat Snow or Dusk with 1px frame lines. No texture, so text stays clean. |
| Mullions | The 1px lines between rows and sections | Birch grey |
| Small panes | The done check and checkboxes | Squares with 3 to 4px corners. A done chore fills its pane spruce green. |
| Shelf | A 3px rail along the top of the bottom bar | Pale birch |
| Drawer pull | A small grip at the top of a sheet | Pale birch, 40 by 5px |
| The lit lamp | Every button that runs Cody | Amber, the only saturated warm colour |

The wood stays to three places: the sill, the shelf and the drawer pull. All
three are thin edges. Wood never fills a button, a card or a tag, so it never
competes with the amber Cody tint.

## References

| Reference | What I take from it |
|---|---|
| [Norway's Polar Night and the beauty of the blue hour](https://www.hurtigruten.com/en/explore-norway/polar-night), Hurtigruten | The dark mode. In the photos the snow and sky are blue at noon, never black, and the only warm note is a boathouse window glowing amber. That gives the polar night wall `#141C24`, the night skies, and the Cody tint. |
| [Yr app, DOGA award winner](https://doga.no/en/activities/priser/doga-merket-for-design-og-arkitektur/vinnere-av-doga-merket/yr-app), NRK and MET Norway | A Norwegian public app where the sky itself is the interface. Its hour-by-hour sky is the precedent for a window that changes with the time. The rest of Yr is plain grey type on calm surfaces, so the sky reads. |
| [Juvet Landscape Hotel](https://www.archdaily.com/8600/juvet-landscape-hotel-jsa), Jensen & Skodvin | The window theme itself. Thin frames, full glass walls, birch and rock outside, and pale wood inside. I take the restraint: one view, thin lines, plain wood edges, nothing else on the walls. |
| [Schibsted Grotesk](https://github.com/schibsted/schibsted-grotesk), Bakken & Bæck for Schibsted | A grotesque drawn in Oslo for a Norwegian newsroom's screens. Open licence, packaged by Fontsource as a variable font from 400 to 900. Its plain, slightly squared shapes suit signage-like titles at a regular weight. |
| [Trafikkalfabetet](https://en.wikipedia.org/wiki/Trafikkalfabetet), Norwegian road sign lettering | Not a font I ship. I take its manner: sturdy, plain, high legibility, wide margins inside the sign, and corners that are barely rounded. That sets the 3 to 6px radius scale. |

## Colour

Five named roles carry the theme in each mode, plus Cody's lamp. The rest are
derived roles the app already needs.

### Light: a winter day

| Name | Hex | Role |
|---|---|---|
| Limewash | `#ECEFF1` | The wall. Cool grey-white with a blue cast, never cream. |
| Snow | `#FAFBFB` | Cards, sheets, inputs. |
| Birch grey | `#CDD3D7` | Lines and borders. |
| Slate | `#1C2731` | Text. |
| Fjord | `#36566F` | Accent. A grey slate blue, low chroma. |
| Lamp | `#D99A45` | Cody tint. |

Derived roles:

| Role | Hex | Note |
|---|---|---|
| sunk | `#E2E6E8` | Toolbars, inactive tabs, tag fill |
| muted text | `#4B5864` | |
| control line | `#7A8792` | Stone. Borders of inputs, the check and checkboxes. 3.6 on Snow, 3.2 on Limewash. |
| accent ink | `#FAFBFB` | Text on Fjord |
| accent soft | `#DCE5EC` | Selected pill, the chore a notification opened |
| cody ink | `#1C2731` | Text on Lamp |
| cody soft | `#F5E7D3` | Small Cody buttons |
| cody text | `#7A4A0E` | Cody text and the spark on light surfaces. Lamp is too light for text. |
| good | `#2E6B52` | Spruce green. The done check. |
| good ink | `#FFFFFF` | The check mark on a done chore |
| bad | `#A3392F` | Errors and the offline banner |
| sky ink | `#1C2731` | Text in the window |
| sky muted | `#38444F` | The intro line in the window. Darker than muted text, so it holds over clouds. |
| birch | `#E3D3B6` | The wood. OKLCH chroma 0.043 against Lamp's 0.125. |
| birch light | `#EFE4CF` | The lit top edge of the sill and the pull |
| sill shadow | `0 2px 4px rgb(28 39 49 / 0.16)` | The sill's shadow on the wall |

### Dark: polar night

| Name | Hex | Role |
|---|---|---|
| Polar night | `#141C24` | The wall. Deep blue-grey, not black. |
| Dusk | `#1B2530` | Cards, sheets, inputs. |
| Ice line | `#2F3D4C` | Lines and borders. |
| Snowlight | `#E3E9EE` | Text. |
| Blue hour | `#94B6D1` | Accent. Pale ice blue. |
| Window | `#E8A94E` | Cody tint. The boathouse window. |

Derived roles:

| Role | Hex | Note |
|---|---|---|
| sunk | `#232F3C` | |
| muted text | `#97A6B3` | |
| control line | `#64768A` | 3.3 on Dusk, 3.7 on Polar night |
| accent ink | `#141C24` | Text on Blue hour |
| accent soft | `#22364A` | |
| cody ink | `#141C24` | |
| cody soft | `#3A2E1E` | |
| cody text | `#E8A94E` | Window is bright enough for text in dark mode |
| good | `#6DBB97` | Lichen green |
| good ink | `#141C24` | Today the check mark is hardcoded `#fff`, which fails at 2.3:1 on Lichen. |
| bad | `#EC8C80` | |
| sky ink | `#E3E9EE` | |
| sky muted | `#B2BFCA` | |
| birch | `#4B3E31` | Smoked birch. Dim, so it reads as wood in a dark room and not as a light. |
| birch light | `#5E4F40` | |
| sill shadow | `0 2px 5px rgb(0 0 0 / 0.45)` | |

## Texture on the wall

The wall gets a limewash texture: long, soft, horizontal brush marks. It is an
inline SVG `feTurbulence` tile, 320px square, with a base frequency of 0.006
across and 0.035 down. A colour matrix turns the noise into Slate at 0 to 6%
opacity in light, and into pale blue-white at 0 to 4% in dark. The tile sits
over the wall colour as a second background layer, so it costs one small image
and no script.

The texture goes on the wall only. Cards, sheets and inputs stay flat, because
text sits on them.

Warm paper's special touch is also an SVG noise grain. The two differ in scale
and direction. Paper grain is fine and even, like fibre. Limewash is about 25
times coarser across than down, so it reads as brush strokes on a wall. Side by
side in the picker they should not look alike. I will check that once Warm
paper exists.

At its darkest spot the texture shifts the wall by about 8%. Muted text on the
darkest spot is 5.4:1 in light and 6.0:1 in dark.

## Type

One family: **Schibsted Grotesk**, from `@fontsource-variable/schibsted-grotesk`
5.3.1, OFL-1.1. One variable file covers 400 to 900. Latin only, about 47 KB.
Nordic loads only the latin subset, upright, 400 to 700.

One family is the honest choice here. A Nordic signboard uses one face in a
few weights. A second face would be decoration.

| Role | Size / line height | Weight | Tracking |
|---|---|---|---|
| Page title, h1 | 36 / 1.1 | 400 | -0.02em |
| Card title, h2 | 18 / 1.3 | 600 | -0.005em |
| Sheet title | 22 / 1.2 | 500 | -0.01em |
| Body | 16 / 1.55 | 400 | 0 |
| Chore title | 17 / 1.35 | 500 | 0 |
| Form label | 14 / 1.4 | 500 | 0 |
| Button | 15 / 1 | 600 | 0.005em |
| Meta and tags | 13 / 1.4 | 400, tags 500 | 0 |

The scale is 13, 14, 16, 18, 22, 36, close to the classical scale in The
Elements of Typographic Style. The page title at regular weight is where the
type does its work. Large, quiet and plain, like a station name on a sign.

## Shape, density and depth

- **Radius by size.** Tags and checkboxes 3px. Inputs, buttons and the check
  4px. Cards and folder tabs 6px. The sheet's top corners 10px. No capsules
  anywhere: pills and tags become small squared labels, like road signs.
- **Density: low.** Chore rows 14px top and bottom, up from 10px. Page gap
  28px, up from 18px. Body line height 1.55. Card padding stays 18px on a
  phone and grows to 22px from 720px wide. At 390px the chore text gets about
  144px beside the check, Start and the details arrow, which is exactly its
  9rem minimum. Wider card padding would push the arrow onto its own line.
- **Shadow: none on cards.** A 1px line frames every pane. Two shadows exist:
  the sill's small shadow on the wall, and the sheet's long shadow,
  `0 -16px 48px rgb(20 28 36 / 0.22)` in light and
  `0 -16px 48px rgb(5 8 12 / 0.55)` in dark.
- **Backdrop** behind a sheet is Slate at 45% in light and black at 55% in dark.

## Motion

Slow and quiet. One easing curve with a long tail and no overshoot.

| Token | Value | Used for |
|---|---|---|
| ease | `cubic-bezier(0.16, 1, 0.3, 1)` | Everything except the sky |
| ease-sky | `cubic-bezier(0.45, 0, 0.55, 1)` | The sky crossfade |
| quick | 280ms | Check fill, pill on and off, tab switch |
| check draw | 420ms | The check mark draws in along its path |
| sheet | 520ms | Sheet rises, backdrop fades in |
| sky | 2400ms | The window crossfading to the next part of the day |

The clouds, sun and moon do not drift. A sky that moves all day costs battery
and pulls the eye from the chores. The sky changes when the part of the day
changes, and the sun and moon step along their arc each time the hook runs.

No entrance animations on page load. No hover lift. Hover changes colour only.

With `prefers-reduced-motion`, the sheet appears in place, the sky changes at
once, and the check fills at once. The check still changes colour, because the
person needs to see the chore is done.

## Special touch: the window

The window covers the status bar and the page title, from the top of the screen
to the sill. Its sky follows the time of day in the family's timezone.

### The four skies

| Family time | Sky | Light | Dark |
|---|---|---|---|
| 06:00 to 10:59 | Morning. A low pale sun at the lower right. Thin stratus streaks lit peach from below. | Air `#D7E2EB` to `#F2E4DC`. Sun `#FFF6E0`. | Air `#18212C` to `#3D3937`, a dawn glow at the horizon. Sun `#F2E6D4`, low. |
| 11:00 to 15:59 | Afternoon. A higher winter sun at the upper right. Two or three fair-weather cumulus clouds. | Air `#BCD4E8` to `#E3EDF4`. Clouds white with a grey-blue underside. | Air `#1A2D42` to `#2A4058`. A pale, dim sun. Slate clouds. |
| 16:00 to 21:59 | Evening, the blue hour. A crescent moon rising at the lower right. One low cloud. | Air `#A9BED7` to `#CAD7E5`. Moon `#F7F5EC`. | Air `#111D33` to `#20334F`. Moon `#E4E6DC`. A few first stars. |
| 22:00 to 05:59 | Night. The moon high at the upper right behind a thin cloud. | Air `#AFBBCA` to `#C8D1DC`, a greyer "lamps off" sky. No stars, because stars on a light sky look wrong. | Air `#121B26` to `#19232F`. Moon and about twenty stars. |

The sun and moon stay in the right-hand part of the window, clear of the title,
the intro line and the page buttons. The clouds may pass behind text. Light
clouds are paler than the air, so they raise the contrast of dark text. Dark
clouds are only slightly lighter than the air.

The gradient runs straight down, from the colour high in the sky to the colour
at the horizon. Every stop is a blue between hue 240 and 262 or a warm dawn
grey. None reaches purple.

### How it works

- **The hook.** The groundwork's special-touch hook reads the hour in the
  family's timezone with
  `Intl.DateTimeFormat(..., { timeZone, hour: "numeric", hourCycle: "h23" })`,
  the same way `server/dates.ts` reads dates. It sets
  `data-daylight="morning|afternoon|evening|night"` on `<html>` and a
  `--daylight-progress` from 0 to 1 through that part of the day. It runs again
  every five minutes and when the app returns to the foreground.
- **The moon phase.** The hook also sets `--moon-phase` from the date, using
  the mean synodic month of 29.53 days from a known new moon. The CSS draws the
  moon as a lit disc with an offset shadow disc, so the crescent grows and
  shrinks with the real moon. This needs no location and no network.
- **The sky itself** lives in `nordic.css`: one SVG data URI per part of the day
  for the clouds, radial gradients for the sun and the moon glow, and a linear
  gradient for the air. They stack as background layers on a `::before` of
  `.page-head` that bleeds to the screen edges and the top. `main` gets
  `overflow-x: clip` so the bleed never causes a sideways scroll. The layout
  does not change. No hex lives in the hook.
- **The sill** is a `::after` on `.page-head` with the birch background.
- **The status bar.** On Android the `theme-color` meta tag takes the top air
  colour, so the sky runs to the top of the phone.

Fixed hours instead of real sunrise and sunset. Real sun times would mean a
location, and the window would sit dark for most of a northern winter. Fixed
hours keep "evening is blue" true all year.

### What the groundwork may not have

Nordic needs five things that may fall outside a theme file.

1. **The family timezone on the client.** Today it lives only in the server's
   `CODY_TIMEZONE` config. `/me` and `/users` do not send it, and `todayHere()`
   in `src/lib/points.ts` uses the phone's own clock. The window needs the
   server to send the timezone, for example in `/me`. Until it does, the hook
   could fall back to the phone's timezone, which is right for anyone at home.
2. **A `theme-color` that changes without a theme change.** The groundwork sets
   `theme-color` per theme and mode. The sky needs it to change with the time
   of day too.
3. **A control line role**, separate from the divider line. See Contrast.
4. **A good ink role** for the check mark.
5. **A sky ink and sky muted role** for text in the window.

If the groundwork lacks any of these, I will ask before adding them.

## Cody tint against the accent and the wood

Lamp and Fjord sit 171 degrees apart in OKLCH hue, amber against blue. Their
OKLab distance is 0.34 in light and 0.18 in dark. In light the luminance
contrast between them is 3.2:1.

In dark the two have almost the same lightness, 1.03:1, because both must be
bright enough for text on polar night. Hue alone separates them there. If the
groundwork's contrast test demands a luminance gap between Cody and the accent,
dark mode fails it and I will raise that rather than dim one of the two.

Birch shares Lamp's hue family but not its strength. Birch has a chroma of
0.043 and Lamp 0.125, so the wood reads beige and the lamp reads amber. In dark
the smoked birch is far darker than Window, 5.0:1. Wood also appears only as
thin edges, never as a filled control.

## Contrast

WCAG 2 ratios. AA needs 4.5 for body text and 3 for large text and icons.

### Light

| Surface | Slate text | Muted text | Fjord accent |
|---|---|---|---|
| Limewash (wall) | 13.1 | 6.3 | 6.7 |
| Limewash, darkest texture | 11.2 | 5.4 | |
| Snow (card) | 14.6 | 7.0 | 7.5 |
| sunk | 12.1 | 5.8 | 6.2 |

Text in the window uses sky ink and sky muted. The worst case for each sky is
the darker of its two air colours or its cloud underside.

| Sky | Sky ink, worst | Sky muted, worst |
|---|---|---|
| Morning | 11.3 | 7.4 |
| Afternoon | 9.9 | 6.5 |
| Evening | 8.0 | 5.2 |
| Night | 7.8 | 5.1 |

Pairs: accent ink on Fjord 7.5. Cody ink on Lamp 6.3. Cody text on cody soft
6.1. Fjord on accent soft 6.1. Spruce on Snow 6.1. White on Spruce 6.3. Bad on
Snow 6.4.

### Dark

| Surface | Snowlight text | Muted text | Blue hour accent | Window |
|---|---|---|---|---|
| Polar night (wall) | 14.1 | 6.9 | 8.1 | 8.4 |
| Polar night, lightest texture | 12.2 | 6.0 | | |
| Dusk (card) | 12.7 | 6.2 | 7.3 | 7.6 |
| sunk | 11.1 | 5.5 | 6.4 | 6.6 |

| Sky | Sky ink, worst | Sky muted, worst |
|---|---|---|
| Morning | 8.3 | 5.4 |
| Afternoon | 7.9 | 5.2 |
| Evening | 9.0 | 5.9 |
| Night | 10.2 | 6.6 |

Pairs: accent ink on Blue hour 8.1. Cody ink on Window 8.4. Window on cody soft
6.4. Blue hour on accent soft 5.8. Lichen on Dusk 6.8. Good ink on Lichen 7.5.
Bad on Dusk 6.4.

Lines sit at 1.4 to 1.5 against their surface. They are dividers, not
controls, so WCAG sets no minimum. Controls are different. WCAG 1.4.11 asks
3:1 for the edge of an input or a checkbox, so those use the control line.
Today's app draws inputs and the check with the divider colour, which fails
that rule in every mode. The focus ring is 2px of the accent.

## Checked against the ban list

| Ban | Nordic |
|---|---|
| Cream background with terracotta | Clear. Limewash is blue-grey. The morning horizon `#F2E4DC` is a pale peach at chroma 0.019, inside the sky only. I first had `#F3F1EE` as a flat morning tint and changed it, because it sat next to the banned `#F4F1EA`. |
| Near-black with one acid accent | Clear. Polar night is `#141C24`, blue-grey. The accent is pale ice blue. |
| Broadsheet layout | Clear. Radius is small but not zero. No rules between sections. Low density. |
| One radius and one soft grey shadow on every card | Clear. Four radius sizes. No card shadows. The two shadows are slate-tinted and belong to the sill and the sheet. |
| Purple or blue-to-purple gradients, gradient text, gradient buttons | The sky is a gradient, on purpose, because the family asked for a realistic sky. It runs blue to paler blue, or dark blue to a warm dawn grey. I moved the dark dawn from `#3A383E` to `#3D3937` because its hue sat at 301, on the purple side, even at near-zero chroma. No gradient touches text or a button. |
| Caps labels, middle dots, arrows on buttons | Clear in the theme. The app's existing `Paid · again Thu` chip text is copy, not theme. |
| Monospace data labels | Clear. |
| Inter, Roboto, system-ui as the only face, or Space Grotesk | Clear. Schibsted Grotesk. |
| Fade-and-slide-up, hover lift, bounce | Clear. No entrances, no lift, no overshoot, no drifting clouds. |
| Emoji or sparkle icons | Clear. The sun, moon and stars are drawn shapes in the window, not icons. The Cody spark is the only icon added. |

## What I would have made with no brief, and what changed

I asked myself for "a Nordic theme" with nothing else. The answer: off-white
`#F7F7F5` with a warm oatmeal tint, charcoal text, a dusty sage or dusty blue
accent, Inter or DM Sans, bold headings, 12px radius on everything, a soft grey
shadow under every card, and the existing purple Cody tint. That is "Scandi
interior catalogue", and it would look like every other generated page.

What I changed:

- **No oatmeal or beige walls.** The greys carry a blue cast, because the brief
  is winter, slate and fjord, not a furniture shop. The one beige is birch, and
  it stays to three thin edges.
- **Cody is amber, not purple.** Purple sits on the ban list and is the
  generated default. Amber comes from the polar night photos and is the lit
  lamp in the room, so a Cody button stands out without a second loud colour.
- **Regular-weight titles.** The default is a bold heading. A 36px title at
  400 reads like a sign and leaves the window to carry the page top.
- **Small radius by size, no card shadows.** The default is one 12px radius and
  one shadow. Road signs and window frames gave 3 to 6px and thin lines.
- **No capsule pills.** Even the check is a pane, not a circle.
- **A real window, not a wash.** My first idea in revision 1 was a soft
  gradient band. A gradient used as decoration is a generated-page tell. In
  revision 2 the gradient is the air in a drawn sky, with a sun or moon, clouds
  and a sill, so it depicts something. A default generator would not draw it.
- **Texture with a direction.** The default texture is fine even noise, which
  is also Warm paper's. Limewash brush marks are coarse and horizontal.

## Against the other five themes

- **Warm paper** also has a blue accent, ballpoint blue, and an SVG grain.
  Fjord is grey and low chroma where ballpoint is saturated, and limewash is
  coarse and horizontal where paper grain is fine. I will compare both in the
  picker once Warm paper exists.
- **Ink** shares the restraint but uses rules and zero radius. Nordic has no
  rules between sections and keeps small radii.
- **Garden** owns green and the outdoors at ground level. Nordic uses green only
  for the done check, and looks up at the sky rather than down at beds.
- **Sunny** owns bright sky blue and yellow. Nordic's blues are greyed, its sun
  is pale, and its amber is only on Cody.
- **Pastel** owns tilt and play. Nordic has none.
