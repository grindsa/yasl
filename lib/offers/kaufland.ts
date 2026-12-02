import { cachedFetch } from "./cache";
import {
  fetchOffersJson,
  fetchOffersText,
  formatEuroPrice,
  matchesQuery,
  normalizeQuery,
} from "./http";
import type { ChainFetchResult, OfferItem, StoreResult } from "./types";

type KlStoreRaw = {
  n?: string;
  cn?: string;
  sn?: string;
  pc?: string;
  t?: string;
  lat?: string;
  lng?: string;
};

type KlOfferRaw = {
  offerId?: string;
  klNr?: string;
  title?: string;
  detailTitle?: string;
  detailDescription?: string;
  price?: number | string;
  formattedPrice?: string;
  formattedOldPrice?: string;
  unit?: string;
  basePrice?: string;
  formattedBasePrice?: string;
  listImage?: string;
  salesFrom?: string;
  salesTo?: string;
  discount?: number;
};

function parseSsrOfferData(html: string): KlOfferRaw[] {
  const marker = '"component":"StandaloneOfferCategory"';
  const idx = html.indexOf(marker);
  if (idx < 0) throw new Error("Kaufland SSR OfferCategory nicht gefunden");

  // Walk backwards to the start of the JSON object assigned to window.SSR[…].
  let start = html.lastIndexOf("{", idx);
  if (start < 0) throw new Error("Kaufland SSR JSON-Start fehlt");

  let depth = 0;
  let end = -1;
  let inString = false;
  let escape = false;
  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (escape) escape = false;
      else if (ch === "\\") escape = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        end = i + 1;
        break;
      }
    }
  }
  if (end < 0) throw new Error("Kaufland SSR JSON unvollständig");

  const data = JSON.parse(html.slice(start, end)) as {
    props?: { offerData?: Array<{ offers?: KlOfferRaw[] }> };
  };
  const offers: KlOfferRaw[] = [];
  for (const cat of data.props?.offerData ?? []) {
    for (const o of cat.offers ?? []) offers.push(o);
  }
  return offers;
}

function decodeKlText(raw: string): string {
  return raw
    .replace(/&#x2028;/gi, " ")
    .replace(/\u2028/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function pickKlTitle(o: KlOfferRaw): string {
  const brand = decodeKlText(o.title ?? "");
  const detail = decodeKlText(o.detailTitle ?? "");
  const desc = decodeKlText(o.detailDescription ?? "");
  // Loyalty badge often overwrites detailTitle with "*Mit Kaufland Card".
  if (detail && !detail.startsWith("*")) return detail;
  if (brand && desc) return `${brand} ${desc}`;
  return brand || detail || desc;
}

function mapOffer(o: KlOfferRaw, storeId: string): OfferItem | null {
  const title = pickKlTitle(o);
  if (!title) return null;
  const price =
    formatEuroPrice(o.formattedPrice ?? o.price) ??
    (typeof o.formattedPrice === "string" ? `${o.formattedPrice} €` : null);
  return {
    id: `kaufland:${storeId}:${o.offerId ?? o.klNr ?? title}`,
    chain: "kaufland",
    title,
    price,
    unit: o.unit?.trim() || null,
    basePrice: (o.formattedBasePrice || o.basePrice || null)?.trim() || null,
    imageUrl: o.listImage || null,
    validFrom: o.salesFrom ?? null,
    validTo: o.salesTo ?? null,
    storeId,
  };
}

export async function fetchKauflandOffers(
  storeId: string | null | undefined,
): Promise<ChainFetchResult> {
  const id = storeId?.trim();
  if (!id) {
    return {
      chain: "kaufland",
      ok: true,
      offers: [],
      skipped: true,
      error: "Filiale wählen",
    };
  }

  try {
    const offers = await cachedFetch(`kaufland:offers:${id}`, async () => {
      const html = await fetchOffersText(
        `https://filiale.kaufland.de/angebote.storeName=${encodeURIComponent(id)}.html`,
        { accept: "text/html", timeoutMs: 18_000 },
      );
      const raw = parseSsrOfferData(html);
      return raw
        .map((o) => mapOffer(o, id))
        .filter((o): o is OfferItem => o != null);
    });
    return { chain: "kaufland", ok: true, offers };
  } catch (err) {
    return {
      chain: "kaufland",
      ok: false,
      offers: [],
      error: err instanceof Error ? err.message : "Kaufland-Fehler",
    };
  }
}

function mapStore(s: KlStoreRaw): StoreResult | null {
  const id = s.n?.trim();
  if (!id) return null;
  const street = s.sn?.trim() ?? "";
  const zip = s.pc?.trim() ?? "";
  const city = s.t?.trim() ?? "";
  const address = [street, [zip, city].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");
  return {
    id,
    chain: "kaufland",
    name: (s.cn || `Kaufland ${city}`).trim(),
    address,
    zip,
    city,
    lat: s.lat ? Number.parseFloat(s.lat) : undefined,
    lng: s.lng ? Number.parseFloat(s.lng) : undefined,
  };
}

async function loadAllKauflandStores(): Promise<StoreResult[]> {
  return cachedFetch("kaufland:stores", async () => {
    const raw = await fetchOffersJson<KlStoreRaw[]>(
      "https://filiale.kaufland.de/.klstorefinder.json",
      { timeoutMs: 20_000 },
    );
    return raw.map(mapStore).filter((s): s is StoreResult => s != null);
  }, 24 * 60 * 60 * 1000);
}

export async function searchKauflandStores(query: string): Promise<StoreResult[]> {
  const q = normalizeQuery(query);
  if (q.length < 2) return [];
  const all = await loadAllKauflandStores();
  const scored = all
    .filter((s) =>
      matchesQuery([s.name, s.address, s.zip, s.city, s.id], q),
    )
    .map((s) => {
      let score = 0;
      if (s.zip.startsWith(q.replace(/\s/g, ""))) score += 100;
      if (s.city.toLowerCase().startsWith(q)) score += 50;
      if (s.name.toLowerCase().includes(q)) score += 20;
      return { s, score };
    })
    .sort((a, b) => b.score - a.score || a.s.name.localeCompare(b.s.name, "de"));
  return scored.slice(0, 40).map((x) => x.s);
}
