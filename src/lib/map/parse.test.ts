import { describe, expect, it } from "vitest";
import { parseMapReply } from "./parse";

const e = (type: string, x: number, y: number, extra = "") => `{"type":"${type}","x":${x},"y":${y},"footprint":1,"seen_at":"2026-12-09T20:47:31Z","alliance_id":7${extra}}`;

describe("parseMapReply", () => {
  it("lit une réponse complète", () => {
    const r = parseMapReply(JSON.parse(`{"kid":265,"bound":1200,"entities":[${e("alliance_hall", 6, 6)},${e("city", 4, 5, ',"name":"A\\u00a0b","town_hall_level":26')}]}`));
    expect(r.cut).toBe(false);
    expect(r.entities).toHaveLength(2);
    expect(r.entities[1].name).toBe("A b");
  });

  it("récupère les entités complètes d'un texte tronqué par Jeabslist", () => {
    const text = `{"kid":265,"bound":1200,"observed_at":"2026-12-09T20:47:31Z","stale":true,"entities":[${e("alliance_flag", 1, 2)},${e("alliance_flag", 3, 4, ',"alliance":"A{B}"')},{"type":"allian\n\n[Truncated: the answer was 555076 bytes]`;
    const r = parseMapReply({ content: [{ type: "text", text }] });
    expect(r.cut).toBe(true);
    expect(r.bound).toBe(1200);
    expect(r.stale).toBe(true);
    expect(r.entities.map((x) => [x.x, x.y])).toEqual([[1, 2], [3, 4]]);
    expect(r.entities[1].alliance).toBe("A{B}");
  });

  it("signale une erreur HTTP de l'outil", () => {
    expect(() => parseMapReply({ content: [{ type: "text", text: 'HTTP 400: {"error":"square_required"}' }] })).toThrow(/square_required/);
  });
});
