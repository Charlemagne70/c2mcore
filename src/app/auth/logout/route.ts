import { destroySession } from "@/lib/auth/session";
import { siteUrl } from "@/lib/auth/urls";

/** Déconnexion (POST uniquement : un simple lien ne peut pas déconnecter). */
export async function POST(req: Request) {
  await destroySession();
  return Response.redirect(siteUrl("/", req), 303);
}
