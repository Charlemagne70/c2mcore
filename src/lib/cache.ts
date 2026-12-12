/**
 * Mémoïsation en mémoire avec durée de vie, pour les calculs lourds dont les
 * données ne changent qu'à la synchro (classements, Elo, historique KvK).
 * Les appels simultanés partagent la même promesse ; une erreur n'est pas gardée.
 */
const store = new Map<string, { at: number; value: Promise<unknown> }>();

export function memo<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  const now = Date.now();
  if (hit && now - hit.at < ttlMs) return hit.value as Promise<T>;
  const value = fn();
  store.set(key, { at: now, value });
  value.catch(() => store.delete(key));
  return value;
}
