# Drawn Today · Archival Studio

Use flat surfaces, 1px hairlines and tonal steps to separate controls and cards. Reserve a 2px primary border for the selected day. The borderless header is 56px tall on desktop. On smaller screens the date strip moves to its own row.

The [Tailwind config](./tailwind.config.js) defines the light and dark palettes. Pair light utilities with their `dark:` variants. The [global stylesheet](./src/app/globals.css) loads the config and defines shared typography, fields, cards and keyboard focus styles.

## Dark palette

| Role | Fill | Ink |
| --- | --- | --- |
| Background, surface, surface dim | `#101416` | `#E0E3E5` |
| Surface container lowest · inputs, wells, secondary buttons | `#0B0F11` | `#E0E3E5` |
| Surface container low · cards, chips, days, empty state | `#181C1E` | `#E0E3E5` |
| Surface container · disabled navigation | `#1C2022` | `#E0E3E5` |
| Surface container high · hover and selected day | `#272B2D` | `#E0E3E5` |
| Surface container highest | `#313538` | `#E0E3E5` |
| Surface bright | `#363A3C` | `#E0E3E5` |
| Primary · selected tools and submit | `#80D1F3` | `#003545` |
| Primary container · submit hover | `#007190` | `#CAEDFF` |
| Secondary · upload hover | `#B5DECC` | `#10372B` |
| Secondary container · upload | `#32574A` | `#C8F2DF` |
| Tertiary · submitted dates and Cover | `#FFDD00` | `#2D2500` |
| Tertiary container · counts and Editing | `#6D5E00` | `#FFF3A3` |
| Error · remove hover | `#FFB4AB` | `#690005` |
| Error container | `#93000A` | `#FFDAD6` |
| Inverse surface · slide counter | `#E0E3E5` | `#2D3133` |

Use muted ink `#BEC8CE` for helper text and weekday labels, outline variant `#3F484D` for hairlines, and outline `#899297` for hover borders, dashed borders and focus rings. Inverse primary is `#007190`.

The calendar tooltip uses a dark `#181C1E` surface, a light `#BEC8CE` hairline, `#E0E3E5` prompt text and a sky teal `#80D1F3` tools line. Keep the same styling for pointer hover and keyboard focus.

## Theme controls

The root `dark` class follows the system color scheme until the user selects a theme. The button immediately left of Profile shows Moon Clear to switch to dark mode and Sun to switch to light mode. Save the selection as `light` or `dark` under the `theme` key in local storage.
