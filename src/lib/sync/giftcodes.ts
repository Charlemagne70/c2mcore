import { prisma } from "@/lib/db";
import { fetchGiftcodeFeed, type FeedCode } from "@/lib/sources/giftcode-feed";

/**
 * Aligne la table des codes sur la liste publique : nouveaux codes ajoutés,
 * récompenses/expiration complétées, codes « feed » disparus désactivés.
 * Les codes ajoutés à la main par un admin ne sont jamais désactivés ici.
 */
export async function saveGiftcodes(codes: FeedCode[], now = new Date()) {
  let added = 0;
  for (const c of codes) {
    const existing = await prisma.giftCode.findUnique({ where: { code: c.code } });
    if (!existing) added++;
    await prisma.giftCode.upsert({
      where: { code: c.code },
      create: { code: c.code, rewards: c.rewards, expiresAt: c.expiresAt, active: true, source: "feed", seenAt: now, createdAt: c.addedAt ?? now },
      update: {
        active: true,
        seenAt: now,
        ...(c.rewards && !existing?.rewards ? { rewards: c.rewards } : {}),
        ...(c.expiresAt ? { expiresAt: c.expiresAt } : {}),
      },
    });
  }
  // Une liste vide = page cassée ou en maintenance : on ne désactive rien.
  const retired = codes.length
    ? (await prisma.giftCode.updateMany({ where: { source: "feed", active: true, code: { notIn: codes.map((c) => c.code) } }, data: { active: false } })).count
    : 0;
  return { listed: codes.length, added, retired };
}

export async function runGiftcodes() {
  return saveGiftcodes(await fetchGiftcodeFeed());
}
