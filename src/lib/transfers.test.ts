import { describe, expect, it } from "vitest";
import { netTransfers } from "./transfers";

const t = (playerId: string, from: number, to: number, iso: string) => ({ id: `${playerId}${iso}`, playerId, fromKingdomId: from, toKingdomId: to, detectedAt: new Date(iso) });

describe("netTransfers", () => {
  it("supprime un aller-retour rapproché", () => {
    const rows = [t("a", 852, 905, "2026-12-12T04:19:30Z"), t("a", 905, 852, "2026-12-12T04:19:00Z"), t("b", 1, 2, "2026-12-12T03:00:00Z")];
    expect(netTransfers(rows).map((r) => r.playerId)).toEqual(["b"]);
  });
  it("garde le mouvement net d'une chaîne", () => {
    const rows = [t("a", 2, 3, "2026-12-12T05:00:00Z"), t("a", 1, 2, "2026-12-12T04:00:00Z")];
    expect(netTransfers(rows)).toMatchObject([{ fromKingdomId: 1, toKingdomId: 3, detectedAt: new Date("2026-12-12T05:00:00Z") }]);
  });
  it("ne fusionne pas des transferts éloignés", () => {
    const rows = [t("a", 2, 1, "2026-12-12T05:00:00Z"), t("a", 1, 2, "2026-11-01T04:00:00Z")];
    expect(netTransfers(rows)).toHaveLength(2);
  });
});
