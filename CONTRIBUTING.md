# Contributing

Thanks for your interest. Issues and pull requests are welcome, in English or French.

## Before you open a pull request

1. Open an issue first for anything larger than a small fix, so we can agree on the approach.
2. Keep the change focused: one pull request, one concern.
3. Run the checks that CI runs:

   ```bash
   npm run typecheck && npm test && npm run build
   ```

4. Add or update a test in `tests/` when you change a pure function (parsing, de-duplication, evaluation).

## Rules the code relies on

- **Every query on user data filters on `user_id`**, taken from the server-side session. A query without it leaks one user's history to another.
- **No route, log or error message prints an environment variable**, even partially.
- **Tests use synthetic data only.** Never commit a real Instagram export, a real URL from someone's history, or a screenshot that shows an account.
- **The evaluation stays honest.** Do not tune the agent on the cases used to report `recall@k`.
- The user interface is in French: use accents and French typography in UI copy.

## Where things live

See the project layout in the [README](README.md#project-layout) and the reasoning behind each choice in [docs/architecture.md](docs/architecture.md).
