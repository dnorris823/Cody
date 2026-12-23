# Black Mesa, the section: concept and plan

This is a proposal. Nothing here is built into the app. The concept needs a yes
before the build starts. With one, this theme replaces the current one and keeps
the id `black-mesa`. The current theme's plan is
[black-mesa.md](../black-mesa.md).

Open [mock/black-mesa-section.html](mock/black-mesa-section.html) in a browser.
It is one file and needs no server. [shots](shots) has stills, including the
current theme and this one side by side.

## The idea

The facility is a real place, and the family's home is inside it. A mesa in the
New Mexico desert is sliced open like an architect's model. Every area of the
home gets the room that does the same job. The kitchen is the test chamber. The
laundry is a hall of enormous front loaders. The bathroom is the coolant tank.

A room is dark while work waits in it. When you finish a chore, you throw a
breaker and that room's lights strike on. By the end of the evening the whole
mountain is lit, and you did that.

The app never leaves this one place. Each page is a camera position. Summary
shows the whole mountain. Chores walks down the building room by room as you
scroll. Calendar goes to the tram platform, which has seven bays, one for each
day of the week.

## Why the current theme loses

I ran the current theme on all 14 pages in both modes before I drew anything.

- It is the first answer anyone gives to "a Half-Life theme": dark slate, amber
  and a stencil face.
- Every page is the same stack of cards. Only the paint differs from the other
  themes.
- A chore row carries up to seven separate details, most of them in grey tags. On
  a phone the rows end up at five different heights.
- The good ideas are separate props. The suit charger, the spectrometer and the
  old desktop windows do not add up to one place.

## Three directions

| Direction | What it is | Why it lost or won |
|---|---|---|
| The mimic board | The app is a control room wall of tiles, lamps and routed lines. Each chore is a lit button on the diagram. | It is tactile, and the pale green is right. It breaks at about 12 chores, because a diagram can't hold a long list. |
| The orientation packet | A 1970s federal print system. Flat ink, one orange, very large type. | It is a good poster and a very clear list. It has no place in it and nothing changes when a chore is done. |
| The section | One path-traced model of the facility. Every light is its own layer, mixed live. | It wins. The picture is the family's real data, and doing a chore changes it. |

[directions/sketches.html](directions/sketches.html) has a quick sketch of each
of the first two. The section keeps something from both: the breaker comes from
the board, and the quiet type comes from the packet.

## References

| Reference | What I take from it |
|---|---|
| [Black Mesa Transit System](https://combineoverwiki.net/wiki/Black_Mesa_Transit_System), Combine OverWiki | The first game opens with a long tram ride past rooms where other people work. The tram becomes the calendar, and the ride becomes the camera. |
| [Black Mesa Research Facility](https://combineoverwiki.net/wiki/Black_Mesa_Research_Facility), Combine OverWiki | The sectors and their jobs: test labs, a coolant reserve, a biodome, dormitories, a launch centre, old missile silos. Each became a room. |
| [Why so many control rooms were seafoam green](https://bethmathews.substack.com/p/why-so-many-control-rooms-were-seafoam), Beth Mathews | Faber Birren's wartime colour code for industrial plants. Pale green walls, a darker green below, beige where there is no sun, orange for dangerous machines. The rooms follow it. |
| [Section perspective](https://illustrarch.com/articles/architectural-diagrams/124148-section-perspective.html), illustrarch | The drawing type. The cut stays flat and measured, and the rooms run back in perspective behind it. |
| [National Park](https://fontsource.org/fonts/national-park), Fontsource | Type drawn from the routed wooden signs on US federal land. |

I drew and modelled everything from scratch. No Valve logo, font, texture, model
or sound is used, and the lambda is gone.

## How the picture works

The model is code: [model/facility.py](model/facility.py), about 1,500 lines of
Python that drive Blender's renderer. Each light source renders alone, as its
own image. The page adds the images together in linear light, in one small
WebGL2 shader with no library.

That gives real bounced light on a phone for the price of a few textured
rectangles. It also means any lamp can dim, flicker or change colour on its own.

| Fact | Number |
|---|---|
| All images, every mode | 2.3 MB |
| Images one mode needs | 0.7 MB at night, 1.1 MB by day, and only while this theme is active |
| Needed for the first screen at night | 0.4 MB. The sharper room pictures load when you walk in. |
| Frames drawn while nothing changes | 0 |
| Libraries added | 0. One font package. |
| Time to render the model again | under 2 minutes on this PC |

If a browser has no WebGL2, the built theme will show one flat picture for each
mode, and everything else works. The mock doesn't have that fallback.

## The rooms

The match is by the area's name, then by what is free. Two areas never share a
room until all nine are taken.

| Area | Room | What a fan sees |
|---|---|---|
| Kitchen | The test chamber | The spectrometer, a hazard ring, and a microwave nobody should touch |
| Living room | The control room | A wall-sized board, and one orange sofa |
| Kids' room | The biodome | A small forest under glass, with something growing in it |
| Laundry | The machine hall | Four washers taller than the people |
| Bathroom | The coolant tank | The slice runs through the water |
| Garage | The motor pool | Two square old trucks, one on a lift |
| Bedrooms | The bunks | Reading lamps and a rug |
| Anything else | The stores | Shelves of boxes and one large crate |
| Yard | The top of the mesa | A dish, a mast and a vegetable patch |
| A plan | The silo | A rocket that counts down to the trip |
| The week | The tram platform | Seven bays. The tram is parked at today. |

## Light and dark

The mode is the time of day outside. Both use the same model.

- **Light is the desert by day.** The sun is low from the left in the morning and
  low from the right after noon, so the shadows match the clock. You see the
  rock and the building.
- **Dark is the desert at night.** You see the lamps, so you see what is done.

The page itself is the deepest layer of rock. The picture meets it on a ragged
seam, so there is no card and no edge.

| Role | Light | Dark |
|---|---|---|
| Page, `--ground` | `#D2D8CB` | `#1B262C` |
| Raised surface | `#DFE4D9` | `#26343B` |
| Text | `#17201B` | `#F1ECDF` |
| Muted text | `#435047` | `#A9B7B6` |
| Minimum, focus | `#8F2C0A` | `#FF9F63` |
| Lamp: a count, the active tab | `#FFB648` | `#FFC266` |
| Done | `#22583F` | `#A5DCB3` |
| Cody, from the coolant water | `#0B5C6B` | `#7BD6DA` |

Every text colour passes 4.5:1 on all three surfaces. The tightest is Cody on
the sunk surface in light, at 4.53. Room names sit on dark seams in the rock
that I put there for them. In the mock's own pixels they read at 5.6:1 or
better. In OKLab the Cody tint is 0.21 from the orange in both modes. Its closest
neighbour is the main button at night, at 0.155, against a floor of 0.15.

## Type

National Park for everything, at weights 450 to 650. No second face, no stencil,
no capitals, no monospace. Chore titles are 18px at 620. Details are 15px.

## The parts

- **The breaker** is the done control. It is a rendered object, not a drawing. It
  goes left to right like any phone switch, and a lens lights when it is over.
  An orange handle means the chore is part of the minimum. The word Minimum says
  so too.
- **The bus bar** joins the breakers and runs up into the rock. When you throw
  one, a pulse runs up the wire to the room.
- **The rooms are buttons.** A dark room with a number has work in it. A lit room
  is done. Tap a room to walk in.
- **One line of detail for each chore**, as a sentence. No tags.
- **Five words in the bar**, with no icons, and one button for Cody.

## The signature moment

1. You throw the breaker. It snaps over and the lens lights. The phone gives one
   short buzz.
2. A pulse runs up the bus bar.
3. The camera eases down to that room.
4. The tubes catch: two false starts, then they hold, a little too bright, then
   settle.
5. The number on the room drops, the greeting updates, and the camera steps back.

It takes about 2.4 seconds and never blocks a tap. On a desktop the camera stays still,
because the whole building is already in view. If a room has more work, it comes
up part way. When the last of yours is done, the tram leaves for tomorrow.

The rare surprise is the resonance cascade. The beam in the kitchen runs hot,
green light rolls out through the building, the power drops, and the rooms come
back one at a time. It lasts 3 seconds. It uses the same images, tinted.

With less motion, the light is simply on. No camera, no pulse, no flicker, no
cascade. The tram is already at today.

Sound is off until someone turns it on. The browser makes it: a heavy switch,
tubes catching, a tram motor.

## Where every page goes

| Page | Place |
|---|---|
| Summary | The whole mountain |
| Chores | Down the building, room by room, as the list scrolls |
| One area, one chore | Inside its room, close up |
| Just one | One room lit, all the others dark |
| Calendar | The tram platform. Month pulls back to show the whole line. |
| Family | The bunks. Each person has one, and tonight's work is beside it. |
| Plans, and one plan | The silo. Work lights come on as tasks finish. |
| Perks | The stores |
| Me | The bunks, closer, at your own |
| Notes and chat with Cody | The control room |
| History | The lift shaft. Scrolling down goes back in time. |
| Settings | The machine hall |
| Sunday reset | The whole mountain at dawn, with every room dark, then lit as it is planned |

## Shared code this needs

The orchestrator settles one approach for this theme and Jet Age. I have built
none of it.

1. **A theme can supply its own shell.** The bars, the page frame and a layer
   that stays mounted while pages change. `App.tsx` fixes these today. This is
   the one that matters most: the picture must survive navigation.
2. **A theme can supply its own version of a page.** `pages/registry.tsx` names
   one component for each path. A theme needs to replace some and fall back to
   the app's own for the rest.
3. **A theme can supply its own chore row.** The logic in `ChoreRow.tsx`, such as
   done, start, stop, handoff and errors, should move to a hook. Then two rows
   can share it. The same goes for the pieces inside the bigger pages.
4. **The theme's code loads on demand.** `main.tsx` loads every theme's CSS at
   once. This theme's shader, layouts and images must load only when it is
   active.
5. **What each room needs to know.** How many chores are due and done today in
   each area, for everyone. The areas endpoint gives health today, not counts.
6. **Points and the surprise text** need a place in the theme's row, since the
   done notice floats over the page now.

`DESIGN.md` needs its two rules about layout and components changed to match.

## What could go wrong

- **It needs a mid-range phone in hand.** I have only run it on this PC. A moving
  frame costs about six screens of simple pixels, which should be light work. The
  picture draws at no more than twice the CSS size, and can drop to 1.5.
- **A family can have more than nine areas.** The tenth shares the stores. If that
  looks wrong, the model can grow another floor.
- **The picture takes half of Summary.** Four chores still show under it on a
  390 by 844 phone. It shrinks to a strip as you scroll.

## Critique rounds

| Round | Found | Fixed |
|---|---|---|
| 1 | The tunnel ran in front of the rocket. The rock was salmon, close to the banned terracotta. The far mesas were heavy black slabs. Night was too dark to read. | The tunnel stops at the silo. The rock uses painted desert colours. Distance bleaches the mesas. |
| 2 | Room names had no reliable background. The trees were lumps and the chamber's crown was broken. | Three dark seams run through the rock where the names sit. New foliage and crown. |
| 3 | A CSS reset beat the type styles, so titles were thin. The picture ended on a straight cut. The greeting hit the dish on the desktop. Breaker handles vanished at night. | Titles at 620. The page meets the picture on a seam. The desktop view pulls back to show the silo. New night light on the breaker. |
| 4 | The greeting sat on the zoomed picture. The room being lit was off centre. The undo hint wrapped. The desktop camera dived too deep. | The greeting steps aside. The camera centres the room. Undo is a button. The desktop camera stays put. |
| 5 | A pale line showed above two room names. Several touch targets were under 44px. | Thicker seams. The whole text side of a row opens the chore. |
| 6 | On a 360px phone the bar overflowed, and on a short screen the picture crowded out the list. | The picture takes at most 57% of the screen. It gives up sky first, then the camera steps back. |

Checked against the ban list in `DESIGN.md`: no cream with clay, no near-black
with one acid colour, no hairline broadsheet, no card grid with one shadow, no
purple, no gradient buttons, no capitals, no middle dots, no arrows on buttons,
no monospace, no banned face, no fade and slide, no hover lift, no emoji.

New signs I caught in my own work, to add to the list:

- A row of little grey tags standing in for one sentence.
- A picture that stops at a straight line, with the interface starting below it.
- A different novelty object on each page, in place of one idea.
