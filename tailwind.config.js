/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        surface: "var(--color-surface)",
        "surface-well": "var(--color-surface-well)",
        "on-surface": "var(--color-on-surface)",
        "on-surface-muted": "var(--color-on-surface-muted)",
        hairline: "var(--color-hairline)",
        primary: "var(--color-primary)",
        "on-primary": "var(--color-on-primary)",
        signal: "var(--color-signal)",
        "on-signal": "var(--color-on-signal)",
        "lamplight-text": "var(--color-lamplight-text)",
        alert: "var(--color-alert)",
        "on-alert": "var(--color-on-alert)",
      },
      borderRadius: {
        control: "var(--radius-control)",
        image: "var(--radius-image)",
        dot: "var(--radius-dot)",
      },
    },
  },
};
