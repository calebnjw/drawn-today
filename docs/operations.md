# Running a journal

[Setup and deployment](./setup.md) · [Design and branding](../DESIGN.md) · [README](../README.md)

## Owner sessions

Sign in through Profile with the owner's email and password. Manage the account in Supabase Authentication. To use more than one device, leave **Single session per user** disabled. Each browser stores its own HTTP-only access and refresh cookies. Page loads and journal requests renew the session when the access cookie expires, one minute before the JWT. The default one-hour JWT lifetime works with renewal. The refresh cookie lasts 30 days from sign-in or the last renewal. Sign-out revokes only the current session. The database checks the owner UUID and active session on every write.

## Production security

Keep the [sign-in rate limit](./setup.md#protect-sign-in) on the Vercel project. From a checkout linked to the right project, inspect the example rule with `vercel firewall rules inspect "Limit journal sign-ins"`.

Next.js renders pages on request so each response gets a fresh script nonce. Keep partial prerendering disabled while using this policy. The browser uploads drawings directly to the configured Supabase project's signed staging path. If that path changes, update [the content security policy](../src/proxy.ts) and test a submission.

## Journal data

See the [database design](./journal-database-plan.md) for the schema and decisions.

- The schedule covers December 28, 2026 through December 31, 2027. Manage upcoming dates directly in `public.prompts` using `day` and `subject`. Future prompts remain hidden until midnight in Singapore. Automatic generation is deferred.
- On first publication, the journal links `entries.prompt_day` to the matching `prompts.day`. The database protects the linked date and wording. You can still edit the entry’s custom subject or switch back to the original prompt. A custom caption appears in the gallery and calendar. If the schedule changes while you draw, review the new prompt before saving. A missing prompt opens the custom editor. The link stays null even if a prompt is scheduled later.
- **Profile → Submissions** lists up to 20 check-ins per page, newest first. Use **Previous** and **Next** when there are more than 20. The total and prompt follow rate cover the whole journal. Apply migration 010 before deploying this version.
- To change a check-in date, open **Profile → Submissions → Edit** and select the date at the top left. Choose today or an empty past date in Singapore time. The current caption stays in place. If the new date has a prompt, clear “I drew something different from the prompt” to use it. Choose **Save** to move the check-in, or **Cancel** to discard the edit. New check-ins still start on today’s date. Apply migration 009 before deploying date editing.
- Profile shows each custom entry’s original prompt and the share of eligible submissions that followed their prompt. Skipped dates, unassigned entries and unknown legacy choices are excluded.
- Save times come from PostgreSQL and appear in Singapore time in Profile. Unknown historical times stay blank. Back up the database and Storage objects separately. Verify a manual backup of the journal records and image files before applying schema changes.
- Selected new tools join the catalog on a successful save. In Profile → Manage Tools, drag a tool by its name or grip to reorder it. With a keyboard, focus the grip, press Space, move with the arrow keys, then press Space to drop or Escape to cancel. Renames apply to every linked entry. Archiving moves a tool to the end of the list and keeps it on past entries. Active and archived tools can each be reordered within their group. Use the unarchive icon to bring a tool back, or add it again during a check-in.
- Migration 007 saves each move in one transaction. Until it is applied, the app moves one slot at a time and a connection failure can leave a move partially complete.

### Upgrading to prompt day references

Migration 008 compares each stored assignment with the scheduled wording before removing the duplicate text. If the prompt is missing or differs, the transaction stops and reports the date. Review the saved assignment against the schedule and verified backup before retrying. See [migration checks](./journal-database-plan.md#migration-and-checks).

## Image uploads

The app accepts still JPEG, PNG and WebP images. Each file must be smaller than 32 MiB and at most 120 megapixels (width × height). A submission can add up to 32 new images totaling at most 64 MiB. Existing gallery images do not count toward these limits. The same byte limits apply to converted images.

A browser worker prepares one image at a time. It copies compressed pixels and color profiles, removes EXIF (including GPS), XMP, IPTC, text and embedded thumbnails, and passes orientation separately. Color profiles can include descriptive fields. Use a standard profile when exporting sensitive artwork. Unsupported files and preparation failures stop the upload. Only a UUID identifies the file in Storage and the journal.

The server checks the detected type against the declared type, applies orientation and converts the first frame to AVIF. Images up to 60 megapixels retain their resolution. Larger drawings are scaled to about 32 megapixels to limit memory use. Either way, the longest side is capped at 16,384 pixels for AVIF. Sharp preserves the aspect ratio without cropping and uses quality 65, effort 3 and 4:4:4 color. Keep your original artwork separately.

Existing WebPs keep their original bytes and URLs. The `entry_images.format` column identifies each file in Storage. Next.js generates responsive sizes and prefers AVIF for browsers that accept it, with WebP as the next choice. Forward the browser’s `Accept` header if using an image proxy.

Optimized drawings use a four-hour minimum cache lifetime. The original image route still checks publication through anonymous Supabase access. After a successful edit removes a drawing, the app asks Vercel to purge every optimized variant of that URL. Moving an entry keeps its image URLs intact. If the purge fails, use the source paths in the function warning to [purge the images manually](https://vercel.com/docs/image-optimization). A purge cannot clear copies already cached by browsers or a standalone Next.js server.

The private `drawn-today` bucket can impose stricter limits. Signed uploads go straight to `staging/` for validation before publishing. Only published images are publicly readable. Interrupted uploads can leave private files in `staging/`. The browser requests deletion after each save attempt. [Daily cleanup](setup.md#abandoned-uploads) removes only UUID staging files older than 24 hours. Check failed runs and remove old staging files manually if the job is disabled.

## Link previews

Apply [migration 011](../supabase/migrations/202701010011_link_previews.sql) before deploying link previews. Keep the bucket private and allow JPEG uploads. The homepage uses [the static card](../public/share.jpg). Replace it and the alt text in [share.ts](../src/server/share.ts) when rebranding.

Share a published entry at `/journal/YYYY-MM-DD` to include its date, caption and first drawing. Saving creates a 1200 × 630 JPEG under 100 KB, with white padding to fit the whole drawing. The app reuses it on date and caption changes. Changing the first drawing retires the previous JPEG. Messaging apps may keep older copies.

Older entries and failed preview uploads use the homepage card. Save the entry again to create a missing preview. Requests never resize the drawing.

## Recover the Supabase journal

Follow the [recovery guide](./recovery.md) to choose and restore a verified backup in an isolated Supabase project. Backups and credentials stay outside this repository.

## Recover a legacy backup

The running app uses Supabase exclusively. Keep the ignored `.drawn-today` backup outside the public web root. The standalone importer accepts a backup directory through `JOURNAL_DIR`.

Run `node scripts/import-journal.mjs --date 2026-12-28 --dry-run` to verify the local files. To publish that date, supply `OWNER_EMAIL` and `OWNER_PASSWORD` via a temporary process environment and run `node --env-file=.env.local scripts/import-journal.mjs --date 2026-12-28`. The script checks the owner, refuses to overwrite a different entry, verifies image bytes and order, and retains all local files.
