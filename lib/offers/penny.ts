import { cachedFetch } from "./cache";
import {
  fetchOffersJson,
  fetchOffersText,
  formatEuroPrice,
  matchesQuery,
  normalizeQuery,
} from "./http";
import type { ChainFetchResult, OfferItem, StoreResult } from "./types";

type PennyMarketRaw = {
  wwIdent?: string;
  marketName?: string;
  streetWithHouseNumber?: string;
  zipCode?: string;
  city?: string;
  sellingRegion?: string;
  latitude?: string;
  longitude?: string;
};

type PennyTile = {
  title?: string;
  price?: string | number;
  listPrice?: string | number;
  quantity?: string;
  basePrice?: string;
  imageRendition?: {
    tileSm?: string;
    tileMd?: string;
    tileXs?: string;
  };
};

/** Categories known to work on /.rest/offers/by-category — discover more via HTML. */
const PENNY_FALLBACK_CATEGORIES = [
  "top-angebote",
  "obst-und-gemuese",
  "kuehlregal",
  "suessigkeiten-und-snacks",
  "getraenke",
  "fleisch-und-wurst",
  "best-moments",
  "dauerhaft-im-preis-gesenkt",
  "douceur",
  "drogerie-und-haushalt",
  "weitere-angebote",
  "food-highlights-fuer-alle",
  "garten-und-baumarkt",
  "haushalt-und-wohnen",
  "kinderwelt",
  "kochen-und-backen",
  "partyspass",
  "pflanzen",
  "pflanzen-mo-sa",
  "sparen-auf-top-marken",
  "sport-und-freizeit",
  "framstag",
] as const;

function isoWeekKey(d = new Date()): string {
  // ISO week: Thursday-based year.
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const week = Math.ceil(
    ((date.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7,
  );
  return `${date.getUTCFullYear()}-${String(week).padStart(2, "0")}`;
}

function mapTile(tile: PennyTile, region: string, index: number): OfferItem | null {
  const title = tile.title?.trim();
  if (!title) return null;
  return {
    id: `penny:${region}:${title}:${tile.price ?? index}`,
    chain: "penny",
    title,
    price: formatEuroPrice(tile.price),
    unit: tile.quantity?.trim() || null,
    basePrice: tile.basePrice?.trim() || null,
    imageUrl:
      tile.imageRendition?.tileMd ||
      tile.imageRendition?.tileSm ||
      tile.imageRendition?.tileXs ||
      null,
    validFrom: null,
    validTo: null,
    storeId: region,
  };
}

async function discoverPennyCategories(): Promise<string[]> {
  return cachedFetch(
    "penny:categories",
    async () => {
      try {
        const html = await fetchOffersText("https://www.penny.de/angebote", {
          accept: "text/html",
          timeoutMs: 15_000,
        });
        const ids = [
          ...html.matchAll(/penny\.de\/angebote#(ab-[a-z]+--([a-z0-9-]+))/gi),
        ].map((m) => m[2]);
        const cleaned = [
          ...new Set(
            ids
              .map((s) => s.replace(/\d+$/, ""))
              .filter((s) => s.length > 2),
          ),
        ];
        if (cleaned.length >= 5) return cleaned;
      } catch {
        // use fallback list
      }
      return [...PENNY_FALLBACK_CATEGORIES];
    },
    12 * 60 * 60 * 1000,
  );
}

async function fetchRegionalOffers(region: string): Promise<OfferItem[]> {
  const week = isoWeekKey();
  const categories = await discoverPennyCategories();
  const merged = new Map<string, OfferItem>();

  await Promise.all(
    categories.map(async (cat) => {
      try {
        const data = await fetchOffersJson<{ offerTiles?: PennyTile[] }>(
          `https://www.penny.de/.rest/offers/by-category/${week}/${encodeURIComponent(cat)}?region=${encodeURIComponent(region)}`,
        );
        for (const [i, tile] of (data.offerTiles ?? []).entries()) {
          const item = mapTile(tile, region, i);
          if (!item) continue;
          const key = `${item.title}|${item.price ?? ""}`;
          if (!merged.has(key)) merged.set(key, item);
        }
      } catch {
        // Individual category failures are fine.
      }
    }),
  );

  if (merged.size === 0) {
    throw new Error(`Keine Penny-Angebote für Region ${region} (KW ${week})`);
  }
  return [...merged.values()];
}

/** National Schema.org fallback — less region-accurate. */
async function fetchNationalOffersFallback(): Promise<OfferItem[]> {
  const html = await fetchOffersText("https://www.penny.de/angebote", {
    accept: "text/html",
    timeoutMs: 15_000,
  });
  const blocks = [
    ...html.matchAll(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi,
    ),
  ].map((m) => m[1]);

  const merged = new Map<string, OfferItem>();
  for (const block of blocks) {
    let data: unknown;
    try {
      data = JSON.parse(block);
    } catch {
      continue;
    }
    const graphs = Array.isArray(data)
      ? data
      : data && typeof data === "object" && "@graph" in data
        ? (data as { "@graph": unknown[] })["@graph"]
        : [data];

    for (const node of graphs) {
      if (!node || typeof node !== "object") continue;
      const n = node as {
        "@type"?: string;
        itemListElement?: Array<{
          item?: {
            name?: string;
            image?: string | string[];
            offers?: { price?: string | number; priceCurrency?: string };
          };
        }>;
      };
      if (n["@type"] !== "OfferCatalog" || !Array.isArray(n.itemListElement)) {
        continue;
      }
      for (const [i, el] of n.itemListElement.entries()) {
        const item = el.item;
        const title = item?.name?.trim();
        if (!title) continue;
        const price = formatEuroPrice(item?.offers?.price);
        const image = Array.isArray(item?.image)
          ? item.image[0]
          : item?.image;
        const offer: OfferItem = {
          id: `penny:national:${title}:${price ?? i}`,
          chain: "penny",
          title,
          price,
          unit: null,
          basePrice: null,
          imageUrl: typeof image === "string" ? image : null,
          validFrom: null,
          validTo: null,
        };
        const key = `${offer.title}|${offer.price ?? ""}`;
        if (!merged.has(key)) merged.set(key, offer);
      }
    }
  }
  if (merged.size === 0) throw new Error("Penny national fallback leer");
  return [...merged.values()];
}

export async function fetchPennyOffers(
  region: string | null | undefined,
): Promise<ChainFetchResult> {
  const sellingRegion = region?.trim();
  if (!sellingRegion) {
    return {
      chain: "penny",
      ok: true,
      offers: [],
      skipped: true,
      error: "Filiale wählen",
    };
  }

  try {
    const offers = await cachedFetch(
      `penny:offers:${sellingRegion}:${isoWeekKey()}`,
      async () => {
        try {
          return await fetchRegionalOffers(sellingRegion);
        } catch {
          return await fetchNationalOffersFallback();
        }
      },
    );
    return { chain: "penny", ok: true, offers };
  } catch (err) {
    return {
      chain: "penny",
      ok: false,
      offers: [],
      error: err instanceof Error ? err.message : "Penny-Fehler",
    };
  }
}

function mapMarket(m: PennyMarketRaw): StoreResult | null {
  const id = m.wwIdent?.trim();
  const region = m.sellingRegion?.trim();
  if (!id || !region) return null;
  const street = m.streetWithHouseNumber?.trim() ?? "";
  const zip = m.zipCode?.trim() ?? "";
  const city = m.city?.trim() ?? "";
  const address = [street, [zip, city].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");
  return {
    id,
    chain: "penny",
    name: (m.marketName || `Penny ${city}`).trim(),
    address,
    zip,
    city,
    region,
    lat: m.latitude ? Number.parseFloat(m.latitude) : undefined,
    lng: m.longitude ? Number.parseFloat(m.longitude) : undefined,
  };
}

async function loadAllPennyMarkets(): Promise<StoreResult[]> {
  return cachedFetch(
    "penny:markets",
    async () => {
      const raw = await fetchOffersJson<PennyMarketRaw[]>(
        "https://www.penny.de/.rest/market",
        { timeoutMs: 20_000 },
      );
      return raw.map(mapMarket).filter((s): s is StoreResult => s != null);
    },
    24 * 60 * 60 * 1000,
  );
}

export async function searchPennyStores(query: string): Promise<StoreResult[]> {
  const q = normalizeQuery(query);
  if (q.length < 2) return [];
  const all = await loadAllPennyMarkets();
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
