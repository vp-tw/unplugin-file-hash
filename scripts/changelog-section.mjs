// Prints the CHANGELOG section for one version, for use as GitHub release
// notes. Exits non-zero when the version has no section, so a release is never
// published with empty or wrong notes.
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const version = process.argv[2];
if (version === undefined || version.length === 0) {
  console.error("Usage: node scripts/changelog-section.mjs <version>");
  process.exit(1);
}

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const changelog = readFileSync(join(packageRoot, "CHANGELOG.md"), "utf8");

const lines = changelog.split("\n");
const start = lines.findIndex((line) => line.trim() === `## ${version}`);
if (start < 0) {
  console.error(`CHANGELOG.md has no section for ${version}`);
  process.exit(1);
}

const rest = lines.slice(start + 1);
const end = rest.findIndex((line) => line.startsWith("## "));
const section = (end < 0 ? rest : rest.slice(0, end)).join("\n").trim();
if (section.length === 0) {
  console.error(`The CHANGELOG.md section for ${version} is empty`);
  process.exit(1);
}

process.stdout.write(`${section}\n`);
