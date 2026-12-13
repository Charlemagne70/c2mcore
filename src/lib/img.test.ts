import { describe, expect, it } from "vitest";
import { img, proxiedPath, proxiedSource } from "./img";

describe("img", () => {
  it("réécrit les icônes du CDN du jeu", () => {
    expect(img("https://mightpulse.com/assets/icons/hero_headpic_50034.png")).toBe("/img/assets/icons/hero_headpic_50034.png");
    expect(img("https://mightpulse.com/static/charms/222.webp")).toBe("/img/static/charms/222.webp");
  });
  it("réécrit les avatars de la source secondaire", () => {
    expect(img("https://jeabslist.com/avatars/a720a348b3cba4b3a169784960db33bf.png")).toBe("/img/jl/avatars/a720a348b3cba4b3a169784960db33bf.png");
    expect(img("https://jeabslist.com/assets/preset_avatars/1001.png")).toBe("/img/jl/assets/preset_avatars/1001.png");
    expect(proxiedSource("jl/assets/preset_avatars/1001.png")).toBe("https://jeabslist.com/assets/preset_avatars/1001.png");
    expect(proxiedSource("jl/../etc/passwd")).toBeNull();
  });
  it("laisse les autres URLs intactes", () => {
    expect(img("https://example.com/a.png")).toBe("https://example.com/a.png");
    expect(img(null)).toBeNull();
    expect(img("")).toBeNull();
  });
  it("refuse les chemins hors liste", () => {
    expect(proxiedPath("assets/icons/../../etc/passwd")).toBeNull();
    expect(proxiedPath("api/v1/players")).toBeNull();
    expect(proxiedPath("assets/icons/x.svg")).toBeNull();
  });
});
