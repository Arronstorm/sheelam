# Contributing to Sheelam

Thanks for wanting to help! Bug reports, ideas and pull requests are all welcome.

## Getting set up

You need Node.js 22+ and pnpm (`corepack enable pnpm`).

```bash
pnpm install
cp .env.example .env          # set BETTER_AUTH_SECRET: openssl rand -base64 32
pnpm dev
```

The website runs on http://localhost:3000 and the API on port 4000. The database is embedded (PGlite), so there's nothing else to install.

## Before you open a pull request

```bash
pnpm typecheck
pnpm test
pnpm build
```

These also run automatically on every pull request.

## Where things live

- **`packages/core`**: streak, schedule and milestone rules. Anything that decides whether a day counts belongs here, with a unit test.
- **`packages/db`**: the database schema. After changing `src/schema.ts`, run `pnpm db:generate` and commit the new migration.
- **`packages/validators`**: Zod schemas shared by the forms and the API.
- **`apps/api`**: the Hono API and the Telegram bot. Integration tests run against an in-memory database.
- **`apps/web`**: the Next.js website.

## A few guidelines

- Keep pull requests small and focused on one thing.
- Write interface text in plain, friendly words.
- Sheelam is free for everyone: no paid tiers, ads or tracking.
- For a bigger change, open an issue first so we can agree on the idea.

By contributing, you agree that your work is released under the [MIT licence](LICENSE).
