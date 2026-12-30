# Drawn Today · Archival Studio

Use flat surfaces, 1px hairlines and tonal steps to separate controls and cards. Reserve a 2px primary border for the selected day. The borderless header is 56px tall on desktop. On smaller screens the date strip moves to its own row.

The [Tailwind config](./tailwind.config.js) defines the light and dark palettes. Pair light utilities with their `dark:` variants. The [global stylesheet](./src/app/globals.css) loads the config and defines shared typography, fields, cards and keyboard focus styles.

## Palette roles

Use the palette names below with the appropriate theme prefix. Keep color values in the Tailwind config.

| Use | Dark fill | Dark ink |
| --- | --- | --- |
| Page | `surface` | `on-surface` |
| Inputs, wells, secondary buttons | `surface-container-lowest` | `on-surface` |
| Cards, chips, days, empty state | `surface-container-low` | `on-surface` |
| Disabled navigation | `surface-container` | `on-surface` |
| Hover and selected day in the date strip | `surface-container-high` | `on-surface` or `primary` |
| Selected tools, selected date in the picker, submit | `primary` | `on-primary` |
| Submit hover | `primary-container` | `on-primary-container` |
| Upload | `secondary-container` | `on-secondary-container` |
| Upload hover | `secondary` | `on-secondary` |
| Submitted dates and Cover | `tertiary` | `on-tertiary` |
| Counts and Editing | `tertiary-container` | `on-tertiary-container` |
| Remove hover | `error` | `on-error` |
| Slide counter | `inverse-surface` | `inverse-on-surface` |

Use `on-surface-variant` for helper text and weekday labels, `outline-variant` for hairlines, and `outline` for hover borders, dashed borders and dark focus rings. Fields use stronger borders when the user requests more contrast.

The calendar tooltip shows the saved subject, scheduled prompt or fallback message. Use the same styles for pointer hover and keyboard focus. In dark mode use `surface-container-low` with an `on-surface-variant` hairline and `on-surface` text.

## Shared controls

Start with [the UI components](./src/components/ui) and keep page layout in the calling feature. Use `.helper-text` for small muted copy. Preserve the shared keyboard focus indicator. The daily subject override shares the prompt’s type, centering and line height, including during the crossfade. Keep it borderless on pointer activation and autofocus.

Use classes for static styles. Document runtime positioning exceptions next to the affected code. Lint checks inline styles and the test suite checks color literals and palette utilities in `src`. The HTML in `screens` is reference material excluded from deployment.

## Theme controls

The root `dark` class follows the system color scheme until the user selects a theme. The button immediately left of Profile shows Moon Clear to switch to dark mode and Sun to switch to light mode. Save the selection as `light` or `dark` under the `theme` key in local storage.
