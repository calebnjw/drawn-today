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
