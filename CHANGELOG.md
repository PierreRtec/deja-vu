# Changelog

## 1.2.0 (2026-12-23)

- Add a reel by hand: share it from Instagram to the installed app (Web Share Target), or paste its link in the search box. Fills the gaps of Meta's export.
- Account search: one profile card per creator (themes, tone, keywords), so a person can be found by description. Cards are refreshed after each sync and by the nightly cron.
- Accounts outside the history: when a name is not in the history, the agent checks likely handles on Instagram's public embed pages and says clearly that the account comes from outside.
- Creator and hashtags from the Meta export are now stored and searched.
- Sync runs by itself when the app is opened, at most once an hour. An expired Drive access shows a "reconnect" button.
- Optional OpenRouter fallback when the Anthropic API refuses a call (`OPENROUTER_API_KEY`).
- Fix: the manifest icons did not exist (404), which prevented a real install on Android. **Remove and reinstall the app** to get the share menu entry.

## 1.1.0 (2026-11-30)

- Self-hosting: a "Deploy with Vercel" button that provisions a Neon database, and a step-by-step guide (docs/self-hosting.md).
- The database schema is applied automatically on every Vercel build (`vercel-build`), idempotently, and skipped when no database is configured.
- Agent answers are plain text, in the app's informal French tone.
- Documentation fix: the export does include the creator and hashtags (an earlier version said it had no author field). The parser is now available as a standalone package, [`instagram-watch-history`](https://github.com/PierreRtec/instagram-watch-history).

## 1.0.0 (2026-11-30)

First public version.

- Google sign-in with read-only Drive access; the whole app requires a session.
- Guided onboarding for new users: six steps, with anonymised screenshots of Meta's "Export your information" flow, to schedule a daily export to Google Drive.
- Daily ingestion by Vercel Cron, plus an on-demand "check my Drive" button. Idempotent upsert that re-reads the last three daily transfers.
- Per-user history: `items` keyed on `(user_id, url)`; every search is scoped to the signed-in user.
- French full-text search with a custom `fr_unaccent` configuration (accents stripped, French stemming).
- Search agent: Claude through the Vercel AI SDK, one tool, at most 6 steps, never invents a link.
- Cost guard on the agent endpoint: 500-character queries and a per-user cap over 24 hours.
- `recall@k` evaluation protocol: harness, case recording, baseline and agent retrievers.
- CI (typecheck, unit tests, build without secrets), Dependabot, documentation of decisions, security model and incidents.
