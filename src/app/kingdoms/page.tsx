import Link from "next/link";
import { connection } from "next/server";
import { CountUp } from "@/components/count-up";
import { Glyph } from "@/components/glyphs";
import { KingdomBoard } from "@/components/kingdom-board";
import { Empty, PageTitle } from "@/components/ui";
import { formatPercent, formatPower } from "@/lib/format";
import { getKingdomBoard } from "@/lib/queries";
import { nowMs } from "@/lib/time";
import { getT } from "@/i18n/server";
import { msg } from "@/i18n/translate";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Royaumes") };
}

const MEDALS = [
  { label: msg("1er"), badge: "bg-gold text-bg", ring: "border-gold/70 shadow-[0_0_40px_-12px_var(--gold)]" },
  { label: msg("2e"), badge: "bg-slate-300 text-bg", ring: "border-slate-300/40" },
  { label: msg("3e"), badge: "bg-amber-700 text-ink", ring: "border-amber-700/50" },
];

export default async function KingdomsPage() {
  await connection();
  const rows = await getKingdomBoard();
  const now = nowMs();
  const { t, tag } = await getT();
  if (rows.length === 0) return <Empty>{t("Aucun royaume indexé.")}</Empty>;

  const podium = rows.slice(0, 3);
  const total = rows.reduce((s, r) => s + r.power, 0);
  const players = rows.reduce((s, r) => s + r.players, 0);
  const rising = [...rows].filter((r) => r.pct != null && r.power > 5e10).sort((a, b) => b.pct! - a.pct!)[0];
  const climber = [...rows].filter((r) => r.prevRank != null).sort((a, b) => b.prevRank! - b.rank - (a.prevRank! - a.rank))[0];

  return (
    <div className="space-y-6">
      <PageTitle kicker={t("Classement")} title={t("Royaumes")}>
        {t("Puissance, progression, top 100, kills et palmarès KvK de {n} royaumes. Choisis un critère, filtre par âge de royaume pour te comparer à ta génération.", { n: rows.length.toLocaleString(tag) })}
      </PageTitle>

      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {podium.map((k, i) => (
          <Link
            key={k.id}
            href={`/kingdoms/${k.id}`}
            className={`panel group relative overflow-hidden border px-3 py-3 transition sm:px-5 sm:py-5 hover:-translate-y-1 ${MEDALS[i].ring} ${i === 0 ? "sm:order-2" : i === 1 ? "sm:order-1" : "sm:order-3"}`}
          >
            <div className="flex items-center justify-between">
              <span className={`num rounded-full px-1.5 py-0.5 text-[10px] font-black sm:px-2 sm:text-[11px] ${MEDALS[i].badge}`}>{t(MEDALS[i].label)}</span>
              {i === 0 && <span className="text-gold">{Glyph.crown("h-5 w-5")}</span>}
            </div>
            <p className="mt-2 font-[family-name:var(--font-display)] text-xl font-bold sm:mt-3 sm:text-3xl text-ink group-hover:text-gold">#{k.id}</p>
            <p className="num mt-1 text-base font-black text-gold sm:text-2xl">{formatPower(k.power)}</p>
            <dl className="mt-3 hidden grid-cols-3 gap-2 text-xs sm:grid">
              <div><dt className="text-dim">Top 100</dt><dd className="num font-semibold text-ink">{formatPower(k.top100)}</dd></div>
              <div><dt className="text-dim">{t("7 jours")}</dt><dd className="num font-semibold text-good">{k.pct != null ? `+${formatPercent(k.pct, 0, tag)}` : "—"}</dd></div>
              <div><dt className="text-dim">KvK</dt><dd className="num font-semibold text-ink">{t("{w}V–{l}D", { w: k.wins, l: k.games - k.wins })}</dd></div>
            </dl>
          </Link>
        ))}
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="tile px-4 py-3">
          <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-dim">{t("Puissance cumulée")}</dt>
          <dd className="num mt-1 text-xl font-bold text-ink">{formatPower(total)}</dd>
        </div>
        <div className="tile px-4 py-3">
          <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-dim">{t("Joueurs recensés")}</dt>
          <dd className="mt-1 text-xl font-bold text-ink"><CountUp value={players} /></dd>
        </div>
        {rising && (
          <Link href={`/kingdoms/${rising.id}`} className="tile px-4 py-3">
            <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-dim">{t("Plus forte hausse (7 j)")}</dt>
            <dd className="mt-1 text-xl font-bold text-ink">#{rising.id} <span className="num text-base text-good">+{formatPercent(rising.pct!, 0, tag)}</span></dd>
          </Link>
        )}
        {climber && climber.prevRank! > climber.rank && (
          <Link href={`/kingdoms/${climber.id}`} className="tile px-4 py-3">
            <dt className="text-[10px] font-semibold uppercase tracking-[0.14em] text-dim">{t("Plus belle remontée (7 j)")}</dt>
            <dd className="mt-1 text-xl font-bold text-ink">#{climber.id} <span className="num text-base text-good">▲{climber.prevRank! - climber.rank}</span></dd>
          </Link>
        )}
      </dl>

      <KingdomBoard rows={rows} now={now} />
    </div>
  );
}
