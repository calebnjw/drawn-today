# Drawn Today database design

Supabase will be the source of truth for tools, prompts and journal entries. The owner should be able to grow the collection without changing or redeploying the frontend.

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
- **Replace the day's prompt with the owner's own wording.** The saved subject is the only prompt for that date.
- **Allow check-ins when today's prompt is missing.** Open the custom subject field with the floating cursor and save the subject with the entry.
- **Keep empty past dates selectable.** Show the date heading and the centered “No check-in on this day” pill when both the prompt and entry are absent.
- Preserve existing posts, image order and the wording shown on past journal days. Keep public browsing and owner-only editing.

## Storage before migration

The development app was configured for Supabase. On December 29, 2026, the public tables showed two assigned dates, one entry and three image records. The local backup matched the published December 28 entry, including its revision, image order and all three WebP files byte for byte. Leave the backup untouched and excluded from version control.

The [original schema](../supabase/migrations/202612290001_journal.sql) stores assigned wording separately from the submitted subject. On December 28 the assigned prompt was “Draw something with wings” and the saved subject was “Taipei”. Use “Taipei” to verify the migration. The [seed](../supabase/migrations/202612290002_prompts.sql) contains 365 prompts. The app’s public access does not expose the live catalog count.

## Approved design

### Supabase as the only backend

**Remove the local backend.** Use Supabase Auth, Postgres and Storage for sign-in, journal data and images in all environments. Remove the backend switch, local owner setup, local sessions, file reads and writes from the running app. Report missing configuration clearly. Keep the [importer](../scripts/import-journal.mjs) separate from the app as a recovery tool.

**Preserve test coverage.** Replace the [integration tests](../tests/journal.test.mjs) that depend on local files with isolated Supabase tests. Exercise sign-in, uploads, edits, conflicts and sign-out without touching the live journal. Update the [setup instructions](../README.md) and verify the backup remains unchanged.

### Journal tables

| Table | Columns | Rules |
|---|---|---|
| `prompts` | `day date`, `subject text` | Use the date as the primary key. Require 1–500 characters after trimming. |
| `entries` | `day date`, `revision uuid` | Use the date as the primary key and reference `prompts.day`. Change the revision on each save. |
| `tools` | `id uuid`, `name text`, `display_order integer`, `active boolean` | Use a stable ID as the primary key. Require a nonblank name and enforce uniqueness across active and retired tools after trimming and ignoring case. |
| `entry_tools` | `day date`, `tool_id uuid`, `position integer` | Reference `entries.day` and `tools.id`. Use the pair as the primary key. Each position must be unique within its entry. |
| `entry_images` | `id uuid`, `day date`, `name text`, `position integer`, `format text` | Keep the existing image IDs, entry references and unique positions per entry. Image files stay in Supabase Storage. |

Require all listed fields. Keep positions nonnegative and preserve the first image as the cover. Keep the existing `drawn.owner` record linked to Supabase Auth. Enforce owner-only writes in the database, including for tool management. Verify that visitors and signed-in users other than the owner cannot change records or upload files.

### Image compression

New uploads use full-resolution AVIF. Each image records its storage format so existing WebPs can share a gallery with new AVIFs. The [AVIF migration](../supabase/migrations/202612290005_avif.sql) updates publication and cleanup rules for both formats. Next.js serves responsive AVIF or WebP based on browser support.

### One prompt per date

**Use the journal date as the key.** Each row in `prompts` holds a required `day` (primary key) and `subject`. Each `entries.day` references `prompts.day` and remains unique. This allows a scheduled prompt without a post. The entry reads its subject from the prompt for that day, so there is only one place to edit it.

**Protect submitted dates.** Drop the old prompt ID and active flag after migration. Removing an unused prompt leaves the date empty. The foreign key must reject deletion of a prompt linked to an entry so its subject and gallery stay intact.

| Date | Scheduled subject | Subject shown after the day ends |
|---|---|---|
| Jan 1 | Draw a pair | Draw a pair, even with no check-in |
| Jan 2 | Draw the weather | My cat, after a custom check-in |
| Jan 3 | Draw a reflection | Draw a reflection, after a regular check-in |

**Replace wording only on a successful save.** Typing a custom subject changes the draft. Check the revision and save the prompt and entry together in one database transaction. Canceling, a failed upload or a conflicting edit leaves the saved wording intact. The original wording is no longer available after replacement.

**Keep check-ins available during schedule gaps.** When the journal confirms that today has no prompt, open the [check-in form](../src/components/check-in-form.tsx) with the floating cursor ready for a custom subject. Require a nonblank subject and create both rows on successful submission. An abandoned draft or failed save leaves the date empty. A failed request should offer a retry because the schedule is still unknown.

**Show only the date and pill on empty past days.** Keep all past dates selectable, including dates before the first prompt. When both the prompt and entry are absent, center the existing “No check-in on this day” pill below the date in the [journal](../src/components/journal-day.tsx). Omit the prompt line and use the same message in the desktop [calendar tooltip](../src/components/calendar.tsx) on hover or keyboard focus.

**Keep skipped prompts visible.** When a past date has a prompt but no submission, show its wording above the pill and in the tooltip. Verify both states on desktop and mobile, including direct links. Opening either date must leave the database unchanged.

**Keep the display consistent.** Refresh both the entry and the assigned subject in the [journal provider](../src/components/journal-provider.tsx) after saving. The gallery, calendar tooltip and Profile should immediately show the same wording.

**Allow repeated custom subjects.** Keep the date as the primary key and remove the [original schema’s](../supabase/migrations/202612290001_journal.sql) uniqueness constraint on `prompts.subject`. Check scheduled prompts for duplicate wording when preparing the schedule. Skip that check for custom saves so the owner can use “My cat” on multiple dates, even if it matches a private future prompt.

**Prepare the schedule in advance.** The [seed](../supabase/migrations/202612290002_prompts.sql) starts on December 28, 2026. The schedule through December 31, 2027 spans 369 dates. Plan for four new ideas alongside the 365 existing prompts. Count each past assignment as used even if a custom subject replaced it. Preserve existing dates and fill only uncovered dates. Verify that all 369 dates have one prompt each and that a second run changes nothing.

**Preserve what readers see today.** For existing dates, use the saved entry subject when a post exists and the assigned wording otherwise. Verify the results against the [original schema](../supabase/migrations/202612290001_journal.sql) before retiring `daily_prompts`, `entries.prompt`, `entries.tools` and the cycle logic. Return the joined subject as `entry.prompt` and resolve tool names in entry order.

**Keep future prompts private.** Restrict public table reads and the journal response to dates through today in Singapore. Remove the ordered prompt list from the [shared date helper](../src/journal.ts) so it stays out of the browser bundle. Reading the journal should never create or replace a prompt.

**Check the calendar.** Replace the [cycle test](../tests/supabase.test.mjs) with checks for complete date coverage, hidden future prompts, skipped days and successful and failed custom saves. Verify that no date gets two rows, a schedule with repeated wording fails validation and saving “My cat” on two different days succeeds.

### Tools and entries

**Manage tools in Profile.** Keep the [signed-in Profile](../src/components/profile.tsx) in this order on desktop and mobile.

1. Return to Daily Check-in and Sign out
2. Manage Tools
3. Submissions and the existing entry editor

Reordering tools changes the check-in picker order. Retiring a tool hides it from new check-ins and keeps it visible on past entries, including during edits. Restoring it makes the same tool available again. Enforce owner access on every catalog change.

**Add a reusable tool catalog.** Give each tool a stable ID, a name, a display order and an active flag. Return the catalog separately from entries so the picker can refresh even when no posts change.

**Save the entry and its tools together.** Keep the [current sign-in flow](../src/app/page.tsx). In the same database transaction that checks ownership and the entry revision, match selected tools to existing records and create only missing ones. Apply the same rule to edits in Profile. Canceling, deselecting a new tool or failing to save must leave the catalog unchanged.

**Restore a tool only when the owner adds it again.** If the owner enters “Watercolor” through Add tool and submits the entry with it selected, reactivate the existing tool in the same transaction. Verify that the picker shows it once and that earlier entries still link to the same ID. Editing an old post that already lists a retired tool should leave it retired.

**Link entries to tool IDs.** Store the entry date, tool ID and position in `entry_tools`. Allow each tool only once per entry. Read its current name from `tools` for the picker, journal, calendar tooltips and Profile. Renaming “Graphite Pencil” to “Graphite” changes one catalog row and keeps the order on every post.

**Preserve links during edits.** The [entry form](../src/components/check-in-form.tsx) currently sends tool names. Send IDs for existing tools and names only for new ones. Verify that saving a draft opened before a rename keeps the correct tool and never recreates the old name.

**Check reuse across devices.** Submit a check-in with “Gouache” selected, then open a fresh draft on another device. The picker should offer “Gouache” exactly once. Verify that an abandoned draft and a failed save introduce no new options.

**Protect existing posts during migration.** Keep `entries` and `entry_images`. Review tool names that differ only by case or spaces before combining them. Check that existing dates, subjects, tools, revisions and gallery order survive the change. Verify that December 28 still shows “Taipei”, Camera and the same three images in order.

**Keep recovery safe.** Adapt the [entry importer](../scripts/import-journal.mjs) to resolve saved tool names and compare the original entry fields with the new response. When restoring a missing entry with no scheduled prompt, save its subject and entry together. Verify that repeating an import creates no duplicates and that a different existing entry is never overwritten.

## Deferred

**Automate prompt generation in a later phase.** Aim to have a fresh prompt for every day after December 31, 2027. A scheduled backend job will write directly to `prompts`. Decide then whether it runs daily for one date or yearly for a full calendar year, including February 29 in leap years.

**Protect existing dates.** Check new scheduled wording for duplicates and insert only missing dates. A retry or late run must preserve scheduled prompts and custom subjects. Once a custom save replaces a prompt, the database no longer has the discarded text for future duplicate checks. Account for that limitation when designing the generator.
