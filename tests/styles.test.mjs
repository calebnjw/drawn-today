import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import colors from "tailwindcss/colors";
import config from "../tailwind.config.js";

const palette = config.theme.extend.colors;
const utilities =
  /\b(?:accent|bg|border(?:-[xytrblse])?|caret|decoration|divide|fill|from|outline|ring(?:-offset)?|shadow|stroke|text|to|via)-([\w-]+)/g;
const literal =
  /#[\da-f]{3,4}\b|#[\da-f]{6}(?:[\da-f]{2})?\b|\b(?:rgba?|hsla?|hwb|(?:ok)?l(?:ab|ch)|color)\(/i;

test("UI colors use defined light and dark tokens", () => {
  const errors = [];
  for (const file of readdirSync("src", { recursive: true })) {
    if (!/\.(?:tsx?|css)$/.test(file)) continue;
    const source = readFileSync("src/" + file, "utf8");
    source.split("\n").forEach((line, index) => {
      const report = (value) => errors.push(`${file}:${index + 1} ${value}`);
      const raw = line.match(literal);
      if (raw) report(raw[0]);
      for (const [utility, value] of line.matchAll(utilities)) {
        const [theme, ...parts] = value.split("-");
        if (Object.hasOwn(palette, theme)) {
          if (!Object.hasOwn(palette[theme], parts.join("-"))) report(utility);
        } else if (
          value === "black" ||
          value === "white" ||
          (typeof colors[theme] === "object" && /^\d+$/.test(parts[0]))
        )
          report(utility);
      }
    });
  }
  assert.deepEqual(
    errors,
    [],
    "Use the project palette:\n" + errors.join("\n"),
  );
});
