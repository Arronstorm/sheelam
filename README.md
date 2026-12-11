<div align="center">

# 🔥 Sheelam · ശീലം

**Build good habits. Break bad ones.**

A habit tracker for both sides of a habit: the ones you want to start, and the ones you want to stop.

[![Release](https://img.shields.io/github/v/release/Arronstorm/sheelam?label=release&color=f97316)](https://github.com/Arronstorm/sheelam/releases)
![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![Hono](https://img.shields.io/badge/Hono-4-E36002?logo=hono&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Drizzle-4169E1?logo=postgresql&logoColor=white)
![Turborepo](https://img.shields.io/badge/monorepo-Turborepo%20%2B%20pnpm-EF4444?logo=turborepo&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)

<img src="docs/screenshots/today.png" alt="Sheelam's Today screen with build and quit habits" width="760">

</div>

---

*Sheelam* (ശീലം) means **habit** in Malayalam.

Most habit trackers only track things you want to **do**. Sheelam treats both kinds of habit equally:

| 🌱 **Build** a habit | 🚫 **Quit** a habit |
|---|---|
| Gym, reading, drinking water | Smoking, doomscrolling, junk food |
| Check in each day you do it | The streak grows on its own while you stay clean |
| Daily, specific days, or X times a week | Log a slip only if it happens |
| Quantity goals (8 glasses, 20 pages) | See how much money you've saved |

## ✨ Features

- **📅 Streak calendar for every habit.** A colour-coded month view, a 6-month heatmap, and a combined calendar across all habits.
- **🗓️ Flexible schedules.** Every day, Mon/Wed/Fri, or 3 times a week. Rest days never break a streak.
- **🎯 Quantity goals.** "8 glasses" or "20 pages", with a progress ring and +/− buttons.
- **💭 Your "why".** Write down why each habit matters. Sheelam shows it again right before you log a slip.
- **🫶 Kind about slips.** A slip resets the current streak, not your progress: total clean days and your best streak are kept.
- **💰 Money saved** for quit habits that cost money.
- **🏅 Milestones** at 3, 7, 14, 21, 30, 50, 100, 365 days and beyond, with a celebration.
- **🔔 Reminders.** Pick a time per habit. Build habits only nudge you if they're not done yet; quit habits send a daily cheer.
- **✈️ Telegram bot.** Check in, add to a goal or log a slip from buttons in the chat, see `/today` and `/streaks`, and get your reminders there too.
- **⚡ 30+ templates** to start a habit in one tap.
- **↩️ Undo and a getting-started guide.** Undo a tick or a slip, and a short checklist helps you set things up.
- **📴 Works offline.** Check in without a connection; it syncs when you're back.
- **📦 Your data is yours.** Download everything as CSV or JSON, change your password, or delete your account and everything in it.
- **🔑 Password reset** by email or Telegram.
- **🌙 Dark mode** and **📱 an installable app** (add it to your home screen).
- **🆓 Free for everyone.** Every feature, no limits, no ads, and your data is never sold.

**🗓️ New features every week.** Watch the [releases](https://github.com/Arronstorm/sheelam/releases) to see what's next.

## 📸 Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/habit-gym.png" alt="Habit page with streak calendar"><br><sub><b>Habit page</b>: streak, why, stats, calendar, heatmap, milestones</sub></td>
    <td width="50%"><img src="docs/screenshots/habit-smoking.png" alt="Quit habit with money saved"><br><sub><b>Quit habit</b>: clean days and money saved</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/calendar.png" alt="Combined calendar of all habits"><br><sub><b>Calendar</b>: all habits at a glance</sub></td>
    <td><img src="docs/screenshots/new.png" alt="New habit form"><br><sub><b>New habit</b>: templates, schedules, goals</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/today-mobile-dark.png" alt="Today on a phone in dark mode" width="300"><br><sub><b>Phone + dark mode</b></sub></td>
    <td><img src="docs/screenshots/slip-dialog.png" alt="Slip dialog reminding you of your why" width="300"><br><sub><b>Logging a slip</b>: "Remember why"</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/celebration.png" alt="Milestone celebration"><br><sub><b>Milestones</b>: a little celebration</sub></td>
    <td><img src="docs/screenshots/settings.png" alt="Settings with reminders and Telegram"><br><sub><b>Settings</b>: reminders, Telegram and theme</sub></td>
  </tr>
</table>

## 🏗️ Architecture

Sheelam is a **Turborepo + pnpm monorepo** written in TypeScript throughout.

```
sheelam/
├── apps/
│   ├── web/            Next.js 16 website and installable app (Tailwind CSS 4)
│   └── api/            Hono API: Better Auth, habits, reminders, Telegram bot
└── packages/
    ├── core/           Streak, schedule and milestone logic, shared by every app (unit tested)
    ├── db/             Drizzle ORM schema and migrations (PostgreSQL, or embedded PGlite locally)
    ├── ui/             Shared React components: month calendar, heatmap, streak flame, progress ring
    ├── validators/     Zod schemas shared by the web forms and the API
    └── config/         Shared TypeScript config
```

**How it fits together**

- The browser only talks to the website's own origin; `/api/*` is passed on to the Hono API, so login cookies stay first-party.
- The API stores raw check-ins and slips. Streaks are computed by `@sheelam/core` **in the browser, in the user's own time zone**, so the website and the Telegram bot both calculate streaks the same way.
- **Reminders** are Web Push notifications. The API checks every minute which habits have a reminder at the current time *in each device's own time zone*, and skips build habits you've already done.
- **Telegram** uses long polling in development and a webhook (with a secret token) in production. A chat links to an account with a one-time link, started from Settings or from the bot.
- Locally, the API uses **PGlite**, a real PostgreSQL embedded in Node.js, so there's no database to install. In production, set `DATABASE_URL` to any PostgreSQL. Migrations run automatically on start.

## 🚀 Getting started

**Requirements:** Node.js 22+ and pnpm (`corepack enable pnpm`).

```bash
git clone https://github.com/Arronstorm/sheelam.git
cd sheelam
pnpm install
cp .env.example .env          # then set BETTER_AUTH_SECRET: openssl rand -base64 32
pnpm dev
```

Open **http://localhost:3000** and create an account. The API runs on port 4000.

### Telegram bot (optional)

The bot is off until you add a token to `.env`, and the rest of Sheelam works without it. Create a bot with [@BotFather](https://t.me/BotFather), set `TELEGRAM_BOT_TOKEN`, then open *Settings → Telegram → Connect*.

### Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Run the web app and API in watch mode |
| `pnpm test` | Core unit tests and API integration tests |
| `pnpm typecheck` | Type-check every package |
| `pnpm build` | Production build |
| `pnpm db:generate` | Create a migration after editing `packages/db/src/schema.ts` |
| `pnpm --filter @sheelam/api reset-link <email>` | Make a one-time password reset link for someone who's locked out (stop the API first; the embedded database allows one process) |

### Environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string. Leave empty to use embedded PGlite locally |
| `BETTER_AUTH_SECRET` | Random secret, 32+ characters (required in production) |
| `BETTER_AUTH_URL` / `WEB_ORIGIN` | Public URL of the website |
| `API_URL` | Where the web app finds the API (default `http://localhost:4000`) |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Keys for push reminders (required in production): `npx web-push generate-vapid-keys`. In development they're generated for you |
| `VAPID_SUBJECT` | Contact for the push service, a `mailto:` or `https:` URL |
| `TELEGRAM_BOT_TOKEN` | Optional Telegram bot, from @BotFather |
| `TELEGRAM_WEBHOOK_SECRET` | Production: the API registers `<site>/api/telegram/webhook` with this secret. Leave empty to use long polling |
| `RESEND_API_KEY` / `EMAIL_FROM` | Optional: send password-reset emails through [Resend](https://resend.com). Without them, reset links go to the user's linked Telegram chat (if the bot is set up). With neither, "Forgot password" is hidden |

### Self-hosting with Docker

Every push to `main` that passes CI publishes two arm64 images (for a Raspberry Pi or another ARM server): `ghcr.io/arronstorm/sheelam-api` and `ghcr.io/arronstorm/sheelam-web`. On the server, put [`docker-compose.yml`](docker-compose.yml) and a production `.env` in a folder, then:

```bash
mkdir data                      # the database; create it yourself so it isn't owned by root
docker compose pull && docker compose up -d
```

The website listens on `127.0.0.1:3000`; put a reverse proxy or tunnel in front of it. To build the images yourself instead (any architecture), run `docker compose build`. To update, run `docker compose pull && docker compose up -d` again, from a timer if you like. The reset-link command becomes `docker compose stop api && docker compose run --rm api node --import tsx scripts/reset-link.ts <email> && docker compose start api`.

## 🧪 Testing

- `packages/core` has unit tests for every streak rule: daily, specific days, X times a week, quantity goals, quit habits, slips, month and year boundaries, and milestones.
- `apps/api` has integration tests that run the real API against an in-memory database: sign-up, habits, check-ins, slips, the reminder scheduler (with a fake push sender), validation, and making sure users can't see each other's data.
- They also cover the Telegram bot (connecting, buttons, slips, reminders, the webhook secret), password reset (with fake email and Telegram senders), changing the password, deleting an account and exporting data.

## 📦 Releases

See [CHANGELOG.md](CHANGELOG.md) for what's in each release.

## 🤝 Contributing

Ideas, bug reports and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) to get started.

## 📄 Licence

[MIT](LICENSE) © 2026 Abhishek Raj Nair

---

<div align="center"><sub>Made with 🔥 and a little discipline.</sub></div>
