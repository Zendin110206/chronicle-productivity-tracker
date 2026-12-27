<div align="center">

<img src="public/icons/icon-192.png" alt="" width="88" />

# Chronicle

**How long did I really work today?** That is the whole app.

[![CI](https://github.com/Zendin110206/chronicle-productivity-tracker/actions/workflows/ci.yml/badge.svg)](https://github.com/Zendin110206/chronicle-productivity-tracker/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-166b43)](LICENSE)

[Try it](#try-it-in-one-minute) · [Get your own copy](docs/set-up-your-own.md) · [How it works](docs/how-it-works.md)

</div>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/today-dark.png" />
  <img src="docs/images/today-light.png" alt="The page Today: a big stopwatch, the hours of the day as squares, and a year of green squares" />
</picture>

## Why I built this

Honestly? I just wanted to track my study time, for free.

I was using the timer that comes with Windows. I studied for 3 or 4 hours, looked at it, and it said 2. Some error in between, and the rest was simply gone. After that happens a few times you don't even want to start the timer anymore.

Then there are the apps like Forest. Cute idea, but not for me. Too much going on, usually on the phone only, and sooner or later it's "subscribe to get this" and "upgrade to unlock that". I don't want ads, I don't want a plan, and I don't want to grow a tree. I want to know how many hours I was productive today, and I want those little green squares like on GitHub, so that a good week _looks_ like a good week.

So I built my own. It's free and it stays free. No ads, no premium version, nothing to unlock. And if you have the same problem, take it.

## What you get

- **A timer that doesn't lie.** Start, pause, finish. Close the laptop, lose the Wi-Fi, let the browser crash, the time is still right. Start on the laptop, finish on the phone.
- **Breaks, if you want them.** Study for 2 hours in blocks of 30 minutes with 10 minutes of break? Or 50 and 10, or 47 and 13? Your numbers, not mine. It rings, starts the break, and tells you when you'll be done. Or leave it off and let it just count.
- **A way to fix it.** Forgot to start it? Add "2 hours" or "08:30 to 10:15". It says 2h but you know it was 3h? Just correct it.
- **Two things in one sitting.** 40 minutes of Japanese, then 20 of career stuff? Pick the other category and the timer just goes on. Forgot to do that? Split the hour afterwards.
- **Rough categories, not a to-do list.** Japanese, university, career stuff. I don't care which exact task it was, and there is no field that forces you to say so.
- **A year of green squares.** One for every day, the more hours the darker. You decide how many hours count as dark green.
- **Streaks that don't punish you.** A day off ends the streak and nothing else. No points, no ranking, no sad tree. You can also switch it off.
- **Numbers that are fair.** This week against the same days of last week, not against a whole one. Where the time went, your best day, and all your hours since day one.
- **Your history, forever.** Search it, filter it, download everything as JSON or as a table for Excel, and put it back in any time.
- **Light, dark, keyboard, phone.** Space starts and pauses, F finishes, N adds time. On the phone you can put it on the home screen like a normal app.

<table>
  <tr>
    <td width="33%"><img src="docs/images/phone-running.png" alt="The running timer on a phone" /></td>
    <td width="33%"><img src="docs/images/phone-history.png" alt="The history on a phone, one line per day with the hours in the colours of the categories" /></td>
    <td width="33%"><img src="docs/images/phone-analytics.png" alt="This week compared with last week on a phone" /></td>
  </tr>
</table>

## Try it in one minute

You need [Node.js](https://nodejs.org/) 24 and [pnpm](https://pnpm.io/installation). No account, no database, no Docker.

```bash
git clone https://github.com/Zendin110206/chronicle-productivity-tracker.git
cd chronicle-productivity-tracker
pnpm install
pnpm demo
```

Open <http://localhost:3210> and sign in with the e-mail and the password from the terminal. You get a year of made-up data to play with. It only lives in the memory of your computer, so everything is gone when you stop it.

## Use it for real

Chronicle needs one free project on [Supabase](https://supabase.com) for the data and one on [Vercel](https://vercel.com) for the website. That's 0 per month, and no credit card.

**[Set up your own copy](docs/set-up-your-own.md)** goes through it step by step. It takes about fifteen minutes.

The first person who creates an account becomes the owner, and then the door closes. Nobody else can sign up unless you open it again in the settings. So a friend can join you if you want that, and everybody only ever sees their own time.

## How it stays right

This was the whole point, so a bit more about it:

- The timer doesn't count seconds. It only writes down _when_ you started, paused, and finished, and does the maths from there. That's why a sleeping laptop can't lose an hour.
- It uses the clock of the server, so a laptop with a wrong clock and a phone still agree.
- Every change is stored on your device first and then sent. Without a connection it waits. The app only says "Saved" when the database really has it.
- If two devices change the same session, what happened first counts. An old tab that wakes up can't add five hours to something you finished on your phone.
- A session over midnight is split between the two days.
- If you forget to stop the timer, Chronicle asks you when you really stopped. It never cuts your time on its own.

All of that has tests, also against a real PostgreSQL, and one that plays through random days with a laptop, a second tab, a phone, and a terrible connection. [How it works](docs/how-it-works.md) has the details.

## What it doesn't do

No tasks, no projects with deadlines, no teams, no invoices, no screenshots of your desktop. There are good apps for that. This one tells you how long you worked today.

## For developers

Next.js, React, TypeScript, and Tailwind CSS, with PostgreSQL on Supabase. The pages are static files, and there is no server of its own in between.

| Command                                                | What it does                                               |
| ------------------------------------------------------ | ---------------------------------------------------------- |
| `pnpm demo`                                            | The app with a year of made-up data, everything on your PC |
| `pnpm dev`                                             | The app with the Supabase project from your `.env.local`   |
| `pnpm test`                                            | Unit and database tests, no Docker needed                  |
| `pnpm test:e2e`                                        | The app in a real browser, after `pnpm build`              |
| `pnpm lint`, `pnpm typecheck`, and `pnpm format:check` | The rest of what the pipeline checks                       |

Found a bug, or did it count something wrong? [Open an issue](https://github.com/Zendin110206/chronicle-productivity-tracker/issues), that's exactly what I want to know.

## Thanks

- [TailAdmin](https://github.com/TailAdmin/free-nextjs-admin-dashboard) (MIT), whose selects and form fields I took as the model for mine
- [Base UI](https://base-ui.com) for menus and dialogs that work with a keyboard
- Saekano, for Megumi Kato. She waits on the sign-in page, and she is not amused by a wrong password
- [M PLUS](https://mplusfonts.github.io/) by Coji Morishita, a font from Japan, so that a note about に looks as good as the rest

## License

[MIT](LICENSE). Do whatever you want with it.

Only the clips in `public/megumi` are not mine to give away. They are from the anime Saekano and belong to the people who made it.
