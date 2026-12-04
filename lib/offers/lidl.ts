import { cachedFetch } from "./cache";
import { fetchOffersJson, formatEuroPrice } from "./http";
import type { ChainFetchResult, OfferItem } from "./types";

type LidlFlyerMeta = {
  name?: string;
  title?: string;
  status?: string;
  isActive?: boolean;
  flyerJson?: string;
  flyerUrlAbsolute?: string;
  regionAliasAbsoluteUrl?: string;
  offerStartDate?: string;
  offerEndDate?: string;
  startDate?: string;
  endDate?: string;
};

type LidlOverview = {
  categories?: Array<{
    subcategories?: Array<{
      flyers?: LidlFlyerMeta[];
    }>;
  }>;
};

type LidlProduct = {
  productId?: string;
  title?: string;
  price?: string | number;
  image?: string;
  url?: string;
};

type LidlFlyerResponse = {
  flyer?: {
    products?: Record<string, LidlProduct>;
    offerStartDate?: string;
    offerEndDate?: string;
    startDate?: string;
    endDate?: string;
  };
};

function extractFlyerIdentifier(flyer: LidlFlyerMeta): string | null {
  if (flyer.flyerJson) {
    try {
      const u = new URL(flyer.flyerJson, "https://endpoints.leaflets.schwarz/");
      const id = u.searchParams.get("flyer_identifier");
      if (id) return id;
    } catch {
      // fall through
    }
  }
  const abs = flyer.flyerUrlAbsolute || flyer.regionAliasAbsoluteUrl || "";
  const m = abs.match(/\/l\/prospekte\/([^/?#]+)/);
  return m?.[1] ?? null;
}

function isNationalAktionsprospekt(flyer: LidlFlyerMeta): boolean {
  const urls = [flyer.flyerUrlAbsolute, flyer.regionAliasAbsoluteUrl]
    .filter(Boolean)
    .join(" ");
  const name = `${flyer.name ?? ""} ${flyer.title ?? ""}`.toLowerCase();
  const national = urls.includes("/ar/0");
  const aktion =
    name.includes("aktionsprospekt") || name.includes("aktuelle angebote");
  return national && (aktion || Boolean(flyer.flyerJson));
}

async function pickNationalFlyer(): Promise<{
  identifier: string;
  validFrom: string | null;
  validTo: string | null;
}> {
  const overview = await fetchOffersJson<LidlOverview>(
    "https://endpoints.leaflets.schwarz/v4/overview?client_locale=lidl/de-DE",
  );
  const flyers: LidlFlyerMeta[] = [];
  for (const cat of overview.categories ?? []) {
    for (const sub of cat.subcategories ?? []) {
      for (const f of sub.flyers ?? []) flyers.push(f);
    }
  }

  const candidates = flyers.filter(
    (f) => f.isActive !== false && (f.status === "current" || !f.status),
  );
  const national =
    candidates.find(isNationalAktionsprospekt) ??
    candidates.find((f) => {
      const urls = `${f.flyerUrlAbsolute ?? ""} ${f.regionAliasAbsoluteUrl ?? ""}`;
      return urls.includes("/ar/0");
    }) ??
    candidates[0];

  if (!national) throw new Error("Kein Lidl-Prospekt gefunden");
  const identifier = extractFlyerIdentifier(national);
  if (!identifier) throw new Error("Lidl flyer_identifier fehlt");

  return {
    identifier,
    validFrom: national.offerStartDate ?? national.startDate ?? null,
    validTo: national.offerEndDate ?? national.endDate ?? null,
  };
}

function mapProducts(
  products: Record<string, LidlProduct>,
  validFrom: string | null,
  validTo: string | null,
): OfferItem[] {
  const out: OfferItem[] = [];
  const seenProductIds = new Set<string>();
  for (const [key, p] of Object.entries(products)) {
    const title = typeof p.title === "string" ? p.title.trim() : "";
    if (!title) continue;
    // Flyer entries can repeat the same productId under different keys.
    const productId =
      typeof p.productId === "string" && p.productId.trim()
        ? p.productId.trim()
        : null;
    if (productId) {
      if (seenProductIds.has(productId)) continue;
      seenProductIds.add(productId);
    }
    out.push({
      id: `lidl:${productId ?? key}`,
      chain: "lidl",
      title,
      price: formatEuroPrice(p.price),
      unit: null,
      basePrice: null,
      imageUrl: typeof p.image === "string" ? p.image : null,
      validFrom,
      validTo,
    });
  }
  return out;
}

export async function fetchLidlOffers(): Promise<ChainFetchResult> {
  try {
    const offers = await cachedFetch("lidl:national:v2", async () => {
      const meta = await pickNationalFlyer();
      const url =
        `https://endpoints.leaflets.schwarz/v4/flyer` +
        `?flyer_identifier=${encodeURIComponent(meta.identifier)}` +
        `&region_code=0&client=lidl`;
      const data = await fetchOffersJson<LidlFlyerResponse>(url);
      const products = data.flyer?.products ?? {};
      const validFrom =
        data.flyer?.offerStartDate ??
        data.flyer?.startDate ??
        meta.validFrom;
      const validTo =
        data.flyer?.offerEndDate ?? data.flyer?.endDate ?? meta.validTo;
      return mapProducts(products, validFrom, validTo);
    });
    return { chain: "lidl", ok: true, offers };
  } catch (err) {
    return {
      chain: "lidl",
      ok: false,
      offers: [],
      error: err instanceof Error ? err.message : "Lidl-Fehler",
    };
  }
}
