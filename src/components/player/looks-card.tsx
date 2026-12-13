import { Card, Empty } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { img } from "@/lib/img";
import { readSkins, readTroops, skinImageUrl, skinLabel, TROOP_NAMES } from "@/lib/looks";
import { SkinImage } from "./skin-image";

const TROOP_ICON: Record<number, string> = { 1: "🛡️", 2: "🐎", 3: "🏹" };

/** Niveaux des troupes (palier et or véritable), relevés dans les rapports de combat. */
export function TroopsCard({ troops, checkedAt }: { troops: unknown; checkedAt: Date | null }) {
  const list = readTroops(troops);
  const latest = list.map((t) => t.at).filter(Boolean).sort().at(-1);
  return (
    <Card
      title="Niveaux des troupes"
      action={latest && <span className="text-xs text-dim">Rapport de combat du {formatDate(new Date(latest))}</span>}
    >
      {list.length === 0 ? (
        <Empty>{checkedAt ? "Pas encore connus : ils apparaissent quand le joueur partage un rapport de combat." : "Pas encore relevés : ils apparaissent à la prochaine mise à jour de la fiche."}</Empty>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {list.map((t) => (
            <li key={t.type} className="flex items-center gap-3 rounded-xl border border-line bg-elev/60 px-4 py-3">
              <span aria-hidden className="text-2xl">{TROOP_ICON[t.type] ?? "⚔️"}</span>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-dim">{TROOP_NAMES[t.type] ?? `Troupe ${t.type}`}</div>
                <div className="num mt-0.5 flex items-baseline gap-2 text-lg font-bold text-ink">
                  {t.tier != null && <span>T{t.tier}</span>}
                  {t.tg != null && <span className="rounded-md border border-gold/40 bg-gold/10 px-1.5 text-sm text-gold">TG{t.tg}</span>}
                </div>
                {t.at && t.at !== latest && <div className="text-[11px] text-dim">vu le {formatDate(new Date(t.at))}</div>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Apparences équipées : ville, marche, cadre d'avatar, bulle de discussion… */
export function SkinsCard({ skins, checkedAt }: { skins: unknown; checkedAt: Date | null }) {
  const list = readSkins(skins);
  return (
    <Card title="Apparences équipées" action={checkedAt && list.length > 0 && <span className="text-xs text-dim">Relevées le {formatDate(checkedAt)}</span>}>
      {list.length === 0 ? (
        <Empty>{checkedAt ? "Aucune apparence relevée pour ce joueur." : "Pas encore relevées : elles apparaissent à la prochaine mise à jour de la fiche."}</Empty>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {list.map((s) => (
            <li key={`${s.type}-${s.id}`} className="flex min-w-0 flex-col items-center text-center">
              <SkinImage src={img(skinImageUrl(s))!} label={skinLabel(s.type)} />
              <div className="mt-2 text-xs font-semibold text-ink">{skinLabel(s.type)}</div>
              {s.expiresAt && <div className="text-[11px] text-dim">jusqu&apos;au {formatDate(new Date(s.expiresAt))}</div>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
