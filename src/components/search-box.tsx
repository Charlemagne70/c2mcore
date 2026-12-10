export function SearchBox({ defaultValue = "", big = false }: { defaultValue?: string; big?: boolean }) {
  return (
    <form action="/search" className="flex w-full gap-2">
      <input
        name="q"
        defaultValue={defaultValue}
        placeholder="Pseudo, Governor ID ou n° de royaume…"
        aria-label="Rechercher"
        className={`w-full rounded-xl border border-line bg-bg/70 px-4 text-ink placeholder:text-dim focus:border-gold focus:outline-none ${big ? "h-14 text-lg" : "h-10"}`}
      />
      <button
        className={`rounded-xl bg-gold px-5 font-semibold text-bg hover:brightness-110 ${big ? "h-14" : "h-10"}`}
      >
        Chercher
      </button>
    </form>
  );
}
