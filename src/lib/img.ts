/**
 * Images du jeu et avatars : servis depuis notre domaine via /img/…, pour que
 * le navigateur et l'API ne pointent jamais vers les sites des sources (le CDN
 * du jeu refuse d'ailleurs l'affichage direct, protection anti-bot).
 */
interface Origin {
  /** Préfixe sous /img/ ("" pour la source principale, historique). */
  prefix: string;
  url: string;
  paths: RegExp;
}

const ORIGINS: Origin[] = [
  { prefix: "jl/", url: "https://jeabslist.com/", paths: /^(avatars\/[a-f0-9]{8,64}|assets\/preset_avatars\/\d{1,8}|assets\/avatar_frames\/\d{1,10}|assets\/decorate\/(skin_icons|chat|assemble)\/[\w-]{1,80})\.(png|webp|jpe?g)$/ },
  { prefix: "", url: "https://mightpulse.com/", paths: /^(assets\/icons|static\/charms)\/[\w.-]{1,120}\.(png|webp|jpe?g)$/ },
];

/** Chemin demandé sous /img/ -> URL d'origine autorisée, sinon null. */
export function proxiedSource(path: string): string | null {
  for (const o of ORIGINS) {
    if (o.prefix && !path.startsWith(o.prefix)) continue;
    const rest = path.slice(o.prefix.length);
    if (o.paths.test(rest)) return o.url + rest;
  }
  return null;
}

/** Ancien nom, gardé pour les tests : chemin MightPulse autorisé, sinon null. */
export function proxiedPath(path: string): string | null {
  return ORIGINS[1].paths.test(path) ? path : null;
}

/** URL à mettre dans <img src> : réécrite vers /img/… si l'image vient d'une source. */
export function img(u: string | null | undefined): string | null {
  if (!u) return null;
  for (const o of ORIGINS) {
    if (!u.startsWith(o.url)) continue;
    const rest = u.slice(o.url.length).split(/[?#]/)[0];
    return o.paths.test(rest) ? `/img/${o.prefix}${rest}` : u;
  }
  return u;
}
