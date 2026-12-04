import { fetchKauflandOffers, searchKauflandStores } from "./kaufland";
import { fetchLidlOffers } from "./lidl";
import { fetchPennyOffers, searchPennyStores } from "./penny";
import { matchesQuery, normalizeQuery } from "./http";
import type {
  OfferChain,
  OfferItem,
  OfferSourceStatus,
  OffersResponse,
  StoreResult,
} from "./types";

export type { OfferChain, OfferItem, OffersResponse, StoreResult } from "./types";

export type FetchOffersParams = {
  chain?: OfferChain | "all";
  q?: string;
  kauflandStoreId?: string | null;
  pennyRegion?: string | null;
};

function sourceFrom(
  chain: OfferChain,
  result: {
    ok: boolean;
    offers: OfferItem[];
    error?: string;
    skipped?: boolean;
  },
): OfferSourceStatus {
  return {
    chain,
    ok: result.ok,
    count: result.offers.length,
    error: result.error,
    skipped: result.skipped,
  };
}

export async function fetchOffers(
  params: FetchOffersParams = {},
): Promise<OffersResponse> {
  const chain = params.chain ?? "all";
  const want = (c: OfferChain) => chain === "all" || chain === c;

  const tasks: Array<Promise<{
    chain: OfferChain;
    ok: boolean;
    offers: OfferItem[];
    error?: string;
    skipped?: boolean;
  }>> = [];

  if (want("lidl")) tasks.push(fetchLidlOffers());
  if (want("kaufland")) {
    tasks.push(fetchKauflandOffers(params.kauflandStoreId));
  }
  if (want("penny")) tasks.push(fetchPennyOffers(params.pennyRegion));

  const results = await Promise.all(tasks);
  const sources = results.map((r) => sourceFrom(r.chain, r));
  let offers = results.flatMap((r) => r.offers);

  // Guard React list keys / accidental upstream duplicates.
  const seenIds = new Set<string>();
  offers = offers.filter((o) => {
    if (seenIds.has(o.id)) return false;
    seenIds.add(o.id);
    return true;
  });

  const q = params.q?.trim() ?? "";
  if (q) {
    offers = offers.filter((o) =>
      matchesQuery([o.title, o.unit, o.chain], normalizeQuery(q)),
    );
  }

  // Stable-ish order: by chain (kaufland, lidl, penny), then title.
  const chainOrder: Record<OfferChain, number> = {
    kaufland: 0,
    lidl: 1,
    penny: 2,
  };
  offers.sort(
    (a, b) =>
      chainOrder[a.chain] - chainOrder[b.chain] ||
      a.title.localeCompare(b.title, "de"),
  );

  return {
    offers,
    sources,
    fetchedAt: new Date().toISOString(),
  };
}

export async function searchStores(
  chain: "kaufland" | "penny",
  query: string,
): Promise<StoreResult[]> {
  if (chain === "kaufland") return searchKauflandStores(query);
  return searchPennyStores(query);
}
