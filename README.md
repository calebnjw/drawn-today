# Drawn Today

A public drawing journal with one owner. The owner publishes a daily sketch and can revise its subject, tools and gallery from Profile.

## Run locally

Configure Supabase below. Use Node.js 24 and npm. Run `npm ci`, then `npm run dev` and open [Drawn Today](http://localhost:3000).

Use a separate Supabase project for development to keep test submissions out of the live journal. Published drawings, filenames, subjects and tools are public. Only the signed-in owner can publish or edit entries.

## Navigation and styling

- `/` shows today's prompt or submitted drawing. `/journal/YYYY-MM-DD` opens a past day directly. `/profile` opens the owner workspace.
- Unsubmitted images, subjects and tools stay in memory during in-app navigation. Reloading the page or closing the tab clears them.
- Shared controls live in [src/components/ui](./src/components/ui). The [Archival Studio guide](./DESIGN.md) describes the [Tailwind palettes](./tailwind.config.js) and [shared styles](./src/app/globals.css).
- The app follows your system theme until you use the moon or sun beside Profile. Your browser remembers the choice across visits.

## Supabase and Vercel

1. For a new project, apply [the schema](./supabase/migrations/202612290001_journal.sql), [initial prompts](./supabase/migrations/202612290002_prompts.sql), [upload limits](./supabase/migrations/202612290003_image_uploads.sql), [journal catalog](./supabase/migrations/202612290004_catalog.sql) and [AVIF support](./supabase/migrations/202612290005_avif.sql) in order. For an existing project, back up your data and apply only outstanding migrations in order. Coordinate the catalog migration with the new app version because the entry write format changes.
2. In Authentication → Users → Add user → Create new user, create and confirm the journal owner. Disable new signups in Auth settings for this single-owner project. In the SQL editor, replace the placeholder with that user's UUID and run the following once.

   ```sql
   insert into drawn.owner (user_id) values ('OWNER-UUID');
   ```

3. Set these values in the project root's ignored `.env.local` and in Vercel's server environment. Restart the app after changing them.

   ```dotenv
   SUPABASE_URL=https://PROJECT-REF.supabase.co
   SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

4. Sign in through Profile using the Auth user's email and password. The app stores the access token in an HTTP-only cookie. Sign in again when it expires. Manage the account through Supabase Authentication. The database checks the owner UUID and active session on every write. Keep database passwords and secret keys out of the app.

## Journal data

See the [database design](./docs/journal-database-plan.md) for the schema and decisions.

- The schedule covers December 28, 2026 through December 31, 2027. Manage upcoming dates directly in `public.prompts` using `day` and `subject`. Future prompts remain hidden until midnight in Singapore. Automatic generation is deferred.
- A successful custom check-in replaces that date’s subject. A missing prompt opens the custom editor today. An empty past date shows only the date and the no-check-in message.
- Selected new tools join the catalog on a successful save. In Profile → Manage Tools, rename, reorder, retire or restore tools. Renames apply to every linked entry. Retired tools remain on past entries. Adding one again restores it on save.

## Image uploads

The app accepts JPEG, PNG, WebP, GIF, AVIF and TIFF. Each file must be smaller than 32 MiB. A submission can add up to 32 new images totaling at most 64 MiB. Existing gallery images do not count toward these limits. The server checks the detected type against the declared type, limits decoding to 60 megapixels and converts the first frame to AVIF. Sharp preserves full resolution, applies orientation and uses quality 65, effort 3 and 4:4:4 color. Keep your original artwork separately. The same byte limits apply to converted images.

Existing WebPs keep their original bytes and URLs. The `entry_images.format` column identifies each file in Storage. Next.js generates responsive sizes and prefers AVIF for browsers that accept it, with WebP as the next choice. Forward the browser’s `Accept` header if using an image proxy.

The private `drawn-today` bucket can impose stricter limits. Signed uploads go straight to `staging/` for validation before publishing. Only published images are publicly readable. Interrupted uploads can leave private files in `staging/`. Review and remove old staging files in Storage if necessary.

## Recover a legacy backup

The running app uses Supabase exclusively. Keep the ignored `.drawn-today` backup outside the public web root. The standalone importer accepts a backup directory through `JOURNAL_DIR`.

Run `node scripts/import-journal.mjs --date 2026-12-28 --dry-run` to verify the local files. To publish that date, supply `OWNER_EMAIL` and `OWNER_PASSWORD` via a temporary process environment and run `node --env-file=.env.local scripts/import-journal.mjs --date 2026-12-28`. The script checks the owner, refuses to overwrite a different entry, verifies image bytes and order, and retains all local files.

## Verify

Run `npm run lint`, `npm run build`, then `npm test`. Tests use in-memory PostgreSQL with simulated Supabase Auth, Storage and HTTP endpoints. They check migrations, prompt visibility, owner sessions, tools, upload validation, responsive images, concurrent edits and backup recovery.

## Credits

[Remix Icon](https://remixicon.com/) by [Remix Design](https://github.com/Remix-Design/RemixIcon) provides the interface icons through [`@remixicon/react`](https://www.npmjs.com/package/@remixicon/react), under the [Remix Icon License v1.0](https://github.com/Remix-Design/RemixIcon/blob/master/License).

- The header uses Arrow Left/Right S, Skip Left/Right, Moon Clear, Sun and User Smile.
- Drawing and gallery controls use Add, Upload, Close, Arrow Left/Right S, Arrow Up/Down and Edit.
- Password visibility uses Eye and Eye Off.
