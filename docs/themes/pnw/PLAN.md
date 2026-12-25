# Rainier, Orcas Island and Bainbridge

Three themes for Cody, each from one of three pictures Dominic sent. They are one family:
one paper process, one set of scenes, one light. The code they share is in
`app/src/themes/pnw/`. Rainier is the default.

## What Dominic decided

- One theme for each picture. The pictures are someone else's work. They are not in this
  repo, and nothing here is traced from them.
- "A scene at the top would be nice, but incorporate what is in those pictures and the
  general theme and feeling they portray and bring it into the rest of the UI/UX
  experience. That is what is missing so far."
- Style: "Poster plus maps, make sure it ties together and everything gives off a
  Washington State/PNW feel."
- Motion: "Follow the time of day as well as always moving." A finished chore gets its
  own moment.
- Color: "Stay true to the theme images, but if that's not specific enough, calm pages
  and bold accents."
- Less scrolling. So only Summary has the scene, and it takes 102 pixels on a phone.
- The names come from Washington State.
- On 2026-12-23, about a flat first version: "These do not have enough texture to then like
  the images I gave you. Those almost have a traditional Japanese paper feel/art style to
  them. Recreate this as best you can." So every picture was made again, and the paper went
  into the whole interface.
- On 2026-12-23, about the printed version: it is approved, and Rainier is the default.
- Warm paper, Ink, Garden, Nordic, Sunny and Pastel retire in the same release.
- On 2026-12-24, about the redesigned pages: "I'd like some more animations, the art portions of
  the app look good, but they could use some more animations, also the part of the page that
  contain actual UI end up a bit flat and boring in comparison. If there was some tasteful way
  to bring more art throughout the whole page instead of just the top and the bottom that would
  be great. Obviously the UI itself still needs to be readable." So one tall picture hangs
  behind every page, and "only Summary has the scene" above no longer holds. Movement is
  "alive, but calm", and lists stay still.

## The three

| | Rainier | Orcas Island | Bainbridge |
|---|---|---|---|
| Id | `rainier` | `orcas-island` | `bainbridge` |
| Named after | The mountain | The largest of the San Juan Islands | The island across the Sound from Seattle, and its ferry |
| In a sentence | A trail map, and your list is the trail | A chart of the islands | The evening boat |
| Type | Signika | Piazzolla, with headings in italic as charts name water | Barlow Semi Condensed |
| Light page | Kraft paper | Pale chart water | Cream |
| Dark page | Forest at night | Under the surface | Dusk on the water |
| Bold accent | Rust sun | Kelp gold | Madrona rust |
| Scene on Summary | The mountain, the firs and the sun | The golden Sound, the islands, and orcas | The Olympics, the ferry and a madrona |
| Card | A map sheet with a routed sign for a title | Land on a chart, with depth lines around it | Painted steel. A dotted route runs from the title |
| Check | A trail blaze | A sand dollar. Its petals fill in | A life ring. The middle fills |
| Rows | A dashed trail joins the blazes, and goes solid as you finish | A swell line between rows | Broken lane paint between rows |
| Main button | A trail sign with a pointed end | A gold float with an inner ring | A steel plate with two bolts |
| Bottom bar | A row of firs. A blaze marks the page | A brushed edge. A float bobs over the page | A brushed edge. A ramp stripe marks the page |
| Cody's button | The sun | The lamp | A porthole |
| Sheet | Torn kraft paper | A torn chart | A torn edge under a stripe |
| Nothing left on a list | The mountain in an alpine lake, with lupine | Under the water, with kelp, salmon and sea stars | The landing, with the ferry at rest and a gull on a piling |
| Chore done | The trail draws under the row, and the sun comes up behind the check | An orca leaps along the row | A ferry crosses, and its wake runs under the name |

The tags on a chore row become one sentence with commas. A person's color and a calendar's
color stay as they are.

## The paper and the ink

| In the pictures | In the themes |
|---|---|
| Fine fibers over everything | Each theme has its own paper, on every page, bar, sheet, button and card. Rainier has wood grain running down, Orcas Island a linen weave, Bainbridge laid lines across |
| Ink that didn't take evenly | Soft darker patches on every surface, and specks in the sun and Cody's button |
| Ragged, hand-cut edges | Signs, buttons, cards, sheets and the bar have rough edges, and the checks wobble a little |
| Soft gradations | The sky, and the bar. The scene runs out into the paper in dry strokes, with no hard edge under it |
| Muted, warm color | The palettes, and one set of inks for each part of the day |

A surface is a stack of backgrounds: its color, the uneven ink, the paper, then its color
again, partly clear. `--pnw-hush` says how much of the color goes back over the fibers, so
words stay easy to read.

A mask cuts the ragged edges, and always on a layer behind the words. It is a small image,
not an SVG filter, because a filter is slow on a long page. Buttons and signs use a
`clip-path` instead, because a mask shows hairline seams on something that small.

An image model on Dominic's computer painted the land, water, clouds, plants and animals.
[PROMPTS.md](PROMPTS.md) has the model, its license, and every prompt and seed. It never saw
the pictures. [paper.py](paper.py) makes the paper, the ink and the edges from numbers.

## Light and motion

- `light.ts` works out the sun's height over Puget Sound from the date and the clock. It
  never asks the phone for its place, and it doesn't need the family's time zone. It mixes
  dawn, day, dusk and night, every five minutes.
- Each layer is one image. `print.ts` gives it the inks for the hour, on the phone. It
  changes the color under the grain and leaves the grain alone.
- Between dusk and night the colors pass through plum. A straight mix went gray.
- The hour changes only the scene, and the status bar over it. The person's Light or Dark
  still decides the page. In dark mode the scene's colors move a seventh of the way to the
  page.
- **Move a box, never the picture in it.** Chrome moves a `<div>` without any work on the
  page. An `<svg>` with the same animation cost a style pass on every frame.
- The scene fades in once every layer is printed and the soft edge under it is here. It stops
  moving when it has scrolled away, when the page is hidden, and when the device asks for less
  motion. Then the ferry, the orcas and the gull stand still in view.

## What it weighs

In kilobytes, sent once.

| | Rainier | Orcas Island | Bainbridge |
|---|---|---|---|
| Paper, ink and edges | 47 | 50 | 44 |
| The scene | 174 | 249 | 301 |
| The picture for an empty list | 159 | 219 | 111 |
| **All art** | **380** | **518** | **456** |
| Fonts, for English | 42 | 65 | 91 |

The pictures load only while their theme is on. The page and its scene come first. Three
seconds later the rest of that theme's pictures load, so the one for a finished evening is
there if the connection drops. The server lets a phone keep every file whose name comes from
its contents, so the next visit doesn't ask for them again. On a slow connection, 1.6
megabits a second, the first visit shows words after 5.5 seconds and the scene after 6.3. The
next visit shows words after 0.4 seconds and the scene after 0.6. The service worker still caches nothing. Cody says it isn't reachable
and never shows old chores.

## Files

| File | What it is |
|---|---|
| `app/src/themes/rainier.css`, `orcas-island.css`, `bainbridge.css` | The tokens, and what only that theme draws |
| `app/src/themes/pnw/pnw.css` | What all three share: paper, edges, scenes, motion |
| `app/src/themes/pnw/light.ts` | The light by the hour |
| `app/src/themes/pnw/print.ts` | The inks by the hour, and printing a layer with them |
| `app/src/themes/pnw/Scene.tsx` | Where each layer stands, on a phone and on a desktop |
| `app/src/themes/pnw/pnw.tsx` | The three touches: `Ambient`, `DoneMark` and `Rest` |
| `app/src/themes/pnw/art/` | The layers and the paper |

The scenes of the three share a stylesheet, so its rules start with
`html:where([data-theme="rainier"], …)`. That is weaker than a theme's own
`html[data-theme="rainier"]`, so a theme file always wins.
