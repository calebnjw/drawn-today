# Set up and deploy Drawn Today

[README](../README.md) · [Design and branding](../DESIGN.md#make-it-yours) · [Agent checklist](../AGENTS.md#setting-up-a-journal)

You need a GitHub repository you can deploy, Node.js 24 with npm, and access to Supabase and Vercel. The app serves a **public journal with one owner**. Anyone can read published drawings, captions and tools. Only the owner can save changes.

Use a **development** Supabase project for local work and Vercel previews. Create a **production** project for your live journal. A local app connected to production writes to the real journal.

## Before you share a copy

Review the reuse terms for the application, the bundled Index release and any artwork or fonts you supply. This repository has no project-wide license file. A clean snapshot uses Caveat without private assets. Older commits contain licensed Naturalist files. Use a source ZIP of the updated revision for a new public repository so the old history stays out of your copy.

## Get the project

Download a source ZIP from GitHub and extract it, or clone your own authorized copy. For the clone option, replace `YOUR-ACCOUNT` and adjust the repository name if you renamed it.

```sh
git clone https://github.com/YOUR-ACCOUNT/drawn-today.git
cd drawn-today
```

In the extracted or cloned project root, check that Node reports version 24 and install dependencies.

```sh
node --version
npm ci
```

Keep [`vendor/`](../vendor/), [`package.json`](../package.json) and [the lockfile](../package-lock.json) together. npm installs the bundled Index release from disk. You don't need an Index account, a GitHub token or an extra stylesheet. npm still needs the other packages, and Next.js downloads the Google fonts during the build.

## Create a Supabase project

In the [Supabase dashboard](https://supabase.com/dashboard), create an empty project. Keep the [Data API](https://supabase.com/docs/guides/api/securing-your-api) enabled with the `public` schema exposed. Keep `drawn` internal. Leave the database password in your password manager. The app needs only the API URL and a publishable key.

### Install the database

**For a new, empty project only.** If this database already has a journal, use the [upgrade notes](#upgrade-an-existing-journal).

In **SQL Editor**, open a new query for each file below. Paste the complete SQL from the file, run it once, and confirm success before continuing. Record the last successful file for each project. These steps use the dashboard throughout. If you manage [migration history with the Supabase CLI](https://supabase.com/docs/guides/deployment/database-migrations), use that workflow consistently to avoid applying a file twice.

| Order | SQL file | What it installs |
| --- | --- | --- |
| 001 | [Journal](../supabase/migrations/202612290001_journal.sql) | Tables, owner checks, access policies and the private `drawn-today` bucket |
| 002 | [Prompts](../supabase/migrations/202612290002_prompts.sql) | Initial drawing prompts |
| 003 | [Image uploads](../supabase/migrations/202612290003_image_uploads.sql) | File size and type limits |
| 004 | [Catalog](../supabase/migrations/202612290004_catalog.sql) | Dated prompts and drawing tools |
| 005 | [AVIF](../supabase/migrations/202612290005_avif.sql) | Image formats and storage rules |
| 006 | [History](../supabase/migrations/202612290006_history.sql) | Prompt choices and save times |
| 007 | [Move tool](../supabase/migrations/202612290007_move_tool.sql) | Tool ordering |
| 008 | [Prompt day](../supabase/migrations/202612300008_prompt_day.sql) | Links between entries and their prompts |
| 009 | [Move entry](../supabase/migrations/202612300009_move_entry.sql) | Date changes for published entries |
| 010 | [Journal view](../supabase/migrations/202612300010_journal_view.sql) | The day, editor and paginated Profile queries |
| 011 | [Link previews](../supabase/migrations/202701010011_link_previews.sql) | Public reads and cleanup protection for the current cover JPEG |
| 012 | [Upload privacy](../supabase/migrations/202701020012_upload_privacy.sql) | Remove original filenames from existing entries and both read APIs |

The migrations create storage and its policies. Keep the bucket private and row-level security enabled. The app uses signed uploads and checks that a drawing is published before serving it.

### Register the owner

1. In Authentication, enable [email and password sign-in](https://supabase.com/docs/guides/auth/passwords) and turn off [Allow new users to sign up](https://supabase.com/docs/guides/auth/general-configuration).
2. Under **Authentication → Users → Add user → Create new user**, create the owner with an email and password. Confirm the user and copy their **User UID**. The UUID is specific to this Supabase project.
3. In SQL Editor, replace `OWNER-UUID` with that UID and run this once. Use the account UUID, without an email address or password.

   ```sql
   insert into drawn.owner (user_id) values ('OWNER-UUID'::uuid);
   ```

4. Check the installation in SQL Editor.

   ```sql
   select
     drawn.today() as journal_day,
     (select count(*) from drawn.owner) as owners,
     (select count(*) from public.prompts
       where day between date '2026-12-28' and date '2027-12-31') as scheduled_days,
     (select public from storage.buckets where id = 'drawn-today') as bucket_public,
     public.journal_view('day', 1, null, null) ->> 'today' as app_day;
   ```

   Expect one owner, 369 scheduled days, `bucket_public = false` and matching dates. A null bucket flag means the bucket is missing. An error about `journal_view` usually means migration 010 hasn't run.

## Run locally

Copy the template once in your working directory. Keep any existing `.env.local` if you already have one.

```sh
cp -n .env.example .env.local
```

Open the project's [Connect dialog](https://supabase.com/docs/guides/getting-started/api-keys) and copy these two values into `.env.local`. You can also create a publishable key under **Settings → API Keys**.

| Variable | Value |
| --- | --- |
| `SUPABASE_URL` | Project URL such as `https://YOUR-PROJECT-REF.supabase.co`, without a path |
| `SUPABASE_PUBLISHABLE_KEY` | The same project's key starting with `sb_publishable_` |

Use the exact names above without a `NEXT_PUBLIC_` prefix. The server rejects the legacy `anon` JWT. Never put a secret key, `service_role` key, database password or owner password in the app configuration. Keep `.env.local` out of Git.

```sh
npm run dev
```

Open [the home page](http://localhost:3000) and [Profile](http://localhost:3000/profile). Sign in as the owner. In the development project, submit a small image, edit its caption, then sign out and reopen the date in a private window. You should see the published drawing and a sign-in form at Profile. Restart the dev server after changing environment values.

If today has no scheduled prompt, enter a custom subject. See [prompt and time zone settings](../DESIGN.md#prompts-and-local-time) to change the schedule.

## Deploy to Vercel

1. Prepare the production Supabase project using the [same setup](#create-a-supabase-project), including its own owner UID. Confirm the installation query passes there too.
2. Review [branding and fonts](../DESIGN.md#make-it-yours). From the checkout you plan to deploy, run the checks in order. Tests use the production build and a simulated backend. Push the verified revision to your own GitHub repository when ready.

   ```sh
   npm run lint && npm run build && npm test
   ```

3. In [Vercel](https://vercel.com/new), import your repository as a new project. Check the team, repository and production branch. Use the repository root, the [Next.js preset](https://vercel.com/docs/frameworks/full-stack/nextjs), Node.js 24.x and the default output directory. The install command can be `npm ci` and the build command is `npm run build`. The app needs server routes and request-time rendering, so keep static export off.
4. Before deploying, set both [environment variables](https://vercel.com/docs/environment-variables) from the table above. Scope the production pair to **Production** and the development pair to **Preview**. Set **Development** separately if you use Vercel's local environment tools. Avoid assigning the production pair to all environments.
5. Choose **Deploy** when you're ready for the production branch to go live. After changing an environment variable, redeploy the affected environment. Existing deployments keep their previous values.

### Abandoned uploads

Deploy the [clean-staging Edge Function](../supabase/functions/clean-staging/index.mjs) to the same Supabase project. The [function configuration](../supabase/config.toml) disables gateway JWT verification for this function only. It authenticates a one-time ticket instead. In the dashboard, paste the module into the function editor and switch off **Verify JWT with legacy secret**. The service key stays inside Supabase.

After migration 012, replace `PROJECT_REF` in [cleanup.sql](../supabase/cleanup.sql) with the project's reference and run the script once in the SQL editor. It schedules a daily request at 18:17 UTC. To test, run `select drawn.request_cleanup();` and check the returned request ID in `net._http_response` for HTTP 200. Confirm failures in Edge Function logs. The job retries remaining files on the next day. No additional application or GitHub secrets are needed for cleanup. The ticket table uses row-level security and only the service role can call the ticket redemption function.

For existing journals, verify a database and Storage backup before running migration 012. Apply it before deploying this app version. It permanently drops original filenames while retaining IDs, order and image bytes. Check the public journal after deployment. Older backups may still contain filenames.

### Optional licensed font

**Skip this section to use Caveat.** A fresh checkout builds without access to any private bucket. The two Supabase variables above are all the app needs at runtime.

For a site covered by your [Naturalist web license](https://typeheist.co/licensing/), you can give a trusted build access to one font. The private bucket protects the source and other assets. [Next.js serves the selected font](https://nextjs.org/docs/app/getting-started/fonts) to visitors as a public site asset. Anyone who can load the page can download that webfont.

1. Under **Supabase → Storage**, use a separate [private bucket](https://supabase.com/docs/guides/storage/buckets/fundamentals) named `index`. Create it only if you own the asset store and it doesn't exist. Keep it separate from the journal's `drawn-today` bucket and its upload policies. Store only shared assets there, with folders such as `fonts/`, `icons/` and `textures/`. Keep each project's logo and submissions with its project.
2. Upload your licensed WOFF2 as `fonts/naturalist/Naturalist-Regular.woff2`. Generate a [time-limited signed download URL](https://supabase.com/docs/reference/javascript/storage-from-createsignedurl) for this object. Record its expiry privately. Use a separate link for each licensed site. No other project needs access to the journal database.
3. In **Vercel → Project → Settings → Environment Variables**, add `NATURALIST_FONT_URL` as a [sensitive value](https://vercel.com/docs/environment-variables/sensitive-environment-variables) for **Production** only. Paste the full signed HTTPS URL. Keep this bearer link out of client code, chat, logs and Git. Never give the build an administrator key. Only use private credentials with trusted code.
4. Use **`npm run build`** as the Build Command. This runs [the prebuild script](../scripts/prepare-font.mjs) before Next.js. A local file takes precedence. A configured URL that fails to return a WOFF2 on a clean build stops deployment. Without either source the build uses Caveat. Check **About → Credits** on the deployment to confirm the selected font.
5. Replace the signed URL before it expires and run a fresh build. Expiry affects future downloads by the build script. It does not remove font assets from existing deployments. To switch back to Caveat, remove the variable, keep the licensed file out of the build directory and redeploy.

### Protect sign-in

The firewall rule belongs to the Vercel project and doesn't travel with the code. Under **Firewall**, create a [custom rate limit rule](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting) named `Limit journal sign-ins`. Match **both** request method `POST` and request path `/api/login`. Use a fixed 60-second window, grouped by IP, with a limit of five requests and a 429 response for excess requests. Publish the rule.

This counts successful and failed attempts. Keep `/api/journal` outside the rule so uploads, saves and sign-out continue working.

### Verify the deployment

- Open the deployed URL in a private window. Check today's date, a past date, the theme switcher, About and the Profile sign-in form.
- Sign in as the owner. On **Preview**, submit a test drawing, reload, edit its caption and sign out. Confirm the drawing is visible when signed out and absent from production.
- On **Production**, verify the owner can open Profile. Publish only a drawing you intend to make public. Keep a copy of the original.
- Check the Vercel project and environment scopes if the preview and production journals show the same test data.

## Troubleshooting

| Symptom | First check |
| --- | --- |
| “Could not load the journal” | Verify both variables belong to the same project. Check Data API access and the SQL query above, then restart or redeploy. |
| Sign-in fails with the correct password | Check the confirmed Auth user and compare their UID with `select user_id from drawn.owner` in the same project. |
| Upload fails | Try a small JPEG. Check [upload limits](./operations.md#image-uploads), the private bucket and the configured Supabase URL. |
| Index is missing or controls appear unstyled | Restore the tracked archive and matching lockfile from the same revision. Run `npm ci` and restart the app. Check the [stylesheet imports](../DESIGN.md#using-index). |
| A font fails to build | Check Google Fonts access, the local file path and any [signed font link](#optional-licensed-font). |

## Upgrade an existing journal

Verify a backup of both database records and Storage files before schema changes. Compare your applied migrations with [the directory](../supabase/migrations/) and apply only missing files in order. Coordinate the catalog and history migrations with the matching app updates. Save or discard open drafts before reloading after a save-format change.

If migration 008 stops on a prompt mismatch, review the [migration checks](./journal-database-plan.md#migration-and-checks) before retrying. See [operations](./operations.md) and [recovery](./recovery.md) for maintenance and restoration.

## Working with a coding agent

Open your own Git repository in the agent's workspace. For a source ZIP, prepare a clean first commit with your chosen assets before asking the agent to make a worktree. Replace the bracketed values in this example and give the agent access to the appropriate projects through your normal account connections. Keep credentials out of the prompt.

> Read AGENTS.md, docs/setup.md and DESIGN.md. Set up my copy of Drawn Today for [journal name] in a separate worktree. Use [development Supabase project] for testing and [Vercel team/project] for Preview. Use [font], [logo], [colors] and [time zone]. Keep the bundled Index release. Check migration history before applying outstanding migrations to that development project. Confirm the owner mapping, run lint, build and tests, and exercise a check-in and edit with sample data. Deploy a Preview only. Report its URL, checks, and anything I still need to configure. Leave production unchanged.

For a production release, specify the reviewed revision, production Supabase project and Vercel project separately. Ask the agent to verify the variable scopes, login rule and public and owner views without adding test entries to the live journal.
