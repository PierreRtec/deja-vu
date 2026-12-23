# Architecture and design decisions

This document explains how Déjà Vu works and, above all, **why** it is built this way: each decision lists the alternatives that were considered and the reason they lost. It also records the security model, the known limits, and the incidents found during development.

## 1. The problem, and the constraint that shapes everything

People see useful things on Instagram (a workout, a recipe, a money tip), think "interesting", and lose them. Finding a reel seen a few days ago means scrolling again, which restarts the loop.

The hard constraint, measured on 27/11/2026: **Instagram keeps the viewing history for only 6 days**, even in an export "since the beginning". Deep history cannot be recovered. So the product can only **accumulate from the day it is installed**. The honest promise is "from now on, you won't lose a reel you watched", not "find everything you ever saw".

Invariant that follows: **capture frequency must stay below retention.** A daily capture leaves a 5-day margin; a gap longer than 6 days loses views for good.

## 2. Overview

```mermaid
flowchart LR
    U[User] -- "1. signs in with Google<br/>(drive.readonly)" --> APP[Next.js app<br/>on Vercel]
    U -- "2. schedules a daily export<br/>(guided onboarding)" --> META[Meta<br/>Export your information]
    META -- "3. drops a dated folder<br/>every day" --> DRIVE[(User's<br/>Google Drive)]
    CRON[Vercel Cron<br/>daily] --> ING[ingestFromDrive]
    SYNC["'Check my Drive'<br/>button"] --> ING
    ING -- "reads latest JSON" --> DRIVE
    ING -- "idempotent upsert<br/>per user" --> DB[(Neon Postgres<br/>full-text fr_unaccent)]
    U -- "4. vague query" --> AGENT[Agent<br/>Claude + AI SDK]
    AGENT -- "searchItems, searchAccounts<br/>(scoped to user_id)" --> DB
    AGENT -- "lookupInstagram<br/>(name not in history)" --> EMBED[Instagram<br/>public embed pages]
    U -- "shares or pastes a reel" --> ADD[addShared]
    ADD -- "creator, caption" --> EMBED
    ADD --> DB
    AGENT -- "ranked reels with links" --> U
```

| Layer | Choice |
|---|---|
| App and hosting | Next.js (App Router), installable PWA, Vercel |
| Auth | Auth.js v5, Google provider, database sessions in Neon |
| Storage and search | Neon Postgres, `tsvector` with a custom `fr_unaccent` configuration, GIN index |
| Agent | Claude through the Vercel AI SDK, three tools, at most 8 steps |
| Ingestion | Vercel Cron (daily) and an on-demand endpoint |
| Evaluation | Deterministic `recall@k` harness with an injected retriever |

## 3. Data model

```
items        (user_id, url) PK, type, watched_at, title, caption,
             first_seen, last_seen, seen_count, owner_username, owner_name,
             hashtags, on_screen_text, transcript, search_vector (generated)
creator_profiles (user_id, username) PK, name, summary, keywords, items_count
eval_cases   id, user_id, query_text, target_url, found_rank
             FK (user_id, target_url) -> items (user_id, url)
ask_usage    id, user_id, at                      -- cost guard
users, accounts, sessions, verification_token     -- Auth.js
```

An item belongs to one user. The same reel watched by two people is two rows, each with its own view count: the product answers "what did **you** see".

## 4. Decisions

### 4.1 Capture through Meta's official export, not scraping

| Option | Verdict |
|---|---|
| Scraping Instagram or an unofficial API | Rejected: against the terms of service, breaks without notice, needs the user's Instagram credentials. |
| Browser extension or screen capture | Rejected: Instagram is used on the phone; an extension does not exist there. |
| **Meta "Export your information", scheduled daily to Google Drive** | **Chosen.** Official portability mechanism, runs on Meta's side, needs no credentials, works from the phone. |

Cost of this choice: the user must configure the export once (about 3 minutes), and the first delivery takes a few hours. The onboarding screen walks through the six steps with real, anonymised screenshots of Meta's flow. Scheduled exports are incremental, and a recurring export expires after 1 to 3 years (the onboarding recommends 3).

Meta does not deliver a ZIP to Drive: each daily transfer is a dated folder with `videos_watched.json` and `posts_viewed.json` in plain JSON. The ingestion targets those files by name.

### 4.2 Postgres full-text plus an LLM, before any embeddings

| Option | Verdict |
|---|---|
| Vector embeddings (RAG) from day one | Deferred: adds an embedding pipeline and a vector store before knowing whether recall is a problem. |
| **Full-text search with an LLM that reformulates** | **Chosen first.** Per-user volume is small (hundreds to thousands of items). The agent supplies the semantics (synonyms, broader or narrower terms) by calling the search tool several times. |

The search uses a custom text-search configuration, `fr_unaccent`: accents are stripped (`unaccent`), then French stemming (`french_stem`). It can live in a generated column because `to_tsvector('fr_unaccent', ...)` with a constant configuration is immutable, whereas a direct call to `unaccent()` is only stable. Measured gain over the `simple` configuration on real data: a "finance" query went from 0 to 2 relevant hits.

Embeddings stay on the table **if** the measured `recall@k` says full-text is the bottleneck. The decision is driven by the metric, not by fashion.

### 4.3 A small agent with the AI SDK, not an agent framework

The agent is `generateText` with three tools (`searchItems`, `searchAccounts`, `lookupInstagram`) and a cap of 8 steps. The system prompt asks it to reformulate when results are poor, to judge relevance from the caption, and to **never invent a URL**: every link it returns comes from a tool.

A durable-agent framework was evaluated and rejected for this scope: it would impose a separate service and a monorepo layout, for an agent that has three tools and no long-running state.

### 4.4 PWA, not a native app

A native app would cost weeks for no capability the product needs. A PWA installs from one link on Android and iOS and deploys with the rest of the app.

### 4.5 Database sessions, so the cron can run without the user

The daily cron runs while nobody is signed in. It needs the user's Google `refresh_token`, persisted server-side. A JWT session strategy keeps nothing in the database, so Auth.js runs with the Neon adapter (database sessions), Google is asked for `access_type: offline` and `prompt: consent`, and the cron refreshes the one-hour access token from the stored refresh token.

### 4.6 Idempotent ingestion that survives missed runs

Vercel Cron has no automatic retry. Each run re-reads the **last three** daily transfers, de-duplicates by URL, and upserts with `first_seen = LEAST`, `last_seen = GREATEST`, `seen_count = GREATEST`. Replaying the same files changes nothing, and a missed run is caught up by the next one, as long as the gap stays within Instagram's retention.

### 4.7 Manual add and public embed pages, to fill the gaps of the export

Observed on 23/12/2026: a creator the user remembered watching was in none of the 34 export files on the Drive, although the files overlap, agree with each other, and were all loaded in the database. The sync was correct; the source did not contain the reel. **Why Meta left it out is not known.** No amount of search tuning finds an item that was never captured, so the product needed a second way in.

| Option | Verdict |
|---|---|
| Unofficial Instagram API or a signed-in session | Rejected, as in 4.1. |
| Paid scraping service | Rejected: recurring cost for a rare need. |
| **The user shares the reel, and the app reads its public embed page** | **Chosen.** One reel at a time, on the user's action, with no cookie or key. The embed page is what Instagram serves for showing a reel on another site. |

The same page exists for profiles. `lookupInstagram` uses it when the user gives a name that is not in the history: the model proposes up to 8 likely handles, and the app keeps the ones that exist. The answer must say that the account is outside the history.

This source is not guaranteed: Meta can change or block these pages. Every reader returns `null` on failure, and a shared reel is then saved with its link only, with a message that says so. It cannot find a person from a description alone: that works only for creators already in the history.

### 4.8 Creator profile cards

Captions rarely say what a creator is like. A small model writes one card per creator (themes, tone, synonyms) from the captured content, and `searchAccounts` ranks accounts on the card plus their three best items. A card is recomputed only when the creator has new items, which bounds the cost.

## 5. Security and privacy model

Viewing history is intimate data. The rules below are enforced in code, not left to convention.

| Threat | Control |
|---|---|
| Anonymous access to someone's history | The home page and every API route require a session; `/api/ask` and `/api/sync` return 401 otherwise. |
| One user reading another user's history | Every query on `items` and `eval_cases` filters on `user_id`, taken from the server-side session, never from the request. |
| Session token readable by scripts | The session callback returns an explicit shape (`user: { id, name, email, image }`, `expires`), never the raw adapter row. |
| Cron endpoint triggered by anyone | `/api/cron/ingest` requires `Authorization: Bearer <CRON_SECRET>`. |
| Cost abuse of the LLM endpoint | Queries are capped at 500 characters and each user at `ASK_DAILY_LIMIT` calls (default 100) over a rolling 24 hours, enforced by an atomic conditional insert. |
| Over-broad Google access | `drive.readonly` only. The app never writes to the Drive and stores only URL, title, caption and dates. |
| Secrets in responses or logs | No route or log ever prints an environment variable. Diagnostics expose counters or error classes only. |
| A hostile link adding items to someone's memory | `/partage` saves by itself only when the browser reports a direct launch (`Sec-Fetch-Site: none`); from another site, the user must press the button. |
| Server-side requests to arbitrary addresses | The app fetches `www.instagram.com` only, with a URL rebuilt from a validated shortcode or handle. |
| Instructions hidden in captions | The agent is told to treat captions as data; its tools only read. |
| Personal data in the repository | The full git history was scanned for keys, connection strings, emails and account names. Onboarding screenshots are anonymised. |

## 6. Evaluation

The question is not "does it compile" but "does the agent actually find the reel". The metric is **`recall@k`**: over N real queries, is the target reel in the top k results? Binary per query.

- Ground truth is recorded **at the moment a reel is lost**: the user writes the spontaneous query and the target URL **before** knowing whether the tool finds it.
- A foreign key `(user_id, target_url) -> items(user_id, url)` refuses any case whose target was never captured for that user, so the metric cannot be inflated with reels the system could not possibly find.
- The headline number is measured on cases **never used to tune the agent**.
- The harness is pure: the retriever is injected, so the same protocol measures the full-text baseline and the agent, and is unit-tested without a database.

Results will be published in this repository, including weak ones, once the set of real cases is large enough to mean something.

## 7. Incidents found during development

Recorded on purpose: each one changed a rule.

1. **A debug route returned secrets** (29/11/2026). A temporary diagnostic endpoint echoed the database connection string and the model API key in a public response. Both secrets were rotated the same day and the route was removed. Rule: no route ever prints an environment variable.
2. **History was not isolated between users** (29/11/2026). `items` was keyed on `url` alone, so any signed-in account could search the first user's history. Fixed with `user_id` and a composite primary key, migrated in one transaction with a backup table. Rule: every query filters on `user_id` from the session.
3. **The session endpoint exposed the session token** (30/11/2026). Returning the raw adapter session from the callback put the `httpOnly` token in JSON readable by scripts. Fixed by returning an explicit shape.

## 8. Known limits

- **History starts at install.** Instagram's 6-day retention makes older views unrecoverable.
- **Google test mode.** `drive.readonly` is a restricted scope: until Google verifies the app (a security review), only declared test users (up to 100) can sign in.
- **Meta's export has gaps.** Some transfers contain only one of the two files, and some watched content never appears. Sharing the reel by hand is the workaround (4.7).
- **The share menu needs an installed app on Android.** iOS has no Web Share Target: paste the link instead.
- **Small evaluation set.** Early numbers come from few users; generalisation must be checked as more people use it.
