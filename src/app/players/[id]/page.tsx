import Link from "next/link";
import { notFound } from "next/navigation";
import { TimeChart } from "@/components/time-chart";
import { Avatar, ItemIcon } from "@/components/icons";
import { AllianceTag, Card, Empty, KingdomBadge, PageTitle, StatTile, td, trow } from "@/components/ui";
import { BOARDS, BOARD_GROUPS, POWER_PARTS } from "@/lib/boards";
import { formatDate, formatDateTime, formatDelta, formatPercent, formatPower } from "@/lib/format";
import { GOV_TONE, TIER_COLORS, decodeCharm, gearRank, govTier, heroGearDisplay, slotLabel } from "@/lib/labels";
import type { HeroGearPiece } from "@/lib/ingest/schema";
import { charmIconUrl, exclusiveIconUrl } from "@/lib/sources/mightpulse-map";
import { getHeroUsage, getPlayerFull } from "@/lib/queries";
import { within } from "@/lib/sync/budget";
import { ensureFreshPlayer, type RefreshOutcome } from "@/lib/sync/refresh";

const DAY = 24 * 3600 * 1000;
const HERO_MAX_LEVEL = 80;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getPlayerFull(id);
  return { title: p ? `${p.nickname} (#${p.kingdomId})` : "Joueur introuvable" };
}

const REFRESH_NOTE: Partial<Record<RefreshOutcome, string>> = {
  refreshed: "Fiche mise à jour à l'instant.",
  pending: "Mise à jour en cours chez la source : recharge la page dans une minute.",
  no_budget: "Quota de mise à jour du jour atteint : données de la dernière synchro.",
  error: "La source n'a pas répondu : données de la dernière synchro.",
};

export default async function PlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Politique de fraîcheur : 24 h, sauf quand quelqu'un ouvre la fiche.
  const outcome = await within(ensureFreshPlayer(id), 10_000, "pending" as RefreshOutcome);
  const p = await getPlayerFull(id);
  if (!p) notFound();

  const withPower = p.snapshots.filter((s) => s.power != null);
  const latest = p.snapshots.at(-1);
  const now = latest?.capturedAt.getTime() ?? 0;
  const weekAgo = [...withPower].reverse().find((s) => s.capturedAt.getTime() <= now - 7 * DAY);
  const delta7d = latest?.power != null && weekAgo?.power != null ? Number(latest.power - weekAgo.power) : null;
  const detailed = [...p.snapshots].reverse().find((s) => s.troopPower != null || s.heroPower != null);
  // Classements du jeu (royaume actuel seulement : un transfert rend les anciens caducs).
  const rankMap = new Map(p.ranks.filter((r) => r.kingdomId === p.kingdomId).map((r) => [r.board, r]));
  const rankAt = rankMap.size ? new Date(Math.max(...[...rankMap.values()].map((r) => r.capturedAt.getTime()))) : null;
  // Répartition : parts relevées en même temps (à 36 h près) que la plus récente.
  const partRows = POWER_PARTS.flatMap((meta) => {
    const r = rankMap.get(meta.key);
    return r?.score != null ? [{ meta, r }] : [];
  });
  const partsAt = partRows.length ? new Date(Math.max(...partRows.map((x) => x.r.capturedAt.getTime()))) : null;
  const parts = partRows
    .filter((x) => partsAt && partsAt.getTime() - x.r.capturedAt.getTime() <= 36 * 3600_000)
    .map((x) => ({ ...x, share: p.power ? Number(x.r.score) / Number(p.power) : null }))
    .sort((a, b) => Number(b.r.score) - Number(a.r.score));
  const partsSum = parts.reduce((s, x) => s + Number(x.r.score), 0);
  const rest = p.power != null && parts.length ? Number(p.power) - partsSum : null;
  const missingParts = parts.length ? POWER_PARTS.filter((m) => !parts.some((x) => x.meta.key === m.key)).map((m) => m.label) : [];
  const heroPowerTotal = rankMap.get("hero_total")?.score ?? detailed?.heroPower ?? null;
  const rankHint = (board: string) => {
    const r = rankMap.get(board);
    return r ? (r.rank ? `#${r.rank} du royaume` : "hors top 100") : undefined;
  };
  const heroUsage = p.heroes.length ? await getHeroUsage() : { total: 0, byHero: new Map<string, number>() };
  // Sans puissance par héros, on trie par étoiles puis niveau.
  const heroes = [...p.heroes].sort((a, b) =>
    (a.position ?? 99) - (b.position ?? 99) || Number(b.power ?? 0) - Number(a.power ?? 0) || b.stars - a.stars || b.level - a.level || a.hero.name.localeCompare(b.hero.name));
  const gear = [...p.gear].sort((a, b) => gearRank(a.slot) - gearRank(b.slot) || a.slot.localeCompare(b.slot));
  const tierCounts = new Map<string, number>();
  for (const g of gear) tierCounts.set(govTier(g.tier).label, (tierCounts.get(govTier(g.tier).label) ?? 0) + 1);
  const gearSummary = [...tierCounts].map(([label, n]) => `${n} × ${label}`).join(" · ");
  const charmLevels = gear.flatMap((g) => g.charms.map((c) => decodeCharm(c)?.level ?? 0));
  const charmSet = charmLevels.filter((l) => l > 0);
  const charmSummary = charmLevels.length
    ? `charmes ${charmSet.length}/${charmLevels.length}${charmSet.length ? ` · niv. moyen ${Math.round(charmSet.reduce((a, b) => a + b, 0) / charmSet.length)}` : ""}`
    : null;
  const heroesUpdated = p.heroes.reduce((m, h) => (h.updatedAt > m ? h.updatedAt : m), p.heroes[0]?.updatedAt ?? p.lastSeenAt);

  return (
    <div className="space-y-6">
      <PageTitle
        kicker={`Gouverneur · ID ${p.id}`}
        title={
          <span className="flex flex-wrap items-center gap-3">
            <Avatar src={p.avatarUrl} name={p.nickname} size="lg" ring />
            {p.alliance && <AllianceTag id={p.alliance.id} tag={p.alliance.tag} flagUrl={p.alliance.flagUrl} flag />}
            {p.alliance && p.allianceRank && (
              <span className="rounded-md border border-line px-1.5 py-0.5 text-xs font-semibold tracking-normal text-dim">R{p.allianceRank}</span>
            )}
            {p.nickname}
            <KingdomBadge id={p.kingdomId} />
          </span>
        }
      >
        Données du {formatDateTime(p.lastSeenAt)}
        {p.lastActiveAt && <> · Dernière activité le {formatDate(p.lastActiveAt)}</>}
        {p.transfers.length > 0 && <> · {p.transfers.length} transfert{p.transfers.length > 1 ? "s" : ""}</>}
        {" · "}
        <Link href={`/compare?a=${p.id}`} className="text-gold hover:underline">Comparer avec…</Link>
      </PageTitle>

      {REFRESH_NOTE[outcome] && <p className="-mt-3 text-sm text-dim">{REFRESH_NOTE[outcome]}</p>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        <StatTile label="Puissance" value={formatPower(p.power)}
          hint={[rankHint("personal_power"), delta7d != null ? `${formatDelta(delta7d)} sur 7 j` : null].filter(Boolean).join(" · ") || undefined} />
        <StatTile label="Kills" value={formatPower(p.kills)} hint={rankHint("kills")} />
        <StatTile label="Centre-ville" value={p.castleLevel ?? "—"} hint={rankHint("town_center")} />
        <StatTile label="VIP" value={p.vip ?? "—"} />
        <StatTile label="Épreuve mystique" value={rankMap.get("mystic_trial")?.score != null ? formatCount(rankMap.get("mystic_trial")!.score) : "—"}
          hint={rankHint("mystic_trial")} />
      </div>

      <Card title="Évolution de la puissance">
        <TimeChart
          label={`Puissance de ${p.nickname} dans le temps`}
          series={[{ name: "Puissance", points: withPower.map((s) => [s.capturedAt.getTime(), Number(s.power)]) }]}
        />
      </Card>

      <Card
        title="Répartition de la puissance"
        action={parts.length > 0 && partsAt && <span className="text-xs text-dim">classements du {formatDate(partsAt)}</span>}
      >
        {parts.length === 0 ? (
          <Empty>Ce joueur n&apos;apparaît dans aucun classement détaillé (top 100) de son royaume.</Empty>
        ) : (
          <>
            <table className="w-full text-sm">
              <tbody>
                {parts.map(({ meta, r, share }) => (
                  <tr key={meta.key} className={trow}>
                    <td className={td}>
                      <div className="font-medium text-ink">{meta.label}</div>
                      {meta.key === "hero_total" && rankMap.get("hero_equip")?.score != null && (
                        <div className="text-xs text-dim">dont équipement {formatPower(rankMap.get("hero_equip")!.score)}</div>
                      )}
                    </td>
                    <td className={`${td} w-2/5`}>
                      {share != null && (
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 rounded-full bg-line">
                            <div className="h-1.5 rounded-full bg-series-a" style={{ width: `${Math.min(100, share * 100)}%` }} />
                          </div>
                          <span className="num w-10 text-right text-xs text-dim">{formatPercent(share, share < 0.1 ? 1 : 0)}</span>
                        </div>
                      )}
                    </td>
                    <td className={`${td} num text-right font-semibold`}>{formatPower(r.score)}</td>
                    <td className={`${td} num w-16 text-right text-xs text-dim`}>{r.rank ? `#${r.rank}` : "100+"}</td>
                  </tr>
                ))}
                {rest != null && rest > 0 && (
                  <tr className={trow}>
                    <td className={`${td} text-dim`}>Non détaillé</td>
                    <td className={td}>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 rounded-full bg-line">
                          <div className="h-1.5 rounded-full bg-dim/50" style={{ width: `${Math.min(100, (rest / Number(p.power)) * 100)}%` }} />
                        </div>
                        <span className="num w-10 text-right text-xs text-dim">{formatPercent(rest / Number(p.power), rest / Number(p.power) < 0.1 ? 1 : 0)}</span>
                      </div>
                    </td>
                    <td className={`${td} num text-right text-dim`}>{formatPower(rest)}</td>
                    <td className={td} />
                  </tr>
                )}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-dim">
              D&apos;après les classements top 100 du royaume : une part n&apos;apparaît que si le joueur figure dans ce classement.
              {missingParts.length > 0 && <> Hors top 100 : {missingParts.join(", ").toLowerCase()}.</>}
            </p>
          </>
        )}
      </Card>

      <Card title={`Classements dans le royaume #${p.kingdomId}`}>
        {rankMap.size === 0 ? (
          <Empty>Aucun classement connu pour ce joueur.</Empty>
        ) : (
          <div className="grid gap-x-8 gap-y-6 lg:grid-cols-3">
            {BOARD_GROUPS.map(({ group, label }) => {
              const rows = BOARDS.filter((b) => b.group === group && rankMap.has(b.key));
              if (rows.length === 0) return null;
              return (
                <div key={group}>
                  <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-dim">{label}</h3>
                  <ul className="divide-y divide-line/60">
                    {rows.map((b) => {
                      const r = rankMap.get(b.key)!;
                      const old = rankAt && rankAt.getTime() - r.capturedAt.getTime() > 2 * DAY;
                      return (
                        <li key={b.key} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
                          <span className="min-w-0 truncate text-dim" title={old ? `au ${formatDate(r.capturedAt)}` : undefined}>
                            {b.label}
                            {r.heroName && <span className="text-ink"> · {r.heroName}</span>}
                            {old && <span className="text-xs"> ({formatDate(r.capturedAt)})</span>}
                          </span>
                          <span className="flex shrink-0 items-baseline gap-3">
                            <span className="num font-semibold text-ink">{r.scoreLabel ?? (b.group === "power" ? formatPower(r.score) : formatCount(r.score))}</span>
                            <span className={`num w-12 text-right text-xs ${r.rank && r.rank <= 10 ? "font-bold text-gold" : "text-dim"}`}>{r.rank ? `#${r.rank}` : "100+"}</span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card
        title="Équipement du gouverneur"
        action={gear.length > 0 && <span className="text-xs text-dim">{[gearSummary, charmSummary].filter(Boolean).join(" · ")}</span>}
      >
        {gear.length === 0 ? (
          <Empty>Équipement non renseigné.</Empty>
        ) : (
          <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
            {gear.map((g) => {
              const t = govTier(g.tier);
              return (
                <li key={g.slot} className="flex min-w-0 flex-col items-center text-center">
                  <div title={t.label}
                    className={`relative h-20 w-20 rounded-xl border-2 ${GOV_TONE[t.color] ?? "border-line bg-elev-2"}`}>
                    {g.iconUrl && <img src={g.iconUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-contain p-2" />}
                    <div className="absolute left-1 top-0.5 flex flex-col items-start leading-none">
                      {t.t != null && <span className="num text-[11px] font-black text-ink drop-shadow">T{t.t}</span>}
                      {g.stars > 0 && (
                        <span className="flex flex-col text-[9px] leading-[10px] text-gold drop-shadow" aria-label={`${g.stars} étoiles`}>
                          {Array.from({ length: Math.min(g.stars, 5) }, (_, i) => <span key={i}>★</span>)}
                        </span>
                      )}
                    </div>
                  </div>
                  {g.charms.length > 0 && (
                    <div className="mt-2 flex gap-1">
                      {g.charms.map((code, i) => {
                        const c = decodeCharm(code);
                        const icon = charmIconUrl(code);
                        return c ? (
                          <span key={i} title={`Charme${c.troop ? ` ${c.troop.toLowerCase()}` : ""} · niveau ${c.level}`} className="relative inline-flex h-8 w-8 items-center justify-center">
                            {icon && <img src={icon} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-8 w-8 object-contain" />}
                            <span className="num absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded bg-bg/90 px-1 text-[10px] font-bold leading-tight text-gold">{c.level}</span>
                          </span>
                        ) : (
                          <span key={i} title="Emplacement de charme vide" className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-dashed border-line text-[11px] text-dim">—</span>
                        );
                      })}
                    </div>
                  )}
                  <div className="mt-2.5 text-[11px] uppercase tracking-wider text-dim">{slotLabel(g.slot)}</div>
                  {g.name && <div className="w-full truncate text-sm font-semibold text-ink" title={g.name}>{g.name}</div>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card
        title="Héros & équipement"
        action={p.heroes.length > 0 && (
          <span className="text-xs text-dim">
            {heroPowerTotal != null && <>Puissance héros <span className="num font-semibold text-ink">{formatPower(heroPowerTotal)}</span> · </>}
            maj {formatDate(heroesUpdated)}
          </span>
        )}
      >
        {p.heroes.length === 0 ? (
          <Empty>Héros non renseignés.</Empty>
        ) : (
          <ul className="grid gap-x-6 lg:grid-cols-2">
            {heroes.map((h) => {
              const share = heroUsage.total ? (heroUsage.byHero.get(h.heroId) ?? 0) / heroUsage.total : null;
              const rarity = h.hero.rarity !== "unknown" ? h.hero.rarity : null;
              const stars = Math.max(0, Math.min(5, h.stars));
              const pieces = gearOf(h.gear);
              return (
                <li key={h.heroId} className="flex gap-4 border-b border-line/60 py-4 last:border-0">
                  <div className="flex w-24 shrink-0 flex-col items-center gap-1.5">
                    <div className="relative">
                      <ItemIcon src={h.hero.iconUrl} label={h.hero.name} rarity={h.hero.rarity} size="lg" />
                      <span className={`num absolute -left-1.5 -top-1.5 rounded-md border border-line bg-bg px-1.5 text-[11px] font-bold ${h.level >= HERO_MAX_LEVEL ? "text-gold" : "text-ink"}`}>
                        Nv {h.level}
                      </span>
                    </div>
                    <div className="text-xs tracking-wider" aria-label={`${stars} étoiles sur 5`}>
                      <span className="text-gold">{"★".repeat(stars)}</span>
                      <span className="text-line">{"★".repeat(5 - stars)}</span>
                    </div>
                  </div>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="font-semibold text-ink">
                        {h.hero.name}
                        {rarity && <span className={`ml-2 text-xs capitalize ${TIER_COLORS[rarity] ?? "text-dim"}`}>{rarity}</span>}
                      </span>
                      {h.skillLevels.length > 0 && (
                        <span className="text-xs text-dim">
                          Compétences <span className="num font-semibold text-ink">{h.skillLevels.join(" · ")}</span>
                        </span>
                      )}
                    </div>

                    {(h.exclusiveLevel != null || pieces.length > 0) && (
                      <div className="grid grid-cols-5 gap-1.5">
                        {h.exclusiveLevel != null && (
                          <GearTile label="Exclusive" title={`${h.exclusiveName ?? "Arme exclusive"} — niveau ${h.exclusiveLevel}`} top="★" lvl={h.exclusiveLevel} tone="mythic" icon={exclusiveIconUrl(h.hero.iconUrl)} />
                        )}
                        {pieces.map((g) => {
                          const d = heroGearDisplay(g);
                          return (
                            <GearTile key={g.slot} label={slotLabel(g.slot)} title={`${g.name ?? slotLabel(g.slot)} — amélioration ${g.level}, raffinage ${g.refine}`}
                              top={`+${d.plus}`} lvl={d.lvl} tone={g.quality} icon={g.iconUrl} />
                          );
                        })}
                      </div>
                    )}

                    {share != null && (
                      <div className="text-[11px] text-dim" title="Part des gouverneurs suivis qui alignent ce héros en défense">
                        Aligné par {Math.round(share * 100)} % des gouverneurs suivis
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Historique des transferts">
          {p.transfers.length === 0 ? <Empty>Aucun transfert détecté.</Empty> : (
            <ul className="space-y-2 text-sm">
              {p.transfers.map((t) => (
                <li key={t.id} className="flex items-center justify-between">
                  <span className="flex items-center gap-1"><KingdomBadge id={t.fromKingdomId} /><span className="text-dim">→</span><KingdomBadge id={t.toKingdomId} /></span>
                  <span className="num text-dim">{formatPower(t.powerAtTransfer)}</span>
                  <span className="text-dim">{formatDate(t.detectedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Anciens pseudos">
          {p.nameHistory.length === 0 ? <Empty>Aucun changement de pseudo.</Empty> : (
            <ul className="space-y-2 text-sm">
              {p.nameHistory.map((n) => (
                <li key={n.id} className="flex justify-between"><span>{n.oldName} <span className="text-dim">→</span> {n.newName}</span><span className="text-dim">{formatDate(n.detectedAt)}</span></li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

/** Équipement d'un héros tel que stocké (JSON), ou liste vide. */
function gearOf(v: unknown): HeroGearPiece[] {
  return Array.isArray(v) ? (v as HeroGearPiece[]).filter((g) => g && typeof g.slot === "string") : [];
}

const GEAR_TONE: Record<string, string> = {
  red: "border-rose-500/60 bg-rose-500/15",
  mythic: "border-gold/50 bg-gold/10",
  epic: "border-violet-400/50 bg-violet-400/10",
  rare: "border-sky-400/50 bg-sky-400/10",
  uncommon: "border-emerald-400/50 bg-emerald-400/10",
};

/** Tuile d'équipement de héros : « +N » en haut, « Nv » en bas, comme dans le jeu. */
function GearTile({ label, title, top, lvl, tone, icon }: {
  label: string; title: string; top: string; lvl: number; tone: string | null; icon?: string | null;
}) {
  return (
    <div title={title} className={`relative aspect-square min-w-0 overflow-hidden rounded-lg border ${GEAR_TONE[tone ?? ""] ?? "border-line bg-elev-2/70"}`}>
      {icon ? (
        <img src={icon} alt={label} loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-contain p-1.5" />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center text-[10px] uppercase tracking-wide text-dim">{label}</span>
      )}
      <span className="num absolute right-0.5 top-0.5 rounded bg-bg/80 px-1 text-[10px] font-bold leading-tight text-ink">{top}</span>
      <span className="num absolute inset-x-0 bottom-0 bg-bg/75 text-center text-[11px] font-bold leading-tight text-ink">Nv {lvl}</span>
    </div>
  );
}

/** Nombre entier lisible (2 654, 1 847 255). */
function formatCount(v: bigint | number | null | undefined): string {
  return v == null ? "—" : Number(v).toLocaleString("fr-FR");
}
