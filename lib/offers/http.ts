/** Shared HTTP helpers for unofficial public offer endpoints. */

export const OFFERS_USER_AGENT =
  "YASL/0.1 (Yet Another Shopping List; https://ekz.mewes-im-netz.de)";

const DEFAULT_TIMEOUT_MS = 12_000;

export async function fetchOffersText(
  url: string,
  init?: {
    accept?: string;
    timeoutMs?: number;
  },
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    init?.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  );
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": OFFERS_USER_AGENT,
        Accept: init?.accept ?? "*/*",
        "Accept-Language": "de-DE,de;q=0.9",
      },
      // Unofficial sources change often — cache ourselves, not via Next fetch cache.
      cache: "no-store",
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchOffersJson<T>(
  url: string,
  init?: { timeoutMs?: number },
): Promise<T> {
  const text = await fetchOffersText(url, {
    accept: "application/json",
    timeoutMs: init?.timeoutMs,
  });
  return JSON.parse(text) as T;
}

export function formatEuroPrice(value: unknown): string | null {
  if (value == null || value === "") return null;
  const n =
    typeof value === "number"
      ? value
      : Number.parseFloat(String(value).replace(",", ".").replace(/[^\d.-]/g, ""));
  if (!Number.isFinite(n)) {
    const s = String(value).trim();
    return s || null;
  }
  return `${n.toFixed(2).replace(".", ",")} €`;
}

export function normalizeQuery(q: string): string {
  return q.trim().toLowerCase().replace(/\s+/g, " ");
}

export function matchesQuery(
  haystacks: Array<string | null | undefined>,
  query: string,
): boolean {
  const q = normalizeQuery(query);
  if (!q) return true;
  const hay = haystacks
    .filter((h): h is string => typeof h === "string" && h.length > 0)
    .join(" ")
    .toLowerCase();
  return hay.includes(q);
}
