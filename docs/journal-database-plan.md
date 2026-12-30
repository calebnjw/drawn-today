# Drawn Today database design

Supabase is the source of truth for tools, prompts and journal entries. The owner should be able to grow the collection without changing or redeploying the frontend.

## In scope

- **Use Supabase exclusively.** Remove the local file backend from development and production. Preserve the existing local backup.
- Store the five [preset tools](../src/components/tool-picker.tsx) and custom tools in a reusable catalog. Keep the tools selected for each entry.
- **Save new tools only with a successful entry submission.** A new tool stays in the draft until the owner saves an entry with it selected. It then appears in future check-ins.
- **Apply tool renames to every linked entry.** Past and future entries show the current name from the catalog.
- **Manage tools in Profile.** Place the owner-only Manage Tools section below the account actions and directly above Submissions. Include controls to rename, reorder, retire and restore tools.
- **Restore a retired tool when the owner adds it again.** Reuse the existing tool record after the entry saves successfully.
- **Schedule one prompt per day through December 31, 2027.** Keep skipped days on the calendar and never restart the rotation.
- **Manage upcoming prompts directly in Supabase.** Use the `prompts` table for schedule changes. Profile needs no prompt scheduler.
- **Remove `prompts.active`.** A date has a prompt only when a row exists. Keep `tools.active` for retiring and restoring tools.
- **[Preserve prompt history](#prompt-history).** Link each assigned entry to the scheduled date and keep custom wording on the entry. Record the owner's choice and show the chosen subject in the journal.
- [Record when each entry was created and last edited](#entry-timestamps).
- **Allow check-ins when today's prompt is missing.** Open the custom subject field with the floating cursor and save the subject with the entry.
- **Keep empty past dates selectable.** Show the date heading and the centered “No check-in on this day” pill when both the prompt and entry are absent.
- Preserve existing posts, image order and the wording shown on past journal days. Keep public browsing and owner-only editing.

**Paused until a storage location is chosen.** [Automated backups and recovery](#automated-backups-and-recovery) remain planned for a later phase.

## Storage before migration

The development app was configured for Supabase. On December 29, 2026, the public tables showed two assigned dates, one entry and three image records. The local backup matched the published December 28 entry, including its revision, image order and all three WebP files byte for byte. Leave the backup untouched and excluded from version control.

The [original schema](../supabase/migrations/202612290001_journal.sql) stores assigned wording separately from the submitted subject. On December 28 the assigned prompt was “Draw something with wings” and the saved subject was “Taipei”. The owner later changed the caption to “taipei” and selected Pen & Ink. The [seed](../supabase/migrations/202612290002_prompts.sql) contains 365 prompts. The app’s public access does not expose the live catalog count.

## Approved design

### Supabase as the only backend

**Remove the local backend.** Use Supabase Auth, Postgres and Storage for sign-in, journal data and images in all environments. Remove the backend switch, local owner setup, local sessions, file reads and writes from the running app. Report missing configuration clearly. Keep the [importer](../scripts/import-journal.mjs) separate from the app as a recovery tool.

**Preserve test coverage.** Replace the [integration tests](../tests/journal.test.mjs) that depend on local files with isolated Supabase tests. Exercise sign-in, uploads, edits, conflicts and sign-out without touching the live journal. Update the [setup instructions](../README.md) and verify the backup remains unchanged.

### Journal tables

| Table | Columns | Rules |
|---|---|---|
| `prompts` | `day date`, `subject text` | Use the date as the primary key. Require 1–500 characters after trimming. Protect the date and wording while referenced. |
| `entries` | `day date`, `revision uuid`, `prompt_day date`, `custom_subject text`, `prompt_usage text`, derived `followed_prompt boolean`, `created_at timestamptz`, `updated_at timestamptz` | Use the date as the primary key. A nullable foreign key references `prompts.day` and must match the entry date when present. Change the revision on each save. |
| `tools` | `id uuid`, `name text`, `display_order integer`, `active boolean` | Use a stable ID as the primary key. Require a nonblank name and enforce uniqueness across active and retired tools after trimming and ignoring case. |
| `entry_tools` | `day date`, `tool_id uuid`, `position integer` | Reference `entries.day` and `tools.id`. Use the pair as the primary key. Each position must be unique within its entry. |
| `entry_images` | `id uuid`, `day date`, `name text`, `position integer`, `format text` | Keep the existing image IDs, entry references and unique positions per entry. Image files stay in Supabase Storage. |

Require all listed fields except unknown historical timestamps and the nullable values shown in [prompt history](#prompt-history). Keep positions nonnegative and preserve the first image as the cover. Keep the existing `drawn.owner` record linked to Supabase Auth. Enforce owner-only writes in the database, including for tool management. Verify that visitors and signed-in users other than the owner cannot change records or upload files.

### Entry timestamps

Keep `day` as the Singapore journal date. Use PostgreSQL `timestamptz` for the actual save times. Return UTC instants and format them in the journal time zone when displayed. Keep `revision` for conflict detection.

- **First publication.** The [history migration](../supabase/migrations/202612290006_history.sql) makes PostgreSQL set `created_at` and `updated_at` to the same transaction time. Ignore client-supplied timestamps on ordinary writes.
- **Edits.** In the entry save transaction, preserve `created_at` and advance `updated_at` on each successful revision, including image-only and tool-only edits. Renaming a tool globally, viewing a day, canceled edits, failed uploads and stale revisions must leave both values unchanged.
- **Existing entries and recovery.** Add nullable columns before enabling defaults for new rows. Backfill only from trustworthy records. Leave unknown times null, including on legacy imports, instead of assigning midnight or the migration time. The first later edit sets only `updated_at`. Restore known timestamps exactly. Update the [importer](../scripts/import-journal.mjs) to compare legacy fields explicitly so extra fields do not break repeat imports.
- **Verification.** Test a first save, an edit across Singapore midnight, a rejected edit and a simulated restore. Confirm the journal date stays fixed and the original creation time survives.

### Image compression

New uploads use AVIF with [automatic resizing for large drawings](../README.md#image-uploads). Each image records its storage format so existing WebPs can share a gallery with new AVIFs. The [AVIF migration](../supabase/migrations/202612290005_avif.sql) updates publication and cleanup rules for both formats. Next.js serves responsive AVIF or WebP based on browser support.

### One prompt per date

**Protect published assignments.** Each date can have one scheduled prompt, one post, both or neither. Entry saves never change the schedule. Edit or delete unused prompts directly in Supabase. Once an entry references a prompt, the foreign key blocks its deletion or date change and a trigger blocks changes to its wording. This applies even when the owner chose a custom subject.

| Date | Scheduled subject | Subject shown after the day ends |
|---|---|---|
| Jan 1 | Draw a pair | Draw a pair, even with no check-in |
| Jan 2 | Draw the weather | My cat, after a custom check-in |
| Jan 3 | Draw a reflection | Draw a reflection, after a regular check-in |

**Keep check-ins available during schedule gaps.** When the journal confirms that today has no prompt, open the [check-in form](../src/components/check-in-form.tsx) with the floating cursor ready for a custom subject. Require a nonblank subject and save the entry as `unassigned`. Leave the schedule empty. A failed request should offer a retry because the schedule is still unknown.

**Show only the date and pill on empty past days.** Keep all past dates selectable, including dates before the first prompt. When both the prompt and entry are absent, center the existing “No check-in on this day” pill below the date in the [journal](../src/components/journal-day.tsx). Omit the prompt line and use the same message in the desktop [calendar tooltip](../src/components/calendar.tsx) on hover or keyboard focus.

**Keep skipped prompts visible.** When a past date has a prompt but no submission, show its wording above the pill and in the tooltip. Verify both states on desktop and mobile, including direct links. Opening either date must leave the database unchanged.

**Keep the display consistent.** Refresh the [journal provider](../src/components/journal-provider.tsx) after saving. The gallery, calendar tooltip and Profile should use the entry's chosen subject whenever a post exists. Profile also shows the original assignment for a custom check-in.

**Allow repeated custom subjects.** Keep the date as the primary key and remove the [original schema’s](../supabase/migrations/202612290001_journal.sql) uniqueness constraint on `prompts.subject`. Check scheduled prompts for duplicate wording when preparing the schedule. Skip that check for custom saves so the owner can use “My cat” on multiple dates, even if it matches a private future prompt.

**Prepare the schedule in advance.** The [seed](../supabase/migrations/202612290002_prompts.sql) starts on December 28, 2026. The schedule through December 31, 2027 spans 369 dates. Plan for four new ideas alongside the 365 existing prompts. Count each past assignment as used even if the owner chose a custom subject. Preserve existing dates and fill only uncovered dates. Verify the initial schedule covers all 369 dates and that a second run changes nothing.

**Keep future prompts private.** Restrict public table reads and the journal response to dates through today in Singapore. Remove the ordered prompt list from the [shared date helper](../src/journal.ts) so it stays out of the browser bundle. Reading the journal should never create or replace a prompt.

**Check the calendar.** Replace the [cycle test](../tests/supabase.test.mjs) with checks for complete date coverage, hidden future prompts, skipped days and successful and failed custom saves. Verify that no date gets two rows, a schedule with repeated wording fails validation and saving “My cat” on two different days succeeds.

### Tools and entries

**Manage tools in Profile.** Keep the [signed-in Profile](../src/components/profile.tsx) in this order on desktop and mobile.

1. Return to Daily Check-in and Sign out
2. Manage Tools
3. Submissions and the existing entry editor

Reordering tools changes the check-in picker order. Retiring a tool hides it from new check-ins and keeps it visible on past entries, including during edits. Restoring it makes the same tool available again. Enforce owner access on every catalog change.

**Add a reusable tool catalog.** Give each tool a stable ID, a name, a display order and an active flag. Return the catalog separately from entries so the picker can refresh even when no posts change.

**Save the entry and its tools together.** Keep the [current sign-in flow](../src/app/(check-ins)/page.tsx). In the same database transaction that checks ownership and the entry revision, match selected tools to existing records and create only missing ones. Apply the same rule to edits in Profile. Canceling, deselecting a new tool or failing to save must leave the catalog unchanged.

**Restore a tool only when the owner adds it again.** If the owner enters “Watercolor” through Add tool and submits the entry with it selected, reactivate the existing tool in the same transaction. Verify that the picker shows it once and that earlier entries still link to the same ID. Editing an old post that already lists a retired tool should leave it retired.

**Link entries to tool IDs.** Store the entry date, tool ID and position in `entry_tools`. Allow each tool only once per entry. Read its current name from `tools` for the picker, journal, calendar tooltips and Profile. Renaming “Graphite Pencil” to “Graphite” changes one catalog row and keeps the order on every post.

**Preserve links during edits.** The [entry form](../src/components/check-in-form.tsx) currently sends tool names. Send IDs for existing tools and names only for new ones. Verify that saving a draft opened before a rename keeps the correct tool and never recreates the old name.

**Check reuse across devices.** Submit a check-in with “Gouache” selected, then open a fresh draft on another device. The picker should offer “Gouache” exactly once. Verify that an abandoned draft and a failed save introduce no new options.

**Protect existing posts during migration.** Keep `entries` and `entry_images`. Review tool names that differ only by case or spaces before combining them. Check that existing dates, subjects, tools, revisions and gallery order survive the change. Compare the caption and tools against the latest verified recovery copy and keep all three images in order.

**Keep recovery safe.** Adapt the [entry importer](../scripts/import-journal.mjs) to resolve saved tool names and compare the original entry fields with the new response. Preserve legacy captions without writing to the schedule. Use `unknown` when the original choice cannot be verified. Verify that repeating an import creates no duplicates and that a different existing entry is never overwritten.

### Prompt history

Keep `prompts(day, subject)` as the schedule. Store the wording once. At first publication, link the entry to the prompt and record whether the owner followed it.

#### Entry fields and display

Keep `entries.day` as the primary key. A separate nullable `entries.prompt_day` records whether the entry had an assignment at publication. A check constraint requires `prompt_day = day` whenever the link is present. A trigger prevents changes to the link on the same date, including adding one to an unassigned post.

| Field | Purpose |
|---|---|
| `prompt_day date` | Foreign key to `prompts.day`, set by the database. Leave it null when the assignment was absent or unrecoverable. |
| `custom_subject text` | The owner's wording, trimmed to 1–500 characters when present. |
| `prompt_usage text` | A constrained choice of `followed`, `custom`, `unassigned` or `unknown`. Reserve `unknown` for legacy records. |

Enforce the combinations below with database constraints. Use a left join on `entries.prompt_day = prompts.day` to keep entries with no assignment visible. Return `entry.assignedPrompt` from `prompts.subject` and `entry.prompt` from `coalesce(entries.custom_subject, prompts.subject)`. Derive `followed_prompt` from the choice so there is only one value to maintain.

| Situation | Assigned prompt | Custom subject | Usage | Followed |
|---|---|---|---|---|
| Checkbox clear | Draw a pair | — | `followed` | Yes |
| Checkbox checked | Draw something with wings | Taipei | `custom` | No |
| No prompt available | — | Morning walk | `unassigned` | N/A |
| Legacy choice unavailable | Unknown or verified wording | Existing caption | `unknown` | N/A |

#### Save, edit and report

- Send the [checkbox choice](../src/components/check-in-form.tsx) explicitly. Matching text cannot prove intent. If the owner types the scheduled wording into the custom field, the choice is still `custom`.
- Canceling, a failed upload or a conflict must leave the saved entry and schedule unchanged. On first save, read the schedule in the same transaction as the revision check, entry, tool links and gallery. If the assignment has changed since the draft opened, preserve the draft and ask the owner to review the change. Never accept the browser's wording as the authoritative assignment.
- Initialize the [edit draft](../src/components/draft.tsx) from saved usage. Editing images or tools must preserve that choice. Allow an explicit switch between the assigned and custom subject when an assignment exists. Keep the original assignment fixed for same-day edits. A later schedule addition cannot turn an unassigned entry into a missed prompt.
- For the follow rate, divide `followed` entries by `followed + custom`. Exclude skipped dates, unassigned posts and unknown history. Show “No eligible entries” for a zero denominator.

#### Moving an existing check-in

[Migration 009](../supabase/migrations/202612300009_move_entry.sql) adds an optional `sourceDate` to the save payload. When the dates differ, the owner must supply the source revision and the destination's expected prompt, including a null value for an unscheduled day. Only an empty date through today in Singapore can receive a check-in. The API and database both require today's date for new submissions. The separate legacy recovery procedure can still restore old records.

The transaction checks the revision and destination under the journal write lock. It creates the destination entry with the original publication timestamp, a new revision and an updated edit time. It removes the old entry and rebuilds the ordered image and tool links from the edit. Existing image files keep their storage keys. A failed save rolls back the whole move. Neither day's schedule changes.

[Profile](../src/components/profile.tsx) keeps the existing caption by default. On a scheduled day the owner can use the new prompt or keep a custom subject. On an unscheduled day the caption is required and the entry is excluded from the follow rate.

#### Reading the journal

[Migration 010](../supabase/migrations/202612300010_journal_view.sql) adds `journal_view` for page loads, refreshes and edit checks. Profile selects 20 entries before joining images and tools. It also returns journal-wide counts, occupied dates and the available prompts for empty dates so the date picker works across pages. A daily view loads one entry and the captions and prompts within six days on either side, through today. The importer continues to use `journal_snapshot` for the complete published history.

#### Migration and checks

See the [recovery guide](./recovery.md) for instructions to verify and restore the pre-migration snapshot.

**Manual recovery copy verified on December 29, 2026.** The encrypted local copy includes all 369 scheduled dates, the entry, tool catalog and links, owner mapping, gallery metadata, schema migrations, functions, permissions, policies and the three original WebPs. An isolated PostgreSQL restore matched the saved rows and gallery order. All three restored image checksums matched the originals. No automated job was enabled.

**Prompt history migrated on December 29, 2026.** The [history migration](../supabase/migrations/202612290006_history.sql) restored “Draw something with wings” for December 28 and marked the entry custom. The public journal retained “taipei”, Pen & Ink, the existing revision and all three images in order. The original publication and edit times are unknown and remain null. The migration preserved every other scheduled date. For legacy entries without verified history, keep the caption and record usage as unknown.

**[Migration 008](../supabase/migrations/202612300008_prompt_day.sql) links assignments by date.** Verify a fresh backup before applying it. The transaction locks both tables and compares every non-null `assigned_prompt` with the same day’s scheduled subject. If a row is missing or its wording has changed, the migration rolls back. Review the reported date against the backup. Restore the verified original wording to that date only after resolving the discrepancy. Retry the migration once the two records agree. A null assignment stays unlinked, even if the schedule now contains that date.

**Applied on December 30, 2026.** The verified pre-migration backup contained 369 prompts, six tools and no entries or image records. The migration preserved all six tables’ data and the public journal response. The independent tool migration followed 008.

**[Migration 007](../supabase/migrations/202612290007_move_tool.sql) was applied on December 30, 2026.** Each owner-authorized move or archive updates the catalog in one transaction. A fresh verified backup included one check-in, two tool links and one published image. All six tables matched the backup after migration, including the tool order.

**Migration 010 was applied on December 30, 2026.** An encrypted backup of all six tables, the nine earlier migrations and the published drawing passed a test restore. After installation all six tables and the original journal snapshot matched the backup.

After migration, compare the public journal response with the original. Verify that captions, original assignments, usage, timestamps, revisions, tools and gallery order match. Check that linked dates and wording are protected, unused dates are editable and late prompts leave older unassigned entries unchanged.

The [history tests](../tests/history.test.mjs) and [journal tests](../tests/journal.test.mjs) cover all four cases, identical custom and scheduled wording, an edit that changes only tools, an assignment changed during drafting, failed saves and repeated imports. Confirm the gallery, calendar, Profile and statistics agree.

## Deferred

### Automated backups and recovery

**Paused.** The owner has not chosen a backup destination. Leave the existing local backup untouched. Defer scheduling, exports, retention and alerts until a private destination is available and a test restore succeeds.

Once enabled, use a scheduled job outside the app. Start with a nightly run at 03:15 Singapore time, plus an on-demand run before schema changes. The initial recovery target is at most 24 hours of lost changes. [Supabase database backups](https://supabase.com/docs/guides/platform/backups) cover Storage metadata only, so every recovery point needs both database records and image bytes.

1. **Export one consistent database snapshot.** Include the complete prompt schedule, entries, tools, tool links, image metadata, owner mapping and migration version. Retain the matching schema, functions, grants and Storage policies. Capture future prompts with a restricted backup account. The public journal response omits them.
2. **Copy the referenced artwork.** Build a manifest from that snapshot's `entry_images` rows. Copy each published `<id>.<format>` from the private `drawn-today` bucket, including WebP and AVIF. Record object paths, sizes and checksums. Skip `staging/`, thumbnails and caches. Keep source artwork separately because the app stores converted copies.
3. **Verify before marking a run complete.** Reuse unchanged, verified objects. If an edit removes a file during copying, retry from a fresh snapshot. Fail the run if any file is missing or differs. Alert the owner on failure or when the latest verified backup is over 24 hours old. Retain the previous good copy.
4. **Store copies independently.** Use encrypted, private, versioned storage outside the source Supabase project. Keep backup credentials in the scheduler's secret store and recovery keys separately. Keep 30 daily and 12 monthly recovery points initially. Delete an object only when no retained manifest references it. Keep exports and credentials out of Git, public build artifacts and logs.
5. **Rehearse recovery quarterly.** Restore into an isolated Supabase project. Recreate the schema and policies, restore data and objects, and reconnect the verified owner to the correct Auth identity without restoring active sessions. Compare row counts, image checksums and gallery order. Verify owner access, public visibility and hidden future prompts. Check the December 28 entry against its recovery manifest, including all three images. Record the result and elapsed recovery time.

### Future prompt generation

**Automate prompt generation in a later phase.** Aim to have a fresh prompt for every day after December 31, 2027. A scheduled backend job will write directly to `prompts`. Decide then whether it runs daily for one date or yearly for a full calendar year, including February 29 in leap years.

**Protect existing dates.** Check new wording against the preserved schedule. Insert only missing dates and leave all published entries untouched, including on retries.
