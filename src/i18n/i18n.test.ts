import { describe, expect, it } from "vitest";
import { LOCALES, matchLocale } from "./config";
import keys from "./keys.json";
import { MESSAGES } from "./messages";
import { makeT } from "./translate";

const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("i18n", () => {
  it("choisit la langue du navigateur", () => {
    expect(matchLocale("de-CH,de;q=0.9,en;q=0.8")).toBe("de");
    expect(matchLocale("nl-NL,en;q=0.5")).toBe("en");
    expect(matchLocale("pt-BR")).toBe("pt");
    expect(matchLocale("ru,nl")).toBe("fr");
    expect(matchLocale(null)).toBe("fr");
  });
  it("traduit et remplace les variables, sinon garde le français", () => {
    const t = makeT({ "il y a {n} h": "{n} h ago" });
    expect(t("il y a {n} h", { n: 3 })).toBe("3 h ago");
    expect(t("Texte inconnu {x}", { x: 1 })).toBe("Texte inconnu 1");
  });
  for (const loc of LOCALES.filter((l) => l !== "fr")) {
    it(`${loc} : mêmes variables que le français`, () => {
      for (const [k, v] of Object.entries(MESSAGES[loc])) expect([loc, k, vars(v)]).toEqual([loc, k, vars(k)]);
    });
    it(`${loc} : chaque texte du site est traduit`, () => {
      const missing = keys.all.filter((k) => !(k in MESSAGES[loc]));
      expect(missing).toEqual([]);
    });
  }
});
