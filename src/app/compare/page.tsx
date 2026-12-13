import Link from "next/link";
import { CompareTable, PairForm } from "@/components/compare-table";
import { TimeChart } from "@/components/time-chart";
import { Avatar, ItemIcon } from "@/components/icons";
import { Card, Empty, KingdomBadge, PageTitle, td, th, trow } from "@/components/ui";
import { compareMetrics, scoreboard, type MetricDef } from "@/lib/compare";
import { POWER_PARTS } from "@/lib/boards";
import { gearRank, govTier, slotLabel } from "@/lib/labels";
import { bonusLabel, formatBonus, KNOWN_BONUS_IDS, readBonuses } from "@/lib/island";
import { formatCount } from "@/lib/format";
import { getPlayerFull, type PlayerFull } from "@/lib/queries";
import { within } from "@/lib/sync/budget";
import { ensureFreshPlayer } from "@/lib/sync/refresh";

export const metadata = { title: "Comparer deux joueurs" };

function latestDetailed(p: PlayerFull) {
  return [...p.snapshots].reverse().find((s) => s.power != null) ?? p.snapshots.at(-1) ?? null;
}

const n = (v: bigint | null | undefined) => (v == null ? null : Number(v));
/** Valeur d'un classement du jeu, dans le royaume actuel du joueur. */
const board = (p: PlayerFull, key: string) => n(p.ranks.find((r) => r.board === key && r.kingdomId === p.kingdomId)?.score);

const METRICS: MetricDef<PlayerFull>[] = [
  { key: "power", label: "Puissance", get: (p) => n(p.power) },
  { key: "kills", label: "Kills", get: (p) => n(p.kills) },
  { key: "deaths", label: "Pertes", get: (p) => n(latestDetailed(p)?.deaths), lowerIsBetter: true },
  ...POWER_PARTS.map((b) => ({ key: b.key, label: b.label, get: (p: PlayerFull) => board(p, b.key) })),
  { key: "castle", label: "Centre-ville", get: (p) => p.castleLevel },
  { key: "vip", label: "VIP", get: (p) => p.vip },
  { key: "mystic_trial", label: "Épreuve mystique", get: (p) => board(p, "mystic_trial") },
  { key: "rebel_conquest", label: "Conquête rebelle", get: (p) => board(p, "rebel_conquest") },
];

/** Îles côte à côte : prospérité, likes puis chaque bonus (0 si l'île ne l'a pas). */
function islandRows(pa: PlayerFull, pb: PlayerFull) {
  const ba = new Map(readBonuses(pa.island?.bonuses).map((b) => [b.id, b]));
  const bb = new Map(readBonuses(pb.island?.bonuses).map((b) => [b.id, b]));
  const ids = [...KNOWN_BONUS_IDS.filter((id) => ba.has(id) || bb.has(id)), ...[...new Set([...ba.keys(), ...bb.keys()])].filter((id) => !KNOWN_BONUS_IDS.includes(id))];
  const percent = new Map(ids.map((id) => [`b${id}`, (ba.get(id) ?? bb.get(id))?.percent !== false]));
  const bonus = (m: Map<number, { value: number }>, p: PlayerFull, id: number) => (p.island ? (m.get(id)?.value ?? 0) : null);
  const metrics: MetricDef<PlayerFull>[] = [
    { key: "prosperity", label: "Prospérité", get: (p) => p.island?.prosperity ?? null },
    { key: "likes", label: "Likes", get: (p) => p.island?.likes ?? null },
    ...ids.map((id) => ({
      key: `b${id}`,
      label: bonusLabel({ id, name: (ba.get(id) ?? bb.get(id))?.name ?? null }),
      get: (p: PlayerFull) => bonus(p === pa ? ba : bb, p, id),
    })),
  ];
  const format = (v: number | null, key: string) =>
    v == null ? "—" : key.startsWith("b") ? formatBonus({ value: v, percent: percent.get(key) ?? true }) : formatCount(v);
  return { rows: compareMetrics(pa, pb, metrics), format };
}

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ a?: string; b?: string }> }) {
  const { a = "", b = "" } = await searchParams;
  const ida = a.trim();
  const idb = b.trim();
  await Promise.all([ida && within(ensureFreshPlayer(ida), 10_000, null), idb && within(ensureFreshPlayer(idb), 10_000, null)]);
  const [pa, pb] = await Promise.all([ida ? getPlayerFull(ida) : null, idb ? getPlayerFull(idb) : null]);

  return (
    <div className="space-y-6">
      <PageTitle kicker="Face à face" title="Comparer deux gouverneurs">
        Entre deux Governor ID. Pour les royaumes : <Link href="/compare/kingdoms" className="text-gold hover:underline">comparer deux royaumes</Link>.
      </PageTitle>
      <PairForm action="/compare" a={a} b={b} placeholder="Governor ID" />

      {(a && !pa) || (b && !pb) ? <Empty>Joueur introuvable : {[a && !pa && a, b && !pb && b].filter(Boolean).join(", ")}</Empty> : null}

      {pa && pb && (() => {
        const rows = compareMetrics(pa, pb, METRICS);
        const score = scoreboard(rows);
        const heroIds = Array.from(new Set([...pa.heroes, ...pb.heroes].map((h) => h.heroId)));
        const heroA = new Map(pa.heroes.map((h) => [h.heroId, h]));
        const heroB = new Map(pb.heroes.map((h) => [h.heroId, h]));
        const gearA = new Map(pa.gear.map((g) => [g.slot, g]));
        const gearB = new Map(pb.gear.map((g) => [g.slot, g]));
        return (
          <>
            <Card title={<>Statistiques <span className="num ml-2 normal-case tracking-normal text-ink">{score.a} – {score.b}</span></>}>
              <div className="mb-4 flex flex-wrap justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-3"><Link href={`/players/${pa.id}`} className="flex items-center gap-3 hover:text-gold"><Avatar src={pa.avatarUrl} name={pa.nickname} size="md" /> {pa.nickname}</Link> <KingdomBadge id={pa.kingdomId} /></span>
                <span className="ml-auto flex min-w-0 items-center gap-3"><KingdomBadge id={pb.kingdomId} /> <Link href={`/players/${pb.id}`} className="flex items-center gap-3 hover:text-gold">{pb.nickname} <Avatar src={pb.avatarUrl} name={pb.nickname} size="md" /></Link></span>
              </div>
              <CompareTable rows={rows} nameA={pa.nickname} nameB={pb.nickname} />
            </Card>

            <Card title="Évolution de la puissance">
              <TimeChart
                label={`Puissance de ${pa.nickname} et ${pb.nickname}`}
                series={[pa, pb].map((p) => ({
                  name: p.nickname,
                  points: p.snapshots.filter((s) => s.power != null).map((s) => [s.capturedAt.getTime(), Number(s.power)] as [number, number]),
                }))}
              />
            </Card>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card title="Héros">
                {heroIds.length === 0 ? <Empty>Pas de héros renseignés.</Empty> : (
                  <table className="w-full text-sm">
                    <thead><tr><th className={th}>Héros</th><th className={`${th} text-right`}>{pa.nickname}</th><th className={`${th} text-right`}>{pb.nickname}</th></tr></thead>
                    <tbody>
                      {heroIds.map((id) => {
                        const x = heroA.get(id); const y = heroB.get(id);
                        const hero = (x ?? y)!.hero;
                        return (
                          <tr key={id} className={trow}>
                            <td className={td}><span className="flex items-center gap-2"><ItemIcon src={hero.iconUrl} label={hero.name} rarity={hero.rarity} size="xs" />{hero.name}</span></td>
                            <td className={`${td} num text-right`}>{x ? `niv. ${x.level} · ${x.stars}★` : "—"}</td>
                            <td className={`${td} num text-right`}>{y ? `niv. ${y.level} · ${y.stars}★` : "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </Card>
              <Card title="Équipement">
                <table className="w-full text-sm">
                  <thead><tr><th className={th}>Pièce</th><th className={`${th} text-right`}>{pa.nickname}</th><th className={`${th} text-right`}>{pb.nickname}</th></tr></thead>
                  <tbody>
                    {Array.from(new Set([...gearA.keys(), ...gearB.keys()])).sort((a, b) => gearRank(a) - gearRank(b) || a.localeCompare(b)).map((slot) => {
                      const x = gearA.get(slot); const y = gearB.get(slot);
                      return (
                        <tr key={slot} className={trow}>
                          <td className={td}>{slotLabel(slot)}</td>
                          <td className={`${td} text-right`}>{x ? govTier(x.tier).label : "—"}</td>
                          <td className={`${td} text-right`}>{y ? govTier(y.tier).label : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </Card>
            </div>

            {(pa.island || pb.island) && (() => {
              const isl = islandRows(pa, pb);
              return (
                <Card title="Îles">
                  {!(pa.island && pb.island) && (
                    <p className="mb-3 text-xs text-dim">Île de {(pa.island ? pb : pa).nickname} pas encore relevée : ouvre l&apos;onglet « Île » de sa fiche.</p>
                  )}
                  <CompareTable rows={isl.rows} nameA={pa.nickname} nameB={pb.nickname} format={isl.format} />
                </Card>
              );
            })()}
          </>
        );
      })()}
    </div>
  );
}
