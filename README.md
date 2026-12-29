# Drawn Today

A public drawing journal with one owner. The owner publishes a daily sketch and can revise its subject, tools and gallery from Profile.

## Run locally

Use Node.js 24 and npm. Run `npm ci`, then `npm run dev` and open [Drawn Today](http://localhost:3000).

In local file mode before owner setup, development on localhost permits a first check-in for today. That entry persists after setup. Production always requires a signed-in owner to publish. Browsing is public, including photos, filenames and tools. Keep private work out of this journal.

## Navigation and styling

- `/` shows today's prompt or submitted drawing. `/journal/YYYY-MM-DD` opens a past day directly. `/profile` opens the owner workspace.
- Unsubmitted images, subjects and tools stay in memory during in-app navigation. Reloading the page or closing the tab clears them.
- Shared controls live in [src/components/ui](./src/components/ui). The [Archival Studio guide](./DESIGN.md) describes the [Tailwind palettes](./tailwind.config.js) and [shared styles](./src/app/globals.css).
- The app follows your system theme until you use the moon or sun beside Profile. Your browser remembers the choice across visits.

## Set up or recover the local owner

Run the following command in the project directory on the server, substituting your own address.

```sh
npm run owner -- your@email.com
```

Save the generated password in a password manager and sign in through Profile. Running the command again replaces the owner credentials and invalidates the existing session. Password recovery requires server access. The app sends no email. Signing in on a new device replaces the previous session.

## Local file storage and deployment

Run a single Node.js instance with a persistent writable disk. Use `npm run build` followed by `npm start`. Serve over HTTPS and preserve the original host and protocol when using a reverse proxy. Allow 64 MiB of uploads plus 128 KiB of form overhead at the proxy.

- `JOURNAL_DIR` defaults to .drawn-today in the project root. Set the same absolute path for the owner command and app when using a persistent volume. Keep this directory outside the public web root and back it up securely. It contains the password hash, session record, entry metadata and WebP images. Keep your original artwork separately.
- `JOURNAL_TIME_ZONE` defaults to Asia/Singapore. Set an IANA time zone to change when a new journal day begins.
- The [365 drawing prompts](./src/prompts.json) run in a fixed order. [Date selection](./src/journal.ts) counts days from December 28, 2026, with February 29 taking its own turn. Editing the list changes prompts for unsubmitted days, including past dates. Each submission saves its prompt or custom subject in `JOURNAL_DIR/entries.json`.
- The earlier prototype's local storage is left untouched. Browser-only drafts and records are not imported into the public journal.

## Supabase and Vercel

Local files remain the default. Use a dedicated Supabase project for cloud mode.

1. Apply the [schema](./supabase/migrations/202612290001_journal.sql), [365 prompts](./supabase/migrations/202612290002_prompts.sql) and [image upload limits](./supabase/migrations/202612290003_image_uploads.sql) once, in that order, in the SQL editor or via Supabase migrations.
2. In Authentication → Users → Add user → Create new user, create and confirm the journal owner. Disable new signups in Auth settings for this single-owner project. In the SQL editor, replace the placeholder with that user's UUID and run the following once.

   ```sql
   insert into drawn.owner (user_id) values ('OWNER-UUID');
   ```

3. Set these values in the project root's ignored `.env.local` and in Vercel's server environment. Restart the app after changing them.

   ```dotenv
   JOURNAL_BACKEND=supabase
   SUPABASE_URL=https://PROJECT-REF.supabase.co
   SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

4. Sign in through Profile using the Auth user's email and password. The app stores the access token in an HTTP-only cookie. Sign in again when it expires. Manage the account through Supabase Authentication. The database checks the owner UUID and active session on every write. Keep database passwords and secret keys out of the app.

A new day starts at midnight Singapore time in `drawn.today()`. The first journal read assigns a random unused prompt and fills any skipped days, so there is no scheduled job. The initial seed preserves the fixed rotation from December 28, 2026 through setup. Earlier dates use the bundled list. Historical assignments keep their original text. Edit or retire subjects (`active = false`) in the prompts table. Keep at least one active prompt.

### Image uploads

Both backends accept JPEG, PNG, WebP, GIF, AVIF and TIFF. Each file must be smaller than 32 MiB. A submission can add up to 32 new images totaling at most 64 MiB. Existing gallery images do not count toward these limits. The server checks the detected type against the declared type, limits decoding to 60 megapixels and converts the first frame to WebP. The same byte limits apply to converted images.

For an existing Supabase project with the first two migrations installed, apply only the [image upload migration](./supabase/migrations/202612290003_image_uploads.sql). The private `drawn-today` bucket can impose stricter limits. Signed uploads go straight to `staging/` for validation before publishing. Only published images are publicly readable. Interrupted uploads can leave private files in `staging/`. Review and remove old staging files in Storage if necessary.

### Import an existing local check-in

Run `node scripts/import-journal.mjs --date 2026-12-28 --dry-run` to verify the local files. To publish that date, supply `OWNER_EMAIL` and `OWNER_PASSWORD` via a temporary process environment and run `node --env-file=.env.local scripts/import-journal.mjs --date 2026-12-28`. The script checks the owner, refuses to overwrite a different entry, verifies image bytes and order, and retains all local files. Set `JOURNAL_BACKEND=local` to use those files again. The two backends do not sync automatically.

## Verify

Run `npm run lint`, `npm run build`, then `npm test`. The integration test starts the built app on a temporary port with isolated storage and checks server-rendered routes, conditional refreshes, responsive images, authentication, uploads, edits, stale updates and sign-out. A separate in-memory PostgreSQL test runs the migrations with simulated Auth and Storage tables and checks access policies, prompt rotation and transactional edits.

## Credits

[Remix Icon](https://remixicon.com/) by [Remix Design](https://github.com/Remix-Design/RemixIcon) provides the interface icons through [`@remixicon/react`](https://www.npmjs.com/package/@remixicon/react), under the [Remix Icon License v1.0](https://github.com/Remix-Design/RemixIcon/blob/master/License).

- The header uses Arrow Left/Right S, Skip Left/Right, Moon Clear, Sun and User Smile.
- Drawing and gallery controls use Add, Upload, Close, Arrow Left/Right S and Edit.
- Password visibility uses Eye and Eye Off.
