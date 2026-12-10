/** Heure courante, isolée pour les composants serveur (rendus à chaque requête). */
export const nowMs = () => Date.now();
export const hoursAgo = (h: number) => new Date(nowMs() - h * 3600_000);
