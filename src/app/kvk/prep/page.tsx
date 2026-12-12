import { redirect } from "next/navigation";

/** Ancienne adresse de l'atelier. */
export default async function OldPrep({ searchParams }: { searchParams: Promise<{ kid?: string }> }) {
  const { kid } = await searchParams;
  redirect(kid && /^\d{1,5}$/.test(kid) ? `/atelier?kid=${kid}` : "/atelier");
}
