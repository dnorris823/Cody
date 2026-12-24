# Three Pacific Northwest themes

Wonderland, Haro Strait and Rich Passage. Each comes from one of Dominic's three
pictures. They are finished in the [mock](../../redesign/README.md), and there is a theme
file for each that works on today's Summary. Nothing in `app/` has changed. They wait for
Dominic's yes.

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
- He scrolls too much. So only the first page has the scene, and it is 98 pixels tall on
  a phone. Other pages have a slim edge of it or nothing.
- When they ship, Warm paper, Ink, Garden, Nordic, Sunny and Pastel retire in the same
  release. Both Jet Age and both Black Mesa themes stay.

## The three

| | Wonderland | Haro Strait | Rich Passage |
|---|---|---|---|
| Id | `wonderland` | `haro-strait` | `rich-passage` |
| Named after | The trail around Mount Rainier | The strait west of San Juan Island | The narrows the ferry takes west of Seattle |
| His picture | Red sun over the mountain | Golden Sound, cut at the waterline | Ferry at sunset |
| In a sentence | A trail map, and your list is the trail | A chart cut at the waterline, with what's coming under the water | The evening boat, and the week is its route |
| Type | Signika | Piazzolla, with headings in italic as charts name water | Barlow Semi Condensed |
| Light page | Kraft paper, over a sage green map | Pale chart water, over deep blue | Cream, over pale teal |
| Dark page | Forest at night | Under the surface | Dusk on the water |
| Bold accent | Rust sun | Kelp gold | Madrona rust |

### Every part of the interface

| Piece | Wonderland | Haro Strait | Rich Passage |
|---|---|---|---|
| Line of days | A ridge. Fuller days are higher, and the busiest get snow | The waterline. Fuller days are deeper | A route with seven stops. Cars wait at each, one for 15 minutes |
| The chosen day | The sun comes up behind the ridge there | An orca's fin | The ferry sails there |
| Check | A trail blaze | A sand dollar. Its petals fill in | A life ring. The middle fills |
| Rows | A dashed trail joins the blazes, and goes solid as you finish | A swell line between rows | Broken lane paint between rows |
| Your time | A routed wooden sign | A chart's depth rings | A painted placard |
| Main button | A trail sign with a pointed end | A gold float with an inner ring | A steel plate with two bolts |
| Bottom bar | A line of firs. A blaze marks the page | A swell. A float bobs over the page | Water. A ramp stripe marks the page |
| Sheet | Its top edge is a ridge | Its top edge is the waterline | Its top edge is the ramp's stripe |
| Cody's button | The sun | The lamp | A porthole |
| Chat | Lined pages of a trail register | Deeper water as you read down | A cabin window |
| Progress | An elevation profile that fills | A chart's scale bar | A route with a stop at each end |
| End of the page | Contour lines, and a trail to the top | Kelp and salmon | Pilings, a gull and madrona |
| Evening finished, or a list with nothing in it | The mountain in a tarn, with a cairn | The lighthouse, orcas and kelp | The ferry at rest |
| Chore done | The trail draws under the row, and the sun comes up behind the check | An orca leaps along the row | A ferry crosses, and its wake runs under the name |
| Card, in today's app | A map sheet with a routed sign for a title | Land on a chart, with depth lines around it | Painted steel. A dotted route runs from the title |

Tags on a chore row become one sentence with commas. The names of calendars and people
keep their own colors.

## Light and motion

- `src/light.ts` works out the sun's height over Puget Sound from the date and the clock.
  It never asks the phone for its place. It mixes dawn, day, dusk and night.
- The time of day changes only the scene. The person's light or dark setting still decides
  the page. In dark mode the scene's colors move a seventh of the way to the page.
- The lowest layer of the scene is the page's own color, so the two join on a ridge or a
  shore. The date over the sky is dark or pale, whichever reads better at that hour.
- **Move a box, never the picture in it.** Chrome moves a `<div>` without any work on the
  page. An `<svg>` with the same animation costs a style pass on every frame. With boxes,
  a still page does 0 style passes a second. With pictures it did about 170.
- With the processor slowed six times, the page keeps its full frame rate while it
  scrolls. Finishing a chore or opening a sheet takes one to four slow frames.
- The scene stops when it has scrolled away, when the page is hidden, and when the device
  asks for less motion.

## Palettes

[docs/redesign/src/themes.js](../../redesign/src/themes.js) has all of them. `make.mjs`
turns them into the tokens `app/DESIGN.md` asks for.
[contrast.mjs](../../redesign/measure/contrast.mjs) checks them. Every text pair reaches
4.5 to 1 in all six. The date over the sky is 24 pixels tall and never drops under 3.9.

## Files

| File | What it is |
|---|---|
| `wonderland.css`, `haro-strait.css`, `rich-passage.css` | The theme files for today's app. `make.mjs` writes them |
| `details/` | The rules for each theme, and the ones all three share |
| `src/light.ts` | The light by the hour |
| `src/draw.ts` | Mountains, firs, clouds, ferry, kelp, salmon, orcas, madrona |
| `src/art.js` | The scenes, the line of days, the edges, the checks, the finished-chore moments |

## What building them needs

1. Check the theme files on every page of today's app. Only Summary has been looked at.
2. Move `src/` into `app/src/themes/`, and add the three registry entries with `Ambient`,
   `DoneMark` and `greeting`.
3. Add the three fonts as packages. All three are under the Open Font License.
4. Retire the six themes in the same release. Map their ids to the new default, so nobody's
   saved setting breaks the app.
5. Run the app's theme tests.

## Open questions

For Dominic: whether the names are right, and which theme is the default. I'd pick
Wonderland. It is the calmest in both light and dark, and the line of days reads as a
ridge at a glance.
