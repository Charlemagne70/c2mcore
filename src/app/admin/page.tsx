import { notFound } from "next/navigation";
import { Card, PageTitle, StatTile, td, th, trow } from "@/components/ui";
import { prisma } from "@/lib/db";
import { effectiveTier, getCurrentUser } from "@/lib/auth/session";
import { formatDate, formatDateTime } from "@/lib/format";
import { setTierAction } from "./actions";

export const metadata = { title: "Administration" };

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await getCurrentUser();
  if (!me?.isAdmin) notFound();
  const q = ((await searchParams).q ?? "").trim().slice(0, 64);
  const [users, total, premium] = await Promise.all([
    prisma.user.findMany({
      where: q ? { OR: [{ username: { contains: q, mode: "insensitive" } }, { discordId: q }] } : {},
      orderBy: { lastLoginAt: "desc" },
      take: 100,
      include: { _count: { select: { apiKeys: { where: { revokedAt: null } } } } },
    }),
    prisma.user.count(),
    prisma.user.count({ where: { tier: "PREMIUM", OR: [{ premiumUntil: null }, { premiumUntil: { gt: new Date() } }] } }),
  ]);

  return (
    <div className="space-y-6">
      <PageTitle kicker="Administration" title="Utilisateurs" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Comptes" value={total} />
        <StatTile label="Premium actifs" value={premium} />
      </div>
      <form className="flex gap-2">
        <input name="q" defaultValue={q} placeholder="Pseudo ou ID Discord" className="h-10 w-72 rounded-lg border border-line bg-bg/70 px-3 text-sm" />
        <button className="h-10 rounded-lg border border-gold px-4 text-sm text-gold">Chercher</button>
      </form>
      <Card>
        <table className="w-full text-sm">
          <thead><tr><th className={th}>Utilisateur</th><th className={th}>Niveau</th><th className={th}>Dernière connexion</th><th className={th}>Clés</th><th className={th}>Changer</th></tr></thead>
          <tbody>
            {users.map((u) => {
              const tier = effectiveTier(u);
              return (
                <tr key={u.id} className={trow}>
                  <td className={td}>{u.username}<div className="font-mono text-xs text-dim">{u.discordId}</div></td>
                  <td className={td}>
                    {tier === "PREMIUM" ? <span className="text-gold">Premium</span> : "Gratuit"}
                    {tier === "PREMIUM" && u.premiumUntil && <div className="text-xs text-dim">→ {formatDate(u.premiumUntil)}</div>}
                  </td>
                  <td className={`${td} text-dim`}>{formatDateTime(u.lastLoginAt)}</td>
                  <td className={`${td} num`}>{u._count.apiKeys}</td>
                  <td className={td}>
                    <form action={setTierAction} className="flex flex-wrap items-center gap-2">
                      <input type="hidden" name="user" value={u.id} />
                      <select name="tier" defaultValue={tier} className="h-8 rounded border border-line bg-bg px-2">
                        <option value="FREE">Gratuit</option>
                        <option value="PREMIUM">Premium</option>
                      </select>
                      <input name="days" type="number" min={0} max={3650} placeholder="jours" className="h-8 w-20 rounded border border-line bg-bg px-2" />
                      <button className="h-8 rounded border border-gold px-3 text-gold">OK</button>
                    </form>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-dim">Jours vide ou 0 : Premium sans échéance.</p>
      </Card>
    </div>
  );
}
