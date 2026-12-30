<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Git Workflow (Worktrees)

**Never edit files or commit directly in the main repository directory or on the `main` branch.** Use the main checkout only to update the base, manage worktrees, and merge completed work.

Every feature, fix, or task gets its own isolated Git worktree and branch. Use `feat/`, `fix/`, or `ai/` as appropriate. Replace the placeholders and use the same branch name throughout.

1. From the main repository directory, update the base branch.

   `git switch main && git pull`

2. Create a worktree in a sibling directory with a new branch.

   `git worktree add ../<repo-name>-<task-slug> -b feat/<task-slug>`

3. Run `cd ../<repo-name>-<task-slug>` and perform **all file reads, edits, tests, and commits** there. Keep every change and commit scoped to this task. Reuse the worktree for follow-ups while the task is open and leave other checkouts untouched.

4. Install dependencies with `npm ci` in a fresh worktree. Before finishing, run `npm run lint && npm run build && npm test` there and verify that everything passes. The tests require a production build.

5. Return to the main repository directory to merge and push, or push the task branch and open a pull request.

   `git switch main && git pull && git merge --no-ff feat/<task-slug> && git push`

6. Once the branch is merged and local `main` is up to date, remove the worktree and delete the merged branch.

   `git worktree remove ../<repo-name>-<task-slug> && git branch -d feat/<task-slug>`

## Component reuse

Check `src/components` and `src/components/ui` before building a control. Reuse or extend an existing component when its behavior fits. Keep shared controls small and give them clear props. Keep page-specific copy and layout in the feature that uses them.

## Setting up a journal

When asked to set up, customize or deploy a copy, use the worktree workflow above. Follow [Setup and deployment](./docs/setup.md) for the exact SQL order, environment names and Vercel settings. Use [Make it yours](./DESIGN.md#make-it-yours) for the design.

1. Identify the target Git remote, branch, Supabase project and Vercel team/project from the request and available configuration. Distinguish local development, Preview and Production. Use the owner's target projects. Never infer a deployment target from the example branding or a previously linked checkout.
2. Install with Node.js 24 and `npm ci`. Keep the tracked Index archive and both manifests together. No private Index credentials are required. Read the relevant installed Next.js guides before changing code.
3. For an authorized new Supabase project, run the [migrations](./supabase/migrations/) once in filename order. Stop on the first error and record the last successful file. For existing data, verify a database and Storage backup, inspect migration history and apply only outstanding files. Preserve row-level security and the private bucket. Configure the confirmed owner by UID, disable public signup and run the [installation query](./docs/setup.md#register-the-owner).
4. Keep configuration in ignored `.env.local` and the matching Vercel environment. The journal uses `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Default to Caveat for new copies. For a licensed site, follow [the optional font setup](./docs/setup.md#optional-licensed-font) and use `npm run build` so the private download runs. Keep `NATURALIST_FONT_URL` scoped to trusted builds. Never commit font binaries, signed URLs or storage keys. Keep credentials out of logs, diffs, screenshots and chat. Use the development backend for local and Preview test writes.
5. Customize the journal in this repository. Check the name, metadata, logo, favicon, links, credits, font rights, prompts and time zone. Keep shared Index files untouched for a rebrand. Update brand-specific assertions and image fixtures alongside intentional changes.
6. Run `npm run lint && npm run build && npm test` in the worktree. Verify both themes, mobile and desktop layouts, sign-in, upload, editing, public reading and sign-out with test data. For README screenshots, use a production build with a disposable account and sample artwork. Save PNGs in [docs/screenshots](./docs/screenshots/) and check the relative links and alt text.
7. Match the requested release scope. A review or setup request ends before publication. For an authorized deployment, verify the Git revision, target and variable scopes, follow [Deploy to Vercel](./docs/setup.md#deploy-to-vercel), check the login firewall rule and run the [deployment checks](./docs/setup.md#verify-the-deployment). Report the environment, revision, URL, checks and any remaining owner-only actions. Never publish a test drawing on the live journal.
