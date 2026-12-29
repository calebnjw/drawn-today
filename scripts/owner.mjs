import { randomBytes, scryptSync } from "node:crypto";
import { mkdirSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";

const email = process.argv[2]?.trim().toLowerCase();
if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error(
    "Run npm run owner -- your@email.com to set or reset the owner password.",
  );
  process.exit(1);
}
const dir = process.env.JOURNAL_DIR || ".drawn-today";
mkdirSync(dir, { recursive: true, mode: 0o700 });
const password = randomBytes(18).toString("base64url");
const salt = randomBytes(16).toString("hex");
const hash = scryptSync(password, salt, 64).toString("hex");
const tmp = join(dir, salt + ".tmp");
writeFileSync(tmp, JSON.stringify({ email, salt, hash }), { mode: 0o600 });
renameSync(tmp, join(dir, "owner.json"));
console.log("Save the new owner password in your password manager:", password);
