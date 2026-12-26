# Cody's design

Read this before any UI work. It holds the token contract, how to add a theme,
the ban list and the theme briefs. The issue
[Six themes, each with light and dark](https://github.com/dnorris823/Cody/issues/150)
explains why themes exist. Those six have retired since.

## Rules for components

- Use tokens only. A colour, size, radius, shadow or duration comes from a
  `var(--token)` in the tables below.
- Never write a hex value or a colour function such as `rgb()` outside
  `src/themes/`. `tests/rawColours.test.ts` fails if you do.
- A component never asks which theme is on. A theme changes token values, adds
  CSS that targets existing classes, and plugs in the special touches below.
- Most themes do not move things around. Layout belongs to the components. A
  theme with one strong idea may bring its own layout, through the parts in
  "A theme with its own layout".
- Nothing floats over the page on a phone. The chat button has its own column
  at the right end of the bottom bar. On a computer it is at the foot of the menu. The
  line of days on Today docks over the bar, and the page leaves room for it.
- A person's own colour, and a Google calendar's colour, are data. They come
  from the database and stay as they are.

## How a theme reaches the page

The settings `theme` and `appearance` live in `shared/settings.ts`, with a
family default and a per-person override like every other setting. The theme
ids are in `shared/themes.ts`.

`src/themes/look.ts` puts three attributes on `<html>`:

| Attribute         | Values                                                                                          | Meaning                                                                                             |
| ----------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `data-theme`      | `rainier`, `orcas-island`, `bainbridge`, `black-mesa`, `black-mesa-v2`, `jet-age`, `jet-age-v2` | The theme on screen. An unbuilt theme, or one that has retired, shows the default.                  |
| `data-appearance` | `auto`, `light`, `dark`                                                                         | The person's setting.                                                                               |
| `data-mode`       | `light`, `dark`                                                                                 | The appearance resolved against the phone. Auto follows `prefers-color-scheme` and changes with it. |

Theme CSS keys on `data-mode`, so each theme writes its dark values once.

`look.ts` also keeps a copy in `localStorage` under `cody.look`. The inline
script in `index.html` reads it before the first paint, so the page never
flashes the wrong theme. The script holds its own list of theme ids, and a test
checks that it matches. The server's settings stay the source of truth.
`LookProvider` loads them and applies any change.

The two `<meta name="theme-color">` tags take their colours from the registry.
A theme with a sky at the top of the page calls `setStatusBar` in `look.ts` to
colour the status bar by the hour. It passes `null` to give the bar back. Nothing
else writes those tags.
`public/manifest.webmanifest` carries the default theme's colours, and a test
checks they match.

## The Themes page

Everything about the look is on `/themes`, and nothing about it is in Settings:
`src/pages/ThemesPage.tsx` and `src/themes/ThemePicker.tsx`. A setting with `group: "look"`
belongs there, and has a control of its own.

- The choices are covers: the first page in each theme, in light and in dark, in
  `src/themes/covers/`. A test fails while a theme has none. Take one again when the theme's
  first page changes. Open Today on invented data at 390 px wide and twice the size, at 17:40
  in light and 22:00 in dark, and keep the top 390x260. Save it as WebP, 480x320.
- Under the covers is one card with what the chosen theme lets a person set. Each control
  shows only when the theme has the touch or the option for it.
- On a phone the covers are two rows that go on past the edge, so the card is on the first
  screen. From 900 px every cover is in view, because a mouse can't swipe.

## The time of day

A picture that follows the clock asks `useSceneTime` in `src/themes/hour.ts` for its time,
or `sceneTime` outside a component. Each person can hold that time at an hour on the Themes
page, with the setting `timeOfDay`. A held hour is always on March 21 in Seattle, so a sunset
picked in December is still a sunset in June, and on a trip. Use `at` to work out the sun,
and `minutes` for a picture that only needs the hour.

- Only the light asks for this time. A clock face, a greeting and everything that moves use
  the real clock.
- A theme joins in with the touch `skyAt`. The Themes page then shows the control, with the
  theme's own sky along the slider. `HourView` puts a small picture over the controls.
- The picture changes while the thumb moves, before anything is saved. Test a new one on a
  processor slowed down four times. A frame over 50 ms shows.

## The weather

The server asks for the weather in the family's town and shares one answer
(`server/weather.ts`). A device can have the weather of where it is instead, and the same hooks
give it. It is null when there is no town, no answer, or only an old one.
Everything has to look finished without it.

There are two ways to ask, and they are not the same:

| Ask with          | In                           | It gives                                                                                                  |
| ----------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------- |
| `useWeather`      | `src/lib/weather.ts`         | The real weather. Words and numbers use only this                                                         |
| `useSceneWeather` | `src/themes/sceneWeather.ts` | What the picture shows: the real weather, or the kind the person picked with the setting `pictureWeather` |

A picked kind has no temperature, on purpose. Nobody can read it out as the real weather.

- A theme joins in with the touch `Weather`, the words beside the date. That also puts the
  weather and the town on the Themes page, and the forecast in the picture on the weather page.
- Open-Meteo's terms ask for the credit on every page that shows their weather, so a new page
  needs `WeatherCredit`. Today has it at its foot in every theme. The weather page has its own,
  in `src/weather/Sources.tsx`, because its numbers come from three services.
- On a device with its own weather, a page says where the weather is for. `useWeatherPlace` and
  `useDevice` know it, and `src/weather/deviceWords.ts` has the words. Something about a chore
  uses `useHomeWeather`, because the chores are at home.
- `shared/weather.ts` turns a code into a kind and into words. Use `weatherWords`. Don't write
  a second list.
- `PICTURE_WEATHER` in `shared/weather.ts` lists the kinds a person can pick. Add one there
  when a picture learns a new kind.
- To see each kind, pick it on the Themes page. Look at a new picture in every kind, at midday, dusk and night, in light and dark.

### The weather page

`src/pages/WeatherPage.tsx` and `src/weather/`. It works in every theme with tokens alone.

- The tape of hours is a plain scroller under a fixed line, so a thumb gets the phone's own
  feel. A range input over the same hours takes the keyboard and the screen reader. Keep both.
- In a theme with the touch `Weather` the page has the class `scenic`, and the picture shows the
  hour at the line. `showMoment` in `hour.ts` and `showForecast` in `sceneWeather.ts` do that.
  They count for more than what a person picked, only while this page is open. Nothing else may
  call them.
- The page changes on every frame of a drag. Whatever stays the same is in `Parts`, which is
  memoized. At a quarter of the speed a frame takes about 30 ms.
- Today covers only the hours that are left, everywhere. `forecastInTime` in
  `shared/forecast.ts` works it out from the hours. Never show the service's own day for today.
- Ask `inTime` in `shared/forecast.ts` what still counts. Never show a number from an answer
  without it.
- `useDaysWeather` in `src/lib/weather.ts` has the seven days by date, for every theme. On Today
  the mark is a third line on each day of the line of days. A phone has 49 px for a day, so it
  shows the mark and the high. A screen reader gets the low too.
- `WeatherMark` draws a kind of weather. The words beside it always say it too.
- On a phone the scene starts 78 px down, under the words, and a haze as tall as the words lies
  between. Measure the words in snow and at night after a change. The lowest is 5.1:1.

## The holidays

Rainier, Orcas Island and Bainbridge dress up for a holiday. `shared/holidays.ts` says which
days each one has, in the family's timezone. Each person can pick another holiday, or none,
with the setting `pictureHoliday`. Only `useSceneHoliday` in `src/themes/sceneHoliday.ts`
knows the answer.

- A holiday adds to the scenes that are there. Its file in `src/themes/pnw/holidays/` says
  what lies over which picture, in that picture's own pixels. The app puts it wherever the
  picture is, on a phone and on a wide screen. So a tree keeps its lights when it moves.
- Its art starts with `h-`, and its code is a file of its own. Neither loads on another day.
  Don't import a holiday from anything but `HOLIDAY_ART`.
- `Sky` is in the header, behind the land. `Front` is in the header, before it. `Near` is in
  front of everything there. `Air` is in the open air over the view at the foot,
  on land only. `bubble` is what rises through the water in Orcas Island.
- On a phone, Today covers the view at the foot. So every holiday needs something in the header
  too, in all three themes, that says which holiday it is at a glance and is always there. A
  ferry that passes by doesn't count. A test checks it.
- The haze behind the words fades what is under it. So put the main thing in `Near`, with
  `Stand`. On a phone's Today it lies in front of the haze and behind the words. Keep it to the
  right of the words or below them. A flag always goes there, with `HeaderFlag`.
- What stands on the point in Orcas Island is small. If `Near` has it on a phone, mark the small
  one `wide: true`, so a phone doesn't show both.
- `holidays/things.tsx` has the parts several holidays share: `Thing` stands a picture in the
  scene, and there are `Glow`, `Fireworks`, `Rainbow`, `Corner`, `Pennants` and `Sunburst`.
- Draw a flag only with `holidays/Flag.tsx`. It has the numbers from Executive Order 10834, and a
  test counts the stripes and the stars. Never print a flag from an image model, flip one or
  cover one. On Memorial Day it is at half-staff until noon, then at the top, as the flag code
  says. The picture's own hour decides, so a held hour holds the flag too.
- What gives light keeps its own colors after dark, such as a fire or a pumpkin. Put `Lit` inside
  its `Thing`. It adds a copy in daylight colors, with the glow behind it. A glow in front
  washes the picture out.
- `moon: "crooked"` makes the moon a crescent after dark. By day the sun stays whole.
- Fireworks open over two seconds and fade over four. Never make light flash.
- Three holidays are quiet: Martin Luther King Jr. Day, Memorial Day and Veterans Day. They
  get one still picture, with nothing that moves, no animals and no jokes. A test checks it.
- `prints` take the place of each page's small print while the holiday lasts.
- `Lights` draws a string of bulbs. They are paint by day and glow after dark. They fade
  slowly and never blink. Reduced motion holds them still.
- To add one, add its days, its file and its art. The setting, the Themes page and the tests
  find it on their own. When two overlap, the one whose own day is nearest shows. In 2033
  Father's Day is on June 19, so Father's Day has the 19th and Juneteenth has the 17th and 18th.

## The token contract

### Set by every theme

Each theme file sets all of these in its light block. The dark block overrides
whichever change in dark. Colour tokens must be hex, or `var()` of another
colour token, so the contrast test can read them.

| Token                              | Use                                                          |
| ---------------------------------- | ------------------------------------------------------------ |
| `--canvas`                         | The page behind everything                                   |
| `--surface`                        | Cards, sheets, the bars                                      |
| `--surface-sunk`                   | Tracks, tags, hover, the inactive tab                        |
| `--text`                           | Body text                                                    |
| `--text-muted`                     | Secondary text, labels, meta                                 |
| `--line`                           | Borders and rules                                            |
| `--accent`                         | Links, the active nav item, focus rings, the primary button  |
| `--on-accent`                      | Text on `--accent`                                           |
| `--accent-soft`                    | Highlighted backgrounds, accent tags, the user's chat bubble |
| `--cody`                           | Every button that runs Cody and costs money                  |
| `--on-cody`                        | Text on `--cody`                                             |
| `--cody-soft`                      | The small Cody button's background                           |
| `--good`                           | Done, points, fresh                                          |
| `--on-good`                        | The tick on a done check                                     |
| `--bad`                            | Errors, overlaps, the offline banner                         |
| `--on-bad`                         | Text on `--bad`                                              |
| `--on-person`                      | Initials on a person's own colour                            |
| `--calendar-chores`                | The Chores calendar's colour                                 |
| `--celebrate-1` to `--celebrate-5` | The default celebration's confetti                           |
| `--shadow-pressed`                 | The chosen segment in a segmented control                    |
| `--shadow-float`                   | The done notice and the surprise line                        |
| `--shadow-fab`                     | The chat button                                              |
| `--shadow-sheet`                   | A bottom sheet on a phone                                    |
| `--shadow-dialog`                  | A dialog on a desktop                                        |
| `--shadow-panel`                   | The chat panel on a desktop                                  |
| `--scrim`                          | Behind a sheet or dialog                                     |

The Cody spark icon stays the same in every theme. Only its tint changes.

### Defaults in `src/styles.css`

A theme overrides only the ones it changes. Every type size follows
`--type-base`, so a bigger base grows the whole scale.

| Group          | Tokens                                                                                                                                                                                                                                                                                        |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fonts          | `--font-body`, `--font-display` (h1 and h2), `--font-mono` (the Notes editor only)                                                                                                                                                                                                            |
| Type scale     | `--type-base` (16px), `--type-2xs` (11), `--type-xs` (12), `--type-sm` (13), `--type-md` (14), `--type-compact` (15), `--type-h2` (17), `--type-lg` (18), `--type-brand` (19), `--type-xl` (20), `--type-stat` (32), `--type-h1`, `--type-hero`, `--type-timer`, `--type-input`               |
| Leading        | `--leading-body` (1.5), `--leading-tight` (1.15)                                                                                                                                                                                                                                              |
| Radius by size | `--radius-xs` (4px, chat bubble tails), `--radius-sm` (8, small buttons), `--radius-md` (10, inputs and buttons), `--radius-lg` (12, toasts and big buttons), `--radius-xl` (14, cards and sheets), `--radius-2xl` (16, chat bubbles), `--radius-pill`, `--radius-round` (checks and avatars) |
| Density        | `--density` (1). It scales `--space-page`, `--space-stack`, `--space-card-y`, `--space-card-x` and `--space-row`.                                                                                                                                                                             |
| Motion         | `--duration-short` (220ms), `--duration-medium` (400ms), `--ease-standard`, `--ease-out`, `--ease-in`, `--ease-settle`                                                                                                                                                                        |

`--type-input` never drops below 16px, because iOS zooms the page when a
smaller text box takes focus. `--gutter` and `--bar-h` are layout, and themes
leave them alone.

When the device asks for less motion, `styles.css` sets both durations to 0ms
for every theme. A state change still shows, at once.

## Add a theme

A theme pull request touches only its own lines. Several can merge in any order
without a conflict, apart from `package.json` (see Fonts).

1. Write the design plan from the method below. Check it against the ban list.
2. Create `src/themes/<id>.css`:

   ```css
   @import "@fontsource/<family>/400.css";

   [data-theme="<id>"] {
     /* every token in "Set by every theme", light values */
     /* any default from styles.css the theme changes */
   }

   [data-theme="<id>"][data-mode="dark"] {
     /* only what changes in dark */
   }

   /* Extra rules, always scoped to the theme: */
   [data-theme="<id>"] .chore.just-done .chore-title { /* ... */ }
   ```

   `src/main.tsx` loads every file in `src/themes/` by glob, so nothing else
   imports it.
3. Add the id to `shared/themes.ts` and to the list in `index.html`. Then add its
   entry to `src/themes/registry.ts`. Keep the blank line and comment around it.
   They keep two theme pull requests from touching the same lines.

   ```ts
   "jet-age": {
     themeColor: { light: "#…", dark: "#…" },
     touches: { Celebration: JetAgeCelebration },
   },
   ```

   A `null` entry keeps the theme out of the picker until it is built.
4. Give the theme a chat voice in `THEME_VOICES` in
   `server/agent/chatStyle.ts`. The chat style "Match my theme" uses it. The
   type check fails until the theme has one.
5. Run `npm test`. `tests/themes.test.ts` finds the new theme on its own and
   checks it in light and dark.
6. Take its two covers. See "The Themes page".
7. Screenshot Today, List, Areas, a chore's card and Settings at 390x844,
   light and dark. Compare against the plan and references, fix, and stop
   after three rounds.

A new default also changes `DEFAULT_THEME`, `index.html`,
`public/manifest.webmanifest`, `public/icon.svg` and `scripts/make-icons.ts`.

## Retire a theme

Take its id out of `shared/themes.ts`, `index.html` and the registry, and delete its
CSS, code, fonts, voice and docs. Leave the saved settings alone. A saved id that no
theme has shows the default everywhere: the first paint, the app, and Cody's voice.
So going back to an older Cody finds everyone's theme as it was. Never give a new
theme an old id. `tests/look.test.ts` lists them.

## Fonts

Fonts ship with the app from [Fontsource](https://fontsource.org) packages.
Never link Google Fonts. A request to Google tells it who opened Cody and when,
and Cody must work offline.

1. `npm install @fontsource/<family>`, or `@fontsource-variable/<family>` for a
   variable font.
2. `@import` only the weights the theme uses, at the top of the theme's CSS
   file: `@import "@fontsource/literata/400.css";`.
3. Set `--font-body`, and `--font-display` if headings differ, with a system
   fallback: `--font-body: "Literata", Georgia, serif;`.

Vite copies the font files into the build. A browser downloads a font only
when text on screen uses it, so an inactive theme costs nothing.

If `package.json` or `package-lock.json` conflicts after another theme merged,
take main's copy of both and run your `npm install` again.

## Special touches

A theme's special touch is code only when CSS can't do it. Plug it in through
`touches` in the registry entry. The types are in `src/themes/touches.ts`. Put
the components in `src/themes/<id>.tsx`. Each touch is optional, and the
default is today's behaviour.

| Touch         | When                                                                                                                                                                                                                                                                             | Default                                        |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `Celebration` | A chore's surprise is a celebration. Gets `mode` and `durationMs`.                                                                                                                                                                                                               | Confetti in `--celebrate-1` to `--celebrate-5` |
| `DoneMark`    | Mounted in the chore row, and on the chore's page, for 1.6 seconds after it's marked done. Gets `theme`, `mode`, `reducedMotion` and `durationMs`. On Today the row stays where it is, ticked.                                                                                   | Nothing. The check fills.                      |
| `Rest`        | A list with nothing left on it: "Yours tonight", "Just one" and "Check what Cody made".    A picture over the page's own words. Gets `theme` and `mode`.                                                                                                                         | The words alone                                |
| `Ambient`     | Mounted once while the theme is active. Gets `theme`, `mode`, `reducedMotion` and `loadDay`. For a touch like Rainier's light by the hour. Set CSS variables on `document.documentElement` and remove them on unmount. It may also render an overlay, as Black Mesa's boot does. | Nothing                                        |

`theme` is there for a touch that several themes share, as Rainier, Orcas Island and
Bainbridge do.

Three more belong to Today's line of days:

| Touch      | What it draws                                                                                               | Default            |
| ---------- | ----------------------------------------------------------------------------------------------------------- | ------------------ |
| `DayLine`  | The picture over the seven days, from your minutes on each. `width`, `height` and `tail` are its size in px | A bar for each day |
| `DayMark`  | What stands on the chosen day, such as Rainier's sun or the ferry                                           | Nothing            |
| `markDrop` | How far down the mark sits on a day with that many minutes, in px                                           | 0                  |

For the same 1.6 seconds the row carries the class `just-done`, so a done
animation can be pure CSS. `.chore` is `position: relative`, so a mark can sit
over the row.

Less motion:

- A `Celebration` never mounts when the device asks for less motion.
- A `DoneMark` still mounts, because the person needs to see the chore is
  done. When `reducedMotion` is true, show the end state with no movement.
- Guard any CSS animation with `@media (prefers-reduced-motion: no-preference)`
  or turn it off under `reduce`.

Two are small pictures:

| Touch       | Where it shows                                                                | Default |
| ----------- | ----------------------------------------------------------------------------- | ------- |
| `Print`     | In an empty list, an empty day and "Just one". Put it there with `SmallPrint` | Nothing |
| `HeadPrint` | Beside the title of every main page but Today                                 | Nothing |

Two belong to a theme whose picture follows the clock. See "The time of day":

| Touch      | What it does                                                        | Default                             |
| ---------- | ------------------------------------------------------------------- | ----------------------------------- |
| `skyAt`    | The color of the sky at a time. Null when a mode has only one light | No "Time of day" at all             |
| `Weather`  | The weather in words, beside the date on Today                      | No weather, and no town in Settings |
| `HourView` | The small picture over the slider                                   | The slider alone                    |

## The page grid and the menu

Every page has the same two parts, so a theme can hook into them:

| Class                 | What it is                                                                                                                              |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `.page`               | The page, from edge to edge of `main`. It also has a name on the pages with rows: `.today` with `.front`, `.list`, `.areas` or `.plans` |
| `.page-head`          | The header area: the title, a line about the page, and its buttons                                                                      |
| `.page-body`          | The content area under it                                                                                                               |
| `.page-split`         | Two columns in the body on a wide page, and one on a phone                                                                              |
| `.roomy`, `.spacious` | On `.page`, when the page itself is at least 880 and 1150 px wide                                                                       |

- The head and the body are as wide as `main`. `--page-x` is the space at each side, so the
  words on every page start on the same line. Set a picture on `.page-head` and it runs from
  edge to edge.
- `.shell` sets `--page-x`. On a computer a page grows to `--page-max`, 1360 px, and the rest
  of the space goes to both sides. A theme with its own `Shell` pads the page itself.
- On a wide page, columns go where long rows would. `useRoomy` and `useSpacious` in
  `src/components/PageFrame.tsx` say how much room there is. Ask them and not the screen,
  because a theme may keep a picture beside the page.
- `--side-w` on `:root` is the width of the menu, and 0 on a phone. Anything fixed to the
  left of the screen adds it.

| Screen         | What moves you around                                                |
| -------------- | -------------------------------------------------------------------- |
| Under 900 px   | The bottom bar, with Menu in it. From 720 px the rows stop at 680 px |
| 900 to 1139 px | The menu down the left, 92 px wide, with each name under its picture |
| From 1140 px   | The menu down the left, 236 px wide                                  |
| From 1600 px   | The same, and the open chat stands beside the page and not over it   |

## A theme with its own layout

A theme can draw some of the app its own way. It sets `parts` in its registry
entry, a function that loads them:

```ts
parts: () => import("./<id>/parts.ts").then((m) => m.parts),
```

The code, the CSS and the pictures behind it load only while the theme is on
screen. Until they arrive the page shows the theme's `--canvas` and nothing
else. If they fail to load, the app's own layout shows in the theme's colours.
The types are in `src/themes/parts.ts`.

| Part       | What it replaces                                                                                                                                 |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Shell`    | The menu, the bar and the frame around the page. It stays mounted while pages change, so a picture in it can move from page to page.             |
| `pages`    | Whole pages, by their path in `pages/registry.tsx`, and pages only the theme has. A page the theme leaves out keeps the app's own.               |
| `ChoreRow` | One chore, in every list that shows one. `useChoreRow` in `src/lib/useChoreRow.ts` holds what the buttons do, so the two rows can't drift apart. |
| `Chat`     | The chat with Cody, closed and open. It gets `useChat()`, which holds everything the chat knows and does.                                        |

Rules for a theme that uses them:

- A first page of its own shows the same list as Today, from `useToday()`. Wrap it in
  `Evening`, and put the app's own parts in `.today-own`. Never pick chores in a theme.
  `DinnerLine` goes there too, over the list, because "Too tired?" has to be one tap away.
- Nothing compares two people, on any page: no percentages, bars or totals.

- Every feature still works. A page of its own is built from the app's own
  components wherever it can be, so a new feature on that page shows up in it.
- `Shell` takes the links in its bar from `usePages()`, with `PageLink`, and puts `MenuButton`
  after them. On a computer it shows the app's own `SideMenu`. Both are in
  `src/components/Menu.tsx`. Color the menu by setting tokens on `.sidemenu`. A new page must not need
  a change in a theme, and a page a person has turned off must not show in one.
- Points and perks are off unless a person turned them on. Ask `useShowsPoints()` before
  a row, a page or a touch says anything about them. `PointsChip` asks for you and draws
  nothing. `tests/pointsOff.test.ts` fails when a file reads points without asking.
- `Chat` is built from the pieces in `src/components/ChatParts.tsx`, the same ones
  the app's own panel uses. A new chat feature goes in one of those pieces or in
  `useChat`, and needs a place on every theme's own panel. The Jet Age v2 tests
  fail when its panel misses a piece.
- The theme's CSS stays in the page after someone changes theme, so tie every rule
  to `html[data-theme="<id>"]` or to a class only the theme uses.
- `src/themes/<id>.css` holds the tokens and the theme's name for its fonts, and
  nothing else. The picker draws the preview from it. The rest of the CSS goes in
  the folder `src/themes/<id>/`, imported by the parts.
- Keep a picture still while nothing changes. It must survive a phone that has
  no WebGL2, or takes it away in the background.

Some small helpers go with it:

- `options` in the registry entry lists the theme's own switches, such as its
  sounds. The Themes page shows them. Each one starts off and belongs to the
  device. Read one with `useThemeOption`.
- `useStagedArea` and `useStagedChore` in `src/themes/stage.ts` are the area and
  the chore the page is about, for a page whose address doesn't say, such as "Just
  one".
- `setAppearance` from `useLook()` saves the person's own light or dark, for a
  switch in the theme.
- `GET /completions/week` lists this week's finished chores, with who did each and
  when. It is for a picture of the week. Never use it to rank people.
- `onChoreDone` in `src/themes/justDone.tsx` hears each chore marked done on this
  device.

## Shared hooks

Small, optional handles that components give every theme. A theme that ignores
one looks and behaves exactly as it would without it.

| Hook              | Where                                                        | What it gives                                                                                                                                                                                                                                           |
| ----------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `loadDay`         | A prop on every `Ambient` touch                              | A function that loads the signed-in person's day: first name, chores due now, the minimum evening done and total, and their points, or null when they have points off. Nothing loads until a theme calls it. Call it again when it needs fresh numbers. |
| `--timer-left`    | `.timer-clock`, while a tidy runs                            | The share of the tidy still to run, from `1` down to `0`. Draw a bar with it, such as `width: calc(var(--timer-left) * 100%)`. Unset when no tidy runs, so give it a fallback: `var(--timer-left, 1)`.                                                  |
| `late`            | A class on a chore row and on a chore's own page             | The chore has waited since before today: due, not flexible, and it fell due on an earlier day. Flexible chores are never late. The app shows nothing for it, so a theme decides whether to mark it, and how gently.                                     |
| `later`           | A class on a chore row and on a chore's own page             | Neither ready nor done: out of season, before its first day, waiting for another, left over from a plan that is over, or never done and not due yet. It carries neither `due` nor `done`, so it looks like a plain row with an empty check.             |
| `.tag.area.quiet` | The area tag on a compact chore row, such as in the calendar | The row's area name, hidden by default. Show it with `display: inline-block` when the theme wants the room on short lists, as Jet Age does for its gates.                                                                                               |

## Charts

The charts are in `src/components/charts/`: `Columns` for days, weeks and months, `Bars` for
kinds and models, and `Meter` for the limit. The arithmetic is in `src/lib/charts.ts`, with
tests. There is no chart library, and four shapes don't need one.

- A chart has one color, `--accent`, because it shows one thing. Two things get two charts, or
  a switch between them. Never add a second axis or a color for each kind.
- Names and numbers are words in `--text` and `--text-muted`, beside the bar and never on it.
  A chart must say everything it says with the color taken away.
- `--bad` is only for money over the limit or a run that failed, and words say so too.
  `--cody` stays on buttons that cost money.
- Every column is a button as tall as the chart. Its numbers show in the line over the chart,
  on hover, on focus and after a tap. There is no floating tooltip, because a finger covers it.
- The Tab key stops once in a chart. The arrow keys, Home and End move inside it.
- `Columns` has a hidden table with every number. `Bars` needs none, because its rows are words.
- A day still to come is an empty place, not a zero.
- A line for a limit shows only when the highest bar reaches a quarter of it. Below that it
  would press the bars flat, so a sentence says where the limit is.
- No chart, total or filter is about a person. See `CLAUDE.md`.

### The pictures in a brief

`src/brief/visuals.tsx` has four: the day on a line, the week at a glance, the hours of the weather
and the days until a plan. They follow the rules above, with these on top:

- The words beside a picture say all of it, and the picture is hidden from a screen reader. So
  there is no hidden table.
- A bar has the accent. An event keeps its calendar's color only as the line under its time.
- The line for now is `--text`, and it is there only on today's brief.

## Reading a brief

- The text lies on the page, and each card is the app's own `Card`. A theme dresses both without a
  rule about briefs. A card with other names and a date is from an earlier day.
- On today's brief a card is the part from Today, Meals or Groceries. Don't draw a second one.
- Words stop at 68 characters. From 1,150 px a brief with three cards or more has two columns, and
  reads down the first and then the second. The prompt decides the order, so nothing moves out of it.
- The art is the theme's own header. In Rainier, Orcas Island and Bainbridge the header of
  `.brief-read` is as tall as the whole picture, with its weather and its holiday.

## Contrast

`tests/themes.test.ts` checks every built theme in light and dark:

- Text reaches WCAG AA 4.5:1. That covers `--text` and `--text-muted` on every
  surface, `--accent` as link text, `--on-accent` on the primary button, `--cody`
  on `--cody-soft`, `--on-cody` on `--cody`, `--good` and `--bad` as text, and
  `--on-bad` on the offline banner.
- Icons reach 3:1. That covers the tick on a done check and the spark on a card.
- The Cody tint sits at least 0.15 from the accent in OKLab, so a button that
  costs money never passes for a plain one. A person can see a difference of
  about 0.02.
- Every colour token is set, and every token the components use exists.

`KNOWN_FAILURES` is empty. No theme may add to it, and the test fails if a listed
pair starts to pass.

The test reads flat colours. A theme with a texture must also be checked as pixels,
with the texture under the words.

## How to build each theme

Adjectives do not work. A token file, a ban list, references and a screenshot
loop do.

1. Write a design plan before any code. Give four to six named hex values per
   mode, the type pair and its roles, the radius and density, the motion and
   the special touch.
2. Check the plan against the ban list and the other themes. If the plan
   matches what Claude would produce with no brief, change it and say what
   changed.
3. Collect three to five reference images for the subject and describe what
   makes each one work.
4. Build the theme as token values only. Components do not change per theme,
   except to hook in a special touch.
5. Screenshot Today, List, Areas, a chore's card and Settings at
   390x844, in light and dark. Compare against the plan and the references.
   List the differences and fix them. Stop after three rounds.
6. A person in the family approves the screenshots before merge.

## The ban list

These are the signs of a generated page. Check every theme against them.

- Cream `#F4F1EA`-ish background with a terracotta or clay accent near
  `#D97757`.
- Near-black `#0B0B0B` or `#111` with a single acid-green or vermilion accent.
- Broadsheet layout everywhere: hairline rules, zero radius, dense columns.
- One radius and one soft grey shadow `rgba(0,0,0,.1)` on every card.
- Purple, indigo or blue-to-purple gradients. Gradient text. Gradient buttons.
- Tracked-out ALL CAPS labels above headings. Meta strings joined with middle
  dots. A `→` on every button.
- Monospace for small data labels.
- Inter, Roboto, Arial, Open Sans, Lato or `system-ui` as the only face. Space
  Grotesk too, because Anthropic names it as the font Claude falls back to once
  Inter is banned.
- Fade-and-slide-up on every element. Hover lift on every card. Bounce easing
  used as decoration.
- Emoji as icons. Sparkle icons, except the Cody spark.
- A soft gradient sky behind one white rounded card.
- A row of little grey tags standing in for one sentence.
- A picture that stops at a straight line, with the page starting below it.
- A different novelty object on each page, in place of one idea.

A theme may use one item on the list if its brief asks for it by name.

## The themes

Each brief names a real thing to copy, so the design comes from the subject and
not from defaults. There are seven themes. Warm paper, Ink, Garden, Nordic, Sunny and
Pastel were the first six. They retired on 2026-12-23, and the git tag
`before-redesign` has the last Cody with them.

Every theme has its own Cody tint, which must never match or sit close to the
theme's main accent.

### Rainier (default)

The mountain, and the forest under it. A trail map on kraft paper, printed from
blocks. Your list is the trail.

- Colour: kraft paper, fir green, and one rust sun. Dark is the forest at night.
- Type: Signika, in one family.
- Shape: a card is a map sheet, and its title is a routed wooden sign. Every check is a
  trail blaze, and a dashed trail joins them. The bottom bar is a row of firs.
- Motion: clouds drift over the mountain. A finished chore draws the trail under it, and
  the sun comes up behind its blaze.
- Special touch: the mountain over Today, in the light of the hour. The line of days is a
  ridge, and the sun stands on the chosen day.

### Orcas Island

The San Juan Islands, as a chart shows them.

- Colour: pale chart water, deep blue and kelp gold. Dark is under the surface.
- Type: Piazzolla. Headings are italic, as a chart names water.
- Shape: a card is land with depth lines around it. Every check is a sand dollar. The main
  button is a gold float.
- Motion: orcas surface in the scene. One leaps along a finished chore.
- Special touch: the golden Sound over Today, in the light of the hour. The line of days is
  the waterline, and the days ahead are under it.

### Bainbridge

The evening ferry across the Sound. No real ferry line's name, logo or livery.

- Colour: cream, deep teal and madrona rust. Dark is dusk on the water.
- Type: Barlow Semi Condensed, after road and terminal signs.
- Shape: a card is painted steel, and a dotted route runs from its title. Every check is a
  life ring. The main button is a plate with two bolts.
- Motion: the ferry crosses the scene. It crosses a finished chore too, with its wake.
- Special touch: the Olympics over Today, in the light of the hour, and the ferry's
  windows lit at night. The line of days is a route, with cars waiting on a full day.

Rainier, Orcas Island and Bainbridge are built, and they share one folder,
`src/themes/pnw/`. What to know before changing them:

- One tall picture hangs behind every page (`Land.tsx`, `land.css`): the sky at the top, land
  or water going down, and a wide view at the foot. It stays while pages change. The page's
  content lies on a sheet of paper in front of it, the `::before` of `.page-body`. Today has
  two sheets, `.today-now` and `.today-next`, with the line of days between them.
- Every surface is paper: its color, uneven ink, fibers, and its color again. Words go
  over that, never under it. `--pnw-hush` sets how much fiber shows. The words in a page's
  header are the one exception. A haze in `.page-head::before` lies between them and the sky.
  Measure them at midday, dusk and night, in rain and snow, before you change either.
- Lists stay still. What moves is in the picture, in the menu's art, or answers a tap.
- The words come first. The picture waits until the page has its content.
- A print in a header stands beside the title, because the sky is clear there. Further right
  are the sun, the clouds and the trees. Where the buttons take that spot on a phone, as on
  Plans and Areas, and on a details page, there is no print.
- `prints.ts` says which small print belongs to which page. A new page needs a line there for
  each theme, and a name in `PrintName`. An empty list shows a print with `SmallPrint`.
- One image serves every hour. `print.ts` changes its inks on the phone, and `press.ts` does
  that on the graphics chip. Never add a second image for the night.
- Move a box, never the picture in it.
- Weather changes the inks first (`air.ts`), and then adds clouds, rain, snow, mist, leaves or
  lightning (`Weather.tsx`). A haze lies between those and the date, so the words stay easy to
  read. Lightning is a slow glow, never a flash.
- `print.ts` has `wipe`. Call it when a picture leaves the page. Chrome keeps the memory of a
  canvas that is gone, and every visit to Today added 5 MB until it did.

The plan, how the art was made and its license are in `docs/themes/pnw/`.

### Black Mesa

A government research facility in the desert, after the Half-Life games. Drawn
from scratch: no Valve logos, fonts, textures or sounds.

- Colour: putty wall panels, graphite, an orange corridor band and hazard
  yellow by day. Dark is the same facility at night through the suit's visor:
  cold concrete, never near-black. Amber is the readout, green-yellow is a
  lit lamp, and the Cody tint is the occupiers' blue.
- Type: Overpass, from Highway Gothic, for everything. Big Shoulders Stencil
  for page titles, sector plates and room codes. No monospace.
- Shape: door plates on card titles, recessed instrument panels in a metal
  bezel for meters, lamps on a transit line for chores.
- Motion: a crowbar strikes the done lamp. Sheets rise like a blast door.
- Special touch: the celebration is the resonance cascade, and the first open
  of each day boots the suit with the tram's welcome.

Built. The plan, the mock and eight rounds of critique are in
`docs/themes/black-mesa.md`. It added the three shared hooks above.

### Black Mesa v2

The same facility as one real place, drawn the way Half-Life and Quake drew
theirs. A mesa is sliced open, and every area of the home is a room in it. Drawn
from scratch: no Valve logos, fonts, textures, models or sounds. It is a separate
theme from Black Mesa, and it brings its own layout.

- Colour: olive and khaki, with amber for a lamp that is on. Light is the desert
  by day, and the sun crosses over from ten in the morning to two. Dark is the desert at night, when the lit
  rooms show what is done. The Cody tint is the coolant water.
- Type: National Park for everything, after the routed signs on US federal land.
  No second face, no stencil, no capitals. The type is smooth where the picture is
  hard pixels, because people read it every day.
- Shape: square corners and a one pixel bevel lit from the top left. No cards.
  The page is the deepest rock, and the picture meets it on a ragged edge. A chore
  is a breaker on a bus bar, with its details said as one sentence.
- Motion: every page is a camera position. Chores walks down the building as it
  scrolls. Nothing draws while nothing changes.
- Special touch: finishing a chore strikes the lights in its room, with two false
  starts. The celebration is the resonance cascade.

Built, with the parts in "A theme with its own layout". Three things keep it
honest:

- `rooms.ts` decides which area gets which room, how lit it is and where each page
  stands. It has tests. A room only ever counts its own chores.
- With no WebGL2, `flat.ts` shows one picture of the lit mountain. The names still
  sit on their rooms.
- The level and its pictures come from code in
  `docs/themes/black-mesa-section/model`. Never edit the files in `assets/` by
  hand.

The plan, the mock and the critique rounds are in
`docs/themes/black-mesa-section/PLAN.md`.

### Jet Age

The house is a small airline around 1960, after Saarinen's TWA Flight Center,
jet-age timetables, luggage labels, split-flap boards and safety cards. Drawn
from scratch: no airline's marks or liveries. Sunny and civilian, a holiday
where Black Mesa is a lab.

- Colour: concrete grey, shell white, Clipper blue and one signal red that
  belongs to the airline. Dark is a night flight: deep navy, a moonlight
  accent, and the runway lit at the horizon. The Cody tint is the captain's
  sleeve: navy with gold braid by day, the gold itself at night.
- Type: Jost, after Futura, for everything. Sofia Sans Extra Condensed for the
  departures board only. No monospace.
- Shape: a list is a split-flap board. Every check is a cabin window. A chore's page is a boarding pass with a stub. The other
  pages are places a traveller handled: a suitcase of labels on You, a punched reservation card for
  Settings, airmail for notes, a timetable and a wall calendar, a logbook for
  History, a runway for Just one, and a members' lounge bar for Perks,
  under world clocks set to the real time.
- Motion: the board's status flap flips from Boarding to Departed, the window
  shade rolls up, and the stub tears off and the pass is stamped Boarded.
  Nothing moves on open. The roof over every page is a live scene: clouds
  drift, a baggage train crosses, the windsock swings and now and then a jet
  takes off. At night the tower's beacon turns. All of it stops with less
  motion.
- Special touch: a jet crosses on a contrail arc and a luggage label slaps
  onto a case. A seat-belt sign marks a chore that has waited since before
  today.

Built. The plan, the mock, twelve rounds of critique and the places are in
`docs/themes/jet-age.md`. It added the `late` class and `.tag.area.quiet` to
the shared hooks above.

### Jet Age v2

The house is a small globe on an airline's dispatch desk in the 1960s. Areas are
countries, chores are airports with three-letter codes, and people are planes in
their own colours. Doing a chore flies your plane there and inks the route. It is
a second idea and not a new coat on the first, so both are in the picker. Drawn
from scratch. The blues and greens are an airline's published colour values, and
nothing else of the airline's is used.

- Colour: enamel, arctic daylight, midnight blue, tropical green. Amber is the
  only warm colour, and it always means a lamp. Dark is the night shift: the lamp
  inside the globe is on, the signs and dials glow, and the northern lights are
  outside. The Cody tint is amber glass.
- Type: Special Gothic in three widths. Expanded for titles, condensed for codes,
  the board and numbers, and normal for everything else.
- Shape: every page is on the desk, under or beside the window with the globe. The
  lists are a split-flap board with lighted push-buttons. Navigation is a row of
  lit keys. Cody is a teleprinter with everything on a 28px line grid. The Sunday
  reset goes on a tape recorder. Every instrument shows something real: the
  seat-belt sign is the minimum, the dials are the areas' health, and the lamp
  switch is dark mode.
- Motion: cards riffle when a list changes, planes fly when a chore is done, and
  the last chore of the minimum sends your plane round the world. Nothing draws
  while nothing changes. All of it stops with less motion.
- Special touch: the globe itself. It is one shader on one rectangle, and it draws
  flat on a phone with no WebGL2.

Built. The plan, the mock and the critique are in `docs/themes/jet-age-globe.md`.
It brings its own `Shell`, `ChoreRow`, `Chat`, first page and crew page, and was the
first to use `Chat`.
