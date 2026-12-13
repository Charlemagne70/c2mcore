// Relève les textes à traduire (t("…") et msg("…")) dans src/ et met à jour
// src/i18n/keys.json ; affiche ensuite les traductions manquantes par langue.
// Usage : node scripts/i18n-extract.mjs [--missing <langue>]  (liste JSON des textes manquants)
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("../src/", import.meta.url).pathname;
const files = [];
(function walk(d) {
  for (const f of readdirSync(d)) {
    const p = join(d, f);
    if (statSync(p).isDirectory()) { if (f !== "generated" && f !== "__fixtures__") walk(p); }
    else if (/\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f)) files.push(p);
  }
})(ROOT);

const RE = /\b(t|tr|msg)\(\s*("(?:[^"\\\n]|\\.)*")/g;
const all = new Set();
const client = new Set();
for (const f of files) {
  const src = readFileSync(f, "utf8");
  const isClient = /^\s*["']use client["']/.test(src);
  for (const m of src.matchAll(RE)) {
    const key = JSON.parse(m[2]);
    all.add(key);
    if (isClient || m[1] === "msg") client.add(key);
  }
}
const sorted = (s) => [...s].sort((a, b) => a.localeCompare(b, "fr"));
writeFileSync(join(ROOT, "i18n/keys.json"), JSON.stringify({ all: sorted(all), client: sorted(client) }, null, 1) + "\n");

const LOCALES = ["en", "es", "pt", "de", "it", "zh", "ko", "ja"];
const want = process.argv.indexOf("--missing");
if (want > 0) {
  const loc = process.argv[want + 1];
  const dict = JSON.parse(readFileSync(join(ROOT, `i18n/messages/${loc}.json`), "utf8"));
  console.log(JSON.stringify(sorted(all).filter((k) => !(k in dict)), null, 1));
} else {
  console.log(`${all.size} textes (${client.size} côté navigateur)`);
  for (const l of LOCALES) {
    const dict = JSON.parse(readFileSync(join(ROOT, `i18n/messages/${l}.json`), "utf8"));
    const missing = [...all].filter((k) => !(k in dict)).length;
    const unused = Object.keys(dict).filter((k) => !all.has(k)).length;
    console.log(`${l}: ${missing} manquants${unused ? `, ${unused} inutilisés` : ""}`);
  }
}
