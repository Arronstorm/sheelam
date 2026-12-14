# Changelog

All notable changes to Sheelam are recorded here. Versions follow [Semantic Versioning](https://semver.org/).

## [1.1.1] · 2026-12-15

Safer Telegram connections. 🔒

### Security
- **Connecting Telegram now always starts in Sheelam** (Settings → Telegram → Connect). The bot no longer sends "connect your account" links: someone could send such a link to another person, and if they opened it, the sender's Telegram would be connected to their account. Old links now point to Settings.
- **Changes must come from Sheelam's own pages.** Requests that other websites make in the background are refused, even from sites on a neighbouring address.
- Expired Telegram connect codes are cleared out, and only your newest code works.

### Fixed
- **Telegram reminders are more reliable:** if one message fails to send (a network hiccup), everyone else's reminders still go out.

## [1.1.0] · 2026-12-15

Password help, safer sign-in, and an admin portal. 🔑

### Password help
- **"Forgot password" always works now.** Reset links are emailed when email is set up; otherwise the request goes to the admin portal, and whoever runs Sheelam sends you a link.
- A link works **once, for an hour**, and you choose the new password yourself.

### Safer sign-in
- **Accounts are protected on their own:** after 10 wrong passwords, from anywhere, the account waits 15 minutes. A correct password or a new one from a reset link clears it.
- **At most 3 reset links an hour** go to one person, so nobody can flood your inbox.
- **Fewer "too many requests" errors** for people sharing one Wi-Fi or mobile network: checking who's signed in is no longer limited, and "Forgot password" allows 5 requests per 10 minutes.
- Every limit can be changed in the server settings.

### What's new
- After a release, Sheelam shows a short **"New in Sheelam"** popup for two weeks, until you close it.
- Tap the **version number** next to the Sheelam logo (or at the bottom of Settings) to see what's new any time.

### Fixed
- Opening the main address while signed in now goes straight to Today. Before, it showed the home page with "Log in", which looked like you'd been signed out. The login and sign-up pages also send you to Today if you're already signed in.
- "What should we call you?" stops asking once you've saved a name. Before, it kept coming back, even after signing out and in, if your name matched the start of your email (like "riya" for riya@example.com).

### For whoever runs Sheelam
- **Admin portal** at `/admin` for the accounts in `ADMIN_EMAILS`: sign-ups and activity, a searchable list of people, one-time reset links, sign out everywhere, and block or delete spam accounts. It shows accounts only, never anyone's habits or check-ins.
- Blocked accounts can't sign in; their Telegram is disconnected and reminders stop. Unblock any time.

## [1.0.0] · 2026-12-12

The first release. 🔥

### Habits
- **Build or quit.** Check in for habits you want to do. For habits you want to stop, the streak grows on its own while you stay clean.
- **Flexible schedules:** every day, specific days, or X times a week. Rest days never break a streak.
- **Quantity goals** like "8 glasses" or "20 pages", with a progress ring and +/− buttons.
- **Your "why"**, shown again right before you log a slip.
- **Money saved** for quit habits that cost money.
- **30+ templates** to start a habit in one tap.

### Streaks
- Current and best streaks, a **streak calendar** for every habit, a **6-month heatmap** and a **combined calendar** for all habits.
- **Milestones** at 3, 7, 14, 21, 30, 50, 100, 365 days and beyond, with a celebration.
- **Kind about slips:** a slip resets the streak, but your clean days and best streak are kept.
- **Undo** after ticking off a habit or logging a slip.

### Reminders and Telegram
- **Push reminders** at the time you pick for each habit. Build habits only remind you if they're not done yet.
- **Telegram bot:** check in from buttons, `/today`, `/streaks`, and reminders in the chat. Connect from Settings, from the invite on Today, or by messaging the bot.

### Your account
- **Getting started checklist** and **home screen help** for iPhone, Android and computers.
- **Password reset** by email or Telegram, **change password**, **delete account**, and **download your data** as CSV or JSON.
- **Works offline:** check-ins made without a connection sync when you're back. While the server restarts after an update, the app says "Sheelam is updating" and recovers by itself.
- **Dark mode** and an **installable app**.
- **Free for everyone.** No limits, no ads, and your data is never sold.
