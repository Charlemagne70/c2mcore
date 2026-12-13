import Link from "next/link";
import { Card, Empty } from "@/components/ui";
import { formatCount, formatDateTime } from "@/lib/format";
import { IslandImage } from "./island-image";
import { getT } from "@/i18n/server";
import { BONUS_GROUPS, bonusGroup, bonusLabel, formatBonus, readBonuses } from "@/lib/island";

export interface IslandData {
  likes: number;
  prosperity: number;
  bonuses: unknown;
  placedObjects: number | null;
  capturedAt: Date;
  imageHash: string | null;
  renderedAt: Date | null;
}

/** Île d'un joueur : likes, prospérité, place dans le royaume et bonus groupés. */
export async function IslandCard({ id, nickname, island, kingdomId, rank, checkedAt, renderStale = false }: {
  /** Image absente ou de plus de 24 h : un rendu à jour sera demandé à l'ouverture de l'onglet. */
  renderStale?: boolean;
  id: string;
  nickname: string;
  island: IslandData | null;
  kingdomId: number;
  rank: { rank: number; total: number } | null;
  checkedAt: Date | null;
}) {
  const { t, tag } = await getT();
  if (!island) {
    return (
      <Card title={t("Île")}>
        <Empty>{checkedAt ? t("Aucune île relevée pour ce joueur.") : t("Île pas encore relevée : elle le sera à l'ouverture de la fiche ou par la synchro de fond.")}</Empty>
      </Card>
    );
  }
  const bonuses = readBonuses(island.bonuses);
  return (
    <Card
      title={t("Île")}
      action={<Link href={`/islands?kid=${kingdomId}`} className="text-xs font-semibold text-gold hover:underline">{t("Classement du royaume →")}</Link>}
    >
      <IslandImage
        id={id}
        nickname={nickname}
        hash={island.imageHash}
        renderedLabel={island.renderedAt ? formatDateTime(island.renderedAt, tag) : null}
        stale={renderStale}
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label={t("Prospérité")} value={formatCount(island.prosperity, tag)} />
        <Stat label={t("Likes")} value={`♥ ${formatCount(island.likes, tag)}`} />
        {rank && rank.total > 1 && (
          <Stat label={t("Royaume #{id}", { id: kingdomId })} value={`#${rank.rank}`} hint={t("sur {n} îles relevées", { n: formatCount(rank.total, tag) })} />
        )}
      </div>

      {bonuses.length > 0 ? (
        <div className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-2">
          {BONUS_GROUPS.map((g) => {
            const list = bonuses.filter((b) => bonusGroup(b.id) === g.key);
            if (!list.length) return null;
            return (
              <section key={g.key}>
                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-dim">{t(g.label)}</h3>
                <dl className="divide-y divide-line/50 text-sm">
                  {list.map((b) => (
                    <div key={b.id} className="flex items-baseline justify-between gap-3 py-1.5">
                      <dt className="min-w-0 text-ink/90">{t(bonusLabel(b))}</dt>
                      <dd className="num shrink-0 font-semibold text-gold">{formatBonus(b, tag)}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            );
          })}
        </div>
      ) : (
        <p className="mt-5 text-sm text-dim">{t("Aucun bonus relevé sur cette île.")}</p>
      )}

      <p className="mt-5 text-xs text-dim">
        {t("Relevée le {date}", { date: formatDateTime(island.capturedAt, tag) })}
        {island.placedObjects != null && <> · {t("{n} objets posés", { n: formatCount(island.placedObjects, tag) })}</>}
      </p>
    </Card>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-line bg-elev/60 px-4 py-3">
      <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-dim">{label}</div>
      <div className="num mt-1 text-xl font-bold text-ink">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-dim">{hint}</div>}
    </div>
  );
}
