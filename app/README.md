# Cody app

The web app the family uses on their phones. A Hono server and a React
frontend, in TypeScript, over one SQLite file. Decisions D14 to D20 in
`docs/ARCHITECTURE.md` explain why.

## Run it

Node 24 or later.

```sh
cp .env.example .env
npm install
npm run seed
npm run dev
```

Open http://127.0.0.1:5173. The seed adds two invented people, Alex and Sam. In
development, Settings has an "Act as" switch so one browser can be either
person.

## Run it for real on your PC

```sh
npm run build
npm run user:add -- "Your name" you@example.com
npm start
tailscale serve --bg 8787
```

Use the login Tailscale shows for each person in the admin console. Turn off
`CODY_DEV` in `.env` first. Development mode lets anyone pick any user.

## Add a page

1. Write a component in `src/pages/`. Wrap it in `<Page title="...">`.
2. Add one entry to `src/pages/registry.tsx`.

The router, the desktop sidebar, the phone bottom bar and the More page all read
the registry. Keep `nav: "primary"` to four pages, because the phone bar holds
four plus More.

## Add a setting

Add one entry to `SETTINGS` in `shared/settings.ts`. The settings page, the
family default and each person's override all come from that list.

## Rules for the server

- Every write goes through `server/repo.ts`.
- Every write checks free text with `guardWrite`, changes the row and appends a
  history entry, in one transaction.
- New tables come from a new entry at the end of `MIGRATIONS` in `server/db.ts`.
  Never edit a migration that has already run.
- The server listens on 127.0.0.1 only. `tailscale serve` is the only thing that
  should reach it.
