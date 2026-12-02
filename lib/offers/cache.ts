import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { dataRoot } from "@/lib/data-paths";

/** Default TTL: 3 hours (offers usually change weekly). */
export const OFFERS_CACHE_TTL_MS = 3 * 60 * 60 * 1000;

type CacheEntry<T> = {
  expiresAt: number;
  value: T;
};

const memory = new Map<string, CacheEntry<unknown>>();

function cacheDir(): string {
  return join(dataRoot(), "cache", "offers");
}

function safeKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 180);
}

export async function getCached<T>(key: string): Promise<T | null> {
  const now = Date.now();
  const mem = memory.get(key) as CacheEntry<T> | undefined;
  if (mem && mem.expiresAt > now) return mem.value;

  try {
    const path = join(cacheDir(), `${safeKey(key)}.json`);
    const raw = await readFile(path, "utf8");
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (
      parsed &&
      typeof parsed.expiresAt === "number" &&
      parsed.expiresAt > now &&
      "value" in parsed
    ) {
      memory.set(key, parsed as CacheEntry<unknown>);
      return parsed.value;
    }
  } catch {
    // miss / corrupt — ignore
  }
  return null;
}

export async function setCached<T>(
  key: string,
  value: T,
  ttlMs = OFFERS_CACHE_TTL_MS,
): Promise<void> {
  const entry: CacheEntry<T> = {
    expiresAt: Date.now() + ttlMs,
    value,
  };
  memory.set(key, entry as CacheEntry<unknown>);
  try {
    const dir = cacheDir();
    await mkdir(dir, { recursive: true });
    await writeFile(
      join(dir, `${safeKey(key)}.json`),
      JSON.stringify(entry),
      "utf8",
    );
  } catch {
    // Disk cache is best-effort (e.g. read-only DATA_DIR).
  }
}

export async function cachedFetch<T>(
  key: string,
  loader: () => Promise<T>,
  ttlMs = OFFERS_CACHE_TTL_MS,
): Promise<T> {
  const hit = await getCached<T>(key);
  if (hit != null) return hit;
  const value = await loader();
  await setCached(key, value, ttlMs);
  return value;
}
