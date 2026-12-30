# Drawn Today · Index

[Set up and deploy](./docs/setup.md) · [Agent checklist](./AGENTS.md#setting-up-a-journal) · [Screenshots](./README.md#on-mobile)

## Make it yours

Start with `npm ci`. The [versioned Index archive](./vendor/calebnjw-index-0.3.0.tgz) contains the default CSS, compiled React components and type declarations. The app loads these files locally. You can change the journal without access to the private Index source repository. A CSS file alone would leave the React imports unresolved.

### Replace the branding

| Change | Where to edit |
| --- | --- |
| Browser title, page title template and description | [Root layout](./src/app/layout.tsx) |
| Journal name and circular mark | [Header](./src/components/header.tsx) and [logo](./images/logo_calendar_painted_circle.jpg). Adjust the image scale for the crop of your new mark. |
| Browser icon | [Favicon](./src/app/favicon.ico) |
| About text, site and repository links, city and credits | [Footer](./src/components/journal-footer.tsx) |
| Sign-in heading and help | [Login](./src/components/login.tsx) |
| Prompt, upload controls and tool picker | [Check-in form](./src/components/check-in-form.tsx) and [tools](./src/components/tool-picker.tsx) |
| Date strip, submitted drawing and owner cards | [Calendar](./src/components/calendar.tsx), [journal day](./src/components/journal-day.tsx) and [Profile](./src/components/profile.tsx) |

Keep the internal `drawn-today` bucket name when you rename the site. Storage policies, the server and the upload policy use that identifier.

### Choose the site width

Set `--site-max-width` in the `:root` block of [globals.css](./src/app/globals.css). Drawn Today uses `var(--site-width-gallery)` (1440px). Index also offers `--site-width-reading` (1024px), `--site-width-editorial` (1200px), `--site-width-general` (1280px, the default) and `--site-width-dashboard` (1600px).

The navbar, date strip and footer use `max-w-site`. The About popover follows the same token. The artwork and Profile keep their narrower limits.

### Change the colors

Open [`src/app/globals.css`](./src/app/globals.css). Keep the Tailwind and Index imports first. The existing `:root` block sets the journal's submitted-date circle. For example, update the color declarations in that block as shown below to use a peach marker and warm accents for selected tools, links and focus outlines.

```css
:root {
  --color-submitted: #FFC69B;
  --color-on-submitted: #392516;
  --color-signal: var(--color-lamplight-text);
  --color-on-signal: var(--color-surface);
}
```

Index changes the underlying lamplight and surface values with the theme. For a Night-only override, use `:root.dark` after the base block. Check text and backgrounds in pairs in both themes, including hover, focus and selected states. Remove the two signal declarations to restore the default sage accents.

Use the [token roles below](#theme-and-color) in components. For a new brand color, define it once in the project stylesheet and extend the [style test](./tests/styles.test.mjs) for that specific token. It currently permits literal colors only for the two submitted-date variables. Keep layout changes in the journal's component classes and `@layer components`.

### Choose your fonts

The [root layout](./src/app/layout.tsx) assigns Instrument Serif to `--font-display`, Instrument Sans to `--font-sans` and Fragment Mono to `--font-mono`. Index ships no fonts. Prompts, saved captions and the floating editor all use `--font-annotation`.

- **Default for a fresh copy** — [Caveat](https://fonts.google.com/specimen/Caveat) by Impallari Type. Change the Google font and its credit in [handwriting.ts](./src/app/handwriting.ts) to use another family. Keep the CSS variable name.
- **With a Naturalist web license** — For local development, place the licensed WOFF2 at `src/app/fonts/Naturalist-Regular.woff2` before starting Next.js. Restart after adding or removing it. For Vercel, follow [the private storage instructions](./docs/setup.md#optional-licensed-font). Use a license that covers the destination website. See [Typeheist’s webfont terms](https://typeheist.co/docs/eula.pdf#page=2).

[Next.js configuration](./next.config.ts) selects [the Naturalist loader](./src/app/naturalist.ts) only when the file exists at build time. The footer credits follow the active font. The screenshots show the licensed version. Keep third-party font files out of Git, the Index package and public storage buckets.

### Prompts and local time

The initial schedule covers December 28, 2026 through December 31, 2027. In Supabase, open **Table Editor → public → prompts**. Edit the subject for an unused future date or add a new row with a unique `day` and a `subject` of 1–500 characters. For example, this SQL adds a future prompt without overwriting an existing date.

```sql
insert into public.prompts (day, subject)
values (drawn.today() + 1, 'Draw the view from your window')
on conflict (day) do nothing;
```

If tomorrow already has a prompt, the example leaves it unchanged. The app hides future subjects, protects prompts linked to published entries and offers a custom subject on unscheduled days. Manage the drawing tools from **Profile → Manage Tools**.

The day rolls over at midnight in `Asia/Singapore`. For a different time zone, update `journalTimeZone` in [the journal module](./src/journal.ts), the footer city and the `SGT` label in [entry details](./src/components/entry-content.tsx). Use a new migration to update [`drawn.today()`](./supabase/migrations/202612290001_journal.sql) to the same IANA zone. Test both sides of midnight in a development project before changing a live journal.

### Check your changes

[Journal tests](./tests/journal.test.mjs) check the site name, links and font credits. They also use the logo as a JPEG upload fixture. If you change the brand or file type, update the expected copy and keep a valid JPEG fixture. Run `npm run lint && npm run build && npm test`. Check both themes on mobile and desktop, including a long caption, keyboard navigation, an upload and a saved entry.

## Using Index

- Load `@calebnjw/index/tailwind.css` after Tailwind. It supplies the shared token and component CSS, the Tailwind adapter and border-box sizing. Use the variables in both themes.
- Import React controls such as `Button`, `Chip`, `Badge`, `ThemeToggle` and `Dialog` from `@calebnjw/index`. The Next.js entry point `@calebnjw/index/next` provides `ButtonLink` and `EmbedGate`. Keep journal-specific compositions such as [tool tags](./src/components/tool-tags.tsx) in the app.
- Load the fonts with `next/font`. Use Naturalist when the project provides it and Caveat otherwise. The calendar colors, date layout, logo, prompts, captions and Singapore clock belong to this project.

## Updating the dependency (Index maintainers)

Only a shared design change requires a new release. Edit the shared tokens and controls in the Index repository, then pack a tagged release there. Copy its archive into `vendor/` and run `npm install ./vendor/calebnjw-index-<version>.tgz` here. Remove the old archive and update this guide's link. Commit the new archive and both npm manifests together after the checks pass. Never edit the installed files under `node_modules`.

## Theme and color

Night (Blue-Slate Dusk) is the default. The root layout applies a saved Day (Cool Chalk) choice before paint. The toggle saves `light` or `dark` under `theme` and syncs other tabs. Only Night shows the amber glow on the outer wrapper.

| Role | Tailwind utilities |
| --- | --- |
| Page and text | `bg-surface text-on-surface` |
| Secondary text | `text-on-surface-muted` |
| Frames, cards and wells | `border-hairline bg-surface-well` |
| Primary action | `bg-primary text-on-primary` |
| Active route, selected date and focus | `text-signal`, `border-signal`, `outline-signal` |
| Selected tools | `bg-signal text-on-signal` |
| Warm text | `text-lamplight-text` |
| Errors | `text-alert`, `border-alert` |

Use the theme-aware lamplight text token for readable amber in Day mode. Reserve bright amber for the Night glow and Night text.

## Journal layout and type

- Center the navbar, date strip and footer content within the [site width](#choose-the-site-width), including horizontal padding. Keep the background and dividers full width.
- Put the circular calendar logo and Instrument Serif title on the left of the navbar. Day or Night and Profile sit on the right. The brand links home. The active Profile link uses weight 600 and `aria-current="page"`.
- Keep the date strip in its own row, aligned to the header margins and 16px below it. Extend the bottom hairline to both edges of the viewport. Show three days on phones and a full week on larger screens.
- Keep Today inline after the arrows. In the three-day view, give all three icon buttons a 44 × 48px target and reduce the gaps to 4px below 360px. In the week view, keep the compact 36px buttons. Use 18px icons with “Back to today” as the calendar button’s accessible label and tooltip. Disable it on the current day to keep the row stable.
- Give date buttons 16px horizontal padding, reduced to 8px on phones under 375px and in the narrowest seven-day layout. Stack the weekday above the number when less than 56px remains inside the padding. A 24px yellow circle marks the number of each submitted day. The sage outline marks the selected date independently. Support both focus and hover for the calendar tooltip.
- Keep the daily prompt centered in the project’s handwriting font. When a custom subject is selected, the prompt fades into a floating text cursor in the same position and typeface. This is the only handwritten element in the view. Use Instrument Serif for other page and primary section headings, Instrument Sans for controls, card titles and prose, and Fragment Mono with tabular numbers for dates and metadata.
- On submitted days, center the entry between the date strip and the footer. Show the date above the drawing, then the handwritten caption and tool tags below. On desktop, let the drawing fill the remaining height without cropping it.
- Place Add tool first in both tool pickers. Keep the chips on one horizontally scrollable row at every screen size. Center the daily picker when it fits and the daily actions underneath. Wrap saved tool tags and center each row beneath the drawing. Align them left in Profile cards.
- Keep the Profile heading available to screen readers. Start the visible content with two equal-width actions. Stack them at full width on phones.
- Give each submission a tinted top row with a linked date and Edit action above a hairline. Omit post numbers. Use Instrument Sans for the follow rate and timestamps, with semibold Published and Edited labels and aligned, regular-weight values.
- Use the 28px handwriting font for saved and editable Profile captions. Open the editor with a floating caret at the end of the caption and a 16px gap before the prompt checkbox. Match the Editing badge to the 32px date control and give Save and Cancel equal dimensions.
- Set the city and time together in 12px Instrument Sans with tabular numbers at the left edge of the footer and keep About at the right. The header and footer have 16px vertical padding and one hairline each.
- Use Index's `.index-touch-row` in the header navigation and footer. Profile, the theme switcher and About each have a minimum 44 × 44 CSS pixel target that extends into the shell padding.

## Shared patterns

- Controls and images have fixed 3px corners. The logo and submitted day numbers are circular. Separate surfaces with hairlines and tonal changes. Avoid shadows and backdrop filters.
- Use `InputField` and `TextareaField` with `next/form`. Except for the floating prompt editor, text fields have 8px top padding, zero side and bottom padding, and a single underline. Use a 2px Signal underline for focus and Alert for invalid input. Draft forms keep their values until a successful save.
- Use `next/link` for navigation. Underline prose links with a 4px offset. Pair numbered index links with the right arrow. Use only line variants from `@remixicon/react`, sized at 14px for compact controls, 16px for labeled controls and 18px for standalone icon buttons.
- Frame drawings with `.index-frame` to reserve a tonal background during loading. Use `EmbedGate` for optional third-party scripts with a descriptive fallback. The journal itself has no third-party embeds. The inline theme initializer uses the request nonce and runs before paint.
- Preserve keyboard focus, reduced motion and the documented exceptions for dynamic tooltip and drag positions. Run `npm run lint && npm run build && npm test` to check the implementation.

The HTML in `screens` is historical reference material excluded from deployment.
