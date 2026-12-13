import Link from "next/link";
import { notFound } from "next/navigation";
import { KingdomMap } from "@/components/kingdom-map";
import { Card, PageTitle } from "@/components/ui";
import { prisma } from "@/lib/db";
import { getT } from "@/i18n/server";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { t } = await getT();
  return { title: t("Carte du royaume #{id}", { id }) };
}

export default async function KingdomMapPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ x?: string; y?: string; p?: string }>;
}) {
  const id = Number((await params).id);
  const { t } = await getT();
  // Lien « trouver le joueur » : ?x=733&y=636&p=Pseudo
  const q = await searchParams;
  const tx = Number(q.x);
  const ty = Number(q.y);
  const target = Number.isInteger(tx) && Number.isInteger(ty) && tx >= 0 && ty >= 0 ? { x: tx, y: ty, label: (q.p ?? t("Joueur")).slice(0, 40) } : null;
  if (!Number.isInteger(id)) notFound();
  const kingdom = await prisma.kingdom.findUnique({ where: { id }, select: { id: true, name: true } });
  if (!kingdom) notFound();
  return (
    <div className="space-y-6">
      <PageTitle kicker={t("Carte live")} title={<>{t("Royaume")} <span className="text-gold">#{id}</span>{kingdom.name && <span className="text-dim"> · {kingdom.name}</span>}</>}>
        {t("Territoires des alliances, QG, mines, villes repérées, bâtiments stratégiques et avant-postes.")}{" "}
        <Link href={`/kingdoms/${id}`} className="text-gold hover:underline">{t("← Fiche du royaume")}</Link>
      </PageTitle>
      <Card>
        <KingdomMap kid={id} target={target} />
      </Card>
    </div>
  );
}
