# Restore a journal backup

Choose the recovery point by its contents. Each encrypted copy excludes changes made after the snapshot. Restore into a **new, isolated Supabase project** and keep the live journal and original backups untouched.

| Recovery point | Local backup folder | Contents |
|---|---|---|
| December 29, 2026, before migration 006 | `before-prompt-history-20261229` | 369 prompts, the December 28 entry and three published WebPs |
| December 30, 2026, before migration 008 | `before-prompt-day-20261230` | 369 prompts, six tools, zero entries and zero published images. Unlinked Storage objects are excluded. |
| December 30, 2026, before migration 007, after 008 | `before-tool-move-20261230` | 369 prompts, six tools, one check-in, two tool links and one published image |
| December 30, 2026, before migration 010 | `before-journal-view-20261230` | 369 prompts, five tools, one check-in, one tool link and one published image |
| January 2, 2027, before migration 012 | `before-upload-privacy-20270102` | Six journal tables, owner mapping, Storage manifest, three published AVIFs and one stored JPEG preview. Verified by restoring the encrypted snapshot. Contains legacy filenames. |

## Find and verify the backup

On the Mac that made the backup, open Terminal. Set the folder name below to the recovery point you need. Install restic with `brew install restic` if needed. The backup folder contains `RESTORE.txt`, which identifies the password item in the macOS login Keychain. Use Keychain Access and enter the password only at restic’s interactive prompt. Keep credentials, exports and restored files outside Git.

```sh
folder=before-journal-view-20261230
backup="$HOME/Library/Application Support/Drawn Today/Backups/$folder"
restic -r "$backup/repository" snapshots --tag verified
restic -r "$backup/repository" check --read-data
```

Stop if verification fails. Select the latest verified snapshot for the chosen recovery point. For December 29, the later snapshot includes the last caption and tool edit.

```sh
target="$(mktemp -d)" && restic -r "$backup/repository" restore latest --tag verified --verify --target "$target"
printf 'Restore directory: %s\n' "$target"
```

The restored `journal/` directory contains `manifest.json`, `snapshot.json`, the schema migrations and any published image files. Compare the restored files’ SHA-256 checksums with the manifest using `shasum -a 256`. Stop on a missing file or mismatch.

## Rebuild and check the journal

1. In the isolated project, apply only the migrations included in the chosen backup, in order. The December 29 backup includes 001–005. The backup before 008 includes 001–006. The backup before 007 includes 001–006 and 008. The backup before 010 includes 001–009.
2. Create and verify the owner in Supabase Auth. Map `drawn.owner` to the new Auth user ID. Never restore active sessions.
3. In a transaction, replace the isolated project’s seed data with the rows from `snapshot.json`. Load `public.prompts` and `public.tools` first, then `public.entries`, then `public.entry_tools` and `public.entry_images`. Preserve IDs, revisions and order. Omit generated columns such as `followed_prompt` from inserts. Compare all six tables with the snapshot, allowing for the new owner ID, before committing.
4. Restore all published images from the chosen backup to the private `drawn-today` bucket using their original object names. Verify the downloaded bytes against the manifest. Compare gallery order and tool links with the snapshot.
5. Apply only the remaining migrations for the chosen recovery point. Follow the [migration checks](./journal-database-plan.md#migration-and-checks) if an assignment differs from the schedule.

   | Recovery point | Remaining migrations | Checks |
   |---|---|---|
   | Before 006 | [006](../supabase/migrations/202612290006_history.sql), [007](../supabase/migrations/202612290007_move_tool.sql), [008](../supabase/migrations/202612300008_prompt_day.sql), [009](../supabase/migrations/202612300009_move_entry.sql), [010](../supabase/migrations/202612300010_journal_view.sql) | The December 28 entry links to “Draw something with wings” and shows “taipei”, Pen & Ink and the three WebPs in order. Usage is `custom` and timestamps are null. |
   | Before 008 | 007, 008, 009, then 010 | All six tools remain and the entry, tool-link and image tables are empty. |
   | Before 007 | 007, 009, then 010 | The check-in, its two tool links and its image are unchanged. |
   | Before 010 | 010 | The owner sees one page with the original check-in. Verify its image, linked tool and prompt history. |

   After the checks above, apply [011](../supabase/migrations/202701010011_link_previews.sql) for [link previews](./operations.md#link-previews).

6. Confirm all 369 scheduled dates and the original tool order. Verify that the owner can manage entries, signed-out visitors can read the published journal, and future prompts remain hidden. Remove the temporary plaintext restore when verification is complete.
