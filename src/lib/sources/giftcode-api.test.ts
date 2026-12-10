import { describe, expect, it } from "vitest";
import { classifyRedeem, signParams } from "./giftcode-api";

describe("signParams", () => {
  it("signe les paramètres triés par clé", () => {
    const a = signParams({ time: 1, fid: "42" }, "s");
    const b = signParams({ fid: "42", time: 1 }, "s");
    expect(a.sign).toBe(b.sign);
    expect(a.sign).toMatch(/^[0-9a-f]{32}$/);
  });
});

describe("classifyRedeem", () => {
  it("reconnaît les réponses courantes", () => {
    expect(classifyRedeem("SUCCESS", 0)).toBe("SUCCESS");
    expect(classifyRedeem("RECEIVED.", 1)).toBe("ALREADY_REDEEMED");
    expect(classifyRedeem("TIME ERROR.", 1)).toBe("EXPIRED");
    expect(classifyRedeem("CDK NOT FOUND.", 1)).toBe("INVALID");
    expect(classifyRedeem("weird", 1)).toBe("ERROR");
  });
});
