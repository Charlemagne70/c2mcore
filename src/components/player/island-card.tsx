import Link from "next/link";
import { Card, Empty } from "@/components/ui";
import { formatCount, formatDateTime } from "@/lib/format";
import { IslandImage } from "./island-image";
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
export function IslandCard({ id, nickname, island, kingdomId, rank, checkedAt, renderStale = false }: {
  /** Image absente ou de plus de 24 h : un rendu à jour sera demandé à l'ouverture de l'onglet. */
  renderStale?: boolean;
  id: string;
  nickname: string;
  island: IslandData | null;
  kingdomId: number;
  rank: { rank: number; total: number } | null;
  checkedAt: Date | null;
}) {
  if (!island) {
    return (
      <Card title="Île">
        <Empty>{checkedAt ? "Aucune île relevée pour ce joueur." : "Île pas encore relevée : elle le sera à l'ouverture de la fiche ou par la synchro de fond."}</Empty>
      </Card>
    );
  }
  const bonuses = readBonuses(island.bonuses);
  return (
    <Card
      title="Île"
      action={<Link href={`/islands?kid=${kingdomId}`} className="text-xs font-semibold text-gold hover:underline">Classement du royaume →</Link>}
    >
      <IslandImage
        id={id}
        nickname={nickname}
        hash={island.imageHash}
        renderedLabel={island.renderedAt ? formatDateTime(island.renderedAt) : null}
        stale={renderStale}
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Prospérité" value={formatCount(island.prosperity)} />
        <Stat label="Likes" value={`♥ ${formatCount(island.likes)}`} />
        {rank && rank.total > 1 && (
          <Stat label={`Royaume #${kingdomId}`} value={`${rank.rank}ᵉ`} hint={`sur ${formatCount(rank.total)} îles relevées`} />
        )}
      </div>

      {bonuses.length > 0 ? (
        <div className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-2">
          {BONUS_GROUPS.map((g) => {
            const list = bonuses.filter((b) => bonusGroup(b.id) === g.key);
            if (!list.length) return null;
            return (
              <section key={g.key}>
                <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-dim">{g.label}</h3>
                <dl className="divide-y divide-line/50 text-sm">
                  {list.map((b) => (
                    <div key={b.id} className="flex items-baseline justify-between gap-3 py-1.5">
                      <dt className="min-w-0 text-ink/90">{bonusLabel(b)}</dt>
                      <dd className="num shrink-0 font-semibold text-gold">{formatBonus(b)}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            );
          })}
        </div>
      ) : (
        <p className="mt-5 text-sm text-dim">Aucun bonus relevé sur cette île.</p>
      )}

      <p className="mt-5 text-xs text-dim">
        Relevée le {formatDateTime(island.capturedAt)}
        {island.placedObjects != null && <> · {formatCount(island.placedObjects)} objets posés</>}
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
