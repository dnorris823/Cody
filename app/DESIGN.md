# Cody's design

Read this before any UI work. It holds the token contract, how to add a theme,
the ban list and the theme briefs. The issue
[Six themes, each with light and dark](https://github.com/dnorris823/Cody/issues/150)
explains why themes exist. Those six have retired since, and there are four now.

## Rules for components

- Use tokens only. A colour, size, radius, shadow or duration comes from a
  `var(--token)` in the tables below.
- Never write a hex value or a colour function such as `rgb()` outside
  `src/themes/`. `tests/rawColours.test.ts` fails if you do.
- A component never asks which theme is on. A theme changes token values, adds
  CSS that targets existing classes, and plugs in the special touches below.
- A theme does not move things around. Layout belongs to the components, so a new
  page or feature is built once.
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

| Attribute         | Values                                                 | Meaning                                                                                             |
| ----------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `data-theme`      | `rainier`, `orcas-island`, `bainbridge`, `just-a-list` | The theme on screen. One that has retired shows the default.                                        |
| `data-appearance` | `auto`, `light`, `dark`                                | The person's setting.                                                                               |
| `data-mode`       | `light`, `dark`                                        | The appearance resolved against the phone. Auto follows `prefers-color-scheme` and changes with it. |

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
- Under the covers is one card with what a person can set: light or dark, the time of day, the
  holiday, the weather in the picture and the town.
- On a phone the covers are one row that goes on past the edge, so the card is on the first
  screen. From 900 px every cover is in view, because a mouse can't swipe.

## The app icon

Each icon has a folder in `public/icons/` and an entry in `shared/appIcons.ts`. Draw `icon.svg` as a
full square of 512, with everything that matters inside a circle of 410 in the middle, because Android
cuts its own shape. Then run `scripts/make-icons.ts`. It has to read at 48 px.

## The Feedback tab

It is on every page, so on a phone it is 18 px wide, which is no wider than the edge of a page. It
stands above the days on Today and above the chat button. Don't make it wider: it would cover the
buttons at the end of a row.

## The time of day

A picture that follows the clock asks `useSceneTime` in `src/themes/hour.ts` for its time,
or `sceneTime` outside a component. Each person can hold that time at an hour on the Themes
page, with the setting `timeOfDay`. A held hour is always on March 21 in Seattle, so a sunset
picked in December is still a sunset in June, and on a trip. Use `at` to work out the sun,
and `minutes` for a picture that only needs the hour.

- Only the light asks for this time. A clock face, a greeting and everything that moves use
  the real clock.
- The touch `skyAt` gives the theme's own sky along the slider on the Themes page. `HourView`
  puts a small picture over the controls.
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

- `WeatherWords` in `src/themes/WeatherWords.tsx` has the words beside the date on Today.
- Open-Meteo's terms ask for the credit on every page that shows their weather, so a new page
  needs `WeatherCredit`. Today has it at its foot. The weather page has its own,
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

`src/pages/WeatherPage.tsx` and `src/weather/`. Its colors are tokens.

- The tape of hours is a plain scroller under a fixed line, so a thumb gets the phone's own
  feel. A range input over the same hours takes the keyboard and the screen reader. Keep both.
- With a forecast the page has the class `scenic`, and the picture shows the hour at the line. `showMoment` in `hour.ts` and `showForecast` in `sceneWeather.ts` do that.
  They count for more than what a person picked, only while this page is open. Nothing else may
  call them.
- The page changes on every frame of a drag. Whatever stays the same is in `Parts`, which is
  memoized. At a quarter of the speed a frame takes about 30 ms.
- Today covers only the hours that are left, everywhere. `forecastInTime` in
  `shared/forecast.ts` works it out from the hours. Never show the service's own day for today.
- Ask `inTime` in `shared/forecast.ts` what still counts. Never show a number from an answer
  without it.
- Rain, snow and wind share one card, `RainAndWind`, and one chart. A new number about the hours or
  the days is one more view in `fallCharts.ts`, not one more chart.
- `WindArrow` flies with the wind, and the words beside it say where the wind comes from. Never show
  it without those words.
- The radar loads once somebody scrolls to it, with one picture. It never starts by itself, and has
  no play button for somebody who asked for less motion. The colors of its key are data and live in
  `src/themes/radarKey.ts`.
- `useDaysWeather` in `src/lib/weather.ts` has the seven days by date. On Today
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
  too, in all three themes with a picture, that says which holiday it is at a glance and is always there. A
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
| `--celebrate-1` to `--celebrate-5` | The confetti of a celebration                                |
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
| Motion         | `--duration-short` (220ms), `--duration-medium` (400ms), `--ease-standard`, `--ease-out`, `--ease-settle`                                                                                                                                                                                     |

`--type-input` never drops below 16px, because iOS zooms the page when a
smaller text box takes focus. `--gutter` and `--bar-h` are layout, and themes
leave them alone.

When the device asks for less motion, `styles.css` sets both durations to 0ms
for every theme. A state change still shows, at once.

## Add a theme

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
   entry to `src/themes/registry.ts`, with its status bar colors and all its touches:

   ```ts
   "orcas-island": {
     themeColor: { light: "#…", dark: "#…" },
     touches: pnwTouches,
   },
   ```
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
`public/manifest.webmanifest`. The app icon is apart from the theme.

## Retire a theme

Take its id out of `shared/themes.ts`, `index.html` and the registry, and delete its CSS,
code, covers, fonts, voice and docs. Then look for what only that theme used, such as a touch,
a token or an answer of the API, and take that out too.

Leave the saved settings alone. A saved id that no theme has shows the default everywhere: the
first paint, the app, and Cody's voice. So going back to an older Cody finds everyone's theme
as it was. Never give a new theme an old id. `tests/look.test.ts` lists them.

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

## Special touches

A theme's special touch is code only when CSS can't do it. The types are in
`src/themes/touches.ts`, and the registry entry holds them. Every theme has all of them, and
the type check fails until a new theme does. So a component never asks whether a theme has one.
The three themes share one set, `pnwTouches` in `src/themes/pnw/pnw.tsx`.

| Touch       | What it is                                                                                                                                                      |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Ambient`   | Mounted once while the theme is on. It draws the picture behind every page. It may set CSS variables on `document.documentElement`, and removes them on unmount |
| `DoneMark`  | Crosses the chore row, or the chore's page, for 1.6 seconds after it's marked done. Gets `reducedMotion` too. On Today the row stays where it is, ticked        |
| `Rest`      | A picture for a list with nothing left on it: "Yours tonight", "Just one" and "Check what Cody made". It is over the page's own words                           |
| `DayLine`   | The picture on Today's line of seven days, from your minutes on each. `width`, `height`, `lead` and `tail` are its size in px                                   |
| `DayMark`   | What stands on the chosen day, such as Rainier's sun or the ferry                                                                                               |
| `markDrop`  | How far down the mark sits on a day with that many minutes, in px                                                                                               |
| `Print`     | The small picture in an empty list, an empty day and "Just one". Put it there with `SmallPrint`                                                                 |
| `HeadPrint` | The small picture beside the title of every main page but Today                                                                                                 |
| `skyAt`     | The color of the sky at a time, for the slider on the Themes page                                                                                               |
| `HourView`  | The small picture over the controls on the Themes page                                                                                                          |

Each one gets `theme`, because several themes share it, and the components get `mode`.

For the same 1.6 seconds the row carries the class `just-done`, so a done
animation can be pure CSS. `.chore` is `position: relative`, so a mark can sit
over the row.

A celebration is confetti in `--celebrate-1` to `--celebrate-5`, in every theme.

Less motion:

- The confetti never mounts when the device asks for less motion.
- A `DoneMark` still mounts. When `reducedMotion` is true, show the end state with no
  movement, or nothing, because the check says it too.
- Guard any CSS animation with `@media (prefers-reduced-motion: no-preference)`
  or turn it off under `reduce`.

## A name that can change

`EditableTitle` in `src/components/EditableTitle.tsx` is the one way to rename something. `Page`,
`Sheet` and `TodaySheet` take `rename`, with the thing's address in the API and the name of the
field. Without `rename` there is no pencil. A row can use `EditableTitle` itself, as a store does.

- Don't put a name field in a form for something that exists. A form for something new has one.
- The field has the size and the place of the words, so nothing moves. Its frame is a shadow
  around it. Don't give it padding or a border.
- The heading stays a heading, and the pencil is a button beside it and not in it. It is 44 px to
  tap. In a header it has the color of the title.
- A theme that adds something after a heading leaves out the ones in `.title-line`.
- "Renamed." shows under the name, or in the page's own line for that where it has one.
- Leaving the field saves, so a name can be on its way when somebody taps Save or Close. A form
  that doesn't use `useSubmit` waits for `nameSaved` in `src/lib/naming.ts`.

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
  of the space goes to both sides.
- On a wide page, columns go where long rows would. `useRoomy` and `useSpacious` in
  `src/components/PageFrame.tsx` say how much room there is. Ask them and not the screen,
  because the menu takes some of it.
- Every page in the menu is in view without a scroll on a screen from 680 px high. The links
  share the height there is, in `--menu-row`. A new page makes them all a little lower. Something
  new that isn't a link goes into `--menu-rest`.
- Nothing on a page is wider than its sheet. The days on Today keep to the same two edges as the
  sheets above and below them.
- `--side-w` on `:root` is the width of the menu, and 0 on a phone. Anything fixed to the
  left of the screen adds it.

| Screen         | What moves you around                                                |
| -------------- | -------------------------------------------------------------------- |
| Under 900 px   | The bottom bar, with Menu in it. From 720 px the rows stop at 680 px |
| 900 to 1139 px | The menu down the left, 140 px wide. From 1160 px high, 92 px        |
| From 1140 px   | The menu down the left, 236 px wide                                  |
| From 1600 px   | The same, and the open chat stands beside the page and not over it   |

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
- A column can have a paler top, for gusts over the wind, and a note under its label, for a chance or an
  arrow. Its words say both. Don't use the top for a second thing with another unit.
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
not from defaults. There are four themes. Ten have retired:

- Warm paper, Ink, Garden, Nordic, Sunny and Pastel, on 2026-12-23. The git tag
  `before-redesign` has the last Cody with them.
- Black Mesa, Black Mesa v2, Jet Age and Jet Age v2, on 2026-12-26. The git tag
  `before-theme-removal` has the last Cody with them.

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

### Just a list

A sheet of paper with boxes to tick. It is for somebody who said that the other themes are too much.

- Colour: black on white. Dark is light gray on `#1b1b1b`, and never white on black.
- Type: the phone's own. The ban list names `system-ui`, and this brief asks for it, because the
  phone's own lists look like that.
- Shape: a square box of 22 px in a place to tap of 44 px. No card, no texture, no picture.
- Motion: none. A finished chore gets its tick and a line through it.
- Special touch: there is none. `plainTouches` in `src/themes/plain.ts` draws nothing.

Its registry entry has `bare`, and it is the one theme that changes what a page has. A component asks
`useLook().bare`, and still never which theme is on. With it:

- Today is `src/today/JustList.tsx`: boxes and names, and the rest of the page under "Everything
  else". An ask from another person stays at the top, because they wait for an answer.
- No surprise, no confetti, no chime and no welcome back.
- The Themes page leaves out what is set for a picture.

Don't add to its first page. A thing that has to be on Today for everybody goes under "Everything
else" here.

### What the three share

The three share one folder, `src/themes/pnw/`. What to know before changing them:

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
