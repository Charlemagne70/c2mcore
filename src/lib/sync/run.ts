import { prisma } from "@/lib/db";

/** Exécute un job en le journalisant dans SyncRun. */
export async function logged<T>(job: string, fn: () => Promise<T>, count?: (r: T) => { requests?: number; items?: number }) {
  const run = await prisma.syncRun.create({ data: { job } });
  try {
    const result = await fn();
    const c = count?.(result) ?? {};
    await prisma.syncRun.update({
      where: { id: run.id },
      data: { status: "ok", finishedAt: new Date(), requests: c.requests ?? 0, items: c.items ?? 0, message: JSON.stringify(result).slice(0, 2000) },
    });
    return result;
  } catch (e) {
    await prisma.syncRun.update({
      where: { id: run.id },
      data: { status: "error", finishedAt: new Date(), message: String((e as Error).stack ?? e).slice(0, 2000) },
    });
    throw e;
  }
}
