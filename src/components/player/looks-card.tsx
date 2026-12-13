import { Card, Empty } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { img } from "@/lib/img";
import { getT } from "@/i18n/server";
import { readSkins, readTroops, skinImageUrl, skinLabel, TROOP_NAMES } from "@/lib/looks";
import { SkinImage } from "./skin-image";

const TROOP_ICON: Record<number, string> = { 1: "🛡️", 2: "🐎", 3: "🏹" };

/** Niveaux des troupes (palier et or véritable), relevés dans les rapports de combat. */
export async function TroopsCard({ troops, checkedAt }: { troops: unknown; checkedAt: Date | null }) {
  const { t, tag } = await getT();
  const list = readTroops(troops);
  const latest = list.map((x) => x.at).filter(Boolean).sort().at(-1);
  return (
    <Card
      title={t("Niveaux des troupes")}
      action={latest && <span className="text-xs text-dim">{t("Rapport de combat du {date}", { date: formatDate(new Date(latest), tag) })}</span>}
    >
      {list.length === 0 ? (
        <Empty>{checkedAt ? t("Pas encore connus : ils apparaissent quand le joueur partage un rapport de combat.") : t("Pas encore relevés : ils apparaissent à la prochaine mise à jour de la fiche.")}</Empty>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {list.map((x) => (
            <li key={x.type} className="flex items-center gap-3 rounded-xl border border-line bg-elev/60 px-4 py-3">
              <span aria-hidden className="text-2xl">{TROOP_ICON[x.type] ?? "⚔️"}</span>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-dim">{TROOP_NAMES[x.type] ? t(TROOP_NAMES[x.type]) : t("Troupe {n}", { n: x.type })}</div>
                <div className="num mt-0.5 flex items-baseline gap-2 text-lg font-bold text-ink">
                  {x.tier != null && <span>T{x.tier}</span>}
                  {x.tg != null && <span className="rounded-md border border-gold/40 bg-gold/10 px-1.5 text-sm text-gold">TG{x.tg}</span>}
                </div>
                {x.at && x.at !== latest && <div className="text-[11px] text-dim">{t("vu le {date}", { date: formatDate(new Date(x.at), tag) })}</div>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Apparences équipées : ville, marche, cadre d'avatar, bulle de discussion… */
export async function SkinsCard({ skins, checkedAt }: { skins: unknown; checkedAt: Date | null }) {
  const { t, tag } = await getT();
  const list = readSkins(skins);
  return (
    <Card title={t("Apparences équipées")} action={checkedAt && list.length > 0 && <span className="text-xs text-dim">{t("Relevées le {date}", { date: formatDate(checkedAt, tag) })}</span>}>
      {list.length === 0 ? (
        <Empty>{checkedAt ? t("Aucune apparence relevée pour ce joueur.") : t("Pas encore relevées : elles apparaissent à la prochaine mise à jour de la fiche.")}</Empty>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {list.map((s) => (
            <li key={`${s.type}-${s.id}`} className="flex min-w-0 flex-col items-center text-center">
              <SkinImage src={img(skinImageUrl(s))!} label={t(skinLabel(s.type))} />
              <div className="mt-2 text-xs font-semibold text-ink">{t(skinLabel(s.type))}</div>
              {s.expiresAt && <div className="text-[11px] text-dim">{t("jusqu'au {date}", { date: formatDate(new Date(s.expiresAt), tag) })}</div>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
