# Drawn Today

A public drawing journal with one owner. The owner publishes a daily sketch and can revise its subject, tools and gallery from Profile.

## Run locally

Configure Supabase below. Use Node.js 24 and npm. Run `npm ci`, then `npm run dev` and open [Drawn Today](http://localhost:3000).

Use a separate Supabase project for development to keep test submissions out of the live journal. Published drawings, filenames, subjects and tools are public. Only the signed-in owner can publish or edit entries.

## Navigation and styling

- `/` shows today's prompt or submitted drawing. `/journal/YYYY-MM-DD` opens a past day directly. `/profile` opens the owner workspace.
- Unsubmitted images, subjects and tools stay in memory during in-app navigation. Reloading the page or closing the tab clears them.
- Shared tokens and controls come from the versioned `@calebnjw/index` package. See the [Index integration guide](./DESIGN.md) for upgrades and [journal styles](./src/app/globals.css) for project-specific layout and branding.
- The app opens in Night mode. Use the Day or Night toggle beside Profile to switch themes. Your browser remembers the choice across visits.

## Supabase and Vercel

1. For a new project, apply [the schema](./supabase/migrations/202612290001_journal.sql), [initial prompts](./supabase/migrations/202612290002_prompts.sql), [upload limits](./supabase/migrations/202612290003_image_uploads.sql), [journal catalog](./supabase/migrations/202612290004_catalog.sql), [AVIF support](./supabase/migrations/202612290005_avif.sql), [prompt history and save times](./supabase/migrations/202612290006_history.sql), [tool reordering](./supabase/migrations/202612290007_move_tool.sql), [prompt day references](./supabase/migrations/202612300008_prompt_day.sql), [check-in date changes](./supabase/migrations/202612300009_move_entry.sql) and [journal views](./supabase/migrations/202612300010_journal_view.sql) in order. For an existing project, back up your data and apply only outstanding migrations in order. Coordinate the catalog and prompt history migrations with the corresponding app updates. Reload open drafts after deploying the new save format.
2. In Authentication → Users → Add user → Create new user, create and confirm the journal owner. Disable new signups in Auth settings for this single-owner project. In the SQL editor, replace the placeholder with that user's UUID and run the following once.

   ```sql
   insert into drawn.owner (user_id) values ('OWNER-UUID');
   ```

3. Set these values in the project root's ignored `.env.local` and in Vercel's server environment. Restart the app after changing them.

   ```dotenv
   SUPABASE_URL=https://PROJECT-REF.supabase.co
   SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

4. Sign in through Profile using the Auth user's email and password. Each browser stores separate HTTP-only access and refresh cookies. Page loads and journal requests renew the session when the access cookie expires, one minute before the JWT. The refresh cookie lasts 30 days from sign-in or the last renewal. Sign-out revokes only the current session. For multiple devices, leave Single session per user disabled in Supabase Auth settings. The default one-hour JWT lifetime works with renewal. Manage the account through Supabase Authentication. The database checks the owner UUID and active session on every write. Keep database passwords and secret keys out of the app.

### Production security

The Vercel project uses its Hobby firewall rate limit rule for `POST /api/login`. It allows five requests per IP in a fixed 60-second window, then returns HTTP 429. Both successful and unsuccessful attempts count. Uploads, saves and sign-out use `/api/journal` and do not count. The rule lives in Vercel, so recreate it when moving projects. Inspect it with `vercel firewall rules inspect "Limit journal sign-ins"` from the linked checkout.

Next.js renders pages on request so each response gets a fresh script nonce. Keep partial prerendering disabled while using this policy. The browser can send drawings directly to the configured Supabase project's signed staging upload path. If that path changes, update `src/proxy.ts` and test a submission.

## Journal data

See the [database design](./docs/journal-database-plan.md) for the schema and decisions.

- The schedule covers December 28, 2026 through December 31, 2027. Manage upcoming dates directly in `public.prompts` using `day` and `subject`. Future prompts remain hidden until midnight in Singapore. Automatic generation is deferred.
- On first publication, the journal links `entries.prompt_day` to the matching `prompts.day`. The database protects the linked date and wording. You can still edit the entry’s custom subject or switch back to the original prompt. A custom caption appears in the gallery and calendar. If the schedule changes while you draw, review the new prompt before saving. A missing prompt opens the custom editor. The link stays null even if a prompt is scheduled later.
- **Profile → Submissions** lists up to 20 check-ins per page, newest first. Use **Previous** and **Next** when there are more than 20. The total and prompt follow rate cover the whole journal. Apply migration 010 before deploying this version.
- To change a check-in date, open **Profile → Submissions → Edit** and select the date at the top left. Choose today or an empty past date in Singapore time. The current caption stays in place. If the new date has a prompt, clear “I drew something different from the prompt” to use it. Choose **Save** to move the check-in, or **Cancel** to discard the edit. New check-ins still start on today’s date. Apply migration 009 before deploying date editing.
- Profile shows each custom entry’s original prompt and the share of eligible submissions that followed their prompt. Skipped dates, unassigned entries and unknown legacy choices are excluded.
- Save times come from PostgreSQL and appear in Singapore time in Profile. Unknown historical times stay blank. Automated backups are paused. Verify a manual backup of the journal records and image files before applying schema changes.
- Selected new tools join the catalog on a successful save. In Profile → Manage Tools, drag a tool by its name or grip to reorder it. With a keyboard, focus the grip, press Space, move with the arrow keys, then press Space to drop or Escape to cancel. Renames apply to every linked entry. Archiving moves a tool to the end of the list and keeps it on past entries. Active and archived tools can each be reordered within their group. Use the unarchive icon to bring a tool back, or add it again during a check-in.
- Migration 007 saves each move in one transaction. Until it is applied, the app moves one slot at a time and a connection failure can leave a move partially complete.

### Upgrading to prompt day references

Migration 008 compares each stored assignment with the scheduled wording before removing the duplicate text. If the prompt is missing or differs, the transaction stops and reports the date. Review the saved assignment against the schedule and verified backup before retrying. See [migration checks](./docs/journal-database-plan.md#migration-and-checks).

## Image uploads

The app accepts JPEG, PNG, WebP, GIF, AVIF and TIFF. Each file must be smaller than 32 MiB and at most 120 megapixels (width × height). A submission can add up to 32 new images totaling at most 64 MiB. Existing gallery images do not count toward these limits. The same byte limits apply to converted images.

The server checks the detected type against the declared type, applies orientation and converts the first frame to AVIF. Images up to 60 megapixels retain their resolution. Larger drawings are scaled to about 32 megapixels to limit memory use. Either way, the longest side is capped at 16,384 pixels for AVIF. Sharp preserves the aspect ratio without cropping and uses quality 65, effort 3 and 4:4:4 color. Keep your original artwork separately.

Existing WebPs keep their original bytes and URLs. The `entry_images.format` column identifies each file in Storage. Next.js generates responsive sizes and prefers AVIF for browsers that accept it, with WebP as the next choice. Forward the browser’s `Accept` header if using an image proxy.

Optimized drawings use a four-hour minimum cache lifetime. The original image route still checks publication through anonymous Supabase access. After a successful edit removes a drawing, the app asks Vercel to purge every optimized variant of that URL. Moving an entry keeps its image URLs intact. If the purge fails, use the source paths in the function warning to [purge the images manually](https://vercel.com/docs/image-optimization). A purge cannot clear copies already cached by browsers or a standalone Next.js server.

The private `drawn-today` bucket can impose stricter limits. Signed uploads go straight to `staging/` for validation before publishing. Only published images are publicly readable. Interrupted uploads can leave private files in `staging/`. Review and remove old staging files in Storage if necessary.

## Recover the Supabase journal

Follow the [recovery guide](./docs/recovery.md) to choose and restore a verified backup in an isolated Supabase project. The December 29 copy includes the December 28 check-in. The December 30 backup before 008 has no posts. The later backup before 007 includes one check-in. Backups and credentials stay outside this repository.

## Recover a legacy backup

The running app uses Supabase exclusively. Keep the ignored `.drawn-today` backup outside the public web root. The standalone importer accepts a backup directory through `JOURNAL_DIR`.

Run `node scripts/import-journal.mjs --date 2026-12-28 --dry-run` to verify the local files. To publish that date, supply `OWNER_EMAIL` and `OWNER_PASSWORD` via a temporary process environment and run `node --env-file=.env.local scripts/import-journal.mjs --date 2026-12-28`. The script checks the owner, refuses to overwrite a different entry, verifies image bytes and order, and retains all local files.

## Verify

Run `npm run lint`, `npm run build`, then `npm test`. Tests use in-memory PostgreSQL with simulated Supabase Auth, Storage and HTTP endpoints. They check migrations, prompt visibility, owner sessions, tools, upload validation, responsive images, concurrent edits and backup recovery.

## Credits

[Remix Icon](https://remixicon.com/) by [Remix Design](https://github.com/Remix-Design/RemixIcon) provides the interface icons through [`@remixicon/react`](https://www.npmjs.com/package/@remixicon/react), under the [Remix Icon License v1.0](https://github.com/Remix-Design/RemixIcon/blob/master/License).

- The header uses Moon Clear, Sun and User Smile. The calendar uses Arrow Left/Right S and Skip Left/Right.
- Drawing and gallery controls use Add, Upload, Close, Arrow Left/Right S, Arrow Up/Down and Edit.
- Password visibility uses Eye and Eye Off.
