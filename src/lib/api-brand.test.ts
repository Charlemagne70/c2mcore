import { describe, expect, it } from "vitest";
import { brand } from "./api";

describe("brand", () => {
  it("masque les sources dans les réponses publiques", () => {
    const out = brand({
      id: 265,
      jeabslistSyncedAt: "2026-12-13",
      snapshots: [{ source: "MIGHTPULSE", power: "1" }, { source: "JEABSLIST" }, { source: "MANUAL" }],
      hero: { iconUrl: "https://mightpulse.com/assets/icons/hero_headpic_50034.png" },
      avatarUrl: "https://jeabslist.com/assets/preset_avatars/1001.png",
    }) as Record<string, unknown>;
    expect(out).not.toHaveProperty("jeabslistSyncedAt");
    expect(JSON.stringify(out)).not.toMatch(/jeabslist|mightpulse/i);
    expect(out.snapshots).toEqual([{ source: "C2MCORE_API", power: "1" }, { source: "C2MCORE_API" }, { source: "MANUAL" }]);
    expect((out.hero as { iconUrl: string }).iconUrl).toMatch(/\/img\/assets\/icons\/hero_headpic_50034\.png$/);
  });
});
