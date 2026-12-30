import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import colors from "tailwindcss/colors";
import config from "../tailwind.config.js";

const palette = config.theme.extend.colors;
const sheet = readFileSync("src/app/lit-window.css", "utf8");
const utilities =
  /\b(?:accent|bg|border(?:-[xytrblse])?|caret|decoration|divide|fill|from|outline|ring(?:-offset)?|shadow|stroke|text|to|via)-([\w-]+)/g;
const literal =
  /#[\da-f]{3,4}\b|#[\da-f]{6}(?:[\da-f]{2})?\b|\b(?:rgba?|hsla?|hwb|(?:ok)?l(?:ab|ch)|color)\(/i;

test("Tailwind resolves each Lit Window color in both themes", () => {
  const light = sheet.match(/:root\s*\{([^}]+)\}/)[1];
  const dark = sheet.match(/\.dark\s*\{([^}]+)\}/)[1];
  for (const [name, value] of Object.entries(palette)) {
    assert.equal(value, `var(--color-${name})`);
    for (const theme of [light, dark]) {
      assert.ok(theme.includes(`--color-${name}:`), name);
    }
  }
  assert.match(light, /--color-lamplight-text: #8F4709/i);
  assert.match(dark, /--color-lamplight-text: #F2A93B/i);
  assert.match(light, /--radius-control: 3px/);
  assert.match(light, /--radius-image: 3px/);
});

test("UI colors and controls use Lit Window tokens", () => {
  const errors = [];
  for (const file of readdirSync("src", { recursive: true })) {
    if (!/\.(?:tsx?|css)$/.test(file)) continue;
    const source = readFileSync("src/" + file, "utf8");
    source.split("\n").forEach((line, index) => {
      const report = (value) => errors.push(`${file}:${index + 1} ${value}`);
      const raw = line.match(literal);
      if (raw && file !== "app/lit-window.css") report(raw[0]);
      const shape = line.match(
        /\b(?:rounded-(?!control|image|dot|none)|shadow-|backdrop-blur)\S*/,
      );
      if (shape) report(shape[0]);
      for (const [utility, value] of line.matchAll(utilities)) {
        const [theme, shade] = value.split("-");
        if (
          ["dark", "light", "black", "white"].includes(theme) ||
          (typeof colors[theme] === "object" && /^\d+$/.test(shade)) ||
          (/^(?:on-|surface|primary|signal|hairline|alert|lamplight)/.test(
            value,
          ) &&
            !Object.hasOwn(palette, value))
        )
          report(utility);
      }
    });
  }
  assert.deepEqual(errors, [], errors.join("\n"));
});
