# Déjà Vu

[![CI](https://github.com/PierreRtec/deja-vu/actions/workflows/ci.yml/badge.svg)](https://github.com/PierreRtec/deja-vu/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**A searchable memory of what you watched on Instagram.** Describe a reel, even vaguely, and an agent finds it in your history, instead of sending you back to scroll.

[Live app](https://deja-vu-green.vercel.app) · [Architecture and decisions](docs/architecture.md) · [Version française](README.fr.md)

<p align="center">
  <img src="docs/images/search.png" alt="Search: a vague French query, the agent answers with the matching reels and their links" width="270" />
  &nbsp;
  <img src="docs/images/onboarding.png" alt="Onboarding: six illustrated steps to schedule Instagram's daily export to Google Drive" width="270" />
</p>

<sub>Screenshots use synthetic demo data. The app interface is in French.</sub>

## Why

You see something useful on Instagram (a workout, a recipe, a money tip), think "interesting", and it is gone. Finding it again means scrolling again, which restarts the loop.

Instagram keeps your viewing history for **only 6 days**, so the past cannot be recovered. Déjà Vu makes a narrower, honest promise: **from now on, you won't lose a reel you watched.**

## How it works

1. **Sign in with Google** (read-only access to your Drive).
2. **Schedule Instagram's daily export** to your Drive. A guided screen shows the six steps of Meta's flow, with real screenshots. It takes about 3 minutes, once.
3. **Every night**, and when you open the app, Déjà Vu reads the latest export from your Drive and adds the reels and posts you watched to your private history. A "check my Drive" button does it on demand.
4. **Ask in plain words.** An agent (Claude) rewrites your query, searches your history several times if needed, and answers with the matching reels and their links. It never invents a link.
5. **Looking for a person?** Describe them ("the guy who talks about honest marketing"), or give a name. If the account is not in your history, the agent checks whether it exists on Instagram and says so.
6. **A reel is missing?** Meta's export has gaps. Share the reel from Instagram to Déjà Vu (installed app, Android), or paste its link in the search box.

The capture relies on Meta's official portability feature ("Export your information"), not on scraping. Reels you add by hand, and accounts looked up by name, are read from Instagram's public embed pages. Details, alternatives and trade-offs are in [docs/architecture.md](docs/architecture.md).

## Run your own instance

Your history stays in your database, on your Vercel account. The button below creates a Neon database, asks for five values and builds the app, tables included. Follow the [self-hosting guide](docs/self-hosting.md) first: it takes about 15 minutes, Google OAuth setup included.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FPierreRtec%2Fdeja-vu&project-name=deja-vu&repository-name=deja-vu&env=ANTHROPIC_API_KEY%2CAUTH_SECRET%2CAUTH_GOOGLE_ID%2CAUTH_GOOGLE_SECRET%2CCRON_SECRET&envDescription=Anthropic+API+key+for+the+agent%2C+an+Auth.js+secret%2C+your+Google+OAuth+client%2C+and+a+secret+for+the+daily+cron.&envLink=https%3A%2F%2Fgithub.com%2FPierreRtec%2Fdeja-vu%2Fblob%2Fmaster%2Fdocs%2Fself-hosting.md&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%2C%22protocol%22%3A%22storage%22%7D%5D)

## What makes it worth reading

- **Measured, not claimed.** Success is defined as `recall@k`: is the lost reel in the top k answers? Ground truth is written down at the moment a reel is lost, before knowing whether the tool finds it, and a database constraint refuses cases whose target was never captured. [Evaluation protocol](docs/architecture.md#6-evaluation).
- **Simple before clever.** Postgres full-text search with a custom French configuration (accents stripped, French stemming), plus an LLM that supplies the semantics. Embeddings only if the measured recall says full-text is the bottleneck.
- **Private by construction.** Every query is scoped to the signed-in user, the Drive is read-only, the LLM endpoint is rate-limited, and no route ever prints a secret. The [security model](docs/architecture.md#5-security-and-privacy-model) and the [incidents found during development](docs/architecture.md#7-incidents-found-during-development) are documented.

## Related

[`instagram-watch-history`](https://github.com/PierreRtec/instagram-watch-history): the export parser behind Déjà Vu, as a standalone library and command-line tool. Turn your Instagram export into a CSV of everything you watched, creator and hashtags included.

## Stack

| | |
|---|---|
| App | Next.js (App Router), installable PWA, deployed on Vercel |
| Auth | Auth.js v5 with Google, database sessions |
| Data and search | Neon Postgres, `tsvector` with a custom `fr_unaccent` configuration |
| Agent | Claude through the Vercel AI SDK, three tools, at most 8 steps, optional OpenRouter fallback |
| Ingestion | Vercel Cron, daily, idempotent |

## Develop locally

Requirements: Node.js 22 or later, a [Neon](https://neon.tech) database, an Anthropic API key, and a Google OAuth client (setup steps are in `.env.local.example`).

```bash
npm install
cp .env.local.example .env.local   # then fill in the values
node --env-file=.env.local --import tsx scripts/applySchema.ts
npm run dev
```

Load a local Instagram export (ZIP) into a user's history (`users.id`):

```bash
node --env-file=.env.local --import tsx src/ingestion/load.ts --user <id> <path-to-zip>
```

Checks run in CI on every push:

```bash
npm run typecheck && npm test && npm run build
```

## Evaluate the agent

```bash
# Record a case when you lose a reel: your spontaneous query and the reel you wanted
node --env-file=.env.local --import tsx scripts/addCase.ts --user <id> --target <url> "my vague query"

# Measure recall@1, 3, 5, 10
node --env-file=.env.local --import tsx scripts/evalRecall.ts --user <id>          # full-text baseline
node --env-file=.env.local --import tsx scripts/evalRecall.ts --user <id> --agent  # with the agent
```

Scores will be published in this repository, including weak ones, once there are enough real cases.

## Project layout

```
app/              UI (sign-in, onboarding, search) and API routes
src/ingestion/    export parsing, de-duplication, per-user upsert, Drive ingestion
src/drive/        minimal Google Drive REST client
src/agent/        search tools, creator profile cards, the agent, usage cap
src/instagram/    public embed pages: shared reels and account lookup
src/eval/         recall@k harness and retrievers
db/schema.sql     Postgres schema (fresh install)
scripts/          migrations and command-line tools
tests/            unit tests for the pure functions
```

## Status

Version 1 is live: Google sign-in, guided onboarding, daily automatic ingestion and agent search. The Google OAuth app is in test mode, so only declared test users can sign in (`drive.readonly` is a restricted scope; opening it to the public requires Google's verification). To use it, [run your own instance](docs/self-hosting.md). Built in public, as part of a challenge.

## Contributing

Issues and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). To report a security problem privately, see [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © Pierre Rondeau
