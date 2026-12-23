# Jet Age, second version: the globe

This plan replaces the theme described in [jet-age.md](jet-age.md). It is a
concept. Nothing here is in the app yet. Dominic approves the mock before the
build starts.

The mock is [jet-age-globe-mock.html](jet-age-globe-mock.html). Download it and
open it in a browser. It needs no server and no network. It shows Summary,
Chores and Family, on a phone and on a desktop, in light and dark. All the data
is invented. The source is in [jet-age-globe/src](jet-age-globe/src).

## The idea

The house is a small planet, and you run its airline from a dispatch desk in
the 1960s. A globe stands on the desk. Around it is the equipment of the
period, and every piece shows something real.

- Every area is a country. Its colour is its colour everywhere in the app.
- Every chore is an airport with a three-letter code made from its title. "Run
  the dishwasher" is DSH.
- Every person is a plane in their own colour, parked at the last chore they
  did.
- Doing a chore flies your plane there and inks the route. By Sunday the globe
  shows who went where all week.

![Summary, light and dark](jet-age-globe/summary.jpg)

## The equipment

A piece of equipment earns its place only if it does a job. The old theme put a
new prop on every page.

| Equipment | Its job |
|---|---|
| Split-flap board | Your list. Each code letter is a card, and the title and details share one wide card. When the list changes, the cards riffle to the new text. Rows never slide. |
| Lighted push-button | Marks a chore done. White glass until you press it, then green with a tick. |
| Seat-belt sign | The minimum. It stays lit until the minimum is done. Then it dings and goes dark: "All done. Free to move about." |
| Flip clock | The time. |
| Cockpit dials | The health of each area, from "Needs a visit" to "Fresh". The needle climbs when you do a chore there. |
| Elapsed-time clock | The 15-minute tidy. The green part is what is left. |
| Toggle switch | The globe's lamp, which is dark mode. |
| Lit key row | Navigation. The key for this page is pressed in, with its light on. |
| Teleprinter | Cody. The amber key opens it, and Cody's answer types out on sprocket paper. |
| The window | Mountains and a low sun by day. The northern lights at night. |

![The dials, the tidy clock and the teleprinter](jet-age-globe/instruments.jpg)

## Three directions

![The board and the climb](jet-age-globe/directions.jpg)

| Direction | What it is | Why it lost or won |
|---|---|---|
| The board | The whole app is one split-flap machine. Every page is flaps, and changing page flips them. | A phone fits 16 characters across. "Check everyone's travel documents" does not fit. It also has no reason for a light mode. |
| The climb | The view from a cabin window. Each chore climbs you closer to clear sky. | It looks good and says nothing about the house. A soft sky behind one white card is also what a generated page looks like now. |
| **The globe** | The house as a printed globe that you can turn. | It carries real information, it gives light and dark a real reason, and it works on every page. |

## Why light and dark both exist

Light is the day shift: arctic daylight, enamel panels, and the globe with its
lamp off.

Dark is the night shift. The room goes dark, and the globe, the signs and the
dials light up in amber. The northern lights are outside. German "duo" globes
from the 1950s had a lamp inside, and the lamp changed the map you saw. This one
works the same way.

The toggle on the desk sets that person's Appearance setting.

## What happens when a chore is done

1. The button lights green at once. The list never waits for the globe.
2. Half a second later the board riffles, and the finished chore drops to the
   bottom. Its button undoes it.
3. Your plane takes off, crosses the globe with its shadow under it, and lands.
   This takes about 1.3 seconds. The route stays.
4. The dial for that area climbs.
5. The chore that finishes the minimum turns off the seat-belt sign. Your plane
   takes the long way home, round the whole world in 3.4 seconds. That line
   stays on the globe all week.

Several chores ticked fast queue up, and the flights speed up. "Start" sends
your plane to circle over the chore until you finish or stop, so others can see
you are on it.

![The board mid-riffle, and the lap round the world](jet-age-globe/done.jpg)

## References

| Reference | What I take from it |
|---|---|
| [Alaska Airlines' published colours](https://auro.alaskaair.com/color/overview) | The colour values only: midnight blue, atlas blue, breeze blue, tropical green, palm green and calm blue. No logo, name, livery or wordmark. |
| [Rand McNally's Air Globe for American Airlines](https://www.georgeglazer.com/wpmain/wp-json/wp/v2/product/37141), George Glazer Gallery | A globe that shows one airline's routes, made for travel agencies. Collectors date it from 1945 to 1961. |
| [Columbus "Duo" globe](https://www.chairish.com/product/23988587/illuminated-model-duo-table-glass-globe-with-chrome-plated-semi-meridian-by-paul-oestergaard-for-co), Chairish | A lamp that changes the map, and a steel half ring that holds the globe. |
| [Solari's Cifra clocks](https://en.wikipedia.org/wiki/Cifra_3) and [split-flap boards](https://www.fondazionepirelli.org/en/activities/exhibitions/gino-valle-clocks-and-the-fusion-of-technology-and-design/) | One card for the hour and one for the minutes. Cards cut across the middle, with white letters. |
| [SABRE](https://www.ibm.com/history/sabre), IBM | An airline's own computer answering questions, in service by 1964. This is where Cody as a teleprinter comes from. |
| [Globe gores](https://blogs.loc.gov/maps/2025/03/globe-gores/), Library of Congress | Twelve printed paper strips glued on a ball. The seams on the globe are these, each a hair out of line. |
| [Airline baggage tags](https://slate.com/life/2012/10/the-beauty-of-the-airline-baggage-tag.html), Slate | The three-letter code as the biggest thing on the label. |

The map, the jets, the mountains and every instrument are drawn from scratch.

## The look

| Part | Choice |
|---|---|
| Type | Special Gothic Expanded One for titles and countries. Special Gothic Condensed One for the board, codes and numbers. Special Gothic for everything else. One family in three widths, OFL, on Fontsource. |
| Colour | Blues and greens carry the theme. Amber is the only warm colour, and it always means a lamp. |
| Shape | Flat shapes with one highlight and one lower edge. No photo textures, no screws, no fake leather. |
| Words | Plain. The page says "Up for grabs", not "Standby". The equipment sets the scene, so the words don't have to. The one exception is the seat-belt sign. |

### Colour tokens

I checked every pair in `tests/themes.test.ts` against these values, and all of
them pass. The lowest text pair is `--accent` on `--accent-soft` in light, at
5.16.

| Token | Light | Dark |
|---|---|---|
| `--canvas` | `#eef5f8` | `#05202f` |
| `--surface` | `#ffffff` | `#0a3048` |
| `--surface-sunk` | `#dfeaef` | `#0f3e5c` |
| `--text` | `#04263e` | `#e6f3f9` |
| `--text-muted` | `#3d5f76` | `#9cc0d2` |
| `--accent` | `#0060a6` | `#7cd0f0` |
| `--accent-soft` | `#d3e8f5` | `#124862` |
| `--cody` | `#7a4a00` | `#ffc857` |
| `--cody-soft` | `#ffedc7` | `#3a3010` |
| `--good` | `#1f6b47` | `#9fdc8a` |
| `--bad` | `#a3221a` | `#ffa294` |

The Cody tint sits 0.236 from the accent in light and 0.228 in dark. The floor
is 0.15. On the board, the details are 7.78 on their card and the titles 10.69.

## Every page

The window and the desk stay on screen while pages change. The globe turns,
moves or shrinks to suit the page. On a desktop it stands on the left, over the
dials and the signs, and the page is on the right.

| Page | Globe | Page |
|---|---|---|
| Summary | Rests on your next chore | Yours tonight, up for grabs, plans, the tidy, house health, recent changes |
| Chores | Turns to the country you are reading as you scroll. Tap a country to jump to it | One flat list with filters |
| Area | Zooms to the country | What it covers, its owner, its chores |
| Chore | Zooms to the airport | Every setting, with Done and Start at the top |
| Just one | Fills the screen, with one airport lit | One chore, Done, Not this one, Roll the dice |
| Plan | Shows the tasks as stops in order. "Waits for" is a connection | The tasks, by date |
| Family | Everyone's routes this week. Tap a person to see only theirs | Each person's evening, the split, who owns what |
| Calendar | A thin slice at the top | The week and month on enamel, with the most room of any page. Today's events are on a board |
| Perks | A small globe that shows how far your points have flown | The prices |
| History | Turn back the days and the routes come off | The log, with filters and undo |
| Me | Only your routes | Profile, totals, your chores |
| Notes, Settings, More | A thin slice at the top | Plain enamel pages, for reading and forms. No equipment except switches |
| Chat with Cody | Stays above the paper | The teleprinter, with a text box. Long answers scroll like paper |
| Sunday reset | The week's map, printed flat, to look at together before it clears | The reset steps |

![Chores, light and dark](jet-age-globe/chores.jpg)

![Family, light and dark](jet-age-globe/family.jpg)

![Desktop, light and dark](jet-age-globe/desktop.jpg)

## Speed, battery and access

- The sphere is one rectangle and one shader. There is no 3D library. The mock
  is about 215 KB with its three fonts inside.
- It draws only when something changes. I measured 0 frames in 1.5 seconds at
  rest. The northern lights ripple only while a plane flies or the globe turns.
- While someone is on a chore, their plane circles, and only the thin layer of
  routes redraws, 20 times a second. The build should move those planes with
  CSS, so this costs less.
- I have not tried it on a phone. The build needs a test on a real mid-range
  phone before the pull request is ready.
- With less motion, the globe jumps to the chore and the route is there. The
  board changes at once. No flight, no riffle, no typing.
- With no WebGL, the same map draws flat on a plain canvas. The build adds this.
- Everything the globe shows is also in the list, in words. The globe is never
  the only way to do something.
- Every button in the mock is at least 44px wide and 44px high. A sideways drag
  turns the globe, and an up or down swipe scrolls the page.
- A long title is set smaller, and a longer one runs on to the lower half of its
  card. No title is cut off, down to a 360px phone.
- Sound is a jet going over, the board's clatter and the cabin ding, made in the
  browser. It is off until a person turns it on.

## Shared code the build needs

The Black Mesa overhaul needs some of these too. The orchestrator thread picks
one approach for both, so none of this is built.

| Where | What is needed |
|---|---|
| `src/themes/registry.ts`, `touches.ts` | A theme can supply its own shell and its own page components. A page it leaves out shows the default. |
| `src/App.tsx` | The sidebar, the bottom bar and the page area move behind that shell. The shell stays mounted when the page changes, so the globe does too. |
| `src/pages/*.tsx` | Each page's loading and actions move out of its markup into a hook, such as `useSummaryPage()`. The default page and a theme's page then share one source, and no feature goes missing. |
| `src/components/ChoreRow.tsx` | The same split: a hook with done, start, stop, tags and errors, and the default markup on top. |
| Theme loading | A theme's own code loads only while the theme is active, through a dynamic import. No page does this today. |
| `src/themes/justDone.tsx` | The done event also says who did it, and fires for a chore someone else did. |
| `server/app.ts` | One read of this week's finished chores: chore, person and time. `/summary` returns only the last few changes. |
| `src/themes/LookProvider.tsx` | A way for a theme to set Appearance, for the lamp. |
| `shared/settings.ts` | A per-person setting for theme sounds, off by default. |
| `src/themes/ThemePicker.tsx` | A theme can supply a still picture for its preview. |
| `DESIGN.md` | The two rules that stop themes from changing layout and components need new wording. The ban list gains one line: a soft gradient sky behind one white rounded card. |

The board needs one more hook: the done notice and the undo it offers, so the
theme can put Undo on the row. The build removes the Jost and Sofia Sans Extra Condensed packages, the old
theme's code and `tests/jetAgeClocks.test.ts`.

## Before and after

The left phone of each pair is today's theme. The first one also shows the
Getting started card, which a new person sees until they finish it.

![Before and after](jet-age-globe/before-and-after.jpg)

## Critique

The first round was pink and turquoise, with a plain list. Dominic did not love
the colours and asked for the airline's palette, more 1960s technology and more
airline ambience. Notes from both rounds:

1. The open row pushed the third chore off a phone at 7am. Rows now start
   closed.
2. Family showed a big count for each person, which read as a ranking. It now
   shows the minutes each person has left tonight.
3. The first lap went over the poles and behind the list. It now follows a
   parallel, and the camera leads the plane.
4. "Start over" crashed, and a fast flick spun the globe more than once round.
   Both came from a test with real clicks and drags.
5. The globe kept drawing after the last plane landed. It now rests.
6. Every button on the board showed a green tick before it was pressed, so an
   unfinished chore looked done. The glass is now white and empty.
7. The mountains had saw-tooth edges and vertical seams. Each peak now has one
   ridge in three straight cuts, and peaks overlap in a fixed order.
8. Sam's blue route vanished on the blue sea at night. Routes now have a lit
   edge.
9. Long titles were cut off. They now run on to the lower half of the card.

## For Dominic to decide

1. **The colours.** They are the airline's published values. Only the balance is
   mine: mostly blues, green for done and lit keys, amber for lamps.
2. **The codes.** Everyone sees DSH and BTL next to the full titles. If they
   annoy you, the three cards can show a picture of the area instead.
3. **Cody as a teleprinter.** It suits short answers. A long chat on striped
   paper is a bigger commitment, and it can stay a plain chat instead.
