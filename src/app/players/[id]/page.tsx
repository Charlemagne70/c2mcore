import { prisma } from "@/lib/db";
import Link from "next/link";
import { notFound } from "next/navigation";
import { TimeChart } from "@/components/time-chart";
import { Avatar, ItemIcon } from "@/components/icons";
import { CopyButton } from "@/components/copy-button";
import { HashTabs } from "@/components/player/hash-tabs";
import { PowerBreakdown, type PowerPart } from "@/components/player/power-breakdown";
import { PlayerLocator } from "@/components/player/player-locator";
import { RankBoard, type RankRow } from "@/components/player/rank-board";
import { TrackVisit } from "@/components/recent-players";
import { AllianceTag, Card, Empty, KingdomBadge } from "@/components/ui";
import { BOARDS, BOARD_GROUPS, POWER_PARTS } from "@/lib/boards";
import { formatCount, formatDate, formatDateTime, formatDelta, formatPower } from "@/lib/format";
import { GOV_TONE, TIER_COLORS, decodeCharm, gearRank, govTier, heroGearDisplay, slotLabel, tierLabel } from "@/lib/labels";
import type { HeroGearPiece } from "@/lib/ingest/schema";
import { charmIconUrl, exclusiveIconUrl } from "@/lib/sources/mightpulse-map";
import { getHeroUsage, getIslandRank, getPlayerFull } from "@/lib/queries";
import { within } from "@/lib/sync/budget";
import { ensurePlayerHistory } from "@/lib/sync/player-history";
import { ensureFreshPlayer, type RefreshOutcome } from "@/lib/sync/refresh";
import { img } from "@/lib/img";
import { LiveRefresh, RefreshPlayerButton } from "@/components/live-refresh";
import { canRefreshPlayer, getCurrentUser } from "@/lib/auth/session";
import { IslandCard } from "@/components/player/island-card";
import { SkinsCard, TroopsCard } from "@/components/player/looks-card";
import { getTransferContext, groupOf } from "@/lib/transfer-hub";
import { transferPasses } from "@/lib/transfer-pass";
import { govGearStats, govPieceStat, pct, slotTroop, TROOPS } from "@/lib/gear-stats";
import { IslandRefresh } from "@/components/player/island-refresh";
import { BattleRecordCard, EventScoresCard, PrepCard } from "@/components/player/events-card";
import { PLAYER_EVENTS_STALE_MS } from "@/lib/sync/player-events";
import { ISLAND_STALE_MS, RENDER_STALE_MS } from "@/lib/sync/jeabslist-island";
import { govGearShown } from "@/lib/sync/jeabslist-gear";
import { nowMs } from "@/lib/time";

const DAY = 24 * 3600 * 1000;
const HERO_MAX_LEVEL = 80;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getPlayerFull(id);
  return { title: p ? `${p.nickname} (#${p.kingdomId})` : "Joueur introuvable" };
}

const REFRESH_NOTE: Partial<Record<RefreshOutcome, string>> = {
  refreshed: "Fiche mise à jour à l'instant.",
  pending: "Mise à jour en cours sur C2MCore API : recharge la page dans une minute.",
  no_budget: "Quota de mise à jour du jour atteint : données de la dernière synchro.",
  error: "C2MCore API n'a pas répondu : données de la dernière synchro.",
};

export default async function PlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Fiche déjà connue : affichée tout de suite, la mise à jour se fait en direct
  // dans le navigateur (LiveRefresh). Fiche inconnue : on attend la source.
  const known = /^\d{1,12}$/.test(id) && (await prisma.player.count({ where: { id } })) > 0;
  const outcome = known ? null : await within(ensureFreshPlayer(id), 10_000, "pending" as RefreshOutcome);
  // Historique (anciens pseudos, transferts, puissance passée) : une fois, puis chaque semaine.
  await within(ensurePlayerHistory(id), 8_000, null);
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
    ? `talismans ${charmSet.length}/${charmLevels.length}${charmSet.length ? ` · niv. moyen ${Math.round(charmSet.reduce((a, b) => a + b, 0) / charmSet.length)}` : ""}`
    : null;
  const heroesUpdated = p.heroes.reduce((m, h) => (h.updatedAt > m ? h.updatedAt : m), p.heroes[0]?.updatedAt ?? p.lastSeenAt);

  const powerParts: PowerPart[] = parts.map(({ meta, r, share }) => ({
    key: meta.key,
    label: meta.label,
    value: Number(r.score),
    share,
    rank: r.rank,
    globalRank: r.globalRank,
    globalTotal: r.globalTotal,
    sub: meta.key === "hero_total" && rankMap.get("hero_equip")?.score != null
      ? `dont équipement ${formatPower(rankMap.get("hero_equip")!.score)}`
      : undefined,
  }));
  const rankRows: RankRow[] = BOARDS.filter((b) => rankMap.has(b.key)).map((b) => {
    const r = rankMap.get(b.key)!;
    const old = rankAt && rankAt.getTime() - r.capturedAt.getTime() > 2 * DAY;
    return {
      key: b.key,
      label: b.label,
      group: b.group,
      value: r.scoreLabel ?? (b.group === "power" ? formatPower(r.score) : formatCount(r.score)),
      rank: r.rank,
      heroName: r.heroName,
      oldDate: old ? formatDate(r.capturedAt) : null,
      globalRank: r.globalRank,
      globalTotal: r.globalTotal,
    };
  });
  const bestRanks = [...rankRows].filter((r) => r.rank).sort((a, b) => a.rank! - b.rank!).slice(0, 4);
  const transferGroup = groupOf((await getTransferContext()).groups, p.kingdomId);
  const migrant = rankMap.get("migrant_score")?.score ?? null;
  const passes = transferPasses(migrant, transferGroup?.rating);
  const passesTitle =
    passes && transferGroup
      ? `Estimation : score de transfert ÷ note du groupe K${transferGroup.minKingdom}-K${transferGroup.maxKingdom} (${formatPower(transferGroup.rating)}) = ${Math.round(passes.pct)} %. L'écran de transfert du jeu donne le chiffre exact.`
      : undefined;
  const headStats = [
    { label: "Puissance", value: formatPower(p.power), board: "personal_power", hint: delta7d != null ? `${formatDelta(delta7d)} sur 7 j` : null },
    { label: "Tués", value: formatPower(p.kills), board: "kills", hint: null },
    { label: "Épreuve mystique", value: formatCount(rankMap.get("mystic_trial")?.score), board: "mystic_trial", hint: "étape" },
    { label: "Score de transfert", value: formatPower(rankMap.get("migrant_score")?.score), board: "migrant_score", hint: null },
  ];

  const overview = (
    <>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Card title="Évolution de la puissance">
          <TimeChart
            label={`Puissance de ${p.nickname} dans le temps`}
            series={[{ name: "Puissance", points: withPower.map((s) => [s.capturedAt.getTime(), Number(s.power)]) }]}
          />
        </Card>
        <Card title="Points forts">
          {bestRanks.length === 0 ? <Empty>Aucun classement top 100 connu.</Empty> : (
            <ul className="space-y-2.5">
              {bestRanks.map((r, i) => (
                <li key={r.key} className="flex items-center gap-3 rounded-xl border border-line bg-elev-2/60 px-3 py-2.5">
                  <span className={`num inline-flex h-9 w-12 items-center justify-center rounded-lg text-sm font-black ${i === 0 ? "bg-gold text-bg" : "border border-gold/40 text-gold"}`}>#{r.rank}</span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-ink">{r.label}{r.heroName && <span className="text-gold"> · {r.heroName}</span>}</div>
                    <div className="num text-xs text-dim">{r.value}</div>
                  </div>
                </li>
              ))}
              <li><a href="#classements" className="text-xs text-gold hover:underline">Tous les classements →</a></li>
            </ul>
          )}
        </Card>
      </div>

      <Card
        title="Répartition de la puissance"
        action={parts.length > 0 && partsAt && <span className="text-xs text-dim">classements du {formatDate(partsAt)}</span>}
      >
        {parts.length === 0 ? (
          <Empty>Ce joueur n&apos;apparaît dans aucun classement détaillé (top 100) de son royaume.</Empty>
        ) : (
          <>
            <PowerBreakdown parts={powerParts} rest={rest} total={p.power != null ? Number(p.power) : null} />
            <p className="mt-4 text-xs text-dim">
              D&apos;après les classements du jeu, relus au plus une fois par jour à l&apos;ouverture de la fiche (rang mondial compris).
              {missingParts.length > 0 && <> Pas encore relevé : {missingParts.join(", ").toLowerCase()}.</>}
            </p>
          </>
        )}
      </Card>
    </>
  );

  const govShown = govGearShown(p, gear.length);
  const fromReport = govShown && p.govGearSource === "battle_report";
  const govGear = (
    <Card
      title="Équipement du gouverneur"
      action={govShown && <span className="text-xs text-dim">{[gearSummary, charmSummary].filter(Boolean).join(" · ")}</span>}
    >
      {fromReport && (
        <p className="mb-5 flex items-start gap-2 rounded-xl border border-gold/25 bg-gold/5 px-3 py-2 text-xs text-ink/85">
          <span aria-hidden>📜</span>
          <span>
            D&apos;après un rapport de combat partagé dans le chat mondial{p.govGearReportAt && <> le <b className="font-semibold">{formatDate(p.govGearReportAt)}</b></>}
            {p.govGearHidden && " : le joueur masque son équipement sur son profil"}.
          </span>
        </p>
      )}
      {!govShown && p.govGearHidden ? (
        <Empty>🔒 Ce joueur masque l&apos;équipement de son gouverneur dans le jeu. Il apparaîtra ici s&apos;il partage un rapport de combat dans le chat mondial.</Empty>
      ) : !govShown ? (
        <Empty>Pas encore relevé : l&apos;équipement et les talismans apparaissent à la prochaine mise à jour de la fiche.</Empty>
      ) : (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-6">
          {gear.map((g) => {
            const t = govTier(g.tier);
            return (
              <li key={g.slot} className="group flex min-w-0 flex-col items-center text-center">
                <div title={t.label}
                  className={`relative h-24 w-24 rounded-2xl border-2 shadow-lg shadow-black/30 transition-transform duration-200 group-hover:-translate-y-1 group-hover:scale-105 ${GOV_TONE[t.color] ?? "border-line bg-elev-2"}`}>
                  {g.iconUrl && <img src={img(g.iconUrl)!} alt="" loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-contain p-2.5" />}
                  <div className="absolute left-1.5 top-1 flex flex-col items-start leading-none">
                    {t.t != null && <span className="num text-xs font-black text-ink drop-shadow">T{t.t}</span>}
                    {g.stars > 0 && (
                      <span className="flex flex-col text-[10px] leading-[11px] text-gold drop-shadow" aria-label={`${g.stars} étoiles`}>
                        {Array.from({ length: Math.min(g.stars, 5) }, (_, i) => <span key={i}>★</span>)}
                      </span>
                    )}
                  </div>
                </div>
                {g.charms.length > 0 && (
                  <div className="mt-2.5 flex gap-1">
                    {g.charms.map((code, i) => {
                      const c = decodeCharm(code);
                      const icon = charmIconUrl(code);
                      return c ? (
                        <span key={i} title={`Talisman${c.troop ? ` ${c.troop.toLowerCase()}` : ""} · niveau ${c.level}`} className="relative inline-flex h-8 w-8 items-center justify-center transition-transform hover:scale-110">
                          {icon && <img src={img(icon)!} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-8 w-8 object-contain" />}
                          <span className="num absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded bg-bg/90 px-1 text-[10px] font-bold leading-tight text-gold">{c.level}</span>
                        </span>
                      ) : (
                        <span key={i} title="Emplacement de talisman vide" className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-dashed border-line text-[11px] text-dim">—</span>
                      );
                    })}
                  </div>
                )}
                <div className="mt-3 text-[11px] uppercase tracking-wider text-dim">{slotLabel(g.slot)}</div>
                {g.name && <div className="w-full truncate text-sm font-semibold text-ink" title={g.name}>{g.name}</div>}
                {slotTroop(g.slot) && (
                  <div className="num text-[11px] text-dim" title={`Attaque et défense de la ${slotTroop(g.slot)!.toLowerCase()} (niveau ${g.level} sur 58, estimation)`}>
                    {pct(govPieceStat(g.level))} att./déf.
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {govShown && (() => {
        const st = govGearStats(gear);
        return (
          <div className="mt-6 border-t border-line/60 pt-4">
            <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-dim">Statistiques (estimation)</h3>
            <dl className="grid gap-3 sm:grid-cols-3">
              {TROOPS.map((t) => (
                <div key={t} className="rounded-xl border border-line bg-elev/60 px-4 py-3">
                  <dt className="text-xs font-semibold text-ink">{t}</dt>
                  <dd className="mt-1.5 flex items-baseline justify-between gap-2 text-xs text-dim">
                    Attaque et défense <span className="num text-sm font-bold text-gold">{pct(st.byTroop[t].attackDefense)}</span>
                  </dd>
                  <dd className="mt-1 flex items-baseline justify-between gap-2 text-xs text-dim" title="Santé et létalité des talismans de cette troupe">
                    Talismans <span className="num text-sm font-bold text-ink">{pct(st.byTroop[t].charms)}</span>
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-dim">
              Bonus d&apos;ensemble : défense <b className="num text-ink">{pct(st.setDefense)}</b> (3 pièces) · attaque <b className="num text-ink">{pct(st.setAttack)}</b> (6 pièces), pour toutes les troupes.
              Valeurs calculées avec les tables communautaires du jeu : l&apos;écran du jeu fait foi.
            </p>
          </div>
        );
      })()}
    </Card>
  );

  const heroCard = (
    <Card
      title="Héros (équipe de défense)"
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
        <ul className="grid gap-3 lg:grid-cols-2">
          {heroes.map((h) => {
            const share = heroUsage.total ? (heroUsage.byHero.get(h.heroId) ?? 0) / heroUsage.total : null;
            const rarity = h.hero.rarity !== "unknown" ? h.hero.rarity : null;
            const stars = Math.max(0, Math.min(5, h.stars));
            const pieces = gearOf(h.gear);
            return (
              <li key={h.heroId}>
                <details className="group rounded-2xl border border-line bg-elev-2/50 transition-colors open:border-gold/40 open:bg-elev-2/80 hover:border-gold/30">
                  <summary className="grid cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)] gap-3 p-3 sm:flex sm:gap-4 [&::-webkit-details-marker]:hidden">
                    <div className="flex w-20 shrink-0 flex-col items-center gap-1.5 sm:w-24">
                      <div className="relative">
                        <ItemIcon src={h.hero.iconUrl} label={h.hero.name} rarity={h.hero.rarity} size="lg" />
                        {h.position != null && (
                          <span className="num absolute -right-1.5 -top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-gold text-[11px] font-black text-bg">{h.position}</span>
                        )}
                        <span className={`num absolute -bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md border border-line bg-bg px-1.5 text-[11px] font-bold ${h.level >= HERO_MAX_LEVEL ? "text-gold" : "text-ink"}`}>
                          Nv {h.level}
                        </span>
                      </div>
                      <div className="mt-1 text-xs tracking-wider" aria-label={`${stars} étoiles sur 5`}>
                        <span className="text-gold">{"★".repeat(stars)}</span>
                        <span className="text-line">{"★".repeat(5 - stars)}</span>
                      </div>
                    </div>

                    <div className="contents sm:block sm:min-w-0 sm:flex-1 sm:space-y-2">
                      <div className="flex min-w-0 items-start justify-between gap-3 pt-1 sm:items-center sm:pt-0">
                        <span className="truncate font-semibold text-ink">
                          {h.hero.name}
                          {rarity && <span className={`ml-2 text-xs capitalize ${TIER_COLORS[rarity] ?? "text-dim"}`}>{rarity}</span>}
                        </span>
                        <span className="shrink-0 text-xs text-dim transition-transform group-open:rotate-180" aria-hidden>▾</span>
                      </div>
                      {(h.exclusiveLevel != null || pieces.length > 0) && (
                        <div className="col-span-2 grid grid-cols-5 gap-1.5">
                          {h.exclusiveLevel != null && (
                            <GearTile label="Exclusive" title={`${h.exclusiveName ?? "Arme exclusive"} — niveau ${h.exclusiveLevel}`} top="★" lvl={h.exclusiveLevel} tone="mythic" icon={exclusiveIconUrl(h.hero.iconUrl)} />
                          )}
                          {pieces.map((g) => {
                            const d = heroGearDisplay(g);
                            return (
                              <GearTile key={g.slot} label={slotLabel(g.slot)} title={`${g.name ?? slotLabel(g.slot)} — amélioration ${g.level}/${d.red ? 200 : 100}, maîtrise ${g.refine}`}
                                top={`+${d.plus}`} lvl={d.lvl} tone={g.quality} icon={g.iconUrl} />
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </summary>

                  <div className="space-y-3 border-t border-line/60 px-4 pb-4 pt-3 text-sm">
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
                      {h.skillLevels.length > 0 && (<><dt className="text-dim">Compétences</dt><dd className="num text-right font-semibold">{h.skillLevels.join(" · ")}</dd></>)}
                      {h.exclusiveLevel != null && (<><dt className="text-dim">Arme exclusive</dt><dd className="truncate text-right font-semibold">{h.exclusiveName ?? "—"} · niv. {h.exclusiveLevel}</dd></>)}
                      {share != null && (<><dt className="text-dim">Popularité</dt><dd className="text-right">{Math.round(share * 100)} % des gouverneurs suivis</dd></>)}
                    </dl>
                    {pieces.length > 0 && (
                      <ul className="divide-y divide-line/50 rounded-xl border border-line/60">
                        {pieces.map((g) => {
                          const d = heroGearDisplay(g);
                          return (
                            <li key={g.slot} className="flex items-center gap-3 px-3 py-1.5">
                              {g.iconUrl && <img src={img(g.iconUrl)!} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-7 w-7 object-contain" />}
                              <span className="min-w-0 flex-1 truncate">
                                <span className="text-dim">{slotLabel(g.slot)}</span> · {g.name ?? "—"}
                              </span>
                              <span className={`text-xs ${d.red ? "text-rose-300" : "text-gold"}`}>{d.red ? "Rouge" : tierLabel(g.quality ?? "")}</span>
                              <span className="num w-36 text-right text-xs" title="Niveau d'amélioration et niveau de maîtrise (forge)">amél. <b>{g.level}</b>/{d.red ? 200 : 100} · maîtrise <b>{d.lvl}</b></span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );

  const islandRank = p.island ? await getIslandRank(p.kingdomId, p.island.prosperity) : null;
  const eventsStale = [p.prepAt, p.eventsAt].some((at) => !at || nowMs() - at.getTime() >= PLAYER_EVENTS_STALE_MS);
  const islandStale = !p.islandAt || nowMs() - p.islandAt.getTime() >= ISLAND_STALE_MS;
  const islandPanel = (
    <div key="i">
      <IslandRefresh id={p.id} stale={islandStale} />
      <IslandCard renderStale={!!p.island && (!p.island.imageHash || !p.island.renderedAt || nowMs() - p.island.renderedAt.getTime() >= RENDER_STALE_MS)} id={p.id} nickname={p.nickname} island={p.island} kingdomId={p.kingdomId} rank={islandRank} checkedAt={p.islandAt} />
    </div>
  );

  const history = (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title="Historique des transferts">
        {p.transfers.length === 0 ? <Empty>Aucun transfert détecté.</Empty> : (
          <ol className="relative space-y-4 border-l border-line pl-5">
            {p.transfers.map((t) => (
              <li key={t.id} className="relative">
                <span className="absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full bg-gold ring-4 ring-elev" aria-hidden />
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <KingdomBadge id={t.fromKingdomId} /><span className="text-dim">→</span><KingdomBadge id={t.toKingdomId} />
                </div>
                <div className="mt-0.5 text-xs text-dim">{formatDate(t.detectedAt)} · puissance {formatPower(t.powerAtTransfer)}</div>
              </li>
            ))}
          </ol>
        )}
      </Card>
      <Card title="Anciens pseudos">
        {p.nameHistory.length === 0 ? <Empty>Aucun changement de pseudo.</Empty> : (
          <ol className="relative space-y-4 border-l border-line pl-5">
            {p.nameHistory.map((n) => (
              <li key={n.id} className="relative">
                <span className="absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full bg-series-a ring-4 ring-elev" aria-hidden />
                <div className="text-sm">{n.oldName} <span className="text-dim">→</span> <span className="font-semibold">{n.newName}</span></div>
                <div className="mt-0.5 text-xs text-dim">{formatDate(n.detectedAt)}</div>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );

  return (
    <div className="space-y-6">
      <TrackVisit player={{ id: p.id, nickname: p.nickname, avatarUrl: p.avatarUrl, kingdomId: p.kingdomId, power: p.power != null ? Number(p.power) : null }} />
      <LiveRefresh id={p.id} refreshedAt={p.refreshedAt?.toISOString() ?? null} />
      <section className="panel relative overflow-hidden p-5 md:p-7">
        {p.avatarUrl && (
          <div aria-hidden className="pointer-events-none absolute -inset-10 bg-cover bg-center opacity-25 blur-3xl saturate-150" style={{ backgroundImage: `url("${img(p.avatarUrl)}")` }} />
        )}
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-br from-gold/10 via-transparent to-bg/80" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-5">
            <div className="relative shrink-0">
              <Avatar src={p.avatarUrl} name={p.nickname} size="lg" ring />
              {!!p.vip && (
                <span className="num absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full border border-gold/60 bg-bg px-2 text-[11px] font-black text-gold">VIP {p.vip}</span>
              )}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-[0.28em] text-gold">Gouverneur</div>
              <h1 className="mt-1 truncate font-[family-name:var(--font-display)] text-3xl font-bold tracking-wide md:text-4xl">{p.nickname}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                {p.alliance && <AllianceTag id={p.alliance.id} tag={p.alliance.tag} flagUrl={p.alliance.flagUrl} flag />}
                {p.alliance && <span className="text-dim">{p.alliance.name}</span>}
                {p.alliance && p.allianceRank && (
                  <span className="rounded-md border border-gold/40 bg-gold/10 px-1.5 text-xs font-bold text-gold">R{p.allianceRank}</span>
                )}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <KingdomBadge id={p.kingdomId} />
                {p.castleLevel && <span className="rounded-full border border-line bg-bg/50 px-2.5 py-1">Centre-ville {p.castleLevel}</span>}
                <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-bg/50 px-2.5 py-1">
                  ID <span className="num font-semibold">{p.id}</span>
                </span>
                <CopyButton text={p.id} label="Copier l'ID" />
              </div>
            </div>
          </div>

          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:w-[34rem]">
            {headStats.map((s) => {
              const r = rankMap.get(s.board);
              return (
                <div key={s.label} className="rounded-xl border border-line bg-bg/50 px-3 py-2.5 backdrop-blur">
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-dim">{s.label}</dt>
                  <dd className="mt-1 text-xl font-bold leading-none text-ink">{s.value}</dd>
                  <dd className="mt-1.5 text-[11px] text-dim">
                    {r ? <span className={r.rank && r.rank <= 10 ? "font-bold text-gold" : ""}>{r.rank ? `#${r.rank} du royaume` : "hors top 100"}</span> : (s.hint ?? "\u00a0")}
                    {r && s.hint && s.board === "personal_power" && <> · {s.hint}</>}
                  </dd>
                  {s.board === "migrant_score" && passes && (
                    <dd className="mt-1 text-[11px] font-semibold text-gold" title={passesTitle}>
                      ≈ {passes.passes} passe{passes.passes > 1 ? "s" : ""} de transfert
                    </dd>
                  )}
                </div>
              );
            })}
          </dl>
        </div>

        <div className="relative mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line/60 pt-3 text-xs text-dim">
          <RefreshPlayerButton id={p.id} allowed={canRefreshPlayer(await getCurrentUser())} />
          <span>Données du {formatDateTime(p.lastSeenAt)}</span>
          {p.lastActiveAt && <span>· Dernière activité le {formatDate(p.lastActiveAt)}</span>}
          {outcome && REFRESH_NOTE[outcome] && <span>· {REFRESH_NOTE[outcome]}</span>}
          <a href="#carte" className="ml-auto inline-flex items-center gap-1 rounded-full border border-gold/50 bg-gold/10 px-3 py-1 font-semibold text-gold hover:bg-gold/20">
            📍 Trouver le joueur{p.x != null && p.y != null && <span className="num font-normal text-ink/80"> · X {p.x} Y {p.y}</span>}
          </a>
          <Link href={`/compare?a=${p.id}`} className="font-semibold text-gold hover:underline">Comparer avec…</Link>
        </div>
      </section>

      <HashTabs
        tabs={[
          { key: "apercu", label: "Aperçu" },
          { key: "heros", label: "Héros & équipement", badge: p.heroes.length || undefined },
          { key: "ile", label: "Île" },
          { key: "classements", label: "Classements", badge: rankRows.length || undefined },
          { key: "evenements", label: "KvK & événements" },
          { key: "historique", label: "Historique", badge: p.transfers.length + p.nameHistory.length || undefined },
          { key: "carte", label: "📍 Localisation" },
        ]}
        panels={[
          overview,
          <>
            {heroCard}
            {govGear}
            <TroopsCard troops={p.troops} checkedAt={p.looksAt} />
            <SkinsCard skins={p.skins} checkedAt={p.looksAt} />
          </>,
          islandPanel,
          <Card key="r" title={`Classements dans le royaume #${p.kingdomId}`}>
            {rankRows.length === 0 ? <Empty>Aucun classement connu pour ce joueur.</Empty> : <RankBoard rows={rankRows} groups={BOARD_GROUPS} />}
          </Card>,
          <div key="e" className="space-y-5">
            <IslandRefresh id={p.id} stale={eventsStale} tab="evenements" path="events" label="Relevé de la préparation KvK et des événements…" />
            <PrepCard prep={p.prep} checkedAt={p.prepAt} />
            <EventScoresCard scores={p.eventScores} checkedAt={p.eventsAt} />
            <BattleRecordCard record={p.battleRecord} />
          </div>,
          history,
          <Card key="c" title="Trouver le joueur">
            <PlayerLocator
              id={p.id}
              nickname={p.nickname}
              initial={{
                kingdomId: p.kingdomId,
                x: p.x,
                y: p.y,
                coordsAt: p.coordsAt?.toISOString() ?? null,
                shieldEndsAt: p.shieldEndsAt?.toISOString() ?? null,
                burnEndsAt: p.burnEndsAt?.toISOString() ?? null,
              }}
            />
          </Card>,
        ]}
      />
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
        <img src={img(icon)!} alt={label} loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-contain p-1.5" />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center text-[10px] uppercase tracking-wide text-dim">{label}</span>
      )}
      <span className="num absolute right-0.5 top-0.5 whitespace-nowrap rounded bg-bg/80 px-1 text-[10px] font-bold leading-tight text-ink">{top}</span>
      <span className="num absolute inset-x-0 bottom-0 whitespace-nowrap bg-bg/75 text-center text-[11px] font-bold leading-tight text-ink">Nv {lvl}</span>
    </div>
  );
}

