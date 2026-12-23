# Black Mesa, the section: concept and plan

Built, as the theme "Black Mesa v2" with the id `black-mesa-v2`. Dominic approved
the look on 2026-12-22 and asked to keep the original Black Mesa for now, so the
two sit side by side. The original's plan is [black-mesa.md](../black-mesa.md). The
code is in `app/src/themes/black-mesa-v2`. Where the app differs from the mock,
this page says so.

Open [mock/black-mesa-section.html](mock/black-mesa-section.html) in a browser.
It is one file and needs no server. [shots](shots) has stills of the mock.
[app](app) has screenshots of the built theme, one sheet with the original beside
it.

The first round of this concept used smooth, path-traced pictures. Dominic liked
the idea and asked for graphics closer to Half-Life 1, Counter-Strike 1.6 and the
Quake engine under both. This version keeps the layout and draws the whole place
again in that style.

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
| The section | One 3D level of the facility. Every light is its own layer, mixed live. | It wins. The picture is the family's real data, and doing a chore changes it. |

[directions/sketches.html](directions/sketches.html) has a quick sketch of each
of the first two. The section keeps something from both: the breaker comes from
the board, and the quiet type comes from the packet.

## References

| Reference | What I take from it |
|---|---|
| [Black Mesa Transit System](https://combineoverwiki.net/wiki/Black_Mesa_Transit_System), Combine OverWiki | The first game opens with a long tram ride past rooms where other people work. The tram becomes the calendar, and the ride becomes the camera. |
| [Black Mesa Research Facility](https://combineoverwiki.net/wiki/Black_Mesa_Research_Facility), Combine OverWiki | The sectors and their jobs: test labs, a coolant reserve, a biodome, dormitories, a launch centre, old missile silos. Each became a room. |
| [Why so many control rooms were seafoam green](https://bethmathews.substack.com/p/why-so-many-control-rooms-were-seafoam), Beth Mathews | Faber Birren's wartime colour code for industrial plants. Pale green walls, a darker green below, beige where there is no sun, orange for dangerous machines. The rooms follow it. |
| [Quake 2 software renderer](https://fabiensanglard.net/quake2/quake2_software_renderer.php), Fabien Sanglard | The rules of the look. One palette of 256 colours, 64 steps of light on each colour, and a surface that is a texture multiplied by a small picture of its light. |
| [Texture](https://twhl.info/wiki/page/texture), TWHL | How Half-Life's engine took its textures: 256 colours each, sides in multiples of 16, one palette colour kept for see-through. |
| [Section perspective](https://illustrarch.com/articles/architectural-diagrams/124148-section-perspective.html), illustrarch | The drawing type. The cut stays flat and measured, and the rooms run back in perspective behind it. |
| [National Park](https://fontsource.org/fonts/national-park), Fontsource | Type drawn from the routed wooden signs on US federal land. |

I drew and modelled everything from scratch. No Valve logo, font, texture, model
or sound is used, and the lambda is gone.

## How the picture works

The page draws a real 3D level, the way a 1998 game did. The engine is one file,
[mock/src/engine.js](mock/src/engine.js), about 600 lines of WebGL2 with no
library. The level is code too, in [model](model).

| Part | How it works here |
|---|---|
| Textures | 110 textures at 64 by 64 pixels, painted by [model/textures.py](model/textures.py). They share one palette of 256 colours. Grime, rust, rivets and wear are painted in. |
| Polygons | 9,284 triangles for the whole mountain. Rooms are boxes and prisms. People are a few boxes each. Leaves and railings are flat cards with holes. |
| Lighting | Each wall keeps a tiny picture of the light on it, about two samples a metre, in 64 steps. Blender works the light out once, on the PC. |
| Lights that switch | Every room's light is stored apart from the daylight, so the page can turn it up, down or off. |
| Flicker | A string of letters, one for each twentieth of a second. `a` is dark and `m` is normal. |
| Glows and beams | Flat sprites added on top, with hard steps in the falloff. |
| Water | The texture bends in waves. |
| Pixels | The picture draws small and scales up with hard edges. Colours drop to 16 bits with a dither pattern. |

The camera is a real camera. When you open a room it moves in, and the walls shift
as they should.

| Fact | Number |
|---|---|
| Picture data, every mode | 0.85 MB, down from 2.3 MB in the first round |
| Picture data one mode needs | 0.6 MB at night, 0.7 MB by day, and only while this theme is active |
| Size of the picture on a 390 by 844 phone | 390 by 437 pixels |
| Frames a second at rest | 0. Water and sparks move for 6 seconds after a touch, at 10 a second, then stop. |
| Libraries added | 0. One font package. |
| Time to light the level again | about 50 seconds on this PC |

The mock has a **3D card** button. In the app it is "Smooth graphics" on the Theme
card. It smooths the textures and draws at full
resolution, as those games did with a graphics card. I recommend the hard pixels.
They read as 1998 at a glance, and they are less work for the phone.

If a browser has no WebGL2, the app shows one flat picture for each mode, and
everything else works. The mock doesn't have that fallback. If the phone takes the
picture away in the background, the app builds a new one when you come back.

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
| Page, `--ground` | `#C3C4AF` | `#292D25` |
| Raised surface | `#D0D1BD` | `#3A4034` |
| Sunk surface | `#B7B8A2` | `#1D201A` |
| Text | `#1B1E14` | `#EBE7D2` |
| Muted text | `#3E4234` | `#B0B29B` |
| Minimum, focus | `#772504` | `#FFA53A` |
| Lamp: a count, the active tab | `#F0A21C` | `#FFB01E` |
| Done | `#294A14` | `#A9D06F` |
| Cody, from the coolant water | `#184B57` | `#84C9C4` |

The page is olive and khaki, with amber for lamps. Surfaces have square corners
and a one pixel bevel, lit from the top left, as windows had then. A faint
painted grain covers the page.

Every text colour passes 4.5:1 on all three surfaces. The tightest is Cody on the
sunk surface in light, at 4.76. Against the darkest single pixel of the grain it
is 4.79. Room names sit on dark seams in the rock that I put there for them, and
names over the sky sit on a small sign. In the mock's own pixels they read at
6.0:1 or better. The large afternoon greeting reads at 3.9:1, and large text
needs 3:1. In OKLab the Cody tint is at least 0.17 from the orange. Its closest
neighbour is the text colour at night, at 0.157, against a floor of 0.15.

## Type

National Park for everything, at weights 450 to 650. No second face, no stencil,
no capitals, no monospace. Chore titles are 18px at 620. Details are 15px. The
type stays smooth while the picture is hard pixels. Pixel type is slow to read,
and people read this page every day.

## The parts

- **The breaker** is the done control. It is a painted sprite with five frames. It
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
back one at a time. It lasts 3 seconds. Green
arcs jump from the beam to the walls, and each one is redrawn at random.

With less motion, the light is simply on. No camera, no pulse, no flicker, no
cascade. The tram is already at today.

Sound is off until someone turns it on. The browser makes it: a heavy switch,
tubes catching, a tram motor.

## Where every page goes

| Page | Place |
|---|---|
| Summary | The whole mountain |
| Chores | Down the building, room by room, as the list scrolls |
| Chores, Areas tab | The top of the mountain, with its names |
| One area, one chore | Inside its room, with the light as it is |
| Just one | One room lit, all the others dark |
| Calendar | The tram platform. The tram stops at the day at the top of the list. Month shows the whole line. |
| Family, Me | The bunks |
| Plans, and one plan | The silo. Work lights come up as tasks finish. |
| Perks | The stores |
| Notes | The control room |
| Settings | The machine hall |
| Sunday reset | The top of the mesa, under the open sky |
| History, More | The lift shaft. Scrolling down History goes down the shaft. |

A page nobody planned for gets the lift shaft, which goes everywhere. So a new page
needs no change here.

## Shared code

This is on `main` as its own change, and any theme can use it. `app/DESIGN.md` has
the rules under "A theme with its own layout".

1. **A theme can supply its own frame.** The picture stays mounted while pages
   change.
2. **A theme can supply its own version of a page.** This one draws only Summary.
   Every other page is the app's own, restyled.
3. **A theme can supply its own chore row and Chores list.** The logic is in
   `useChoreRow`, and both rows share it.
4. **The theme's code loads on demand.** It is about 0.9 MB with every picture.
5. **What each room needs to know** comes from the areas and chores endpoints. The
   server didn't change.

## What could go wrong

- **It needs a mid-range phone in hand.** I have only run it on this PC. With the
  processor slowed six times, a typical frame took 6 ms and the worst took 88 ms, as
  a chore saved. That says nothing about a phone's graphics chip.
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
| 7 | Dominic found the graphics too modern. | The path-traced pictures are gone. A small engine draws a real low polygon level with painted textures. |
| 8 | The rock face was black, because its triangles faced away from the sun. Rooms were dim and speckled. The page still had round corners and a smooth switch. | Triangles face out. Each strip light has a lamp under it. Bevels, square corners and a painted breaker. |
| 9 | Phone pixels were so coarse that rooms were hard to read. Thin railings vanished. The rock was too busy behind the names. | One picture pixel for each layout pixel. Railings keep their holes at a distance. Calmer rock, darker seams. |
| 10 | On short lists the camera stopped between two rooms. A strip of rock was black. A tall sky smeared into stripes. The Yard name was weak against the sunset. Four light colours missed 4.5:1 on the sunk surface. | The camera waits for each heading. A finer light grid on the rock. A plain top to the sky. A sign behind the name. Darker colours. |
| 11 | First run in the real app. Titles and buttons pushed the lists down. By day a lit room and a dark one looked alike. A done row ended in "Paid, again Monday". | Chores and Calendar start with their controls. Daylight fades in a room with its lights off. A done row says who and when, and no more. |
| 12 | A plan's tasks were squeezed beside the rocket. The lowest rooms left half a desktop window bare. Chores with no area counted toward someone's room. | The rocket stands beside the heading only. Low rooms sit low in the window. A room counts only its own chores. |
| 13 | A phone on its side crammed the names together. "Ask Cody" covered a link on a small laptop. The flat picture had no names. | A phone on its side gets the desktop layout. The button drops its words when space is short. The names wait for the areas to load. |
| 14 | Headings, rows and buttons started at two left edges, 4px apart. | One left edge on every page, the greeting included. |
| 15 | On the way back to Summary, the greeting sat on a close-up room and bare page showed under the rock. On a desktop the links lost their bar over dark rock. | The greeting waits for the sky. The page follows the rock down. The bar stays until sky is behind the links. |

Checked against the ban list in `DESIGN.md`. This version does have square corners
and a one pixel rule between rows, which the list ties to newspaper layouts. The
bevels, the grain and the picture keep it from reading as one. The rest is clear:
no cream with clay, no near-black with one acid colour, no card grid with one shadow, no
purple, no gradient buttons, no capitals, no middle dots, no arrows on buttons,
no monospace, no banned face, no fade and slide, no hover lift, no emoji.

New signs I caught in my own work, to add to the list:

- A row of little grey tags standing in for one sentence.
- A picture that stops at a straight line, with the interface starting below it.
- A different novelty object on each page, in place of one idea.
