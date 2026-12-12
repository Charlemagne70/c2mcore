import { describe, expect, it } from "vitest";
import { matchPage, NAV_GROUPS } from "./nav";

describe("matchPage", () => {
  it("préfère la page la plus précise", () => {
    expect(matchPage("/kvk/predict")?.page.href).toBe("/kvk/predict");
    expect(matchPage("/kvk")?.page.href).toBe("/kvk");
    expect(matchPage("/compare/kingdoms")?.group.key).toBe("outils");
  });
  it("rattache les sous-pages à leur rubrique", () => {
    expect(matchPage("/kingdoms/265")?.group.key).toBe("classements");
    expect(matchPage("/players/1")).toBeNull();
  });
  it("chaque page n'apparaît qu'une fois", () => {
    const all = NAV_GROUPS.flatMap((g) => g.pages.map((p) => p.href));
    expect(new Set(all).size).toBe(all.length);
  });
});
