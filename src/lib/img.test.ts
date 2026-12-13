import { describe, expect, it } from "vitest";
import { img, proxiedPath } from "./img";

describe("img", () => {
  it("réécrit les icônes du CDN du jeu", () => {
    expect(img("https://mightpulse.com/assets/icons/hero_headpic_50034.png")).toBe("/img/assets/icons/hero_headpic_50034.png");
    expect(img("https://mightpulse.com/static/charms/222.webp")).toBe("/img/static/charms/222.webp");
  });
  it("laisse les autres URLs intactes", () => {
    expect(img("https://jeabslist.com/avatars/a.png")).toBe("https://jeabslist.com/avatars/a.png");
    expect(img(null)).toBeNull();
    expect(img("")).toBeNull();
  });
  it("refuse les chemins hors liste", () => {
    expect(proxiedPath("assets/icons/../../etc/passwd")).toBeNull();
    expect(proxiedPath("api/v1/players")).toBeNull();
    expect(proxiedPath("assets/icons/x.svg")).toBeNull();
  });
});
