# Jet Age, second version: the globe

This plan replaces the theme described in [jet-age.md](jet-age.md). It is a
concept. Nothing here is in the app yet. Dominic approves the mock before the
build starts.

The mock is [jet-age-globe-mock.html](jet-age-globe-mock.html). Download it and
open it in a browser. It needs no server and no network. It shows Summary,
Chores and Family, on a phone and on a desktop, in light and dark. All the data
is invented. The source is in [jet-age-globe/src](jet-age-globe/src).

## The idea

The house is a small planet. A 1960 airline counter had a globe on it that
showed where the airline flew. This is that globe, and the airline flies your
chores.

- Every area is a country. Its colour is its colour everywhere in the app.
- Every chore is an airport with a three-letter code made from its title. "Run
  the dishwasher" is DSH.
- Every person is a plane in their own colour, parked at the last chore they
  did.
- Doing a chore flies your plane there and inks the route. By Sunday the globe
  shows who went where all week.

The globe is not decoration above the app. It answers questions the list
can't: which rooms have work waiting, who is on a chore now, and what the week
looked like.

![Summary, light and dark](jet-age-globe/summary.jpg)

## Three directions

![The board and the climb](jet-age-globe/directions.jpg)

| Direction | What it is | Why it lost or won |
|---|---|---|
| The board | The whole app is one split-flap machine. Every page is flaps, and changing page flips them. | A phone fits 16 characters across. "Check everyone's travel documents" does not fit. It also has no reason for a light mode. |
| The climb | The view from a cabin window. Each chore climbs you closer to clear sky. | It looks good and says nothing about the house. A soft sky behind one white card is also what a generated page looks like now. |
| **The globe** | The house as a printed globe that you can turn. | It carries real information, it gives light and dark a real reason, and it works on every page. |

## Why light and dark both exist

Light is the ticket office by day. The globe is off, and a tall window reflects
on its varnish.

Dark is the same room at night, lit by the globe. German "duo" globes from the
1950s had a lamp inside, and the lamp changed the map you saw. Here the lamp
glows through the paper, and a finished chore becomes a light on the map.

A bulb button on the globe turns the lamp on and off. It sets that person's
Appearance setting.

## What happens when a chore is done

1. The ring fills and ticks at once. The list never waits for the globe.
2. Your plane takes off, crosses the globe with its shadow under it, and lands.
   This takes about 1.3 seconds. The route stays.
3. The row moves down to the finished ones, with Undo.
4. The chore that finishes the minimum gets the long way home. Your plane flies
   round the whole world in 3.4 seconds, and the globe turns under it. That
   line stays on the globe all week.

Several chores ticked fast queue up, and the flights speed up. "Start" sends
your plane to circle over the chore until you finish or stop, so others can see
you are on it.

![The lap round the world](jet-age-globe/lap.jpg)

## References

| Reference | What I take from it |
|---|---|
| [Rand McNally's Air Globe for American Airlines](https://www.georgeglazer.com/wpmain/wp-json/wp/v2/product/37141), George Glazer Gallery | A globe that shows one airline's routes, made for travel agencies. Collectors date it from 1945 to 1961. |
| [Columbus "Duo" globe](https://www.chairish.com/product/23988587/illuminated-model-duo-table-glass-globe-with-chrome-plated-semi-meridian-by-paul-oestergaard-for-co), Chairish | A lamp that changes the map, and a steel half ring that holds the globe. |
| [Globe gores](https://blogs.loc.gov/maps/2025/03/globe-gores/), Library of Congress | Twelve printed paper strips glued on a ball. The seams on the globe are these, each a hair out of line. |
| [Girard's work for Braniff](https://www.thehenryford.org/collections/explore/articles/the-end-of-the-plain-plane-campaign), The Henry Ford | One strong flat colour per plane. The flat inks and the pink come from this kind of palette. |
| [Airline baggage tags](https://slate.com/life/2012/10/the-beauty-of-the-airline-baggage-tag.html), Slate | The three-letter code as the biggest thing on the label. |

No airline's mark, livery or poster is copied. The map, the jets and the stand
are drawn from scratch.

## The look

| Part | Choice |
|---|---|
| Type | Special Gothic Expanded One for titles and countries. Special Gothic Condensed One for codes and numbers. Special Gothic for everything else. One family in three widths, OFL, on Fontsource. |
| Shape | Flat colour blocks with a 3px corner. No cards, no borders between rows, no shadows. |
| Words | Plain. The page says "Mark done", not "Depart". The globe tells the story, so the words don't have to. |

### Colour tokens

I checked every pair in `tests/themes.test.ts` against these values, and all of
them pass. The lowest text pair is `--bad` on `--canvas` in light, at 4.93.

| Token | Light | Dark |
|---|---|---|
| `--canvas` | `#f4b9c1` | `#2a0d1a` |
| `--surface` | `#ffffff` | `#371424` |
| `--surface-sunk` | `#fbeceb` | `#4a1d30` |
| `--text` | `#3a0f1f` | `#ffeadb` |
| `--text-muted` | `#6b3a49` | `#dbaaa5` |
| `--accent` | `#8a1538` | `#ffbf8c` |
| `--accent-soft` | `#fbdfe0` | `#5a2638` |
| `--cody` | `#1f64a3` | `#76d6cc` |
| `--cody-soft` | `#e3eff8` | `#1f3a3c` |
| `--good` | `#0f6a55` | `#8fdcae` |
| `--bad` | `#9a1c0f` | `#ff9f8a` |

The Cody tint sits 0.249 from the accent in light and 0.176 in dark. The floor
is 0.15.

## Every page

The globe is one object that stays on screen while pages change. It turns,
moves or shrinks to suit the page. On a desktop it stands on the left, with its
steel ring and foot, and the page is on the right.

| Page | Globe | Page |
|---|---|---|
| Summary | Rests on your next chore | Yours tonight, up for grabs, plans, the tidy, house health, recent changes |
| Chores | Turns to the country you are reading as you scroll. Tap a country to jump to it | One flat list with filters |
| Area | Zooms to the country | What it covers, its owner, its chores |
| Chore | Zooms to the airport | Every setting, with Done and Start at the top |
| Just one | Fills the screen, with one airport lit | One chore, Done, Not this one, Roll the dice |
| Plan | Shows the tasks as stops in order. "Waits for" is a connection | The tasks, by date |
| Family | Everyone's routes this week. Tap a person to see only theirs | Each person's evening, the split, who owns what |
| Calendar | A thin slice at the top | The week and month, with the most room of any page |
| Perks | A small globe that shows how far your points have flown | The prices |
| History | Turn back the days and the routes come off | The log, with filters and undo |
| Me | Only your routes | Profile, totals, your chores |
| Notes, Settings, More | A thin slice at the top | Plain pages, for reading and forms |
| Sunday reset | The week's map, printed flat, to look at together before it clears | The reset steps |

![Chores, light and dark](jet-age-globe/chores.jpg)

![Family, light and dark](jet-age-globe/family.jpg)

![Desktop, light and dark](jet-age-globe/desktop.jpg)

## Speed, battery and access

- The sphere is one rectangle and one shader. There is no 3D library. The mock
  is about 200 KB with its three fonts inside.
- It draws only when something changes. I measured 0 frames in 2 seconds at
  rest.
- While someone is on a chore, their plane circles, and only the thin layer of
  routes redraws, 20 times a second. The build should move those planes with
  CSS, so this costs less.
- A flight held 6 ms a frame on this PC, also with the CPU slowed 6 times. That
  does not slow the graphics chip, so it says nothing sure about a phone. The
  build needs a test on a real mid-range phone before the pull request is
  ready.
- With less motion, the globe jumps to the chore and the route is there. No
  flight, no spin, no circling.
- With no WebGL, the same map draws flat on a plain canvas. The build adds this.
- Everything the globe shows is also in the list, in words. The globe is never
  the only way to do something.
- Every button in the mock is at least 44px wide and 44px high. A sideways drag
  turns the globe, and an up or down swipe scrolls the page.
- Sound is a jet going over and wheels touching down, made in the browser. It
  is off until a person turns it on.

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

The build removes the Jost and Sofia Sans Extra Condensed packages, the old
theme's code and `tests/jetAgeClocks.test.ts`.

## Before and after

The left phone of each pair is today's theme. The first one also shows the
Getting started card, which a new person sees until they finish it.

![Before and after](jet-age-globe/before-and-after.jpg)

## Critique

1. The open row pushed the third chore off a phone at 7am. Rows now start
   closed.
2. A chore that isn't due had a faded tag, which failed contrast. It now has an
   outlined tag.
3. Family showed a big count for each person, which read as a ranking. It now
   shows the minutes each person has left tonight.
4. The first lap went over the poles and behind the list. It now follows a
   parallel, and the camera leads the plane.
5. The lamp burned the yellow and cream countries to white. The shader now
   rolls off the brightest inks.
6. The globe hid its own country behind the caption on Chores. It moved.
7. "Start over" crashed, and a fast flick spun the globe more than once round.
   Both came from a test with real clicks and drags.
8. The globe kept drawing after the last plane landed. It now rests.

## For Dominic to decide

1. **The pink.** It is the loudest choice here. A cobalt blue version also
   worked, and swapping it is a change of colour values only.
2. **The codes.** Everyone sees DSH and BTL next to the full titles. If they
   annoy you, the tag can hold a plain block of colour instead.
3. **The lamp button.** It is a second way to change Appearance, one tap from
   every page.
