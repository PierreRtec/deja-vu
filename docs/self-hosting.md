# Self-hosting Déjà Vu

Run your own instance in about 15 minutes. Your viewing history then lives in **your** database, on **your** Vercel account, and you are the only person who can sign in.

What you need: a GitHub account, a Vercel account, a Google account (the one whose Drive will receive your Instagram export), and an Anthropic API key.

## 1. Create a Google OAuth client

The app signs you in with Google and reads your Drive (read-only).

1. In the [Google Cloud Console](https://console.cloud.google.com/), create a project and enable the **Google Drive API**.
2. **OAuth consent screen**: choose "External", then:
   - under **Data access**, add the scope `https://www.googleapis.com/auth/drive.readonly`;
   - under **Audience**, add your own Google address as a **test user**.
3. **Credentials → Create credentials → OAuth client ID**, type **Web application**. Keep the redirect URIs empty for now; you will add your app's URL in step 4.
4. Copy the **client ID** and **client secret**.

The app stays in Google's "testing" mode, which is what you want: only the test users you list can sign in.

## 2. Prepare two secrets

Generate two random strings, one for `AUTH_SECRET` and one for `CRON_SECRET`:

```bash
npx auth secret          # prints a value for AUTH_SECRET
openssl rand -base64 32  # any random string works for CRON_SECRET
```

## 3. Deploy

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FPierreRtec%2Fdeja-vu&project-name=deja-vu&repository-name=deja-vu&env=ANTHROPIC_API_KEY%2CAUTH_SECRET%2CAUTH_GOOGLE_ID%2CAUTH_GOOGLE_SECRET%2CCRON_SECRET&envDescription=Anthropic+API+key+for+the+agent%2C+an+Auth.js+secret%2C+your+Google+OAuth+client%2C+and+a+secret+for+the+daily+cron.&envLink=https%3A%2F%2Fgithub.com%2FPierreRtec%2Fdeja-vu%2Fblob%2Fmaster%2Fdocs%2Fself-hosting.md&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%2C%22protocol%22%3A%22storage%22%7D%5D)

The button:

- copies the repository to your GitHub account;
- creates a **Neon Postgres** database and connects it (`DATABASE_URL` is set for you);
- asks for the five values below;
- builds the app, **creating the database tables automatically** on the first deploy.

| Variable | Value |
|---|---|
| `ANTHROPIC_API_KEY` | Your Anthropic API key |
| `AUTH_SECRET` | The first secret from step 2 |
| `AUTH_GOOGLE_ID` | Google OAuth client ID |
| `AUTH_GOOGLE_SECRET` | Google OAuth client secret |
| `CRON_SECRET` | The second secret from step 2 |

Optional: `ASK_DAILY_LIMIT` caps agent calls per user over 24 hours (default 100). `OPENROUTER_API_KEY` is a fallback used only when the Anthropic API refuses a call (spending limit, overload).

## 4. Add your app's URL to Google

In your Google OAuth client, add this **authorized redirect URI**, with your Vercel domain:

```
https://<your-app>.vercel.app/api/auth/callback/google
```

No redeploy is needed.

## 5. Sign in and connect Instagram

Open your app, sign in with Google and accept the Drive access. The onboarding screen then walks you through scheduling Instagram's daily export to your Drive. Use the **same Google account** in Meta's flow, and keep the **JSON** format.

The first export takes a few hours to arrive. After that, a cron job imports it every day at 04:00 UTC (see `vercel.json`), and the "check my Drive" button imports on demand.

## Costs

- **Vercel** and **Neon**: the free plans are enough for one person. The cron runs once a day, which the Vercel Hobby plan allows.
- **Anthropic**: you pay per search. `ASK_DAILY_LIMIT` keeps a ceiling.

## Updating

Your copy is a normal Git repository. To get new versions, pull from `PierreRtec/deja-vu` into your repository; Vercel redeploys, and the schema step only creates what is missing.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Google says "access blocked" (403 `access_denied`) | Your address is not a test user. Add it in the OAuth consent screen, under Audience. |
| "redirect_uri_mismatch" | The redirect URI from step 4 is missing or has a typo. |
| Signed in, but nothing is ever imported | The `drive.readonly` scope was not granted. Add it under Data access, then sign out and sign in again. |
| The import finds no file | Check in Meta's flow that the export goes to the same Google account, in JSON, daily. The first delivery takes a few hours. |
| "Server error" after sign-in | A variable is missing or wrong: check `AUTH_SECRET`, `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`. |
