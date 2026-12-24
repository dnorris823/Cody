# Three Pacific Northwest themes

Rainier, Orcas Island and Bainbridge. Each comes from one of Dominic's three pictures. They
are finished in the [mock](../../redesign/README.md), and there is a theme file for each
that works on today's Summary. Nothing in `app/` has changed. The art waits for Dominic's
look.

## What Dominic decided

- These become three official Cody themes, whatever happens with the layout. They build
  before the layout does, on today's app.
- One theme for each picture. The pictures are someone else's work, so they are not in
  this repo, and nothing here is traced from them.
- "A scene at the top would be nice, but incorporate what is in those pictures and the
  general theme and feeling they portray and bring it into the rest of the UI/UX
  experience. That is what is missing so far."
- Style: "Poster plus maps, make sure it ties together and everything gives off a
  Washington State/PNW feel."
- Motion: "Follow the time of day as well as always moving." A finished chore gets its
  own moment.
- Color: "Stay true to the theme images, but if that's not specific enough, calm pages
  and bold accents."
- He scrolls too much. So only the first page has the scene, and it takes 102 pixels on a
  phone. Other pages have a slim edge of it or nothing.
- The names come from Washington State.
- On December 23, 2026, about the flat version: "These do not have enough texture to then
  like the images I gave you. Those almost have a traditional Japanese paper feel/art style
  to them. Recreate this as best you can." So every picture was made again, and the paper
  went into the whole interface.
- When they ship, Warm paper, Ink, Garden, Nordic, Sunny and Pastel retire in the same
  release. Both Jet Age and both Black Mesa themes stay.

## The three

| | Rainier | Orcas Island | Bainbridge |
|---|---|---|---|
| Id | `rainier` | `orcas-island` | `bainbridge` |
| Named after | The mountain | The largest of the San Juan Islands | The island across the Sound from Seattle, and its ferry |
| His picture | Red sun over the mountain | Golden Sound, cut at the waterline | Ferry at sunset |
| In a sentence | A trail map, and your list is the trail | A chart cut at the waterline, with what's coming under the water | The evening boat, and the week is its route |
| Type | Signika | Piazzolla, with headings in italic as charts name water | Barlow Semi Condensed |
| Light page | Kraft paper, over a sage green map | Pale chart water, over deep blue | Cream, over pale teal |
| Dark page | Forest at night | Under the surface | Dusk on the water |
| Bold accent | Rust sun | Kelp gold | Madrona rust |

### Every part of the interface

| Piece | Rainier | Orcas Island | Bainbridge |
|---|---|---|---|
| Line of days | A ridge. Fuller days are higher, and the busiest get snow | The waterline. Fuller days are deeper | A route with seven stops. Cars wait at each, one for 15 minutes |
| The chosen day | The sun comes up behind the ridge there | An orca's fin | The ferry sails there |
| Check | A trail blaze | A sand dollar. Its petals fill in | A life ring. The middle fills |
| Rows | A dashed trail joins the blazes, and goes solid as you finish | A swell line between rows | Broken lane paint between rows |
| Your time | A routed wooden sign | A chart's depth rings | A painted placard |
| Main button | A trail sign with a pointed end | A gold float with an inner ring | A steel plate with two bolts |
| Bottom bar | A row of firs. A blaze marks the page | A brushed edge. A float bobs over the page | A brushed edge. A ramp stripe marks the page |
| Sheet | A torn sheet of kraft paper | A torn chart | A torn edge under the ramp's stripe |
| Cody's button | The sun | The lamp | A porthole |
| Chat | Lined pages of a trail register | Deeper water as you read down | A cabin window |
| Progress | An elevation profile that fills | A chart's scale bar | A route with a stop at each end |
| End of the page | Ferns and huckleberries on a mossy log | Kelp and salmon | Madrona and a gull |
| Evening finished, or a list with nothing in it | The mountain in an alpine lake, with lupine | Under the water, with kelp, salmon and sea stars | The landing at night, with the ferry at rest and a gull on a piling |
| Chore done | The trail draws under the row, and the sun comes up behind the check | An orca leaps along the row | A ferry crosses, and its wake runs under the name |
| Card, in today's app | A map sheet with a routed sign for a title | Land on a chart, with depth lines around it | Painted steel. A dotted route runs from the title |

Tags on a chore row become one sentence with commas. The names of calendars and people
keep their own colors.

## The paper and the ink

What I took from his pictures, and where it went.

| In his pictures | In the themes |
|---|---|
| Fine fibers over everything | Each theme has its own paper, on every page, bar, sheet, button and card. Rainier has wood grain running down, Orcas Island a linen weave, Bainbridge laid lines across |
| Ink that didn't take evenly | Soft darker patches on every surface, and specks in the sun, Cody's button and the week's marks |
| Ragged, hand-cut edges | Checks wobble a little. Signs, buttons, cards, sheets, the bar and the line of days have rough edges |
| Soft gradations | The sky, the top of the days ahead, and the bar. The scene runs out into the paper in dry strokes, with no hard edge under it |
| Muted, warm color | The palettes, and one set of inks for each phase of the day |

- **Words stay readable.** The color of the surface is laid back over the fibers, 34% to
  74% by surface. The quiet text went a step darker in the light versions.
  [paper.mjs](../../redesign/measure/paper.mjs) draws the mock and today's Summary with and
  without their words and reads the pixels behind each one. Every text reaches 4.5 to 1 on
  the printed paper, and the date 3 to 1, also with the clouds at both ends of their way.
- **Rough edges never touch words.** The filter that cuts them is on a layer behind the
  text. The checks are drawn uneven, so they cost nothing.
- **Where the pictures came from.** An image model on Dominic's computer painted the land,
  water, clouds, plants and animals. [art/PROMPTS.md](art/PROMPTS.md) has the model, its
  license, and every prompt and seed. His pictures were not given to it.
  [art/paper.py](art/paper.py) makes the paper, ink and edges from numbers.

### Sizes

In kilobytes. In the app a theme's files load only when somebody uses it, and the phone
keeps them, so they work offline.

| | Rainier | Orcas Island | Bainbridge |
|---|---|---|---|
| Paper, ink and edges | 75 | 72 | 72 |
| The scene at the top | 110 | 194 | 282 |
| The finished evening and the foot of the page | 183 | 231 | 88 |
| **All art** | **368** | **497** | **442** |
| Fonts | 41 | 83 | 89 |

## Light and motion

- `src/light.ts` works out the sun's height over Puget Sound from the date and the clock.
  It never asks the phone for its place. It mixes dawn, day, dusk and night.
- Each layer is one image. `src/print.js` gives it the inks for the hour, in the browser.
  It changes the color under the grain and leaves the grain alone. With the processor
  slowed six times, all of a page's layers take 150 to 260 milliseconds together.
- Between dusk and night the colors pass through plum. A straight mix went gray.
- The time of day changes only the scene. The person's light or dark setting still decides
  the page. In dark mode the scene's colors move a seventh of the way to the page.
- The paper lies still over the scene, and the ink moves under it. The date over the sky is
  dark or pale, whichever reads better at that hour.
- **Move a box, never the picture in it.** Chrome moves a `<div>` without any work on the
  page. An `<svg>` with the same animation costs a style pass on every frame. With boxes,
  a still page does 0 style passes a second. With pictures it did about 170.
- With the processor slowed six times, the page keeps its full frame rate while it
  scrolls. Finishing a chore or opening a sheet takes one to three slow frames.
- The scene stops when it has scrolled away, when the page is hidden, and when the device
  asks for less motion.

## Palettes

[docs/redesign/src/themes.js](../../redesign/src/themes.js) has all of them. `make.mjs`
turns them into the tokens `app/DESIGN.md` asks for.
[contrast.mjs](../../redesign/measure/contrast.mjs) checks the flat colors, and every text
pair reaches 4.5 to 1 in all six.

## Files

| File | What it is |
|---|---|
| `rainier.css`, `orcas-island.css`, `bainbridge.css` | The theme files for today's app. `make.mjs` writes them |
| `details/` | The rules for each theme, and the ones all three share |
| `src/light.ts` | The light by the hour |
| `src/print.js` | The inks by the hour, and printing a layer with them |
| `src/draw.ts` | Two helpers for the parts drawn from numbers |
| `src/art.js` | Where each layer stands, the line of days, the checks, the finished-chore moments |
| `art/` | The layers, the paper, [how they were made](art/PROMPTS.md) and the paper's own script |

## What building them needs

1. Check the theme files on every page of today's app. Only Summary has been looked at.
2. Move `src/` and `art/` into `app/src/themes/`, and add the three registry entries with
   `Ambient`, `DoneMark` and `greeting`. `Ambient` also brings the `#pnw-cut` filter. The
   offline cache has to pick up the art of the theme in use.
3. Add the three fonts as packages. All three are under the Open Font License.
4. Retire the six themes in the same release. Map their ids to the new default, so nobody's
   saved setting breaks the app.
5. Run the app's theme tests.

## Open question

For Dominic: which theme is the default. I'd pick Rainier. It is the calmest in both light
and dark, and the line of days reads as a ridge at a glance.
