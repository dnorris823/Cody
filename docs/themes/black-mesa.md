# Black Mesa theme: design plan

Part of [Six themes, each with light and dark](https://github.com/dnorris823/Cody/issues/150). This is a seventh theme. It is a plan and a mock only. Nothing here is built into the app yet.

The subject is a government research facility in the New Mexico desert in the late 1990s, seen two ways. Light mode is the facility in daylight: putty wall panels, door plates, a painted band down the corridor, stencilled sector letters. Dark mode is the same place seen through the visor of a hazard suit: dark glass, amber readouts, lit indicator lamps.

The one bold thing is the instrument layer. Anything you press, and any number that measures progress, is an amber readout on dark glass. Cards that hold meters or the running timer are dark instrument windows set into the wall. That layer is the same in both modes. Around it, everything is quiet institutional beige or concrete.

Fans get a few rewards. A crowbar strikes the lamp when a chore is done. The celebration is the resonance cascade: a beam that fails and tears open a portal. The morning greeting is "Rise and shine". Nobody needs to know the games to check off a chore at 7am.

The mock is [black-mesa-mock.html](black-mesa-mock.html). Open it in a browser. It shows seven screens in light and dark at 390 by 844, with buttons that play the crowbar, the cascade and the boot.

## Theme id

`black-mesa`, as the brief proposed. The picker label is "Black Mesa". I considered `facility` and `sector-c`. Both hide the subject from the person choosing a theme, and the family picks this theme because they know the name. If the family ever wants a name that does not point at a game, "Facility" is the fallback label, and the id can stay.

## References

All art in the theme is drawn from scratch in SVG and CSS. None of these sources supply an asset.

| Reference | What I take from it |
|---|---|
| [Heads-up display](https://www.combineoverwiki.net/wiki/User:Barnz/Heads-up_display), Combine OverWiki | The first game's HUD is one orange-amber colour, given as RGB 255 160 0, with large numerals for health and suit charge. I take one amber for every readout, `#FFB627`, a step more yellow so it reads as a lamp and not as terracotta. I do not take its font or icons. |
| [Black Mesa Transit System](https://combineoverwiki.net/wiki/Black_Mesa_Transit_System), Combine OverWiki | The facility is sectors A to G linked by colour-coded lines, and the opening is a welcome from an automated announcer. I take sector letters for pages, a transit line through every chore list, and a calm, corporate welcome voice for the boot. |
| [Black Mesa Incident](https://combineoverwiki.net/wiki/Black_Mesa_Incident), Combine OverWiki | The cascade starts when a spectrometer runs at 105% against a safety buffer of under 90%. The beam pulses, expands, and tears a rift. I take the order of the celebration: pulse, open, lightning, collapse, flash. |
| [Lambda logo](https://combineoverwiki.net/wiki/Lambda_logo), Combine OverWiki | In the second game the resistance sprays a lambda near caches and safe houses. It means "you are safe here". I take a sprayed lambda, drawn without the circle, on the line that says the minimum is done. |
| [ANSI Z535.1 safety colours](https://blog.ansi.org/ansi/ansi-z535-1-2022-safety-colors-standard/), ANSI blog | Caution is safety yellow with black. I take yellow and black diagonal tape for the Due tag and the offline banner, and nowhere else. Tape that is everywhere stops meaning caution. |
| [NIH interior signage manual](https://orf.od.nih.gov/TechnicalResources/BiomedicalandAnimalResearchFacilitiesDesignPoliciesandGuidelines/Documents/InteriorSignageManual01091508.pdf), National Institutes of Health | Real federal lab signs are plain sans serif plates, light on dark or dark on light, with room codes. I take the door plate for card titles and the stencilled room code for area tags. |
| [Overpass](https://fontsource.org/fonts/overpass), Fontsource | Overpass is an open font based on Highway Gothic, the face on United States federal road signs. A federal facility in New Mexico would have used that lettering. It is the body and heading face. |
| [Big Shoulders Stencil](https://fontsource.org/fonts/big-shoulders-stencil), Fontsource | A condensed stencil face drawn from Chicago's industrial signage, with an open licence. I use it only for things a painter would stencil: sector letters and room codes. |

## Three directions

### A. Visor

The app is the suit's HUD. Everything is amber on dark glass, with HUD boxes for cards and a boot sequence on every open.

- Strong first impression for a fan.
- Light mode has no real subject. It becomes "the HUD, but beige".
- It lands on the ban list's near-black with one acid accent. Reading a chore list in amber at 7am is tiring.

### B. Facility

The app is facility software in a government lab. Putty wall panels, door plates, a painted corridor band, sector letters, stencilled room codes, hazard tape on doors.

- Light mode is the natural home. A facility office in daylight is a real place.
- Calm and legible for daily use.
- On its own it can read as tasteful beige office software with no thrill. The suit is missing.

### C. Anomalous Materials

The app is the test chamber's log. Every chore is a test run, done is "sample analysed", the celebration is the cascade. Green-yellow chamber glow, control-room terminals.

- The most dramatic celebration.
- Terminals pull toward monospace everywhere, which the ban list forbids as a default.
- Green-yellow on dark glass is the acid-accent tell, all day.

### The pick: B, with A as the instrument layer and C as the celebration

B gives light mode a real subject and keeps the chore list readable. A supplies the instrument layer: buttons, meters and numbers are amber on dark glass in both modes, and dark mode as a whole becomes the view through the visor. C supplies the celebration and the colour of a done lamp, so the green-yellow appears only at the moment something gets done.

The later games are a second, thinner layer. The Cody tint is the blue-white of the occupiers' screens. The win line carries a resistance lambda.

## Colour

### Light: Sector D in daylight

| Name | Hex | Role |
|---|---|---|
| Corridor putty | `#D7D1C1` | `--canvas` |
| Wall panel | `#ECE8DD` | `--surface`: cards, sheets |
| Wainscot | `#DFD9CA` | `--surface-sunk`: tags, tracks, the inactive tab |
| Graphite | `#1D2225` | `--text` |
| Graphite muted | `#474943` | `--text-muted` |
| Panel seam | `#A7A08E` | `--line` |
| Instrument glass | `#262D31` | `--accent`: primary buttons, active states, focus, links |
| HEV amber | `#FFB627` | `--on-accent`: the readout on every instrument |
| Pale amber | `#F2DDA4` | `--accent-soft` |
| Overwatch blue | `#24548F` | `--cody` |
| Test chamber green | `#335C0F` | `--good` as text |
| Alarm red | `#98231A` | `--bad` |

Supporting values: `--on-cody` `#F4F9FF`, `--cody-soft` `#DCE7F3`, `--on-good` `#16240A`, `--on-bad` `#FFFFFF`, `--on-person` `#FFFFFF`, `--calendar-chores` `#C76A14`.

Theme-private values:

| Name | Hex | Use |
|---|---|---|
| Corridor band | `#D9711A` | The painted band under each page title, the active folder tab edge |
| Hazard yellow | `#F2C12E` | Hazard tape, stencilled room codes, the sector plate |
| Lamp | `#A9D63A`, highlight `#E9FFA6` | A done check. Decoration on top of `--good`, which stays the text colour |
| Lamp off | `#B4BBA0`, dark `#26352C` | An undone check: the same lamp, unlit |
| Route | `#8E8775` | The transit line through a list |
| Spray | `#D9661A` | The lambda |
| Field | `#F5F2EA`, edge `#8C8574` | Inputs and selects |

Light mode is not a cream page. The canvas is a grey putty, darker and greyer than `#F4F1EA`, and the accent is near-black glass with amber, not clay.

### Dark: the facility at night, through the visor

| Name | Hex | Role |
|---|---|---|
| Night concrete | `#1B2527` | `--canvas`, a cold blue-green concrete |
| Panel | `#243134` | `--surface`, drawn at 92% so the visor rim shows through |
| Deep panel | `#2E3C3F` | `--surface-sunk` |
| Readout white | `#EEE7D6` | `--text` |
| Readout grey | `#A6B2AD` | `--text-muted` |
| Panel seam | `#3C4F53` | `--line` |
| HEV amber | `#FFB627` | `--accent` |
| Amber ink | `#1C1606` | `--on-accent` |
| Amber glass | `#3B321A` | `--accent-soft` |
| Overwatch blue | `#5CB8FF` | `--cody` |
| Cascade green | `#B2DE56` | `--good` |
| Alarm | `#FF7D62` | `--bad` |

Supporting values: `--on-cody` `#071622`, `--cody-soft` `#1B3340`, `--on-good` `#142006`, `--on-bad` `#2A0905`. The bottom bar is `#101719` in dark and `#262D31` in light, so the HUD strip is dark in both modes.

The canvas carries a soft dark rim at the edges, as if seen through a visor, a faint amber haze at the top, and a 9% concrete grain from an SVG noise filter: City 17. All three are background images on the shell, not tokens. The corridor band stays at full strength at night, in `#C9671A`, and door plates become beige signs, `#D8CCB0` with graphite text.

### Why dark is not the near-black tell

The ban list names `#0B0B0B` or `#111` with one acid accent. The outside critiques kept seeing dark mode as close to that tell. So the canvas lifted from `#162022` to `#1B2527`, a cold concrete, and dark mode kept the facility: the orange band, beige door plates, hazard yellow room codes. Dark mode carries three hues with separate jobs: amber for readouts and actions, green for done, blue for Cody. Green appears only on a lit lamp and the celebration.

## The Cody tint

The Cody tint is the cold blue-white of the occupiers' displays in the later games. It is the one colour in the theme that does not come from the facility. The in-joke for fans: the button that runs the AI wears the overseer's colour. A non-fan sees one blue button among charcoal and amber ones.

| Mode | Accent | Cody | OKLab distance |
|---|---|---|---|
| Light | `#262D31` | `#24548F` | 0.182 |
| Dark | `#FFB627` | `#5CB8FF` | 0.304 |

Both pass the 0.15 floor in `app/DESIGN.md`. The first dark Cody, `#9ED6FF`, was so pale it read as a disabled button, so it moved to a stronger blue. Cody buttons also carry faint horizontal scanlines, 1px every 3px at 7% white, like the occupiers' screens.

## Contrast

A script computed every ratio with the WCAG 2.2 relative luminance formula. Every text pair passes 4.5.

### Light

| Text | On | Ratio |
|---|---|---|
| Graphite `#1D2225` | Canvas, surface, sunk | 10.54, 13.12, 11.41 |
| Muted `#474943` | Canvas, surface, sunk | 5.99, 7.45, 6.48 |
| Accent `#262D31` as link | Canvas, surface, sunk | 9.17, 11.42, 9.93 |
| Amber `#FFB627` | Accent (primary button) | 7.97 |
| Graphite | Accent soft `#F2DDA4` | 11.97 |
| Cody `#24548F` | Canvas, surface, sunk | 5.03, 6.26, 5.44 |
| Cody | Cody soft `#DCE7F3` | 6.12 |
| `#F4F9FF` | Cody (Cody button) | 7.24 |
| Good `#335C0F` | Canvas, surface, sunk | 5.14, 6.40, 5.57 |
| Good | The win line | 5.77 |
| Bad `#98231A` | Canvas, surface, sunk | 5.32, 6.62, 5.76 |
| White | Bad (offline banner) | 8.11 |
| `#16240A` tick | Lamp `#A9D63A` | 9.58 |
| Plate text `#EFEADC` | Plate `#262D31` | 11.63 |
| Hazard `#F2C12E` room code | Plate `#262D31` | 8.28 |
| Nav label `#B9B4A6` | Bottom bar `#262D31` | 6.75 |

### Dark

| Text | On | Ratio |
|---|---|---|
| Readout white `#EEE7D6` | Canvas, surface, sunk | 12.71, 10.89, 9.29 |
| Muted `#A6B2AD` | Canvas, surface, sunk | 7.16, 6.13, 5.23 |
| Amber `#FFB627` | Canvas, surface, sunk | 8.93, 7.66, 6.53 |
| `#1C1606` | Amber (primary button) | 10.26 |
| Amber | Accent soft `#3B321A` | 7.22 |
| Cody `#5CB8FF` | Canvas, surface, sunk | 7.28, 6.24, 5.32 |
| Cody | Cody soft `#1B3340` | 6.12 |
| `#071622` | Cody (Cody button) | 8.51 |
| Good `#B2DE56` | Canvas, surface, sunk | 10.05, 8.62, 7.35 |
| Good | The win line | 5.81 |
| Bad `#FF7D62` | Canvas, surface, sunk | 6.24, 5.35, 4.56 |
| `#2A0905` | Bad (offline banner) | 7.34 |
| `#142006` tick | Lamp | 10.88 |
| Plate text `#1D2225` | Beige plate `#D8CCB0` | 10.08 |
| Hazard room code | Plate `#101719` | 10.74 |
| Nav label `#8E9C97` | Bottom bar `#101719` | 6.35 |

### Inside an instrument panel, both modes

| Text | On | Ratio |
|---|---|---|
| `#EEE7D6` | Panel top `#1C2427` | 12.80 |
| `#A6B2AD` | Panel top, panel sunk `#263235` | 7.21, 6.03 |
| Amber `#FFB627` | Panel top | 8.99 |

The tightest pair in the theme is alarm red on dark sunk at 4.56.

The done notice is dark glass `#172022` in both modes. Its text is 13.46, its amber points 9.46.

## Type

| Role | Face | Use |
|---|---|---|
| Signage | Overpass, variable, weights 400 to 800 | Body, card titles, buttons, numerals |
| Stencil | Big Shoulders Stencil, variable, weight 700 to 800 | Page titles, sector plates and room codes |

Packages: `@fontsource-variable/overpass` and `@fontsource-variable/big-shoulders-stencil`, both 5.3.1, both OFL. Neither is used by another theme. Ink uses League Gothic, which is condensed too, but it is not a stencil.

Overpass carries the app. Page titles are painted signs, 38px stencil at 800, sentence case. The second outside critique found the Overpass titles clean but anonymous, and the stencil gave them the facility's voice. Card titles are 15px at 700 on a door plate. Chore titles are 17px at 700. Body is 16px at 400. Numerals in meters use tabular figures at 800.

The stencil face appears in three places: page titles, the sector plate on each page's band, and the room-code area tag. A label a person reads to act on, such as a button or a field, is never in the stencil.

### No monospace

The theme uses no monospace anywhere. A HUD invites monospace numerals. Overpass has tabular figures, which line up the meters without a code font. The boot is written as a status list, not a terminal printout, for the same reason.

## Shape, density and shadow

The two modes have different radii on purpose. Light mode is pressed steel and painted plates. Dark mode is the suit's HUD, whose boxes have soft corners.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--radius-sm` | 3px | 6px | Fields, tags |
| `--radius-md` | 4px | 8px | Buttons, folder tabs |
| `--radius-lg` | 5px | 10px | The done notice |
| `--radius-xl` | 3px | 12px | Cards, the top of sheets |
| Instrument panel | 3px, in a 3px bezel | 3px, in a 3px bezel | A recessed glass window in the wall |
| Plates | 2px | none | Card titles, tags |
| Checks | round | round | The station lamp |

`--density` is 0.95. Facility software is a little denser than a notebook, and the row still fits a 390px phone with the details arrow on the same line.

Shadow:

- Light cards have no blur. They have a 1px top highlight and a hard 2px ledge in `#B3AC99`, like a wall panel that sits proud of the wall.
- Dark cards have a 1px inner highlight at 4% and one soft drop.
- Primary buttons have a 3px darker bottom edge, like a pressed key.
- The done lamp has a green glow when lit, and so does the active tab's bar. The boot's two HUD boxes glow. Every other amber numeral is flat, as a real readout is.

## Motion

| Name | Duration | Easing | Use |
|---|---|---|---|
| Short | 160ms | `cubic-bezier(.45,0,.15,1)` | Lamp on, button press, tab change |
| Medium | 340ms | `cubic-bezier(.45,0,.15,1)` | Meter fills, the done notice |
| Blast door | 340ms | `cubic-bezier(.7,0,.2,1)` | A sheet rising. Slow start, hard stop, no overshoot |
| Crowbar | 1600ms total | swing 290ms, hold, leave | The DoneMark |
| Cascade | 1800ms | beam 0 to 570ms, sphere from 470ms, collapse from 1440ms | The celebration |
| Boot | up to 1300ms | 110ms between lines, `steps(2)` flicker | The first open of the day |

Nothing moves on its own except the boot, once a day. No hover lift, no fade-and-slide on entry, no bounce.

With `prefers-reduced-motion`:

- The lamp lights at once.
- The crowbar rests on the lamp for 1.6 seconds without swinging, then disappears.
- The storm never mounts. The app already skips the celebration.
- The boot never shows.
- Sheets and the done notice appear without moving.

## Special touches

1. **The station lamp.** The done check is a lamp in a bezel, with fresnel rings in its lens. Unlit, it is dim green-grey glass. Done, it lights green-yellow with a glow. The tick stays inside, dark on the lamp, so the meaning never depends on colour.
2. **The transit line.** Every chore list has a 4px line running through the checks, like stations on a route map. When a chore is done, its stretch of line lights green. When every chore in "Yours tonight" is done, the whole line is lit. It is pure CSS on `.rows .chore::before`.
3. **The crowbar.** The DoneMark touch. A forged red wrecking bar, with a tight gooseneck, a split claw and bare steel at both ends, swings down and comes to rest across the lamp at -35 degrees, sparks, and leaves. It overhangs the card edge so it never covers the title. This is the brief's example joke, and it plays only after a person marks something done.
4. **The cascade.** The Celebration touch, in three phases on one canvas over 1800ms. First the spectrometer beam: a vertical shaft of green-yellow light with rings riding along it, pulsing wider as it passes its limit. At 470ms the beam fails and blows out into a portal sphere: a white-green core, short arcs crawling over its surface, three long bolts reaching for the walls, and two tilted rings turning opposite ways. A shockwave ring and green and pale blue motes spread out. At 1440ms the sphere collapses with a short flash. In light mode the room behind it darkens to 58% and the bolts get dark edges, so the cascade plays against dark in both modes. It lasts 1.8 seconds and takes no taps.
5. **The boot.** On the first open of each day, the suit boots over the blurred app. It opens like the tram's announcer: "Good morning, Alex. The time is 7:02 a.m. Three chores are waiting in Sector C, and the minimum tonight is two." Then a status list comes up line by line: chore monitoring, points ledger, area sensors, calendar link, Cody. Then tonight's line: a tram route with one station per chore on tonight's list, lit for each one done. Two HUD boxes show tonight's chores and the points balance in the bottom corners, where the suit keeps health and charge. It ends with "Have a very safe day." A tap anywhere skips it. It never shows twice in a day, and never with less motion. It makes no sound.
6. **Door plates.** Card and sheet titles sit on a plate, like a sign beside a lab door: a dark plate with off-white text by day, a beige plate with graphite text at night. Inside an instrument panel the title is off-white with no plate.
7. **The corridor band.** A painted band runs under each page title, full bleed: orange, a gap, then a thin charcoal line. It stays at full strength at night.
8. **Sector plates.** A small plate is fixed to the right end of the corridor band, with a stencilled sector letter chosen by the active tab with `:has()`. It matches the door plates: hazard yellow on glass by day, graphite on beige at night. Summary is D, for Administration. Chores is C, for Anomalous Materials, where everything started. Calendar is B and Family is A. The letter is decoration, written as `content: "C" / ""` so screen readers skip it.
9. **Instrument panels and HEV meters.** Any card that holds a meter or the running timer is a recessed dark glass window in a 3px metal bezel, set into the wall, in both modes: "Done this week", "Points", "Around the house" and the tidy timer. The CSS finds them with `.card:has(.wins)` and its kind, and redefines `--text`, `--text-muted`, `--accent` and `--line` inside them, so every component in them follows without a change. Bars are segmented. Panel titles are off-white. Counts are flat 28px amber numerals. The Points panel has a terminal on its right edge, so it reads as the suit's charge cell. A person's own colour stays as their bar fill, because it is data. Area freshness fades from amber to grey and never turns red. The running timer is 56px amber numerals over a segmented time bar.
10. **Charge cells.** The points chip is a small battery: amber fill, a darker edge and a terminal nub.
11. **Room codes.** The area tag is a stencilled room code in hazard yellow on a dark plate.
12. **Hazard tape, used sparingly.** Yellow and black tape marks only what needs care: the left edge of a Due tag and the offline banner. A sheet is not dangerous, so its leading edge is a blast-door lip instead: a 9px steel edge with a small amber lock lamp at the centre.
13. **The control strip.** The chore filters sit on a dark glass strip across the top of the list card, with their settings in amber. Anything you set is an instrument.
14. **Form codes.** A sheet carries a faint stencilled form code, "C-07", in its bottom corner at 7%, like a numbered facility form.
15. **The done notice.** It is a HUD pickup readout: dark glass in both modes, with the points in large amber numerals.

The chime surprise still plays when sound is on. The theme adds no sound, as the brief asks.

## The easter eggs

Each one is hidden and none changes how to use the app.

| Egg | Where | Who gets it |
|---|---|---|
| "Rise and shine, Alex" | The Summary greeting before 9am. After that it is "Good morning". | Anyone who heard the opening monologue of the second game |
| The crowbar | The done check | Every fan |
| The tram welcome | The first lines of the boot: the time, then where the chores are waiting | Anyone who rode the opening tram |
| "Have a very safe day." | The last line of the boot | Anyone who sat through the suit's first boot |
| Chores is Sector C | The sector plate | Fans who know where the cascade happened |
| The lambda | Sprayed beside "Minimum done. The rest can wait." | Fans of the second game: a lambda marks a safe place to rest |
| Overwatch blue | The Cody tint | Fans who notice the AI wears the occupiers' colour |
| A second lambda | Sprayed at 10% on the Recently card, bottom right | Fans who look closely: the resistance tagged the noticeboard |
| 105% | Nowhere | I rejected an area meter that could read 105%. A meter that lies is not a joke worth a wrong number. |

## What needs more than the theme contract

The contract today is one CSS file, a registry entry, fonts, and three touches. Most of this plan fits it. These parts do not:

| Part | Needs | Why |
|---|---|---|
| "Rise and shine" greeting | A new optional touch, `greeting(hour, name)`, that returns a string or nothing. `SummaryPage` asks the theme before its own `greeting()`. | CSS can't change the title's text without hiding it, which breaks screen readers. |
| The boot | The `Ambient` touch renders an overlay. `LookProvider` already mounts `Ambient` inside the React tree, so no code changes. `app/DESIGN.md` describes `Ambient` as setting CSS variables only, so the doc needs one line. The boot also needs tonight's count and the points balance, from the summary endpoint. | The overlay must read data, and Ambient has no data today. |
| Sector plates by page | Nothing new. `:has(.bottombar a.active[href="/chores"])` on the shell. It needs `:has()`, which iOS Safari has had since 15.4. On the desktop the bottom bar is hidden, so the selector would also look at `.sidebar a.active`. | |
| The transit line | Nothing new. It needs `:has()` for one rule that stops a lit stretch where a due chore starts. | |
| Instrument panels | Nothing new. `.card:has(.wins)`, `.card:has(.house-health)` and `.card:has(.timer-clock)`, with tokens redefined inside. | |
| The crowbar | The existing `DoneMark` touch. | |
| The timer's segmented bar | `TimerCard` sets `--left` on `.timer-clock`, the share of the 15 minutes still to run. One line in a shared component. | CSS can't compute time left from the clock's text. Without it, the bar shows full. |
| The cascade | The existing `Celebration` touch. | |
| A per-theme surprise line set | Not planned. The cheers stay as written. | Themes do not change copy. |

The `greeting` touch and the timer's `--left` are the only shared changes. Both are small, and other themes could use them.

## Review against the ban list and a no-brief default

I asked what I would produce for "a Half-Life theme" with no brief. The answer was a near-black page, orange accent, monospace everywhere, HUD corner brackets, scanlines over everything, a glitch effect on titles, and an orange lambda logo in the header. Here is what I changed.

| First idea | Problem | Change |
|---|---|---|
| Near-black page with one orange accent | Ban list item two | Dark is a blue-green slate. Amber, green and blue each have one job. Light mode is the facility. |
| HEV orange as the accent in light mode | Orange on beige reads as terracotta on cream, ban list item one | The light accent is dark instrument glass, with amber only as the readout on it |
| Monospace readouts | Ban list item seven | Overpass with tabular figures |
| HUD corner brackets on every card | A sci-fi template, not this game. The suit's HUD uses rounded boxes. | Rounded HUD boxes in dark, door plates in light |
| Scanlines everywhere | Decoration with no subject | Scanlines only on the Cody button, where they mean the occupiers' screens |
| The lambda logo in the header | Copies the series mark | A hand-sprayed lambda with no circle, in one place |
| ALL CAPS sign labels | Ban list item six | Sentence case everywhere, including the plates |

Checked against each item:

- **Cream with terracotta.** The canvas is grey putty. The accent is charcoal glass.
- **Near-black with one acid accent.** Covered above.
- **Broadsheet layout.** Not used.
- **One radius and one grey shadow.** Radius varies by size and by mode. Light cards have a hard ledge, not a blur.
- **Purple or gradients.** No purple. Gradients appear only as light on things: the lamp, the HUD haze, the visor rim and the storm.
- **ALL CAPS, middle dots, arrows on buttons.** None added. The app's own copy stays as written.
- **Monospace labels.** None.
- **Banned faces.** Overpass and Big Shoulders Stencil are not on the list.
- **Fade-and-slide-up, hover lift, bounce.** None. The crowbar's small recoil after the strike is the only overshoot, and it answers a tap.
- **Emoji and sparkles.** None. The Cody spark stays.

Against the other six themes: Ink owns zero radius and print rules, Nordic owns slate blue, Garden owns moss green, Sunny owns sticker shadows, Pastel owns cream and notes, Warm paper owns ruled paper. Black Mesa's dark slate is greener than Nordic's `#1a2d42`, and its amber-on-glass instrument layer appears in no other theme.

## Screenshot rounds

Each round: render every screen at 390 by 844 in light and dark with headless Chrome, look at them as a sheet, critique, fix.

| Round | Found | Fixed |
|---|---|---|
| 1 | The details arrow wrapped to its own line, so every row was twice as tall. The stencil sector letter painted over the first card, because the page head's stacking context drew after the card. The crowbar read as a candy cane: short, thick, round hook. The boot was so see-through that the Summary page muddied it. | Row gap 8px and a 30px details link. The letter moved to `main::before`, behind the page. The crowbar got a longer thin shaft, bare steel ends and a dark outline. The boot went near-opaque. |
| 2 | The crowbar's hook covered the first letter of the chore title. The boot had a dead empty middle. The Tell Cody sheet carried two buttons and a note that are not in the app. | The crowbar dropped to 64px so the hook ends over the check column. The boot blurs the app behind it and has a small amber reticle at the centre, where the suit's crosshair would be. The extra buttons went. |
| 3 | The crowbar now clears the title and reads as a crowbar across the lamp. The boot reads well over the blurred app. The big stencil "D" on Summary was cut off by the band and the first card, and looked like a rendering bug. A short page head can't hold a 150px letter. | The big wall letter went. A 30px sector plate now sits on the right end of the corridor band, in hazard yellow on glass, or as an amber outline in dark. It fits every page. The page head got 22px of bottom padding so the plate clears the Chores buttons. |
| 4 | The first outside critique (below). The celebration was stock forked lightning, and in light mode its green wash buried the list. Dark mode had lost the facility: no band, no plates. Hazard tape on every sheet meant nothing. The boot reticle was generic shooter decoration. The lambda looked like a clean vector. Small amber numerals blurred under their glow. | The celebration became the cascade: beam with coaxial rings, then the sphere. The light wash went from 42% to 16%. Dark mode got the band back, dimmed, and the door plates with amber text. Sheets got a blast-door lip and lost the tape. The reticle went, and the boot now opens with the tram welcome. The lambda's overspray doubled. Meter glow dropped from 10px to 5px. Light cards went to 3px corners. |
| 5 | Unlit lamps were grey discs and read as radio buttons. The running tidy timer, the most HUD-like number in the app, had no treatment. | Unlit lamps are dim green-grey glass, `#B4BBA0` in light and `#26352C` in dark, so lit and unlit are one lamp. The timer clock is 56px amber numerals over a segmented time bar. The dark Summary shows it mid-tidy. |
| 6 | The second outside critique (below), score 6 of 10. The screens people see 50 times a day had no suit on them in light mode. Dark mode still read as near-black plus amber. Light and dark used different component language. The crowbar still read as a question mark. The light cascade's bolts vanished on beige. Dark Cody looked disabled. The chat button's icon was invisible in light, from a mock CSS bug. Lamps looked like stock checkboxes. Overpass titles had no character. | Meter and timer cards became instrument panels in both modes, with 28px amber counts. The dark canvas lifted to concrete, the band runs at full strength at night, and plates are beige signs. The crowbar is mirrored, 84px, and overhangs the card edge so it never covers the title. The light cascade darkens the room around the rift and edges each bolt. Dark Cody went to `#5CB8FF`. The FAB bug is fixed. Lamps got fresnel rings. Page titles are 38px stencil. The bottom bar's sector letters went: the plate already says it. |
| 7 | The third outside critique (below), also 6 of 10. The crowbar still read as a walking cane. The light cascade turned the wall olive. The boot had a dead middle. Dark mode had amber on almost everything. Panels looked like cards. City 17 was invisible. The Chores list and sheets read as a tidy beige productivity app. | The crowbar was redrawn as a forged bar with a tight gooseneck and split claw, resting at -35 degrees. The light cascade darkens the room. The boot gained tonight's line, a tram route of the evening's chores. Panel titles, the boot heading and the sector plate left amber, and the chat button became glass with an amber icon in both modes. Panels became recessed windows in a metal bezel. Dark mode gained a concrete grain. The chore filters became a dark control strip. Sheet titles became door plates. |
| 8 | The fourth outside critique (below), 7 of 10, up from 6. The three meter panels were identical boxes. Glowing numerals are a dashboard cliché. Dark mode still put amber on select values and links. The Add a chore sheet had no facility material. The second layer needed one more hidden reward. | The Points panel became a charge cell with a terminal. Numeral glow went, except in the boot. Filter values and dark-mode card links went off-white with an amber underline. The sheet got a faint stencilled form code. A second lambda is sprayed faintly on the Recently card. The crowbar's claw split got wider. |

## Outside critiques

### Critique 1, after round 3

A fresh agent saw only the round 3 screenshots and the brief. It said the boot hit hardest and the celebration fell flat. Its findings, and what I did:

| Finding | Response |
|---|---|
| The celebration is stock electricity clip art. The cascade was a beam with rings. | Agreed. Rebuilt as beam, then sphere. |
| Dark mode loses the facility and sits near the near-black tell. Warm the surfaces to concrete. | Half agreed. The band and plates came back in dark. The canvas stays slate: Warm paper, Garden and Pastel already own warm brown-black. |
| One radius and one soft shadow on light cards | The light cards had a hard ledge, not a blur. I still dropped them to 3px so they read as steel. I did not chamfer corners: that is a sci-fi template, and the suit's HUD is rounded. |
| The crowbar reads as a candy cane and touches the title | Already fixed in round 3. The critic saw an older frame. |
| The ghost sector letter is cropped | Already replaced by the sector plate in round 3. |
| The four-point spark on "Sort it out" is the most recognisable AI glyph | Rejected. `app/DESIGN.md` fixes the Cody spark in every theme. It means "this costs money" app-wide. |
| Hazard stripes on every sheet lose meaning | Agreed. Tape now marks Due and offline only. |
| The lambda is a clean vector | Agreed. Heavier overspray. It already had a tilt and drips. |
| The boot crosshair is generic decoration | Agreed. Removed. |
| The chat button covers a row's details arrow. The done notice covers the meters. The filter panel pushes the list down. | Rejected for the theme. These are app layout, the same in every theme, and a theme may not move things. Worth a separate issue. |
| "Cody: Standing by" on the boot is under 3:1 | It was a mid-animation frame. The still frame now shows every line lit. |
| Glow blurs small amber numerals | Agreed. Glow halved. |
| Make the boot the tram announcer, with the real time | Taken, without the beep, because the brief says silent. |

### Critique 2, after round 5

A second fresh agent saw only the round 5 screenshots and the brief. It scored "a fan is blown away" at 6 of 10: the boot and the beam are real moments, but the everyday screens were a card stack with amber labels.

| Finding | Response |
|---|---|
| Make the meters an HEV readout in both modes, like the timer | Taken. This was the most important change in the whole loop. Light mode now has the suit on every Summary screen. |
| Dark mode is still near-black plus amber. Carry the facility in: full-strength band, beige plates, test-chamber green for done. | Taken. Green was already the done colour. |
| Redraw the crowbar larger, straight shaft, split claw | Taken in part. It is larger and overhangs the card. A crowbar has a hook, so the hook stays. |
| Every card has the same black slab label, this theme's eyebrow | Partly. Panels now use amber labels with no plate, so the slab is no longer on every card. Plates stay on wall cards, where they are door signs. |
| Segmented bars are stock retro HUD, and person colours fight the amber | Kept. The suit's own aux power bar is segmented. Person colours are data under `app/DESIGN.md`. |
| Lamps are stock checkboxes | Fresnel rings in the lens. |
| Nav sector letters read as footnote markers | Removed. |
| Headline type has no institutional character | Page titles moved to the stencil face. |
| Light and dark use different button and label language | Plates and panels now match across modes. Primary buttons stay different on purpose: by day an instrument is dark glass with an amber readout, at night it is the lit amber key. |
| The light cascade is weaker: thin bolts vanish, the wash turns the wall pea green | Taken. Dark edges on bolts, a darkened room around the rift. The wash was already cut to 16%. |
| Dark Cody reads as disabled | Taken. `#5CB8FF`. |
| The light chat button is a grey icon on near-black | A mock bug. Fixed. In the app the FAB uses `--on-accent`, amber. |
| Small grey text under 4.5 | Measured. Every pair passes: muted on sunk is 6.48 in light, 5.23 in dark. Sizes are the app's own. |
| Text links and chevrons are small tap targets. The FAB covers a row. | App layout, the same in every theme. Worth a separate issue. |
| The cascade hides the rows and the toast | It runs 1800ms, set by the app, with pointer events off, so Close always works. |

### Critique 3, after round 6

A third fresh agent saw the round 6 screenshots. It also scored 6 of 10 and said the moments land but the space between them is plain.

| Finding | Response |
|---|---|
| The crowbar reads as a red walking cane | Redrawn: straight forged shaft, tight gooseneck, split claw, bare steel ends, resting at -35 degrees. |
| The light cascade turns the screen olive. Scrim it dark. | Taken. A 58% dark scrim in light mode. |
| The stencil breaks up headings at phone size | Partly. Page titles keep the stencil at 38px, where it reads. Sheet titles moved to door plates in Overpass. |
| Dimmed titles and "Tap to skip" look under 4.5 | Measured at 6.13 and 6.35. No change. |
| The boot has 260px of empty glass | Filled with tonight's line, which carries information. |
| Dark mode has amber on everything | Taken. Amber is now for readouts, primary actions and the active tab only. |
| Panels are the same rounded card with a 1px border | Taken. Recessed glass in a 3px bezel, 3px corners. |
| City 17 concrete is invisible | Taken. A faint grain on the dark canvas. |
| The Chores list and sheets are plain | The filters became a control strip and sheet titles became plates. The rows stay calm on purpose: they are the 7am working surface. |

### Critique 4, after round 7

A fourth fresh agent got the same prompt as the third, to see if the score moved. It went from 6 to 7. It named the boot the best screen and said the crowbar, the segmented meters and the tram-line lamps all land.

| Finding | Response |
|---|---|
| The crowbar still reads as a candy cane at this size. Notch the claw, flatten the chisel. | The claw split is wider. The chisel end was already flat. A crowbar has a hook, and the bar now has the gooseneck and forged shaft of a real one. |
| Add a chore: put hazard tape back on the sheet's edge, a stencil title, a faint room code | The faint code is taken. The tape stays off, because critic 1 rightly said tape on a harmless form means nothing. The stencil title stays off, because critic 3 found it hard to read at that size. |
| The light cascade turns olive. Add a dark scrim. | Already done in round 7. The 58% scrim is in this frame, though the bright core still floods the middle at its peak. |
| Make the lambda look sprayed. Hide a second one behind Recently. | The first already has overspray and drips. The second is taken. |
| AA: the dimmed done title, the amber Minimum chip, Tap to skip | Measured at 6.13, 7.22 and 6.35. All pass. |
| Amber does everything in dark | Select values and links went off-white. |
| Glowing numerals are a cliché | Taken. Flat amber. |
| Three identical meter boxes | The Points panel became the charge cell. |
| Square the meter panels off from the soft sheets | Panels were already 3px in a bezel, sheets 12px in dark. |
| The boot is the same in both modes. Do a frosted beige light version. | Kept the same. The boot is the suit's HUD, which is glass whatever the room looks like. |

## Where it stands

Four outside critics scored it 6, 6, 6 and 7. Each round fixed what they agreed on. The moments that land with every critic are the boot with the tram welcome, the cascade, the crowbar and the HEV meters. The critics kept asking for more on the everyday list. I kept the rows calm on purpose, because those rows are what a person checks at 7am. The theme puts its character around them: the plates, the band, the lamps, the line and the panels.

Screenshots of the final mock are in [black-mesa/](black-mesa/), at 390 by 844 in light and dark.

## As built

The theme is in `app/src/themes/black-mesa.css` and `app/src/themes/black-mesa.tsx`, with its registry entry and two Fontsource packages: `@fontsource-variable/overpass` and `@fontsource-variable/big-shoulders-stencil`. Screenshots of the real app are in [black-mesa/app/](black-mesa/app/), at 390 by 844 in light and dark, plus one desktop frame.

### The three shared hooks

Each one is optional. A theme that ignores it behaves exactly as before. All three are in "Shared hooks" in `app/DESIGN.md`.

| Hook | What it does | Differs from the plan |
|---|---|---|
| `greeting` touch | A function from the hour to the Summary greeting, or `null` to keep the app's own. The page adds the name. | The plan had `greeting(hour, name)`. The page already adds the name, so the touch takes the hour only. |
| `--timer-left` | `TimerCard` sets it on the running clock: the share of the tidy still to run, 1 down to 0. | The plan called it `--left`. The longer name says what it belongs to. |
| `loadDay` | A prop on every `Ambient` touch. It loads the person's name, chores due now, the minimum evening and their points from `/summary`, only when called. | The plan wanted the data "given to" Ambient. A lazy loader means Nordic, and any theme without an Ambient, make no new request. |

### Departures from the mock

| Part | Mock | As built | Why |
|---|---|---|---|
| The boot's route | One station per chore on tonight's list, lit for each one done | One station per minimum-evening chore, lit for each one done, captioned "Tonight's minimum" | The summary endpoint lists only chores still due, so it can't say how many of tonight's list are done. The minimum has both numbers. |
| The boot's HUD boxes | "Tonight" and "Points" | "Due" and "Points" | "Due" says exactly what the number counts. |
| The boot's timing | Lines over about 1.3 seconds | Lines from 200ms, 110ms apart. It holds, then lifts at 3.4 seconds like a blast door, in 340ms. Any tap or key lifts it at once. | Reading the welcome takes longer than the lines take to appear. |
| The boot's copy | Fixed numbers | The real time, the real count in words up to ten, and "the minimum is done" when it is | Live data |
| Points balance | Not in the mock | On Perks and Me, a card holding `.balance` is an instrument panel too, with 44px amber numerals | Round 1 of the app loop: the balance is exactly what the instrument layer is for |
| `--on-good` in light | Not set | `#eef7da` | The contrast test checks the tick on `--good` at 3:1. The lamp draws its own dark tick, `#16240a`, on its own green, so nothing on screen changes. |
| Cascade colours | CSS variables | Hex values in `black-mesa.tsx` | The cascade draws on a canvas. `src/themes/` is where raw colours are allowed. |
| Cascade motes | Random | Fixed positions per frame | A steady pattern reads as particles leaving the rift, and avoids flicker on slow phones |
| Sector plates | Four primary tabs | The same. Pages reached from More, such as Perks and Settings, have no plate. | The plate follows the bottom bar's active tab, and More pages have none. |
| Desktop | Not in the mock | The band reaches the sidebar. The sidebar's active link is glass with amber. | The desktop page has 40px of padding instead of the 16px gutter. |

One thing I left alone: on a desktop, "Done this week" stretches to the height of "Yours tonight" beside it, so a tall empty instrument panel shows. The grid belongs to the components, and a theme does not move things.

### Screenshot rounds in the app

| Round | Found | Fixed |
|---|---|---|
| 1 | Everything matched the mock in both modes: the plates, the band, the lamps and line, the panels, the timer bar, the crowbar on a just-done row, the sheet's form code, the boot with live data, the cascade and the picker entry. The Perks balance was a plain number on a wall card. | A card holding a points balance is an instrument panel. |
| 2 | With less motion, the boot never mounts and the crowbar rests still. On a desktop, the corridor band stopped 24px short of the sidebar. | The band reaches 40px on wide screens. |
| 3 | Nothing new in light or dark at 390 by 844. | |

## Places

After Jet Age turned its pages into an airport, each Black Mesa page became a
place in the facility. The mock is `docs/themes/black-mesa-places-mock.html`.
Everything is CSS over the app's own markup, in the "places" section of
`app/src/themes/black-mesa.css`. The artwork is SVG drawn for Cody and stored
as data URIs in `--bm-*` properties. Nothing comes from the game.

| Page | Place | How the CSS finds it |
|---|---|---|
| A chore | Household access card. The station lamp is the reader: red while the chore waits, green once done, with "Access granted" | `.card:has(> .chore-hero)` |
| Perks | A suit charger on the wall: a hose bay, a green screen with the balance, a control strip and three canisters. After a purchase the screen turns amber, says "Dispensing" and the canisters drain. Perks are bolted plates with a green price readout. | The balance card without a feed, and `:has(.bought)` |
| Calendar, today and week | A departures board, with times in amber | `.card:has(> .rows.events)` |
| Calendar, month | A schedule board. Each event is a bar in its calendar's colour. Today is framed in amber. | `.month` |
| Family | Personnel badges in two columns | A card whose title is a person |
| Areas | A floor plan: three rooms to a row, wings of six, a corridor between wings | `.area-list` |
| Just one | A test chamber: an emitter, a beam and a platform | `.one-body` |
| History | Windows on a facility terminal of about 1998 | Cards on the page that holds `.history-search` |
| Notes | Personnel files. The list is a steel filing cabinet: a drawer for the household and each person, with a typed label and a pull. Each note is a manila folder, and the open one is pulled up. A sensitive note gets hazard tape on its tab and a red stamp. The open note is a "Household file" or "Personnel file" page, stamped "Restricted" when sensitive. Cody's questions are a staff intake form. | `.notes`, `.note-group`, the card holding `#note-body`, and `.questionnaire` |
| Settings | A breaker panel. Every on-off setting is a breaker handle. | `.card:has(> .settings)` |
| Me | A personnel badge, then the suit's readout: amber striped numerals with drawn icons | The facts card holding a person, `.totals`, and the balance card with a feed |
| Offline | A red beacon turns on the alarm strip. It stops with less motion. | `.offline` |
| Summary, nothing due | A light bar and an "All clear" plate | `.empty` on the page that holds `.wins` |
| High fives | A mug beside the tag | `.tag.high-five` |

### Departures from the places mock

| Item | Mock | Built | Why |
|---|---|---|---|
| Access card fields | Room, sector, cardholder, cycle and clearance, with a photo | The card's own tags under "Clearance", and the reader | The chore card holds the tags and the buttons. The title, area and owner live elsewhere on the page, and a theme does not move things. |
| Departure status | "Departed", "Boarding", "On time" | Not shown | An event carries no state that says it has started. Adding one is app work. |
| Canister levels | Follow the points | Fixed: full, nearly full, half. Two drain after a purchase. | CSS can't read the balance. The screen shows the real number. |
| History monitor | One window inside a beige monitor | One window per card | The page is several cards. Each card is its own window. |
| "I owe you a beer" | The words on the tag | A mug beside the app's own words | The tag's words say how many high fives there were. |
| Area tint | Rooms that need a look are tinted | Not tinted | The freshness value lives on the meter, inside the room. "Needs attention first" already sorts them to the front. |
