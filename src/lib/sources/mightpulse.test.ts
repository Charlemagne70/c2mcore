import { afterEach, describe, expect, it, vi } from "vitest";
import { MightPulseClient, MightPulseError } from "./mightpulse";

function reply(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("MightPulseClient et quota minute", () => {
  it("côté site, un 429 échoue tout de suite sans attendre ni réessayer", async () => {
    const fetch = vi.fn(async () => reply(429, { ok: false, error: "rate_limited_minute" }, { "retry-after": "30" }));
    vi.stubGlobal("fetch", fetch);
    const client = new MightPulseClient({ apiKey: "k" });
    const started = Date.now();
    await expect(client.usage()).rejects.toBeInstanceOf(MightPulseError);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it("le worker attend la minute suivante quand il ne reste que la marge du site", async () => {
    vi.useFakeTimers();
    const reset = Math.floor(Date.now() / 1000) + 20;
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(reply(200, { ok: true }, { "x-ratelimit-remaining-minute": "40", "x-ratelimit-reset-minute": String(reset) }))
      .mockResolvedValueOnce(reply(200, { ok: true }, { "x-ratelimit-remaining-minute": "359" }));
    vi.stubGlobal("fetch", fetch);
    const client = new MightPulseClient({ apiKey: "k" });
    client.interactive = false;
    client.minuteHeadroom = 60;
    await client.kingdom(1);
    const second = client.kingdom(2);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(fetch).toHaveBeenCalledTimes(1); // toujours en attente
    await vi.advanceTimersByTimeAsync(16_000);
    await second;
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
