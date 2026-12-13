/**
 * Images du jeu : le CDN d'origine refuse l'affichage direct dans le navigateur
 * (protection anti-bot), on les sert donc depuis notre domaine via /img/….
 */
const ORIGIN = "https://mightpulse.com/";
const PROXIED = /^(assets\/icons|static\/charms)\/[\w.-]{1,120}\.(png|webp|jpe?g)$/;

/** Chemin relatif autorisé par le proxy (ex. "assets/icons/x.png"), sinon null. */
export function proxiedPath(path: string): string | null {
  return PROXIED.test(path) ? path : null;
}

/** URL à mettre dans <img src> : réécrite vers /img/… si l'image vient du CDN du jeu. */
export function img(u: string | null | undefined): string | null {
  if (!u) return null;
  if (u.startsWith(ORIGIN)) {
    const p = proxiedPath(u.slice(ORIGIN.length).split(/[?#]/)[0]);
    return p ? `/img/${p}` : u;
  }
  return u;
}

export const IMG_ORIGIN = ORIGIN;
