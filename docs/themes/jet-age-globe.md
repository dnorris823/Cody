# Jet Age v2: the globe

This is the plan for the theme `jet-age-v2`. Dominic approved the mock and asked
to keep the first [Jet Age](jet-age.md), so both are in the picker. The theme is
built. [As built](#as-built) says what it looks like in the app and where it
differs from this plan. Everything after that section is the plan as approved.

The mock is [jet-age-globe-mock.html](jet-age-globe-mock.html). Download it and
open it in a browser. It needs no server and no network. It shows Summary,
Chores and Family, on a phone and on a desktop, in light and dark. The buttons
above each picture play Cody's part. All the data is invented. The source is in [jet-age-globe/src](jet-age-globe/src).

## As built

![Eight pages on a phone](jet-age-globe/built-phone.jpg)

![Cody and the Sunday reset on a phone](jet-age-globe/built-cody.jpg)

![Summary at night and Chores by day, on a desktop](jet-age-globe/built-desktop.jpg)

![Cody next to the page on a desktop](jet-age-globe/built-cody-desktop.jpg)

The code is in `app/src/themes/jet-age-v2/`. All the data in the pictures is
invented, and Cody's answers come from a stand-in.

### Where it differs from the plan

| Plan | In the app |
|---|---|
| This replaces Jet Age | It sits beside it |
| Sunday reset: the week's map, printed flat | A tape recorder. The reels turn while it listens. What people say is wiped at the end, and tape is what a recording was wiped from. The three steps are lighted signs |
| Plan: the tasks as stops, joined in order | The globe rests on the next task. I built the stops and took them out. Ten tasks made a knot of lines |
| Perks: how far your points have flown. History: the routes come off as you go back. Calendar: today on a board | Not built. These pages have the desk, the window and the enamel, and the globe doesn't add to them |
| The three-letter codes stand alone on Family | Each has the chore's title next to it |
| Sample questions send a message | They fill the box. Nothing is sent, and nothing costs money, until you press Send |

### What I checked

| Check | Result |
|---|---|
| 20 page views at 6 screen sizes, light and dark | No errors, no sideways scroll and no requests to an outside server |
| Text contrast on those pages | At least 4.5 to 1, except the initials in people's coloured squares, which every theme shares |
| Touch targets on phones and tablets | At least 44px, counting the room around small links |
| The teleprinter's grid, at 7 sizes, light and dark, in 8 states | Nothing off the grid once the paper stops moving |
| Frames drawn at rest | None, with someone on a chore and with Cody open. The circling planes are CSS animations |
| A phone four times slower than this PC | The board is up in 1.2 seconds. The light comes on 0.13 seconds after a tap. Most frames of a flight take 6ms, and the slowest took 62ms |
| Less motion, no WebGL2, and WebGL2 taken away and given back | All work |
| The other nine themes against `main`, 126 pairs of screenshots | The same, apart from pixels that also differ when `main` is compared with itself |
| Leaving the theme for four others | Nothing stays behind |
| Size | 28 KB of code, 10 KB of styles and 81 KB of fonts. They load only while the theme is on |

I have not tried it on a real phone. The slow phone above has this PC's graphics
card, so it says nothing about a phone's. The keyboard was a stand-in too.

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
| Teleprinter | Cody. The amber key opens it, and Cody's answer prints on sprocket paper. See [Cody, on the teleprinter](#cody-on-the-teleprinter). |
| The window | Mountains and a low sun by day. The northern lights at night. |

![The dials and the tidy clock](jet-age-globe/instruments.jpg)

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
| Chat with Cody | A strip of it stays above the machine, and turns to the chore Cody is talking about | [The teleprinter](#cody-on-the-teleprinter) |
| Sunday reset | The week's map, printed flat, to look at together before it clears | The reset steps |

![Chores, light and dark](jet-age-globe/chores.jpg)

![Family, light and dark](jet-age-globe/family.jpg)

![Desktop, light and dark](jet-age-globe/desktop.jpg)

## Cody, on the teleprinter

The first version was a sheet of paper laid over the page at a fixed height. It
cut through the globe at a different place on every page, and its text sat
between the green bars. This version is a machine with a place on the desk.

![The same chat on every page and size](jet-age-globe/teleprinter-pages.jpg)

### Where it stands

- Its top edge is the sill of the window. When Cody opens, the window rises to a
  strip of sky and globe, and the machine comes up to meet it. The page title
  stays in the window.
- On a phone it fills the space from the sill to the key row. A page key puts it
  away and goes to that page. The paper keeps its words for next time.
- On a desktop it stands in the window's column, over the dials. The page on the
  right stays in view and in use. When Cody marks a chore done, you see the
  board turn over and the plane fly.
- With the phone's keyboard up, the window and the key row fold away. A 390 by
  844 phone still shows 11 lines.

### What keeps it lined up

Everything on the paper sits on one grid of 28px lines. A green bar is three
lines. There is one sprocket hole a line. A photo is four lines and a card is
eight. The machine's height is a whole number of lines plus its metal parts, so
the paper starts and ends on a line at every screen size. The paper is as wide
as the text box under it.

### What it does

![An answer, a draft, a photo and a long answer](jet-age-globe/teleprinter.jpg)

| Part of the chat | On the machine |
|---|---|
| Your message | Blue and bold. Cody's answer is under it in navy. |
| Cody's answer | The type ball rides along under the letters and the paper feeds up a line at a time. A long answer prints faster, so none takes more than about three seconds. A tap on the paper prints the rest at once. |
| "Checking chores", "Thinking" and errors | A lamp and a line of text on the front panel. Green is ready, amber is working, red is a problem. |
| No connection | The message rolls back off the paper and returns to the text box. |
| A plan or steps that Cody drafted | A punched card. The holes spell its title in IBM's real card code. Nothing is saved until you press "Look it over" and save. |
| Photos and files | Printed on the paper with the name and size. Before you send, they wait above the text box with the warning about passwords. |
| New chat | The sheet tears off and a fresh one feeds in. |
| Past chats, and model, thinking and style | They open over the machine, at the same edges. |
| Reading back | Scroll the paper. New lines never pull you down while you read. |

At night the paper is dark blue with pale letters, so it doesn't glare at 11pm.
A small lamp lights the line being printed.

![Past chats, the choices, a plan to check, and the phone's keyboard](jet-age-globe/teleprinter-more.jpg)

### What I checked

- A script opened Cody on three pages, seven screen sizes, light and dark, and
  measured five states of the chat each time. Every edge met its neighbour
  within 0.6px, and every line of text sat on its own line.
- The type ball stayed within 14px of its letter in every frame.
- With the machine open and nobody on a chore, it draws no frames.
- The lowest contrast for text on the machine is 5.54.
- A screen reader needs the finished answer once, not letter by letter. The mock
  doesn't do this yet. The build must.
- I have not tried it with a real phone's keyboard. The mock shows a stand-in.

## Speed, battery and access

- The sphere is one rectangle and one shader. There is no 3D library. The mock
  is about 265 KB with its three fonts inside.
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

## Shared code the build added

`main` already let a theme bring its own layout. The Black Mesa work added that, and
`app/DESIGN.md` describes it under "A theme with its own layout". Jet Age v2 uses it
and adds these:

| Where | What it is |
|---|---|
| `server/app.ts` | One read of this week's finished chores: chore, person and time. The routes need everyone's, and `onChoreDone` hears only this device. |
| `src/themes/LookProvider.tsx` | A way for a theme to set Appearance, for the lamp switch. |
| `src/components/ChatWidget.tsx`, `src/themes/parts.ts` | A `Chat` part, described below. |
| `DESIGN.md` | The ban list gains one line: a soft gradient sky behind one white rounded card. |

### The chat panel

CSS alone can't do this one. The answer has to print by the word, the ball has
to follow the letters, and the window has to know the chat is open. Two changes
are enough:

1. The state in `ChatWidget.tsx` moves into a hook, `useChat()`. It holds the
   messages, the streaming answer, the tool being used, uploads, dictation,
   drafts, the model choice, past chats and errors. The app's own panel keeps its
   markup and calls the hook, so other themes don't change.
2. `parts.ts` gains `Chat`. The teleprinter calls the same hook. It keeps the
   app's own `PastChats`, `ChatChoiceSheet`, `PlanReviewForm` and `StepsEditor`,
   and styles them.

A new feature in the hook still needs a place on the teleprinter. `DESIGN.md` has a
rule that says so, and a test fails when the teleprinter misses one of the app's
chat pieces.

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
10. The teleprinter didn't line up with anything. It is now a machine with a
    fixed place and one line grid.
11. A finished route floated a little above the map, because the landing
    animation was dropped. The low view over the teleprinter showed it. Routes
    now lie flat.

## What Dominic decided

1. **The colours.** The airline's published values, mostly blues, with green for
   done and lit keys and amber for lamps.
2. **The codes.** They stay, next to the full titles.
3. **Cody as a teleprinter.** Yes, after the second version.
4. **The old Jet Age.** It stays in the picker. This one is "Jet Age v2".
