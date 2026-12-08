# Jet Age theme: design plan

Part of [Six themes, each with light and dark](https://github.com/dnorris823/Cody/issues/150). This is a wildcard theme. It is a plan and a mock only. Nothing here is built into the app yet.

The house is a small airline in the jet age, around 1958 to 1965. Light mode is the terminal at noon: white concrete curving overhead, sky through tall glass, one warm signal red. Dark mode is a night flight: deep navy, the runway lit at the horizon, the departures board glowing.

The one bold thing is the departures board. Summary's "Yours tonight" is a split-flap board, and every chore on it is a flight with a gate and a status. Around it, the app stays calm and white. The board is what a person sees when they open Cody in the evening, so the bold part and the useful part are the same thing.

The mock is [jet-age-mock.html](jet-age-mock.html). Open it in a browser. It loads the app's own `styles.css`, so every phone shows real component markup under the theme CSS. Each phone is a 390 by 844 page. Tap a window to mark a chore done.

## Who it is for

A first wildcard, Sampler, was rejected because two adults would not use it every day. So every choice here passes one test: would two busy adults enjoy opening this every evening for a year? The theme gets its grin from the subject, not from decoration on every screen:

- The board is the most useful screen and the most fun one.
- The jokes are small and hidden: the flight deck greeting, the seat-belt sign, the captain in chat.
- Motion happens only when a person does something. The board flips when a status changes, the stub tears when a chore is done, and the jet flies at a celebration. Nothing moves on open.

## Theme id

`jet-age`. The picker label is "Jet Age".

## References

All art in the theme is drawn from scratch in SVG and CSS. No real airline mark, livery or wordmark is used.

| Reference | What I take from it |
|---|---|
| [TWA Flight Center](https://en.wikipedia.org/wiki/TWA_Flight_Center), Wikipedia, and [the restoration of its interiors](https://metropolismag.com/projects/twa-flight-center-hotel-interiors/), Metropolis | Saarinen's white concrete shell over tall slanted glass, and the sunken lounge's red seating. I take the view from under the roof for the top of every page, the red for the airline, and large soft radii on big shapes. |
| [Split-flap display](https://en.wikipedia.org/wiki/Split-flap_display), Wikipedia, and [Solari di Udine](https://en.wikipedia.org/wiki/Solari_di_Udine) | Black flaps with white letters, a seam through the middle of each flap, and destination names printed on one whole flap rather than letter by letter. I take one flap per chore title, a seam on every line, and a coloured status flap. |
| [Pan Am timetables, 1958 to 1961](https://sites.northwestern.edu/transportationdesign/pan-am), Northwestern University Transportation Library | The first jet timetables were plain printed lists with a strong blue and generous rules. I take the calm white list for the Chores page and the Clipper blue accent. I do not take the globe mark. |
| [Airline luggage labels](https://collection.sfomuseum.org/id/1762888755/), SFO Museum | Labels were small posters: an oval or roundel, a thick coloured border, a short line of lettering. I take the red oval label that slaps onto the case in the celebration. |
| [Safety information cards](https://wahsonline.com/?p=5780), World Airline Historical Society | Jet-era cards were numbered panels read in order. I take numbered steps for a chore's checklist, because steps are a real sequence. |
| [Jost](https://fontsource.org/fonts/jost/about), Fontsource | An open geometric sans after Futura, the face of the period's airline and travel print. It carries the whole app. |
| [Sofia Sans Extra Condensed](https://fontsource.org/fonts/sofia-sans-extra-condensed), Fontsource | A condensed grotesque with an open licence. It is the board's lettering, and appears nowhere else. |

## Three directions

### A. The board everywhere

Every page is a dark departures board.

- Strong first impression.
- A dark board on every screen is the near-black tell on the ban list, and reading forms on flaps is tiring.
- It leaves light mode with nothing to do.

### B. Print and paper

The app is the airline's printed matter: timetables, boarding passes, labels, safety cards. White paper, blue and red ink.

- Calm, readable, fits daily use.
- On its own it reads as a tidy white app with nice tickets. No thrill.

### C. The terminal

The app is the terminal building: the roof overhead, the glass, the board, the gates.

- Gives light and dark a real place: noon and night at the same window.
- On its own it is mostly a background.

### The pick: C, with one board and B's paper

C gives every page its setting: the top of each page looks out from under the roof. The board from A appears once, as Summary's "Yours tonight", where its job is real. B supplies the objects a person holds: the boarding pass on a chore's page, the club card on Perks, the price tags, the luggage label.

## Colour

### Light: the terminal at noon

| Name | Hex | Role |
|---|---|---|
| Terminal concrete | `#F5F6F4` | `--canvas` |
| Shell white | `#FFFFFF` | `--surface`: cards, sheets |
| Apron | `#E8EDF0` | `--surface-sunk`: tags, tracks, the inactive tab |
| Timetable ink | `#13233B` | `--text` |
| Slate | `#4A5A6E` | `--text-muted` |
| Seam | `#CDD5DC` | `--line` |
| Clipper blue | `#0B5C8E` | `--accent`: links, the primary button, the gate tag |
| Noon sky | `#D3EAF6` | `--accent-soft` |
| Captain's navy | `#182452` | `--cody` |
| Gold braid | `#F2C94C` | `--on-cody` |
| Runway green | `#1E7046` | `--good` |
| Alarm | `#A61B24` | `--bad` |

Supporting values: `--on-accent` `#FFFFFF`, `--cody-soft` `#F3EBD3`, `--on-good` `#FFFFFF`, `--on-bad` `#FFFFFF`, `--on-person` `#FFFFFF`, `--calendar-chores` `#C8202F`.

Theme-private values:

| Name | Hex | Use |
|---|---|---|
| Signal red | `#C8202F` | The airline: the mark, the pass band, the stamp, the active tab bar, the Boarding flap |
| Board | `#121B27` | The departures board, in both modes |
| Flap | `#2B394C` top, `#243143` bottom, seam `#080D14` | A flap on the board |
| Flap ink | `#F4F2EC` | Letters on a flap |
| Departed | `#86DDA9` | The Departed status |
| Board frame | `#D5DBE0` | The aluminium frame round the board |
| Window sky | `#5FB2E2` to `#9ED3EF` | What a cabin window shows |
| Shade | `#DDE4EA`, edge `#B9C4CE` | A window's pulled-down shade |
| Stub | `#EDF2F5` | The boarding pass stub |
| Lamp | `#FBE7A6` | The seat-belt sign's lit pictogram |

Light mode is not a cream page. The canvas is a cool concrete grey, and the accent is a deep airline blue, not clay.

### Dark: a night flight

| Name | Hex | Role |
|---|---|---|
| Night sky | `#0C1524` | `--canvas` |
| Cabin | `#142036` | `--surface` |
| Cabin low | `#1C2B44` | `--surface-sunk` |
| Reading light | `#EAF0F6` | `--text` |
| Dim | `#9FB0C4` | `--text-muted` |
| Seam | `#2A3B55` | `--line` |
| Taxiway light | `#6CCBEB` | `--accent` |
| Taxiway glass | `#173A52` | `--accent-soft` |
| Gold braid | `#F0C35A` | `--cody` |
| Threshold green | `#5FD39A` | `--good` |
| Runway end | `#FF8A80` | `--bad` |

Supporting values: `--on-accent` `#06202C`, `--on-cody` `#1A1604`, `--cody-soft` `#2B2715`, `--on-good` `#0C1524`, `--on-bad` `#2A0606`, `--calendar-chores` `#FF6B6F`.

The board keeps its own colours at night and gains a soft blue glow. Paper objects stay paper: the club card is a light card in both modes, and the pass band stays red. A window at night shows deep blue sky with a green tick.

### Why dark is not the near-black tell

The ban list names `#0B0B0B` or `#111` with one acid accent. The canvas is a blue night, `#0C1524`. Dark mode has four hues with separate jobs: taxiway blue for actions, gold for Cody, green for done, signal red for the airline. The top of every page shows the sky with stars, the dark shell, and a lit runway at the horizon.

### Against the other themes

Sunny also has a white-and-blue light mode and a navy dark mode. Jet Age stays apart from it: Sunny's canvas is tinted sky blue and its face is round, while Jet Age has a grey concrete canvas, a geometric face, square-ish condensed board type and no sticker shadows. Sunny's dark navy is `#121d38`, and Jet Age's is darker and less saturated, `#0C1524`. Nordic's slate `#36566f` is greyer than Clipper blue.

Black Mesa is a lab. Jet Age is a holiday. Black Mesa owns putty walls, amber readouts on dark glass, stencils, hazard tape and a route line through every list. Jet Age has none of these. Its board appears once, has white flaps rather than amber numerals, and its colours are sky, white and red.

## The Cody tint

Cody is the captain, so the Cody tint is the captain's sleeve: navy with gold braid. In light mode a Cody button is navy with gold text and a gold stripe along its bottom edge. In dark mode the button is the gold itself. The spark stays as `app/DESIGN.md` fixes it. Only its tint changes.

| Mode | Accent | Cody | OKLab distance |
|---|---|---|---|
| Light | `#0B5C8E` | `#182452` | 0.184 |
| Dark | `#6CCBEB` | `#F0C35A` | 0.221 |

Both pass the 0.15 floor. The first light Cody, `#1D2B5E`, sat at 0.156, too close for comfort, so it went darker.

## Contrast

A script computed every ratio with the WCAG 2.2 relative luminance formula. Every text pair passes 4.5. Every icon pair passes 3.

### Light

| Text | On | Ratio |
|---|---|---|
| Ink `#13233B` | Canvas, surface, sunk | 14.55, 15.77, 13.37 |
| Slate `#4A5A6E` | Canvas, surface, sunk | 6.50, 7.05, 5.98 |
| Clipper blue as link | Canvas, surface, sunk | 6.60, 7.15, 6.06 |
| White | Clipper blue (primary button, gate tag) | 7.15 |
| Ink | Noon sky `#D3EAF6` | 12.67 |
| Gold `#F2C94C` | Cody navy `#182452` | 9.37 |
| Cody navy | Cody soft `#F3EBD3` | 12.48 |
| Runway green | Canvas, sunk | 5.60, 5.14 |
| White tick | Runway green | 6.07 |
| Alarm `#A61B24` | Canvas, sunk | 6.91, 6.35 |
| White | Alarm (offline banner) | 7.49 |
| Ink | Sky at the title `#D9EEF8` | 13.17 |

### Dark

| Text | On | Ratio |
|---|---|---|
| Reading light `#EAF0F6` | Canvas, surface, sunk | 15.93, 14.19, 12.37 |
| Dim `#9FB0C4` | Canvas, surface, sunk | 8.26, 7.35, 6.41 |
| Taxiway `#6CCBEB` | Canvas, surface, sunk | 9.91, 8.82, 7.70 |
| `#06202C` | Taxiway (primary button) | 9.10 |
| Reading light | Taxiway glass `#173A52` | 10.37 |
| `#1A1604` | Gold (Cody button) | 10.91 |
| Gold | Cody soft `#2B2715` | 9.02 |
| Threshold green | Surface, sunk | 8.74, 7.62 |
| `#0C1524` tick | Threshold green | 9.81 |
| Runway end `#FF8A80` | Sunk | 6.22 |
| `#2A0606` | Runway end (offline banner) | 8.16 |

### Theme-private surfaces, both modes

| Text | On | Ratio |
|---|---|---|
| Flap ink `#F4F2EC` | Flap `#2B394C`, board `#121B27` | 10.47, 15.48 |
| Board muted `#A9B6C4` | Board, flap | 8.40, 5.68 |
| Tag ink `#C9D3DE` | Flap | 7.73 |
| White | Boarding flap `#C8202F`, its lower half `#B51C2A` | 5.67, 6.64 |
| Departed `#86DDA9` | Flap | 7.21 |
| White | Pass band, light `#C8202F`, dark `#B41E2C` | 5.67, 6.64 |
| Slate | Stub `#EDF2F5` | 6.25 |
| Signal red stamp | Pass, light | 5.67 |
| Stamp `#FF6B6F` | Pass, dark | 5.88 |
| Ink, slate, club red `#A0192A` | Club card, light `#FFFFFF` | 15.77, 7.05, 7.87 |
| Ink, slate, club red | Club card, dark `#EEF2F6` | 14.02, 6.27, 7.00 |
| Ink tick (icon) | Window sky `#9ED3EF` | 9.78 |
| Green tick (icon) | Night window `#1E4D78` | 6.40 |
| Lamp pictogram (icon) | Seat-belt sign `#13233B` | 12.83 |

The tightest text pair is white on the Boarding flap at 5.67.

## Type

| Role | Face | Use |
|---|---|---|
| Geometric | Jost, variable, weights 400 to 600, with italic | Everything: body, titles, buttons, numbers, the airline wordmark |
| Board | Sofia Sans Extra Condensed, variable, weights 600 to 650 | Only the board: chore titles on flaps, status flaps, the board's title |

Packages: `@fontsource-variable/jost` and `@fontsource-variable/sofia-sans-extra-condensed`, both 5.3.1, both OFL. No other theme uses either.

Page titles are Jost 500 at 28 to 34px, sentence case, tight leading. Card titles are Jost 600. Body is 16px at 400. The airline wordmark, "Cody Airways", is Jost 600 italic, the way jet-age liveries leaned their names forward.

Board titles are 22px at 600 on a 29px flap. A condensed face fits a whole chore title on one flap at phone width. Real Solari boards print each destination on one whole flap, so one flap per title is accurate, not a shortcut.

No capitals for labels, no monospace. Real boards were often all capitals. I kept sentence case, because the ban list forbids tracked capitals, and Italian Solari boards did print mixed-case destinations.

## Shape, density and shadow

Big shapes are rounder than small ones, after Saarinen's shell.

| Token | Value | Use |
|---|---|---|
| `--radius-sm` | 8px | Small buttons |
| `--radius-md` | 12px | Inputs |
| `--radius-lg` | 16px | Toasts, the club card |
| `--radius-xl` | 22px | Cards and sheets |
| Buttons | pill | Primary, secondary and Cody buttons |
| Board | 18px outside, 4px flaps | A metal-framed board with small tiles |
| Pass | 14px | A printed ticket |
| Window | 13px on a 36 by 44 pane | A cabin window |

`--density` stays 1.

Shadow:

- Cards have a 1px line and almost no shadow. The concrete is lit from above.
- Paper objects (the pass and the club card) have one soft, low shadow, tinted navy, so they sit on the page.
- The board has a 4px aluminium frame instead of a shadow. At night it has a soft blue glow.
- No grey `rgba(0,0,0,.1)` shadow anywhere.

## Motion

| Name | Duration | Easing | Use |
|---|---|---|---|
| Short | 200ms | `cubic-bezier(.3,0,.2,1)` | Tab change, button press |
| Medium | 420ms | `cubic-bezier(.3,0,.2,1)` | Bars, the window shade rolling up |
| Flip | 520ms | `--ease-in`, with a small settle | The status flap, Boarding to Departed |
| Tear | 620ms | `--ease-in` | The stub falls away |
| Stamp | 380ms, after 560ms | `cubic-bezier(.2,.9,.3,1)` | Boarded presses onto the pass |
| Celebration | 1800ms | ease-in-out for the flight | Jet and contrail 0 to 1400ms, case 300 to 660ms, label 660 to 940ms, fade from 1550ms |

The board flips only when a status changes. Nothing moves on open, on scroll or on hover. No fade-and-slide, no hover lift, no bounce.

With `prefers-reduced-motion`:

- The shade is up and the status reads Departed at once, because the durations are 0.
- The flip, the tear and the stamp's press do not run. The stamp is simply there.
- The celebration never mounts. The app already skips it.

## Special touches

1. **The view from under the roof.** The top of every page is an SVG: Saarinen's white shell curving overhead, slanted mullions, sky, and the apron at the horizon. A tiny jet climbs in the distance by day. At night the shell is dark, there are a few stars, and the runway is lit along the horizon in white and taxiway blue, with green threshold lights at one end and red at the other. It scrolls away with the page.
2. **The departures board.** Summary's "Yours tonight" card is a split-flap board in an aluminium frame, in both modes. Each chore title sits on a flap with a seam through every line. A status flap leads each row: red "Boarding" for a chore that is due, green "Departed" once it is done. The room is the gate. A small departures pictogram sits before the card's title.
3. **The flip.** When a chore is marked done, its status flap flips from Boarding to Departed. This is the only motion on the board.
4. **Cabin windows.** Every chore's check is a cabin window. Not done, the shade is almost down and a sliver of sky shows. Done, the shade rolls up, the sky shows, and a tick sits in it. The shade moves with the medium duration, so marking a chore done feels like opening a window.
5. **Gates.** The area tag is a gate sign: "Gate Kitchen", white on Clipper blue.
6. **The seat-belt sign.** A chore that has waited since before today shows a small lit seat-belt sign. On the board the sign sits inside the Boarding flap. It is a nudge, not an alarm, and it never turns the row red.
7. **The boarding pass.** A chore's page opens on a boarding pass: a red band with the airline's mark, "Cody Airways" and "Boarding pass", a perforated stub on the left holding the window, and notches cut at both ends of the perforation.
8. **Tear and stamp.** Done tears the stub away. The window stays where it was, now outside the pass, with "Boarded" under it in green. The pass keeps a ragged edge and gets a red "Boarded" stamp at a slight angle.
9. **Safety-card steps.** A chore's steps are numbered panels, like the panels on a safety card.
10. **The club card.** Perks' "Your points" card is the airline's frequent flyer card: white, a red edge, "Skylark Club" in italic red, and the mark as a watermark. It stays a light card at night.
11. **Duty free.** Each perk's price hangs on a small tag with a punched hole.
12. **Mileage stamps.** The points chip carries a small wing.
13. **Route meters.** Done this week and Points draw a dashed route with a small jet at the head of each person's own colour.
14. **The airline mark.** An original roundel: a red ring holding a roof whose eaves sweep back like wings, an arched door, and a runway line. It is a house that is also a jet. It appears on the pass, the luggage label, the club card and the chat header.
15. **The celebration.** A jet crosses the screen on a rising arc and leaves a twin contrail that softens behind it. Then a powder-blue suitcase rises from below and a red oval label slaps onto it: "Next stop, The couch". At night the jet shows its navigation lights, red on the left wingtip and green on the right.

## The hidden touches

| Touch | Where | Why it is fine every day |
|---|---|---|
| "Good morning from the flight deck, Alex" | Summary's title before noon | Mornings only. Afternoons and evenings use the normal greeting. |
| The seat-belt sign | A chore waiting since before today | Small, lit, never red. |
| "This is your captain speaking." | Above the first thing Cody says in each chat, small and italic | Once per chat, not on every reply. |
| Night navigation lights | The jet's wingtips in the dark celebration | Nobody needs to notice. |
| The distant jet | The daytime sky at the top of every page | A few pixels. It never moves. |

## What I changed from the brief

| Brief | Change | Why |
|---|---|---|
| "Dishes, Gate K, 7:30 PM, Boarding" | No time column, and the gate is the room's name | Chores in Cody have no time of day, so a time would be invented. "Gate Kitchen" reads faster than a code a person has to decode. |
| Rooms are gates and areas are concourses | Areas are gates | In Cody an area is a room, such as Kitchen. There is nothing between a room and the house to call a concourse. |
| Points are frequent flyer miles | The word stays "points". The look carries the joke: the club card, the wing on the chip. | Calling them miles in one theme would contradict the done notice, "How points work", and Cody in chat. Two adults should never wonder whether miles and points differ. |
| Perks is duty free | The page keeps its name. Prices hang on duty-free tags. | Same reason. The page's name is shared copy. |
| Board in light and dark | The board looks the same in both modes | A board is a lit object in a building. It glows at night instead of changing. |

## What needs more than the theme contract

The contract is one CSS file, a `.tsx` for touches, a registry entry and fonts. Most of this plan fits it.

| Part | Needs | Why |
|---|---|---|
| The board, flaps, status flaps, the flip | Nothing new. CSS on `.grid.two > .card:has(> ul.rows)`, the row's `due` and `done` classes, and `just-done` for the flip. | The selector is the only fragile part. A `className` prop on `Card` would make it robust, and other themes could use it. |
| Gate on the board | Summary's `ChoreRow` gets `areaName`, as the Chores page already passes it. One line in `SummaryPage.tsx`, plus area names in the summary response if it lacks them. | Without it, board rows have no gate. |
| Cabin windows and the shade | Nothing new. CSS on `.check`. | |
| The seat-belt sign | A new row class, `late`, on `ChoreRow` and the chore hero: true when a chore that is not flexible has been due since before today. | The row has no such class today. Flexible chores never show as late, so they never get the sign. |
| The boarding pass and the stamp | Nothing new. CSS on `.card:has(> .chore-hero)` and `.chore-hero.done`. | |
| The tear | The existing `DoneMark` touch renders a copy of the stub that falls away. CSS shows it only inside `.chore-hero`. | |
| The celebration | The existing `Celebration` touch. | |
| Morning greeting | A new optional touch, `greeting(hour, name)`, that returns a string or nothing. `SummaryPage` asks the theme before its own `greeting()`. Black Mesa's plan proposes the same hook, so one change serves both. | CSS can't change a title's text without hiding it, which breaks screen readers. |
| The captain in chat | Nothing new. CSS `::before` on the first assistant bubble, with empty alt text so screen readers skip it. | |
| The club card, price tags, route meters, the roof | Nothing new. CSS only. | |

The shared changes are the `late` class, `areaName` on Summary, and the `greeting` touch. All three are small.

## Review against the ban list and a no-brief default

I asked what I would make for "an airline theme" with no brief. The answer was a navy page with gold accents, a monospace or dot-matrix departures font everywhere, a boarding pass with a barcode, ALL CAPS IATA codes, a world map behind the page, and a plane icon on every button. Here is what I changed.

| First idea | Problem | Change |
|---|---|---|
| A board look on every page | Ban list item two in dark, and tiring | One board, on Summary only |
| Dot-matrix or monospace board font | Ban list item seven, and wrong for 1960 | A condensed grotesque, as Solari used |
| ALL CAPS gate codes such as "GATE K3" | Ban list item six, and slower to read | "Gate Kitchen" in sentence case |
| A barcode on the boarding pass | Barcodes arrived decades later | A perforated stub and a rubber stamp |
| A world map or globe | Pan Am's mark is a globe | The terminal's window and an original house-jet roundel |
| A wave across the top of the page | The first round drew one, and it read as a template swoosh | The roof, the mullions and the horizon make a real building |

Checked against each item:

- **Cream with terracotta.** The canvas is cool concrete. The accent is Clipper blue. Red is used for the airline only.
- **Near-black with one acid accent.** Covered above.
- **Broadsheet layout.** Not used.
- **One radius and one grey shadow.** Radius scales with size. Shadows are navy-tinted, and only paper objects have one.
- **Purple or gradients.** No purple. Gradients appear only as light: the sky, the window, the contrail.
- **ALL CAPS, middle dots, arrows on buttons.** None added.
- **Monospace labels.** None.
- **Banned faces.** Jost and Sofia Sans Extra Condensed are not on the list.
- **Fade-and-slide-up, hover lift, bounce.** None. The label's small settle answers a tap, and so does the flip.
- **Emoji and sparkles.** None. The Cody spark stays.

## Screenshot rounds

Each round: render all six screens at 390 by 844 in light and dark with headless Chrome, look at light and dark side by side, critique hard, fix.

| Round | Found | Fixed |
|---|---|---|
| 1 | The page laid out wider than 390, because headless Chrome has a minimum window width. The top of the page was a wave and read as a template swoosh. A window with the shade half down read as a liquid gauge. Board titles wrapped to two lines, so each flight took 200px. The contrail was one flat white stroke, and the still frame missed the jet. After done, the pass kept its stub. The pass band went salmon at night. | The screenshot rig moved to 390px iframes. The top became the view from under the Flight Center's roof: shell, slanted mullions, sky, horizon. The shade went fully down. Board titles went to 22px condensed. The contrail became a twin trail fading behind the jet, with a soft blur. Done now tears the stub away and leaves a ragged edge. The band stays red in both modes. |
| 2 | The header now read as a building. At night the runway lights ran through the page title. The late chore's flap lost its seat-belt glyph to a selector order bug. A fully closed window read as a blank screen. The jet was still off screen in the still frame. | The header got shorter, so the horizon sits above the title. The late flap selector got `.due.late`. The shade now stops short and shows a sliver of sky, so the shape reads as a window. The flight got an ease-in-out curve and the still frame moved to 960ms. |
| 3 | Everything reads. The jet and its trail cross the page, the case lands, the label is legible. The board shows tonight's chores at once. The light Cody navy sat only 0.156 from the accent. | Cody navy went to `#182452`, 0.184 from the accent. The first outside critique comes next. |
| 4 | The first outside critique (below), 6 of 10 on both questions. Red was spent on every due chore. Board rows were chip piles. Cards were template white boxes with grey borders. The Chores page had no theme below the header. The club card and chat bubbles used left accent stripes. The stamp covered text. The jet was a modern emoji plane on a straight line. | Boarding went to yellow flap text, so red is the airline's alone. Board meta became one quiet line of text. Flaps fit their title and got darker with a lit seam. Cards lost their borders and sit on a darker concrete, `#EDF0F1`. The Chores toolbar became the timetable's blue header band, and the chosen tab got the red bar. Shades went navy, so an undone window has weight. Stripes went. The stamp became a round rubber stamp with uneven ink, in its own space. The club card got the livery's cheatlines and a navy night version. Prices hang on manila tags. Perks got a "Duty free" sign. The jet became a four-engine 1960 jet on a real arc, and the case went tan with brass corners. Other pages get a short header. At night, primary buttons and the chat button are lit glass instead of solid blue. |
| 5 | The seat-belt sign beside a board title forced the title onto two flaps, one of them empty. The short header still drew the runway lights under the title at night. The tidy timer was a plain card. | The sign moved to sit right after the status flap. The short header now covers everything below 66px with canvas. The timer card is a patch of sky, and the running clock is yellow numerals on a board flap. |
| 6 | No screen showed a sheet. Steps were generic grey rows with round numbers. There was no still frame of the flip or the tear. | Added the Add a chore sheet: the livery's cheatlines along its top edge and filled fields with a blue rule, like a booking form. Steps became safety-card panels with the number in a blue block on the edge. The rig now shoots the flip and the tear mid-motion. |
| 7 | Done windows on the light board rendered dark. The app's `.chore.done .check` sets a flat fill, and it beat the theme's window rule on specificity. | The window rule uses `:is(.check, .chore.done .check)`, so it wins. A done window now shows sky and a tick everywhere. |
| 8 | The second outside critique (below), 7 of 10 on both questions. Cyan had taken over dark mode, and a light-blue accent on navy made dark Jet Age a copy of dark Sunny. The light header looked like a smear, and the short version on inner pages looked like a rendering fault. The done pass said Boarded twice, in green and in red. The Chores list lost the board one tab from home. The case was in a different drawing style. The seat-belt pictogram was unreadable. | The dark accent became moonlight, `#D8E4F0`, with gold Cody at `#F2C14A`. Primary buttons are filled moonlight with navy text. Gate tags are outlined at night. Step numbers sit in navy blocks. The header is one crisp 80px band on every page: the roof with its shadowed edge, mullions, sky, and the apron with a taxi line, or the lit runway at night. The green Boarded label went, and a dashed ghost outline shows where the stub was. The pass band got a shallow curved lower edge. Every due chore in a list carries a small Boarding flap, and the seat-belt sign sits after it, as on the board. The case is cream and navy. The seat-belt sign shows a seated figure with the belt across the lap. The dark bottom bar is opaque, so its runway lights never sit over content. |
| 9 | On the small flaps the seam ran through the middle of the letters and read as a strikethrough, which means done. The status cell's new padding pushed Gate onto its own line. Outlined gate tags appeared on the board. | Flaps split by tone: a lighter top half, a darker bottom half, and a faint seam only on title flaps. The board's status cell lost its padding. The board's gate is plain text again. |

## Outside critiques

### Critique 1, after round 3

A fresh agent saw only the round 3 screenshots and the brief's first two sections. It scored "use it every evening for a year" at 6 and "grin the first time" at 6. It said the board and the pass header hold up and the rest was a stock app with a sky strip on top.

| Finding | Response |
|---|---|
| Red marks Boarding, the default state of every chore, so it means nothing | Agreed. Boarding is yellow flap text. Red belongs to the airline: mark, band, stamp, label, chosen tab. |
| The board is a tag cloud, not a board. Drop chip boxes, make status a fixed-width flap cell | Agreed. Meta is plain text, the status is a 74px flap cell. A status column on the right would need the app to move Start and the arrow, which a theme may not do. |
| Seat-belt sign is illegible inside a chip | Agreed. It is a 32 by 22 lit panel on its own. |
| Chores page is untouched defaults | Agreed. Timetable band, styled selects, the chosen tab's red bar. |
| White cards with a grey border are template cards | Agreed. Borders went, the canvas went darker. |
| Left accent stripes on the club card and chat bubbles | Agreed. Both went. |
| The stamp is clip art and covers text | Agreed. A round stamp with noise-masked ink, in reserved space. |
| The jet is a modern emoji plane on a straight diagonal | Agreed. Redrawn as a swept-wing four-engine jet on an arc. |
| Suitcase blends into the blue wash | Agreed. Tan leather with brass corners. |
| Club card should be a 1.586 membership card | Partly. It got cheatlines and a navy night version. I kept the app's card width, so it is shorter than a real card. |
| Price tags manila, add a duty-free cue | Taken. |
| Pale grey portholes look like washing machines | Agreed. Navy shades, a lighter frame. |
| The header wastes 100px on every page | Agreed. Full window on Summary only. Other pages get a 66px roof. |
| Light background pure white with one big curve | Rejected. White on white needs borders again. The roof already carries the curve. |
| Dark mode has too many accents, cyan buttons glare | Agreed. Primary buttons and the chat button are lit glass at night. |
| Chat has no cue beyond one italic line | Agreed. The captain line has a cabin speaker grille. |
| The two-line morning greeting pushes the board down | Kept. It shows only before noon. The board still starts above the fold. |
