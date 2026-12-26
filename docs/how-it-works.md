# How it works

A short tour for everybody who wants to change something, or who does not believe that a timer can be this much work.

## The big picture

```text
browser ── pages, scripts, fonts ──────────── Vercel   (static files)
   │
   ├── sign in, load, save ────────────────── Supabase (PostgreSQL with row level security)
   ├── "something changed" ────────────────── Supabase (a private Realtime channel)
   └── create an account ──────────────────── Supabase (one small Edge Function)
```

There is no server of our own in between. The browser talks to the database directly, and the database decides what an account may see. The only thing that runs on Vercel is [a tiny address](../src/app/api/heartbeat/route.ts) that keeps a free Supabase project awake.

## Time

The rules are in [`src/lib/sessions/session.ts`](../src/lib/sessions/session.ts).

- A session has a start, an end, and breaks. Its length is always computed from those moments, and never by counting ticks. A slow tab or a sleeping laptop cannot change it.
- "2 hours on Friday" is a second kind of session. It has a day and a length, but no start and no end, because a start time that nobody entered would be made up.
- A length typed by hand wins over the measured one. The measured times stay, so a correction can be taken back.
- When somebody presses Finish during a break, the session ends where the break began.
- All moments use the clock of the server ([`clock.ts`](../src/lib/time/clock.ts)). Every answer of the database carries its time, so the difference to the device is known.
- Days belong to the time zone of the account. A session from 23:00 to 01:00 gives one hour to each day.

## Breaks

A rhythm like "30 minutes of work and 10 of break, for 2 hours" is only a plan on top of the timer ([`rhythm.ts`](../src/lib/sessions/rhythm.ts)). It lives on the device that started the session, and all it does is press Pause at the right moment. So the session stays a normal one, and every other device understands it.

A page that is asleep cannot ring. When it wakes up more than 90 seconds late, it does not guess. It asks whether the break really happened. The bell itself runs in [a small worker](../public/alarm.js), because browsers slow down the timers of a tab that nobody looks at.

## Saving

[`session-store.ts`](../src/lib/sync/session-store.ts) is the heart of it. Every change is first written to the local storage of the browser and shown at once. Then it is sent, and it stays there until the server has confirmed it. The page only says "Saved" after that.

Every session has a version number. The device sends the one that it saw last, and `save_session()` in the database answers with one of three things:

- **saved**
- **conflict**: another device was faster. Both versions are joined by `mergeSessions()`. For the timer, what happened first counts. For everything else, a field that only one side touched keeps that change.
- **already_running**: an account has one timer. The time measured here is kept as a session of its own, and the other timer goes on.

An answer can get lost on the way. So the device remembers what it has sent, and recognises its own work when the next answer calls it a conflict.

Figures and changes arrive at different moments. `get_overview()` also says which versions of the recent sessions its figures contain, and the browser puts only the missing changes on top. That is why a session is never counted twice for a second, and never disappears for one.

[`simulation.test.ts`](../src/lib/sync/simulation.test.ts) plays random days with a laptop, a second tab, and a phone, where messages arrive late, connections drop, and answers get lost. After every single step, all screens have to agree with what really happened.

## Figures

The database adds up one row per day and category in the view `session_days`. Everything else, from the streak to the charts, is made from those rows in [`src/lib/stats`](../src/lib/stats). A test makes sure that the database and the browser split days in exactly the same way, also in time zones that change their clocks at midnight.

## The database

The files in [`supabase/migrations`](../supabase/migrations) are the only description of it:

1. **Tables.** Four of them: settings, categories, sessions, and breaks. Row level security makes every row private to its account, and constraints refuse sessions that make no sense.
2. **Functions** for reading and saving. They run with the rights of the person who calls them.
3. **Accounts.** The first account becomes the owner and closes the door. A trigger checks that for every new user, so going around the app does not help.
4. **Announcements.** After a change, the other devices of the account get an empty message, and load the figures again.

## Without a connection

A [service worker](../public/sw.js) keeps the pages, scripts, and fonts. The figures of the last visit are in the local storage. So Chronicle opens without a connection, and starting, pausing, finishing, and adding time all work. Only settings and categories need a connection.

After signing out, the figures are removed from the device. Changes that were not sent yet stay, and are sent the next time the same account signs in.

## Tests

- `pnpm test` runs the unit tests, and all migrations in a real PostgreSQL inside of the test process ([PGlite](https://pglite.dev)). No Docker, no account.
- `pnpm test:e2e` opens the app in a browser. On your computer it uses the same small stand-in for Supabase as `pnpm demo` ([`scripts/demo`](../scripts/demo)). In the pipeline it uses the real thing.

## Design

The square is the unit of everything: fifteen minutes in the day, one day in the year. The big panel says with its colour what the timer is doing, so one look from across the room is enough: green counts, sand is a break, and grey is quiet. All colours are in [`globals.css`](../src/app/globals.css), and the category colours were checked for the common kinds of colour blindness.
