# Drawn Today

A public sketchbook for one artist. Start with a daily prompt or write your own, upload a drawing, and record the tools you used. Visitors can browse the journal by date. Only the owner can publish and edit entries.

[Set up and deploy](./docs/setup.md) · [Make it yours](./DESIGN.md#make-it-yours) · [Agent instructions](./AGENTS.md#setting-up-a-journal) · [Running a journal](./docs/operations.md)

![Drawn Today in Night mode on desktop. A pair of illustrated pears sits below the date strip, with the handwritten prompt and tools underneath.](./docs/screenshots/journal-desktop.png)

## Start your own journal

Drawn Today uses Next.js App Router and Tailwind CSS. Supabase handles PostgreSQL, email sign-in and image storage. Vercel runs the app and its server routes.

1. Review [what you can reuse](./docs/setup.md#before-you-share-a-copy), then follow [Setup and deployment](./docs/setup.md#get-the-project) to prepare a copy of the repository, create a Supabase project, apply the migrations and register your owner account.
2. Copy [`.env.example`](./.env.example) to `.env.local` and fill in the project URL and publishable key. Use Node.js 24 and npm in the project directory.

   ```sh
   npm ci
   npm run dev
   ```

3. Open [the journal](http://localhost:3000) and sign in at [Profile](http://localhost:3000/profile). Use a development project for experiments. **Published drawings, subjects and tools are public.**
4. [Change the name, logo, colors, fonts and prompts](./DESIGN.md#make-it-yours), then [deploy your copy to Vercel](./docs/setup.md#deploy-to-vercel).

The default **Index** stylesheet and React components ship in [a versioned package](./vendor/). Installation, customization and deployment work without access to the private Index repository. A clean checkout uses [Caveat](./DESIGN.md#choose-your-fonts). Sites with a Naturalist web license can [supply the font privately at build time](./docs/setup.md#optional-licensed-font).

## On mobile

| Daily check-in | Published drawing | Owner profile |
| --- | --- | --- |
| ![Day mode with the handwritten weather prompt, tools and upload controls](./docs/screenshots/check-in-mobile.png) | ![Night mode showing the completed drawing and a yellow marker on its date](./docs/screenshots/journal-mobile.png) | ![Day mode showing the owner's tools, prompt follow rate and editable submission](./docs/screenshots/profile-mobile.png) |

These screenshots show the licensed Naturalist font, a sample drawing and a local test account.

- **Today** (`/`) shows the prompt or the finished drawing. Sign in through **Profile** to start a draft and select images. Drafts survive in-app navigation until you reload or close the tab.
- **Journal** (`/journal/YYYY-MM-DD`) opens a day directly. A yellow circle marks a submission. Use the calendar icon to return to today.
- **Profile** (`/profile`) lets the owner revise a caption, reorder images, move a check-in to another day and manage tools.
- **Day and Night** switch the theme. The journal opens in Night mode and remembers the choice in your browser.

## Image uploads

Choose a still JPEG, PNG or WebP. Each file must be under 32 MiB. A check-in accepts up to 32 new files totaling at most 64 MiB. The browser removes personal metadata before upload. The server publishes an AVIF under a random UUID. Keep your originals. See [image processing and storage](./docs/operations.md#image-uploads) for resolution limits, caching and cleanup.

## Verify

```sh
npm run lint && npm run build && npm test
```

Tests run against the production build, in-memory PostgreSQL and simulated Supabase endpoints. They require no live account. See the [deployment checklist](./docs/setup.md#verify-the-deployment) for checks against your own project.

## Further reading

- [Give a coding agent a setup brief](./docs/setup.md#working-with-a-coding-agent)
- [Sessions, journal data, uploads and legacy imports](./docs/operations.md)
- [Database design and migration checks](./docs/journal-database-plan.md)
- [Restore a backup](./docs/recovery.md)

## Credits

[Instrument Serif](https://fonts.google.com/specimen/Instrument+Serif), [Instrument Sans](https://fonts.google.com/specimen/Instrument+Sans) and [Fragment Mono](https://fonts.google.com/specimen/Fragment+Mono) come from Google Fonts. Handwritten lettering uses [Caveat](https://fonts.google.com/specimen/Caveat) by Impallari Type or [Naturalist](https://typeheist.co/font/naturalist/) by Laura Eddy at Typeheist. The calendar logo was generated with Google AI.

[Remix Icon](https://remixicon.com/) by [Remix Design](https://github.com/Remix-Design/RemixIcon) provides the interface icons through [`@remixicon/react`](https://www.npmjs.com/package/@remixicon/react), under the [Remix Icon License v1.0](https://github.com/Remix-Design/RemixIcon/blob/master/License).
