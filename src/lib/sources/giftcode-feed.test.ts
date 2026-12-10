import { describe, expect, it } from "vitest";
import { parseGiftcodeFeed } from "./giftcode-feed";

// Structure de la page publique (texte réduit), relevée le 10/12/2026.
const SAMPLE = `<html><body><script>var x = "VIP999 Listed active";</script>
<p>Active codes right now: NEWCODE1 , FORTHEKINGDOM , VIP777 .</p>
<div><span>NEWCODE1</span> <span>new</span> <span>Listed active</span> <span>Added Dec 10, 2026</span> <span>Expires Unknown</span>
<button>Copy</button><button>Redeem</button><h4>Rewards</h4><p>Not confirmed yet</p><small>Tested ✓</small></div>
<div><span>FORTHEKINGDOM</span> <span>Listed active</span> <span>Added Nov 5, 2026</span> <span>Expires Unknown</span>
<button>Copy</button><button>Redeem</button><h4>Rewards</h4><i>1 hr</i> <i>10</i> <p>10× 1h General Speedup, 666 Gems</p><small>Tested ✓</small></div>
<div><span>VIP777</span> <span>Listed active</span> <span>Added Apr 30, 2026</span> <span>Expires Dec 31, 2026</span>
<button>Copy</button><button>Redeem</button><h4>Rewards</h4><p>200 Gems, Gold Keys</p><small>Tested ✓</small></div>
<h3>Player IDs</h3></body></html>`;

describe("parseGiftcodeFeed", () => {
  it("lit les cartes de codes actifs, récompenses et expiration", () => {
    const codes = parseGiftcodeFeed(SAMPLE);
    expect(codes.map((c) => c.code)).toEqual(["NEWCODE1", "FORTHEKINGDOM", "VIP777"]);
    expect(codes[0].rewards).toBeNull();
    expect(codes[1].rewards).toBe("10× 1h General Speedup, 666 Gems");
    expect(codes[2].expiresAt?.toISOString()).toBe("2026-12-31T23:59:59.000Z");
    expect(codes[2].addedAt?.toISOString().slice(0, 10)).toBe("2026-04-30");
  });

  it("ignore le texte des scripts et se rabat sur la phrase d'en-tête", () => {
    const codes = parseGiftcodeFeed(`<p>Active codes right now: ABCD12 , ZZTOP9 .</p><script>VIP999</script>`);
    expect(codes.map((c) => c.code)).toEqual(["ABCD12", "ZZTOP9"]);
  });

  it("ne renvoie rien sur une page sans codes", () => {
    expect(parseGiftcodeFeed("<p>Maintenance</p>")).toEqual([]);
  });
});
