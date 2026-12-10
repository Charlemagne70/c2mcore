import { describe, expect, it } from "vitest";
import { readApiKey } from "./apikey";
import { effectiveTier } from "./session";
import { safeNext } from "./urls";
import { hitMinute } from "@/lib/ratelimit";

describe("effectiveTier", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  it("Premium sans échéance ou non échu", () => {
    expect(effectiveTier({ tier: "PREMIUM", premiumUntil: null }, now)).toBe("PREMIUM");
    expect(effectiveTier({ tier: "PREMIUM", premiumUntil: new Date("2027-01-01") }, now)).toBe("PREMIUM");
  });
  it("Premium échu ou Gratuit -> FREE", () => {
    expect(effectiveTier({ tier: "PREMIUM", premiumUntil: new Date("2026-12-01") }, now)).toBe("FREE");
    expect(effectiveTier({ tier: "FREE", premiumUntil: null }, now)).toBe("FREE");
  });
});

describe("safeNext", () => {
  it("garde les chemins internes, refuse les redirections externes", () => {
    expect(safeNext("/kvk/predict?a=1&b=2")).toBe("/kvk/predict?a=1&b=2");
    expect(safeNext("//evil.example")).toBe("/account");
    expect(safeNext("https://evil.example")).toBe("/account");
    expect(safeNext("/\\evil")).toBe("/account");
    expect(safeNext(null)).toBe("/account");
  });
});

describe("readApiKey", () => {
  const key = "c2m_" + "a".repeat(43);
  it("lit Bearer, X-API-Key et ?key=", () => {
    expect(readApiKey(new Request("http://x/api", { headers: { authorization: `Bearer ${key}` } }))).toBe(key);
    expect(readApiKey(new Request("http://x/api", { headers: { "x-api-key": key } }))).toBe(key);
    expect(readApiKey(new Request(`http://x/api?key=${key}`))).toBe(key);
  });
  it("ignore les formats invalides", () => {
    expect(readApiKey(new Request("http://x/api", { headers: { authorization: "Bearer c2m_court" } }))).toBeNull();
    expect(readApiKey(new Request("http://x/api"))).toBeNull();
  });
});

describe("hitMinute", () => {
  it("bloque au-delà de la limite puis libère après une minute", () => {
    const t0 = 1_000_000_000_000;
    for (let i = 0; i < 3; i++) expect(hitMinute("t:1", 3, t0 + i)).toBe(true);
    expect(hitMinute("t:1", 3, t0 + 10)).toBe(false);
    expect(hitMinute("t:1", 3, t0 + 61_000)).toBe(true);
    expect(hitMinute("t:2", 3, t0 + 10)).toBe(true); // autre appelant
  });
});
