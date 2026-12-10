/**
 * Liste publique des codes cadeaux Kingshot.
 *
 * Ni MightPulse ni Jeabslist ne publient les codes, et l'éditeur n'a pas d'API
 * de liste : on lit la page publique d'un site communautaire qui les vérifie
 * (kingshotmastery.com, robots.txt ouvert), au plus toutes les 3 h, avec un
 * User-Agent honnête et une attribution sur la page des codes. L'URL se change
 * par GIFTCODE_FEED_URL si la page déménage.
 */

export interface FeedCode {
  code: string;
  rewards: string | null;
  expiresAt: Date | null;
  addedAt: Date | null;
}

export const GIFTCODE_FEED_URL = process.env.GIFTCODE_FEED_URL || "https://kingshotmastery.com/gift-codes";
export const GIFTCODE_FEED_NAME = "Kingshot Mastery";

const MONTHS: Record<string, number> = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };

function parseDay(s: string | undefined): Date | null {
  const m = s?.match(/^([A-Z][a-z]{2}) (\d{1,2}), (\d{4})$/);
  if (!m || MONTHS[m[1]] == null) return null;
  return new Date(Date.UTC(Number(m[3]), MONTHS[m[1]], Number(m[2]), 23, 59, 59));
}

/** Texte visible d'une page HTML, espaces normalisés. */
export function pageText(html: string): string {
  return html
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ");
}

const DAY = String.raw`[A-Z][a-z]{2} \d{1,2}, \d{4}`;
const CARD = new RegExp(
  String.raw`\b([A-Za-z0-9]{4,24})(?: new)? Listed active Added (${DAY}) Expires (Unknown|${DAY}) Copy Redeem Rewards (.*?) (?=Tested|Copy|Listed|Player IDs|$)`,
  "g",
);

/** Codes listés comme actifs sur la page. */
export function parseGiftcodeFeed(html: string): FeedCode[] {
  const text = pageText(html);
  const out = new Map<string, FeedCode>();
  for (const m of text.matchAll(CARD)) {
    const rewards = m[4].trim();
    out.set(m[1], {
      code: m[1],
      addedAt: parseDay(m[2]),
      expiresAt: parseDay(m[3]),
      rewards: !rewards || /not confirmed/i.test(rewards) ? null : rewards.replace(/^.*?(?=\d+ ?[×x]|\d+ [A-Z])/, "").slice(0, 300) || rewards.slice(0, 300),
    });
  }
  // Repli : la phrase d'en-tête « Active codes right now: A , B . »
  if (out.size === 0) {
    const head = text.match(/Active codes right now: (.*?)\s?\./);
    for (const c of head?.[1].split(/\s*,\s*/) ?? []) {
      if (/^[A-Za-z0-9]{4,24}$/.test(c)) out.set(c, { code: c, addedAt: null, expiresAt: null, rewards: null });
    }
  }
  return [...out.values()];
}

export async function fetchGiftcodeFeed(): Promise<FeedCode[]> {
  const res = await fetch(GIFTCODE_FEED_URL, {
    headers: { "user-agent": "C2MCore/1.0 (Kingshot community stats; gift code list)", accept: "text/html" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Liste de codes : HTTP ${res.status}`);
  return parseGiftcodeFeed(await res.text());
}
