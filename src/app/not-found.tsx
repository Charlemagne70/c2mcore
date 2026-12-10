import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-20 text-center">
      <div className="text-6xl font-bold text-gold">404</div>
      <p className="mt-3 text-dim">Cette page n&apos;existe pas ou ce joueur n&apos;est pas encore indexé.</p>
      <Link href="/" className="mt-6 inline-block rounded-xl bg-gold px-5 py-2 font-semibold text-bg">Retour à l&apos;accueil</Link>
    </div>
  );
}
