# Drawn Today · Index

Drawn Today uses the private `@calebnjw/index` package. The [versioned archive](./vendor/calebnjw-index-0.2.0.tgz) and npm lockfile make the app installable without a separate source checkout or registry access for Index. Edit shared tokens, patterns and controls in the Index repository. Edit the journal's [styles](./src/app/globals.css), [font loading](./src/app/layout.tsx), [header](./src/components/header.tsx), [footer](./src/components/journal-footer.tsx) and page layouts here.

## Using Index

- Load `@calebnjw/index/tailwind.css` after Tailwind. It supplies the shared token and component CSS, the Tailwind adapter and border-box sizing. Use the variables in both themes.
- Import React controls such as `Button`, `Chip`, `Badge`, `ThemeToggle` and `Dialog` from `@calebnjw/index`. The Next.js entry point `@calebnjw/index/next` provides `ButtonLink` and `EmbedGate`. Keep journal-specific compositions such as [tool tags](./src/components/tool-tags.tsx) in the app.
- Supply the three Google font families and the local Naturalist font through `next/font`. Index prefers Naturalist for annotations and ships no font files. The calendar colors, date layout, logo, prompts, captions and Singapore clock belong to this project.

## Updating the dependency

Pack a new tagged release in the Index repository. Copy its archive into `vendor/` and run `npm install ./vendor/calebnjw-index-<version>.tgz` here. Remove the old archive and update this guide's link. Commit the new archive and both npm manifests together after the checks pass. Never edit the installed files under `node_modules`.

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

- Put the circular calendar logo and Instrument Serif title on the left of the navbar. Day or Night and Profile sit on the right. The brand links home. The active Profile link uses weight 600 and `aria-current="page"`.
- Keep the date strip in its own row, aligned to the header margins and 16px below it. Extend the bottom hairline to both edges of the viewport. Show three days on phones and a full week on larger screens.
- Keep Today inline after the date arrows at every width. Match their borderless 36px buttons and use the 18px calendar event icon with “Back to today” as its accessible label and tooltip. Disable it on the current day to keep the row stable.
- Give date buttons 16px horizontal padding, reduced to 8px on phones under 360px and in the narrowest seven-day layout. Stack the weekday above the number when less than 56px remains inside the padding. A 24px yellow circle marks the number of each submitted day. The sage outline marks the selected date independently. Support both focus and hover for the calendar tooltip.
- Keep the daily prompt centered in the bundled Naturalist font. When a custom subject is selected, the prompt fades into a floating text cursor in the same position and typeface. This is the only handwritten element in the view. Use Instrument Serif for other page and primary section headings, Instrument Sans for controls, card titles and prose, and Fragment Mono with tabular numbers for dates and metadata.
- On submitted days, center the entry between the date strip and the footer. Show the date above the drawing, then the Naturalist caption and tool tags below. On desktop, let the drawing fill the remaining height without cropping it.
- Place Add tool first in both tool pickers. Keep the chips on one horizontally scrollable row at every screen size. Center the daily picker when it fits and the daily actions underneath. Allow tool tags on saved entries to wrap.
- Keep the Profile heading available to screen readers. Start the visible content with two equal-width actions. Stack them at full width on phones.
- Give each submission a tinted top row with a linked date and Edit action above a hairline. Omit post numbers. Use Instrument Sans for the follow rate and timestamps, with semibold Published and Edited labels and aligned, regular-weight values.
- Use 28px Naturalist for saved and editable Profile captions. Open the editor with a floating caret at the end of the caption and a 16px gap before the prompt checkbox. Match the Editing badge to the 32px date control and give Save and Cancel equal dimensions.
- Set the city and time together in 12px Instrument Sans with tabular numbers at the left edge of the footer and keep About at the right. The header and footer have 16px vertical padding and one hairline each.
- Use Index's `.index-touch-row` in the header navigation and footer. Profile, the theme switcher and About each have a minimum 44 × 44 CSS pixel target that extends into the shell padding.

## Shared patterns

- Controls and images have fixed 3px corners. The logo and submitted day numbers are circular. Separate surfaces with hairlines and tonal changes. Avoid shadows and backdrop filters.
- Use `InputField` and `TextareaField` with `next/form`. Except for the floating prompt editor, text fields have 8px top padding, zero side and bottom padding, and a single underline. Use a 2px Signal underline for focus and Alert for invalid input. Draft forms keep their values until a successful save.
- Use `next/link` for navigation. Underline prose links with a 4px offset. Pair numbered index links with the right arrow. Use only line variants from `@remixicon/react`, sized at 14px for compact controls, 16px for labeled controls and 18px for standalone icon buttons.
- Frame drawings with `.index-frame` to reserve a tonal background during loading. Use `EmbedGate` for optional third-party scripts with a descriptive fallback. The journal itself has no third-party embeds. The inline theme initializer uses the request nonce and runs before paint.
- Preserve keyboard focus, reduced motion and the documented exceptions for dynamic tooltip and drag positions. Run `npm run lint && npm run build && npm test` to check the implementation.

The HTML in `screens` is historical reference material excluded from deployment.
