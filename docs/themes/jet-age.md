# Jet Age theme: design plan

A second version of this theme is proposed in [jet-age-globe.md](jet-age-globe.md). This plan describes the theme the app has now.

Part of [Six themes, each with light and dark](https://github.com/dnorris823/Cody/issues/150). This is a wildcard theme. It is a plan and a mock only. Nothing here is built into the app yet.

The house is a small airline in the jet age, around 1958 to 1965. Light mode is the terminal at noon: white concrete curving overhead, sky through tall glass, one warm signal red. Dark mode is a night flight: deep navy, moonlight, the runway lit at the horizon, the departures board glowing.

The one bold thing is the departures board. Summary's "Yours tonight" is a split-flap board, and every chore on it is a flight with a gate and a status. Around it, the app stays calm. The board is what a person sees when they open Cody in the evening, so the bold part and the useful part are the same thing.

The mock is [jet-age-mock.html](jet-age-mock.html). Open it in a browser. It loads the app's own `styles.css`, so every phone shows real component markup under the theme CSS. Each phone is a 390 by 844 page. Tap a window to mark a chore done: the flap flips on the board, and the stub tears on a chore's page. The final screenshots are in [jet-age/](jet-age/), light on the left and dark on the right.

## Who it is for

A first wildcard, Sampler, was rejected because two adults would not use it every day. So every choice here passes one test: would two busy adults enjoy opening this every evening for a year? The theme gets its grin from the subject, not from decoration on every screen:

- The board is the most useful screen and the most fun one.
- The jokes are small and hidden: the flight deck greeting, the seat-belt sign, the captain in chat.
- Motion happens only when a person does something. The board flips when a status changes, the window shade rolls up, the stub tears when a chore is done, and the jet flies at a celebration. Nothing moves on open.

## Theme id

`jet-age`. The picker label is "Jet Age".

## References

All art in the theme is drawn from scratch in SVG and CSS. No real airline mark, livery or wordmark is used.

| Reference | What I take from it |
|---|---|
| [TWA Flight Center](https://en.wikipedia.org/wiki/TWA_Flight_Center), Wikipedia, and [the restoration of its interiors](https://metropolismag.com/projects/twa-flight-center-hotel-interiors/), Metropolis | Saarinen's white concrete shell over tall slanted glass, and the sunken lounge's red seating. I take the view from under the roof for the top of every page, the red for the airline, and large soft radii on big shapes. |
| [Split-flap display](https://en.wikipedia.org/wiki/Split-flap_display), Wikipedia, and [Solari di Udine](https://en.wikipedia.org/wiki/Solari_di_Udine), Wikipedia | Black flaps with white letters, a split across the middle of each flap, and destination names printed on one whole flap rather than letter by letter. I take one flap per chore title, a two-tone split, and a status flap with a lamp. |
| [Pan Am timetables, 1958 to 1961](https://sites.northwestern.edu/transportationdesign/pan-am), Northwestern University Transportation Library | The first jet timetables were plain printed lists under a strong blue band. I take the blue header band on the Chores list and the Clipper blue accent. I do not take the globe mark. |
| [Airline luggage labels](https://collection.sfomuseum.org/id/1762888755/), SFO Museum | Labels were small posters: an oval or roundel, a thick coloured border, a short line of lettering. I take the red oval label that slaps onto the case in the celebration. |
| [The jets arrive: safety cards around 1960](https://wahsonline.com/?p=5780), World Airline Historical Society | Jet-era cards were numbered panels read in order. I take numbered steps for a chore's checklist, because steps are a real sequence. |
| [Jost](https://fontsource.org/fonts/jost/about), Fontsource | An open geometric sans after Futura, the face of the period's airline and travel print. It carries the whole app. |
| [Sofia Sans Extra Condensed](https://fontsource.org/fonts/sofia-sans-extra-condensed), Fontsource | A condensed grotesque with an open licence. It is the board's lettering. |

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

C gives every page its setting: the top of each page looks out from under the roof. The board from A appears once in full, as Summary's "Yours tonight", where its job is real. Its status flap follows a chore into every list. B supplies the objects a person holds: the boarding pass, the club card, the price tags, the booking form, the luggage label.

## Colour

### Light: the terminal at noon

| Name | Hex | Role |
|---|---|---|
| Terminal concrete | `#EDF0F1` | `--canvas` |
| Shell white | `#FFFFFF` | `--surface`: cards, sheets |
| Apron | `#E8EDF0` | `--surface-sunk`: tags, tracks, the inactive tab |
| Timetable ink | `#13233B` | `--text` |
| Slate | `#4A5A6E` | `--text-muted` |
| Seam | `#CDD5DC` | `--line` |
| Clipper blue | `#0B5C8E` | `--accent`: links, the primary button, the gate tag |
| Noon sky | `#D3EAF6` | `--accent-soft`: the timetable band, the timer card |
| Captain's navy | `#182452` | `--cody` |
| Gold braid | `#F2C94C` | `--on-cody` |
| Runway green | `#1E7046` | `--good` |
| Alarm | `#A61B24` | `--bad` |

Supporting values: `--on-accent` `#FFFFFF`, `--cody-soft` `#F3EBD3`, `--on-good` `#FFFFFF`, `--on-bad` `#FFFFFF`, `--on-person` `#FFFFFF`, `--calendar-chores` `#C8202F`.

Cards have no border. White panels sit on grey concrete, the way the Flight Center's surfaces meet without trim.

### Dark: a night flight

| Name | Hex | Role |
|---|---|---|
| Night sky | `#0C1524` | `--canvas` |
| Cabin | `#142036` | `--surface` |
| Cabin low | `#1C2B44` | `--surface-sunk` |
| Reading light | `#EAF0F6` | `--text` |
| Dim | `#9FB0C4` | `--text-muted` |
| Seam | `#2A3B55` | `--line` |
| Moonlight | `#D8E4F0` | `--accent` |
| Night glass | `#26364F` | `--accent-soft` |
| Gold braid | `#F2C14A` | `--cody` |
| Threshold green | `#5FD39A` | `--good` |
| Runway end | `#FF8A80` | `--bad` |

Supporting values: `--on-accent` `#0C1524`, `--on-cody` `#1A1604`, `--cody-soft` `#2B2715`, `--on-good` `#0C1524`, `--on-bad` `#2A0606`, `--calendar-chores` `#FF6B6F`.

At night a primary button is a lit white key, `#F4F7FA` with navy text. Gate tags are outlined in moonlight instead of filled. The chat button is dark glass with a moonlight ring, so it never glares over the list.

### Theme-private values

| Name | Light | Dark | Use |
|---|---|---|---|
| Signal red | `#C8202F` | `#FF6B6F` | The airline only: the mark, the pass band (`#B41E2C` at night), the stamp, the label, the chosen tab |
| Board | `#121B27` | `#121B27` | The departures board. The same object in both modes |
| Board frame | `#D5DBE0` | `#3A4E6E` | The aluminium frame round the board and the timer flap |
| Flap | `#26323F` over `#19222D` | same | A flap: a lighter top half over a darker bottom half |
| Flap ink | `#F4F2EC` | same | Letters on a flap, the status text, the running clock |
| Boarding lamp | `#7FB2E5` | same | The lamp on a Boarding flap |
| Departed | `#86DDA9` | same | The Departed text and its lamp |
| Window sky | `#5FB2E2` to `#9ED3EF` | `#0E2340` to `#1E4D78` | What a cabin window shows |
| Shade | `#3D5A80`, tab `#DCE6F0` | `#22324D`, tab `#33476A` | A window's shade |
| Stub | `#EDF2F5` | `#1A2842` | The boarding pass stub |
| Seat-belt lamp | `#FBE7A6` on `#0A0F16` | same | The seat-belt sign |
| Manila | `#E8D6A8` | same | A duty-free price tag |
| Club card | `#FFFFFF` | `#1F2E52` to `#24365F` | The frequent flyer card |

### Why dark is not the near-black tell

The ban list names `#0B0B0B` or `#111` with one acid accent. The canvas is a blue night, `#0C1524`. Each colour has one job: moonlight for actions, gold for Cody, green for done, signal red for the airline, and the blue lamp for Boarding. The top of every page shows stars over the dark shell and the runway lit along the apron.

### Against the other themes

Sunny also has a white and blue light mode and a navy dark mode. Jet Age stays apart from it. Sunny's canvas is tinted sky blue, its face is round, and its dark accent is a light blue. Jet Age has a grey concrete canvas, a geometric face, condensed board lettering, no sticker shadows, and a moonlight accent at night. The first dark accent here was a light cyan, and it made dark Jet Age read as dark Sunny, so it went. Nordic's slate `#36566f` is greyer than Clipper blue.

Black Mesa is a lab. Jet Age is a holiday. Black Mesa owns putty walls, amber readouts on dark glass, stencils, hazard tape and a route line through every list. Jet Age has none of these. Its board has white flap lettering with a coloured lamp, and no amber anywhere. An earlier round set the clock and the Boarding status in yellow, and an outside critique called it the amber readout, so both went white.

## The Cody tint

Cody is the captain, so the Cody tint is the captain's sleeve: navy with gold braid. In light mode a Cody button is navy with gold text and a gold stripe along its bottom edge. In dark mode the button is the gold itself. The spark stays as `app/DESIGN.md` fixes it. Only its tint changes.

| Mode | Accent | Cody | OKLab distance |
|---|---|---|---|
| Light | `#0B5C8E` | `#182452` | 0.184 |
| Dark | `#D8E4F0` | `#F2C14A` | 0.182 |

Both pass the 0.15 floor. The first light Cody, `#1D2B5E`, sat at 0.156, too close for comfort, so it went darker.

## Contrast

A script computed every ratio with the WCAG 2.2 relative luminance formula. Every text pair passes 4.5. Every icon pair passes 3.

### Light

| Text | On | Ratio |
|---|---|---|
| Ink `#13233B` | Canvas, surface, sunk | 13.77, 15.77, 13.37 |
| Slate `#4A5A6E` | Canvas, surface, sunk, noon sky | 6.16, 7.05, 5.98, 5.66 |
| Clipper blue as link | Canvas, surface, sunk | 6.25, 7.15, 6.06 |
| White | Clipper blue (primary button, gate tag) | 7.15 |
| Ink | Noon sky `#D3EAF6` | 12.67 |
| Gold `#F2C94C` | Cody navy `#182452` | 9.37 |
| Cody navy | Cody soft `#F3EBD3` | 12.48 |
| Cody navy spark (icon) | Surface | 14.86 |
| Runway green | Canvas, surface, sunk | 5.30, 6.07, 5.14 |
| White tick (icon) | Runway green | 6.07 |
| Alarm `#A61B24` | Canvas, surface, sunk | 6.54, 7.49, 6.35 |
| White | Alarm (offline banner) | 7.49 |

### Dark

| Text | On | Ratio |
|---|---|---|
| Reading light `#EAF0F6` | Canvas, surface, sunk | 15.93, 14.19, 12.37 |
| Dim `#9FB0C4` | Canvas, surface, sunk | 8.26, 7.35, 6.41 |
| Moonlight `#D8E4F0` as link | Canvas, surface, sunk | 14.17, 12.62, 11.01 |
| `#0C1524` | Moonlight, the lit key `#F4F7FA` | 14.17, 17.01 |
| Reading light | Night glass `#26364F` | 10.62 |
| `#1A1604` | Gold (Cody button) | 10.77 |
| Gold | Cody soft `#2B2715` | 8.91 |
| Gold spark (icon) | Surface | 9.69 |
| Threshold green | Surface, sunk | 8.74, 7.62 |
| `#0C1524` tick (icon) | Threshold green | 9.81 |
| Runway end `#FF8A80` | Surface, sunk | 7.13, 6.22 |
| `#2A0606` | Runway end (offline banner) | 8.16 |

### Theme-private surfaces

| Text | On | Ratio |
|---|---|---|
| Flap ink `#F4F2EC` | Flap top, flap bottom, board | 11.65, 14.34, 15.48 |
| Board step text `#BAC6D3`, board meta `#A9B6C4` | Board | 9.99, 8.40 |
| Departed `#86DDA9` | Flap | 8.03 |
| Boarding lamp, Departed lamp (icons) | Flap | 5.84, 8.03 |
| White | Pass band, light and dark | 5.67, 6.64 |
| Stub label | Stub, light and dark | 6.25, 6.65 |
| Stamp | Pass, light and dark | 5.67, 5.88 |
| Ink, club red `#A0192A` | Club card, light | 15.77, 7.87 |
| Reading light, silver `#C9D3E3`, pale red `#F2C9CC` | Club card, dark | 11.65, 8.86, 8.91 |
| Ink | Manila tag | 10.98 |
| Flap ink | Duty free sign `#13233B` | 14.09 |
| Ink tick, green tick (icons) | Window sky, light and dark | 9.78, 6.40 |
| Seat-belt pictogram (icon) | Its sign | 15.63 |

The tightest text pair is white on the light pass band at 5.67. One pair failed during the work: the Departed lamp in light `--good` measured 2.15 on a flap, so the lamp uses the board's own green.

## Type

| Role | Face | Use |
|---|---|---|
| Geometric | Jost, variable, weights 400 to 600, with italic | Everything: body, titles, buttons, numbers, the airline wordmark |
| Board | Sofia Sans Extra Condensed, variable, weights 600 to 650 | The board only: titles on flaps, status flaps, the board's title, the running clock |

Packages: `@fontsource-variable/jost` and `@fontsource-variable/sofia-sans-extra-condensed`, both 5.3.1, both OFL. No other theme uses either.

Page titles are Jost 500 at 28 to 34px, sentence case, tight leading. Card titles are Jost 600. Body is 16px at 400. The airline wordmark, "Cody Airways", is Jost 600 italic, the way jet-age liveries leaned their names forward.

Board titles are 22px at 600 on a 30px flap that spans the column. A condensed face fits a whole chore title on one flap at phone width. Real Solari boards print each destination on one whole flap, so one flap per title is accurate. Letter-by-letter cells would need a monospace face, which the ban list forbids, or a span per letter, which would change a component.

No capitals for labels, no monospace. Real boards were often all capitals. I kept sentence case, because the ban list forbids tracked capitals, and Italian Solari boards did print mixed-case destinations.

## Shape, density and shadow

Big shapes are rounder than small ones, after Saarinen's shell.

| Token | Value | Use |
|---|---|---|
| `--radius-sm` | 8px | Small buttons |
| `--radius-md` | 12px | Inputs |
| `--radius-lg` | 16px | Toasts, the club card |
| `--radius-xl` | 22px | Cards |
| Sheet | 26px top corners | A bottom sheet |
| Buttons | pill | Primary, secondary and Cody buttons |
| Board | 18px outside, 3px flaps | A framed board with small tiles |
| Pass | 14px, band with a shallow curved lower edge | A printed ticket |
| Window | 13px on a 36 by 44 pane | A cabin window |

`--density` stays 1.

Shadow:

- Cards have no border and no shadow. The concrete is lit from above.
- Paper objects, the pass and the club card, have one soft low shadow tinted navy, so they sit on the page.
- The board has a 4px aluminium frame instead of a shadow. At night it gains a soft inner and outer glow.
- No grey `rgba(0,0,0,.1)` shadow anywhere.

## Motion

| Name | Duration | Easing | Use |
|---|---|---|---|
| Short | 200ms | `cubic-bezier(.3,0,.2,1)` | Tab change, button press |
| Medium | 420ms | `cubic-bezier(.3,0,.2,1)` | Bars, the window shade rolling up |
| Flip | 520ms | `cubic-bezier(.6,0,.85,.4)` with a small settle | The status flap, Boarding to Departed |
| Tear | 620ms | `cubic-bezier(.6,0,.85,.4)` | The stub falls away |
| Stamp | 380ms, after 560ms | `cubic-bezier(.2,.9,.3,1)` | Boarded presses onto the pass |
| Celebration | 1800ms | ease-in-out for the flight | Jet and contrail 0 to 1400ms, case 300 to 660ms, label 660 to 940ms, fade from 1550ms |

The board flips only when a status changes. Nothing moves on open, on scroll or on hover. No fade-and-slide, no hover lift, no bounce.

With `prefers-reduced-motion`:

- The shade is up and the status reads Departed at once, because the durations are 0.
- The flip, the tear and the stamp's press do not run. The stamp is there.
- The celebration never mounts. The app already skips it.

## Special touches

1. **The view from under the roof.** The top of every page is one crisp 80px band: Saarinen's white shell with its shadowed edge, slanted mullions, sky, and the apron with a dashed taxi line. A tiny jet climbs in the distance by day. At night the shell is dark, there are stars, and the runway is lit along the apron in warm white and taxiway blue, with green threshold lights at one end and red at the other. It scrolls away with the page.
2. **The departures board.** Summary's "Yours tonight" is a split-flap board in an aluminium frame, in both modes. Each chore title sits on a flap that spans the column. A status flap leads the row's second line: "Boarding" with a blue lamp for a chore that is due, green "Departed" with a green lamp once it is done. The room is the gate. The rest of the line is plain text, not chips. A small departures pictogram sits before the card's title.
3. **The flip.** When a chore is marked done, its status flap flips from Boarding to Departed. This is the only motion on the board.
4. **Status in every list.** A due chore in any list carries the same small Boarding flap, so the board follows a chore from Summary to the Chores page.
5. **Cabin windows.** Every chore's check is a cabin window. Not done, the navy shade is down with a sliver of sky below it. Done, the shade rolls up, the sky shows with a small cloud, and a tick sits in it. Marking a chore done feels like opening a window.
6. **Gates.** The area tag is a gate sign: "Gate Kitchen", white on Clipper blue by day, outlined in moonlight at night.
7. **The seat-belt sign.** A chore that has waited since before today shows a small lit sign after its status flap: a belt buckle in warm lamp light on a black panel. It is a nudge, not an alarm, and it never turns the row red.
8. **The tidy timer.** The 15-minute tidy card is a patch of sky. When a tidy is running, its clock is white numerals on a board flap.
9. **The timetable band.** The Chores filters sit on a blue band across the top of the list, like a timetable's header, and the chosen tab carries the red bar.
10. **The boarding pass.** A chore's page opens on a boarding pass: a red band with the airline's mark, "Cody Airways" and "Boarding pass", a perforated stub on the left holding the window, and notches cut at both ends of the perforation.
11. **Tear and stamp.** Done tears the stub away. The window stays where it was, now outside the pass, and the pass keeps a ragged edge. A round rubber stamp, "Cody Airways, Boarded, Home", presses into the empty corner, with uneven ink from a noise mask. Nothing reflows.
12. **Safety-card steps.** A chore's steps are panels with the number in a navy block on the edge, like a safety card.
13. **The club card.** Perks' "Your points" card is the airline's frequent flyer card: "Skylark Club" in italic red, the mark as a watermark, and the livery's red and blue cheatlines along the bottom. It is white by day and navy at night.
14. **Duty free.** A small navy shop sign, "Duty free", sits by the Perks list's title. Each price hangs on a manila tag with a punched hole.
15. **The booking form.** A sheet has the airline's roundel by its title, and its fields are ruled blanks.
16. **Mileage stamps.** The points chip carries a small wing.
17. **Route meters.** Done this week and Points draw a dashed route with a small jet at the head of each person's own colour.
18. **The airline mark.** An original roundel: a red ring holding a roof whose eaves sweep back like wings, an arched door, and a runway line. It is a house that is also a jet. It appears on the pass, the luggage label, the club card, the sheet and the chat header.
19. **The celebration.** A four-engine jet of about 1960 crosses the screen on a rising arc and leaves a twin contrail that softens behind it. Then a cream and navy suitcase rises from below, and a red oval label slaps onto it: "Next stop, The couch". At night the jet shows its navigation lights, red on the left wingtip and green on the right.
20. **The done notice.** The surprise line appears on a small board panel, with the points in Departed green.

## The hidden touches

| Touch | Where | Why it is fine every day |
|---|---|---|
| "Good morning from the flight deck, Alex" | Summary's title before noon | Mornings only. Afternoons and evenings use the normal greeting. |
| The seat-belt sign | A chore waiting since before today | Small, lit, never red. |
| "This is your captain speaking." | Above the first thing Cody says in each chat, with a cabin speaker grille and a short red rule | Once per chat, not on every reply. |
| Night navigation lights | The jet's wingtips in the dark celebration | Nobody needs to notice. |
| The distant jet | The daytime sky at the top of every page | A few pixels. It never moves. |
| "Home" | The bottom arc of the Boarded stamp | The pass is stamped for the destination. |

## What I changed from the brief

| Brief | Change | Why |
|---|---|---|
| "Dishes, Gate K, 7:30 PM, Boarding" | No time column, and the gate is the room's name | Chores in Cody have no time of day, so a time would be invented. "Gate Kitchen" reads faster than a code a person has to decode. |
| Rooms are gates and areas are concourses | Areas are gates | In Cody an area is a room, such as Kitchen. There is nothing between a room and the house to call a concourse. |
| Points are frequent flyer miles | The word stays "points". The club card and the wing on the chip carry the joke. | Calling them miles in one theme would contradict the done notice, "How points work", and Cody in chat. Two adults should never wonder whether miles and points differ. |
| Perks is duty free | The page keeps its name. A "Duty free" sign and manila price tags carry the joke. | The page's name is shared copy. |
| Board in light and dark | The board looks the same in both modes | A board is a lit object in a building. It glows at night instead of changing. |
| Dark is runway lights and the board glowing | The accent is moonlight, not a lit amber or blue | Amber on dark belongs to Black Mesa, and light blue on navy belongs to Sunny. The runway lights live in the header and the bottom bar. |

## What needs more than the theme contract

The contract is one CSS file, a `.tsx` for touches, a registry entry and fonts. Most of this plan fits it.

| Part | Needs | Why |
|---|---|---|
| The board, flaps, status flaps, the flip | Nothing new. CSS on `.grid.two > .card:has(> ul.rows)`, the row's `due` and `done` classes, and `just-done` for the flip. | The selector is the only fragile part. A `className` prop on `Card` would make it robust, and other themes could use it. |
| Gate on the board | Summary passes `areaName` to its `ChoreRow`, as the Chores page already does. One line in `SummaryPage.tsx`, plus area names in the summary response if it lacks them. | Without it, board rows have no gate. |
| The seat-belt sign | A new row class, `late`, on `ChoreRow`: true when a chore that is not flexible has been due since before today. | The row has no such class today. Flexible chores never show as late, so they never get the sign. |
| Morning greeting | A new optional touch, `greeting(hour, name)`, that returns a string or nothing. `SummaryPage` asks the theme before its own `greeting()`. Black Mesa's plan proposes the same hook, so one change serves both. | CSS can't change a title's text without hiding it, which breaks screen readers. |
| The tear | The existing `DoneMark` touch renders a copy of the stub that falls away. CSS shows it only inside `.chore-hero`. | |
| The celebration | The existing `Celebration` touch. | |
| Windows, the pass and its stamp, the timer flap, list status flaps, the club card, price tags, route meters, the sheet, the roof, the captain line | Nothing new. CSS only. Decorative text uses `content: "…" / ""` so screen readers skip it. | |

The shared changes are the `late` class, `areaName` on Summary, and the `greeting` touch. All three are small.

Two things the critiques raised belong to the app, not the theme. The chat button covers the last visible row's Start button on a phone. The Chores page's action buttons wrap onto two lines at 390px. Both are worth an issue of their own.

## Review against the ban list and a no-brief default

I asked what I would make for "an airline theme" with no brief. The answer was a navy page with gold accents, a monospace or dot-matrix departures font everywhere, a boarding pass with a barcode, ALL CAPS airport codes, a world map behind the page, and a plane icon on every button. Here is what I changed.

| First idea | Problem | Change |
|---|---|---|
| A board look on every page | Ban list item two in dark, and tiring | One board, on Summary, and a small status flap in lists |
| Dot-matrix or monospace board font | Ban list item seven, and wrong for 1960 | A condensed grotesque, as Solari used |
| ALL CAPS gate codes such as "GATE K3" | Ban list item six, and slower to read | "Gate Kitchen" in sentence case |
| A barcode on the boarding pass | Barcodes arrived decades later | A perforated stub and a rubber stamp |
| A world map or globe | Pan Am's mark is a globe | The terminal's window and an original house-jet roundel |
| A wave across the top of the page | The first round drew one, and it read as a template swoosh | The roof, the mullions and the apron make a real building |

Checked against each item:

- **Cream with terracotta.** The canvas is cool concrete. The accent is Clipper blue. Red is used for the airline only.
- **Near-black with one acid accent.** Covered above.
- **Broadsheet layout.** Not used.
- **One radius and one grey shadow.** Radius scales with size. Only paper objects have a shadow, and it is tinted navy.
- **Purple or gradients.** No purple. Gradients appear only as light: the sky, the window, the contrail, the board's glow.
- **ALL CAPS, middle dots, arrows on buttons.** None added. The stamp's ring text is in capitals, as rubber stamps were, and it is decoration.
- **Monospace labels.** None.
- **Banned faces.** Jost and Sofia Sans Extra Condensed are not on the list.
- **Fade-and-slide-up, hover lift, bounce.** None. The label's small settle and the flap's settle answer a tap.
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
| 10 | The window rule's new weight also beat the pass's own window margin, so the window slid onto the perforation. | The pass's window rule uses `.chore-hero.chore .check`, which wins on order. Then the third outside critique ran. |
| 11 | The third outside critique (below), 7 and 8. The yellow clock and Boarding text drifted toward the amber readouts that belong to Black Mesa. The done pass reflowed while the stub tore, and its ghost box looked like a missing image. The sheet's red band looked out of register. A pale dark-mode button read as disabled. "Duty free" in red outline read as an error. The seat-belt figure read as a person at a desk. "Stop early" read as a caption. The red tab bar looked clipped under the bar's edge. The captain line was easy to miss. | Status text and the clock went to the flap's white, and a lamp now carries the state: blue for Boarding, green for Departed. Title flaps span the column again, like fixed destination flaps. The pass no longer reflows and has no ghost box. The stamp shrank to 78px and sits in the empty corner. The sheet lost the band and gained the airline's roundel and ruled blanks. The dark primary is a lit white key. "Duty free" is a navy shop sign. The seat-belt sign is a belt buckle. "Stop early" is a pill. The tab bar sits inside the bar. The captain line is bold, with a cabin grille and a short red rule. |
| 12 | The Boarding lamp showed yellow. The name `--ja-lamp` was already the seat-belt sign's warm white. In lists, a later rule of the same weight dropped the lamp. The light Departed lamp measured 2.15 against its flap. The stamp still touched "Best: 8 min". | The lamp variable is `--ja-status-lamp`, and the list rule draws the lamp itself. The Departed lamp uses the board's green, 8.03. The stamp moved 4px into the corner. These are the final screenshots in [jet-age/](jet-age/). |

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

### Critique 2, after round 7

A second fresh agent saw only the round 7 screenshots and the same brief. It scored 7 for a year of evenings and 7 for the first grin. It said the stub tear, the stamp and the suitcase earn the grin, and the list, the sheet and chat did not.

| Finding | Response |
|---|---|
| Cyan has taken over dark mode and is every template's dark accent | Agreed, and worse than it said: a light blue on navy is Sunny's dark mode. The accent became moonlight. Gate tags are outlined, step blocks navy. |
| Use amber for board text and the timer | Rejected. Amber on dark glass is Black Mesa's look. Round 11 also took the yellow out. |
| The flap strip's midline cuts through the x-height | Agreed. Flaps split by tone, and the hard seam went. |
| The light header is a washed-out smear, and on inner pages a glitch | Agreed. One crisp vector band on every page, with the roof's shadow line, mullions, sky and apron. |
| The done pass has two Boarded marks in two colours | Agreed. The green label went. |
| The pass needs a barcode and a field grid | Rejected. Barcodes came decades later. The theme can't add fields the app doesn't have. |
| A Saarinen curve on the pass band | Taken, as a shallow curve on its lower edge. |
| Asymmetric radii on cards, after the TWA wings | Rejected. On every card it reads as a trend, not a building. The roof carries the curve. |
| The chore list loses the board one tab from home | Agreed. Due chores carry the board's Boarding flap in every list. |
| The case is flat clip art in another style | Agreed. Cream and navy with the same navy outline as the jet. |
| The light celebration wash looks like a disabled screen | Agreed. The wash is lighter and fades to almost nothing at the bottom, and the contrail has a darker edge. |
| The seat-belt pictogram is unreadable | Agreed. Redrawn, and redrawn again in round 11. |
| The runway lights in the bottom bar sit over content at night | Agreed. The dark bar is opaque and its lights sit inside it. |
| The sheet's close button has a focus box | A focus ring from the mock opening the dialog. The mock now drops focus. The app's focus ring stays. |
| Tear time over 600ms would annoy | The tear is 620ms and plays only on a chore's own page, after a tap. Kept. |

### Critique 3, after round 10

A third fresh agent saw the round 10 screenshots, the brief, and two added limits: no amber on dark glass and no barcodes. It scored 7 for a year of evenings and 8 for the first grin, the highest of the three. It found tonight's chores in two seconds in light mode.

| Finding | Response |
|---|---|
| The yellow clock and status text are close to the banned amber readout | Agreed. White text on flaps, with a lamp for the state. |
| Make the board real split-flap: cells per letter | Rejected. Titles are proportional text. Cells would need monospace or a span per letter. Title flaps span the column instead, so they read as fixed destination flaps, not highlighted text. |
| The pass reflows during the tear and the ghost box looks like a missing image | Agreed. No reflow, no ghost box. |
| Let the stub fall away completely, porthole and all | Rejected. The window is the done check and must stay on screen. |
| The sheet's band looks out of register, the form is stock | Agreed. The roundel by the title and ruled blanks. |
| A solid red primary button at night | Rejected. Red is the airline's, and errors are red. The dark primary is a lit white key. |
| "Duty free" reads as an error badge | Agreed. A navy shop sign. |
| The seat-belt sign reads as a person at a desk | Agreed. A belt buckle. |
| "Stop early" reads as a caption | Agreed. A pill. |
| The red tab indicator looks clipped | Agreed. It sits inside the bar. |
| The captain line is easy to miss. Make it a full-width PA bar in condensed capitals | Partly. It is bold, with the grille and a short red rule. No capitals, per the ban list. |
| Give Cody's bubbles a paper-ticket edge | Rejected. One more decorated surface in chat would compete with the captain line. |
| Portholes on every row become wallpaper | Kept. The window is the check, the one control every row needs. It replaces the circle at the same size. |
| The chat button covers a row; Chores buttons wrap | App layout, the same in every theme. Noted above as issues for the app. |
| A suitcase handle seems to sit under a board flap | Not a stacking bug. The handle's arch is open and the board shows through it. Left as drawn. |

## As built

The theme is `app/src/themes/jet-age.css`, `app/src/themes/jet-age.tsx` and its registry entry, labelled "Jet Age". Fonts are `@fontsource-variable/jost` and `@fontsource-variable/sofia-sans-extra-condensed`. The status bar colour matches the roof at the top of every page: `#ffffff` by day and `#1b2a43` at night. Screenshots from the real app on invented data are in [jet-age/built/](jet-age/built/), light on the left and dark on the right.

### Shared hooks

| Hook | Use in Jet Age |
|---|---|
| `greeting` touch, from Black Mesa | "Good morning from the flight deck" from 4am to noon. The app adds ", Name". |
| `late` class, new | The lit seat-belt sign, on a row and on a chore's own pass. |
| `.tag.area.quiet`, new | Summary's rows now carry their area, hidden by default. The board shows it as the gate. |

`late` and `.tag.area.quiet` are documented under "Shared hooks" in `app/DESIGN.md`. Neither changes anything for a theme that ignores it. Summary now loads the areas once and shares them with Around the house, so the page makes no extra request.

### Departures from the plan

| Plan | As built | Why |
|---|---|---|
| The board flips Boarding to Departed | The flip plays in lists, such as the Chores page. Done list rows carry a green Departed flap. | Summary lists only due chores, so a done chore leaves the board as soon as the data reloads, as a departed flight drops off a real board. Showing it longer would change the app. |
| Only due chores carry a flap in lists | Done chores carry a Departed flap too | It gives the flip a place to land, and every row reads as a flight. |
| The done notice is a board panel | Both the surprise line and the points line after a chore are board panels | The app shows the points as a separate notice, `.welcome-back`. |
| The seat-belt sign on rows | On rows and on a late chore's pass | The pass is where a person goes to do the chore. |
| The stamp sits in the pass's empty corner | A done pass is at least 142px tall | With only one line of tags, the stamp covered Start. |

### Real-app screenshot rounds

| Round | Found | Fixed |
|---|---|---|
| 1 | Summary, Chores, the pass, the sheet, Perks, Settings and the celebration matched the mock in light and dark. The picker shows Jet Age. The board's flip never showed, because Summary drops a done chore. The points notice after a chore was a plain white card. | Departed flaps in lists, so the flip plays on the Chores page. The points notice became a board panel. |
| 2 | A late chore's pass had no seat-belt sign. On a short done pass the stamp covered Start. | The pass got the sign and a minimum height when done. |
| 3 | Everything matched. | Done. |

Reduced motion, checked in the real app: marking a late chore done on its page runs no animations, mounts no tear and no celebration, and shows the Boarded stamp at once. Both durations resolve to 0.

`npm run check` passes. Biome reports 26 `noDescendingSpecificity` warnings in `jet-age.css`. They are warnings, not errors. The rule order is what the screenshot rounds tuned, and reordering it to quiet the linter would risk changing what each rule wins.

## Places

After Black Mesa turned each of its pages into a place in the facility, Jet Age did the same for the pages its first build left plain. Each place is something a traveller of about 1958 to 1965 saw or handled. None of them repeats a Black Mesa place: no floor plans, badges, gauges, switch panels, screens or alarms. Everything is CSS over the app's own markup, in the "places" section at the end of `app/src/themes/jet-age.css`. The artwork is SVG drawn for Cody and stored as data URIs in `--ja-*` properties. No airline's marks or liveries.

| Page | Place | How the CSS finds it |
|---|---|---|
| Areas | Baggage tags. Each area is a paper tag with an eyelet and a red band. The area is the destination under "To", and the owner is under "Passenger". | `.area-list .area-row` |
| Family, tonight | A seat map. The cabin has a rounded nose with the flight deck's windows and windows along both walls. Each person has a row, numbered from the front, and their dot is their seat, with a white cloth over the headrest. | `.plates` and `.plate` |
| Me, the totals | A hard suitcase with a handle and two latches. Each number is a label stuck on the case: an oval hotel label, a square airline label and a round one. | `.card:has(> .totals)` |
| Settings | A punched reservation card: manila stock, a clipped corner, faint printed columns, "Reservation card" and "Do not fold". An on-off setting is a printed slot when off and a punched hole when on. | `.card:has(> .settings)` |
| Calendar, today and week | The pocket timetable: the blue header band, times in the board's narrow figures down a ruled column, and every other line tinted. | `.page:has(> .cal-nav) .stack > .card`, and `.rows.events` |
| Calendar, month | The airline's wall calendar: an invented travel poster of a coast at sunset with a jet climbing over it, a nail hole, red weekday names, and today ringed in red pen. | `.month` |
| History | The captain's logbook: ruled lines, a red double margin, and each entry's time down the left of it. | Cards on the page that holds `.history-search` |
| Notes | Airmail. Each note is an envelope with the red and blue chevron border, a stamp and "By air mail". A sensitive note gets a red rubber stamp. The open note is an aerogramme, the pale blue letter that folds into its own envelope. | `.notes .note-link`, and the card holding `#note-body` |
| Just one | Cleared for takeoff. The chore waits at the end of a runway under open sky, with the clearance on a flap over its name. At night the runway is lit. | `.one`, `.one-body` and `.one-card` |
| Offline | Fogged in. The banner is weather grey and reads "Grounded by weather" before the app's own words. Fog drifts across the roof, and no jet takes off. The fog stays still with less motion. | `.offline`, and `:has(.offline)` on `.ja-roof` |
| Summary, nothing due | The board's last flap reads "All flights departed", with its green lamp. | `.empty` in the card holding `.rows`, on the page that holds `.wins` |
| High fives | Junior wings, the pin a stewardess gave a child on board, beside the tag. | `.tag.high-five` |
| Every page | The takeoff. See "The roof" below, which replaced the first CSS-only flyby. | `.ja-roof .jr-flyby` |

Paper places stay paper in dark mode: the tags, the card, the envelopes and the aerogramme. Each sets its own text tokens and `color-scheme: light`, so native controls such as the time picker stay readable. The stock is a shade darker at night so it doesn't glare.

### Departures from the pitch

| Pitch | Built | Why |
|---|---|---|
| Seat letters such as 1A, 1B | Row numbers only | The app stores no seat. CSS can count rows, and a letter per person would be invented data. |
| A "Personal" stamp on a sensitive note | The stamp reads "Sensitive" | It is the app's own tag. A theme restyles it and keeps its words. |
| The flyby as an `Ambient` touch | CSS only | A long CSS animation does the job with no code, and the reduced-motion media query stops it. |
| Summary's empty board on `.stack:has(.wins)` | `.page:has(.wins) .card:has(> .rows)` | Summary's cards now sit in `.grid.two`, not `.stack`. Black Mesa's "All clear" still uses the old selector, so it no longer shows. |

### Contrast

Every new text pair passes AA. Paper colours are the same in both modes unless the table says otherwise.

| Pair | Ratio |
|---|---|
| Tag ink `#13233B` on day stock `#FBF6E8` | 14.61 |
| Tag muted `#4F5868` on night stock `#E6DFCA` | 5.39 |
| Seat row number `#9FB0C4` on night row `#1C2B44` | 6.41 |
| Suitcase title `#FFFFFF` on `#34587A` | 7.44 |
| Label ink `#13233B` on yellow `#F2C94C` | 9.94 |
| Card print `#A8412C` on day stock `#F6ECCA` | 5.14 |
| Card print `#8F3520` on night stock `#E3D7B2` | 5.42 |
| Card muted `#5B4F33` on night stock `#E3D7B2` | 5.60 |
| Timetable band `#FFFFFF` on `#0B5C8E` | 7.15 |
| Weekday `#FF6B6F` on night `#142036` | 5.88 |
| "By air mail" `#0B5C8E` on night envelope `#E6EAEE` | 5.92 |
| Sensitive stamp `#A61B24` on night envelope `#E6EAEE` | 6.19 |
| Aerogramme label `#0B5C8E` on night paper `#CFDFEB` | 5.25 |
| Offline `#FFFFFF` on `#45566B` | 7.51 |
| Offline `#EAF0F6` on night `#2F3D50` | 9.61 |

The night card print first measured 4.23 on `#A8412C`. It moved to `#8F3520`.

### Screenshot rounds

On a throwaway database at 390 by 844, with invented notes and a fake calendar.

| Round | Found | Fixed |
|---|---|---|
| 1, light | Every place read. The poster's cream frame was cropped at the top and bottom. The logbook's margin ran through the date heading. The runway butted against Done. Summary's empty board didn't show, because the selector was out of date. | The frame is an inset shadow in CSS. The heading covers the margin. The runway is its own rounded panel with space under it. The empty board uses the current markup. |
| 2, dark | The night card print measured 4.23. The time picker's clock was pale on paper. The empty board's light frame was heavier than the board's own flaps. | The print darkened. Paper places set `color-scheme: light`. The frame went. |
| 3, both, and desktop | Everything matched. At 1280 wide the tags and the card lay out across the column. | Done. |

The screenshots are in [jet-age/places/](jet-age/places/). `dark.png` holds eight places at night.

`npm test` and `npm run check` pass. Biome's `noDescendingSpecificity` warnings in `jet-age.css` went from 26 to 41. They are warnings of the same kind as before. Each place's rules sit together in one block, and splitting them up by specificity to quiet the linter would scatter each place across the file.

## The roof, the lounge and the Me card

A second round after the places, from the user's review of the live app.

### The roof

The first roof was one small background image: a shell, five mullions, sky and an apron. The new roof is a scene, drawn as SVG by `JetAgeRoof` in `app/src/themes/jet-age.tsx`. It is the theme's `Ambient` touch. It portals into `.shell`, so it scrolls away with the page and sits under the offline banner. Its colours and loops are the "terminal, under its roof" section of `jet-age.css`, as `--jr-*` properties.

The scene is 1600 by 96 units and is cut from the middle, so a phone sees the centre 425 units and a desktop sees most of it.

| Part | By day | At night |
|---|---|---|
| Sky | Clouds drift across, one loop every 4 minutes | Stars twinkle, a moon, dark clouds drift |
| The far side | Hills, a hangar, the runway | The runway's edge lights |
| The tower | A flared glass cab | The cab is lit. The beacon on its roof flashes green, then white, as an airport beacon does. |
| The windsock | Swings in the wind | The same |
| The jet at its gate | White, the red cheatline, airstairs at the door | Its cabin windows are lit and its tail beacon blinks red |
| The apron | A baggage tug with three carts crosses, one loop every 52 seconds | The same |
| The takeoff | Every 46 seconds a jet rolls down the far runway, rotates and climbs out under the roof's edge, trailing a contrail | Only its lights |
| Offline | Fog rolls across the field and nothing takes off | The same, in grey |

With less motion nothing moves: the tug waits by the jet, the takeoff never shows and the beacon stays green. The SVG carries `aria-hidden`, so screen readers skip it. On a desktop it starts at the sidebar's edge.

### The lounge

Perks is the airline's members' lounge, about 1962.

| Part | What it is | How the CSS finds it |
|---|---|---|
| The plaque | A brass plate over the title: "Skylark Club · Members' lounge" | `h1::before` on the page that holds the balance card in its `.stack` |
| The bar | A view of the lounge bar under the title and the buttons. Sculpted plaster after the Flight Center, painted in the club's navy, with gold trim along the vault. Red banquettes, a mirrored back bar with backlit bottles, a fluted counter with a brass rail, red stools and globe pendants. In the evening the blues deepen and the shelves and pendants glow. | `.ja-lounge`, added to the page's header by `JetAgeLoungeClocks` |
| The world clocks | Four clocks over the bar, for London, Paris, Tokyo and New York, set to the real time in each city. The second hands sweep and the minute and hour hands creep. With less motion they stand still and move on once a minute. | The hands are SVG over the room, in the same coordinates |
| The carpet | A quiet dotted lattice under the whole page | `.shell:has(...)` |
| The menu | The perks for sale are the lounge's menu card: cream stock in a fine red double frame, "Lounge service" by the title, and a dotted leader from each perk to its price | `.card` holding a perk with a Buy button |

The membership card is the club card, as before.

The first build showed a teak room with a picture window onto a jet at its gate. In review it repeated the roof, so the room became the bar. The bar was mocked against teak, breeze blocks, glass mosaic, grasscloth and sculpted plaster. The user picked the plaster, then asked for it in the club's navy instead of cream. The gold trim got thicker so it reads as trim, not a cable, and the carpet strip went navy so the floor doesn't pull focus. The mock is [jet-age/lounge/bar-mock.png](jet-age/lounge/bar-mock.png).

The room is a background image, `--ja-lounge`. The hands come from `JetAgeLoungeClocks` in `app/src/themes/jet-age.tsx`, which shares the theme's `Ambient` touch with the roof. `clockAngles` turns a city's time into hand angles, and `app/tests/jetAgeClocks.test.ts` covers it.

### The Me card

On Me the club card also holds the points statement. "Skylark Club" sat at the top right over "Spend points", and the cheatlines ran along the bottom through the statement. On Me the cheatlines now run under the balance, "Skylark Club" sits beside the balance, and the statement reads below. The Perks page card is unchanged.

### Departures

| Asked for | Built | Why |
|---|---|---|
| The "Duty free" sign on the perks list | "Lounge service", on the card of perks for sale only | The old sign also landed on "Your perks", because bought perks use the same row. Scoping it to rows with a Buy button fixes that. |
| A first try at the carpet as a checkerboard | A dotted lattice | The checkerboard read as a transparent image, not a carpet. |

### Checked

On a throwaway database, at 390 by 844 in light and dark, and at 1280 wide. With less motion, no part of the roof animates in either mode. With motion, the day runs four loops and the night seven. `npm test` passes 1079 tests and `npm run check` exits 0. Biome's `noDescendingSpecificity` warnings in `jet-age.css` went from 41 to 45. Screenshots are in [jet-age/lounge/](jet-age/lounge/).
