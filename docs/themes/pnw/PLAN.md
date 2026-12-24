# Three Pacific Northwest themes

Paused on 23 December 2026. Dominic wants research on other chore, to-do, calendar
and productivity apps before another mock. The mock carries on from here when that
arrives. Nothing in `app/` has changed. His private page still shows the first
version, with the Warm paper look.

## What Dominic decided

- These become three official Cody themes, whatever happens with the layout. They
  build before the layout does, on today's app.
- One theme for each of his three pictures. The pictures are someone else's work, so
  they are not in this repo, and nothing here is traced from them.
- "A scene at the top would be nice, but incorporate what is in those pictures and
  the general theme and feeling they portray and bring it into the rest of the UI/UX
  experience. That is what is missing so far."
- Style: "Poster plus maps, make sure it ties together and everything gives off a
  Washington State/PNW feel." Poster scenes for the artwork. Topographic lines, chart
  soundings and trail or route markings for the lists and controls, with real jobs.
- Motion: "Follow the time of day as well as always moving." A finished chore gets
  its own moment.
- Color: "Stay true to the theme images, but if that's not specific enough, calm
  pages and bold accents."
- He scrolls too much, and the first look distracted him. Motion stays in the scene,
  slow, and never behind or beside words he is reading.
- When they ship, Warm paper, Ink, Garden, Nordic, Sunny and Pastel retire in the
  same release. Both Jet Age and both Black Mesa themes stay.

## The three

Names are proposals. Dominic hasn't seen them.

| | Wonderland | Haro Strait | Rich Passage |
|---|---|---|---|
| Id | `wonderland` | `haro-strait` | `rich-passage` |
| Named after | The trail around Mount Rainier | The strait west of San Juan Island | The narrows the ferry takes west of Seattle |
| His picture | Red sun over the mountain | Golden Sound, cut at the waterline | Ferry at sunset |
| In a sentence | A trail map of the mountain, and your list is the trail | A nautical chart, and a day's depth is its load | The evening boat, and its place on the route shows how far you've got |
| Subject | Volcano, old forest, trail, mist, a raven | Lighthouse, orcas, bull kelp, salmon | Ferry, lit peaks, madrona, pilings, gulls |
| Map language | Topographic lines, routed signs, blazes | Soundings, depth lines, tide, chart magenta | Route line and terminals, deck lane paint |
| Type | Signika | Piazzolla, with water names in italic | Barlow Semi Condensed |
| Light page | Map paper and fir green | Pale chart water, with buff cards as land | Overcast grey and deep teal |
| Dark page | Forest at night | Under the surface | Dusk on the water |
| Bold accent | Rust sun | Kelp gold | Madrona rust |

### The rest of the interface

| Piece | Wonderland | Haro Strait | Rich Passage |
|---|---|---|---|
| Check | A diamond trail blaze | A sand dollar. Its petals fill in | A life ring. The middle fills |
| Rows | A dashed trail joins the checks, and goes solid as you finish | A swell line under each row | Broken lane paint under each row |
| Cards | A map sheet with a brown routed sign for a title | Land on a chart, with depth lines around it as rings of shadow | Painted steel. A dotted route runs from the title to its count |
| Progress | An elevation profile that fills from the left | A tide gauge, or a chart's scale bar | A ferry on a line between two terminals |
| Bottom bar | A line of firs. A blaze marks the page | A swell. A float marks the page | Water. A ferry marks the page |
| Sheet | Its top edge is a ridge | Its top edge is the waterline | Its top edge is the ramp's stripe |
| Empty list | A cairn by a tarn | A seal on a rock | A gull on a piling |
| Chat | A trail register. Cody's button is the sun | Deeper water as you read down. Cody's button is the lamp | A cabin window at night. Cody's button is a porthole |
| Chore done | The trail draws under the row, and the sun comes up behind the check | An orca leaps along the row | A ferry crosses the row, and its wake strikes the name |

Tags on a chore row become one sentence with commas. That is easier to read, and it
makes today's rows shorter. Someone should be able to name the theme from one cropped
row.

## Light and motion

- `src/light.ts` works out the sun's height over Puget Sound from the date and the
  clock. It never asks the phone for its place. It mixes dawn, day, dusk and night.
- The time of day changes only the scene. The person's light or dark setting still
  decides the page. A night scene sits on a light page, and its lowest layer is the
  page's own color, so the two join on a ridge or a shore.
- In dark mode the scene's colors move about a fifth of the way to the page.
- Each moving thing is an element of its own, and only its `transform` or `opacity`
  changes. The browser can then move it without redrawing the page.
- It stops when the scene has scrolled away, when the page is hidden, and when the
  device asks for less motion.
- Planned height: about 84 pixels on a phone and 132 on a computer. Today's marble
  edge and padding take 42, so a phone page loses about 40 pixels. Shorter rows
  should win that back. This is not measured yet.

## Palettes

`docs/redesign/src/looks.js` has a first full set for each, light and dark, under the
older names Cascade, Sound and Madrona. `docs/redesign/measure/contrast.mjs` checks
them. Every text pair reaches 4.5 to 1, Cody sits at least 0.15 from the accent, and
initials are dark ink, because white on the two people's colors failed. Two things
still change: Haro Strait's light page goes from buff to chart water, and the names
become the ones in the app's token contract.

## How the preview should work

1. Copy `app/` from `main` to a scratch folder, and add the themes to it through the
   real contract: one CSS file each, a registry entry, and the `Ambient`, `DoneMark`
   and `greeting` touches. Jet Age already hangs a live scene on `.shell` this way.
2. Record the API's answers for the invented household in
   `docs/redesign/src/household.js`, and answer `fetch` from the recording. The page
   then shows the real app, with nothing behind it.
3. Put that and the Days mock in frames on the private page, with controls for the
   theme, the hour, light or dark, and finishing a chore.
4. Run the app's own theme tests on the three.

## Where the code is

| File | State |
|---|---|
| `src/light.ts` | Works. Checked at ten hours on April 13 and once in December |
| `src/draw.ts` | Loads. Mountains, firs, ferry, kelp, salmon and madrona were checked by eye. The orca, bird, lighthouse and pilings were never drawn on screen |
| The scenes, the theme CSS, the done marks | Not started |
| `docs/redesign/` | A second draft of the mocks: the three first looks on all three layouts, Days with the mirrored week, the search box, Tell Cody and the check page. Walked through by script, phone and computer. Two checks failed, and both look for things I took out or renamed on purpose. Not measured again. Nobody has looked at the computer layouts, Tell Cody, the check page or a finished evening in the new looks |

The numbers in `docs/redesign/README.md` are still the first version's.

## Open questions

For Dominic, once there is something to look at:

1. Are the three names right? Which theme is the default? I lean to Wonderland.
2. Which layout does he want? He hasn't chosen.
3. How should lateness show? The mocks say "since Mon" on your own chores and nothing
   on the other person's.
4. Should a plan's task join the evening list once it is due? The mocks do that.
5. Should "now" mean due by tonight? The mocks do that.

The line about evening the split is out of the mocks, as the orchestrator suggested.

For me: whether a scene on every page is right, or only on Summary, now that he says
he scrolls too much.
