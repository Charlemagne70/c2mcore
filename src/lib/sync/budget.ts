/**
 * Attend une synchro à la demande au plus `ms` : au-delà la page s'affiche avec
 * ce qu'elle a, et la synchro continue en arrière-plan (visible à la visite suivante).
 */
export async function within<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((resolve) => { timer = setTimeout(() => resolve(fallback), ms); });
  try {
    return await Promise.race([work.catch(() => fallback), late]);
  } finally {
    clearTimeout(timer);
  }
}
