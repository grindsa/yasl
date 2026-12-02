export type OfferChain = "lidl" | "kaufland" | "penny";

export type OfferItem = {
  id: string;
  chain: OfferChain;
  title: string;
  price: string | null;
  unit: string | null;
  basePrice: string | null;
  imageUrl: string | null;
  validFrom: string | null;
  validTo: string | null;
  storeId?: string;
};

export type OfferSourceStatus = {
  chain: OfferChain;
  ok: boolean;
  count: number;
  error?: string;
  skipped?: boolean;
};

export type OffersResponse = {
  offers: OfferItem[];
  sources: OfferSourceStatus[];
  fetchedAt: string;
};

export type StoreResult = {
  id: string;
  chain: "kaufland" | "penny";
  name: string;
  address: string;
  zip: string;
  city: string;
  /** Penny selling region (required for regional offers). */
  region?: string;
  lat?: number;
  lng?: number;
  distanceKm?: number;
};

export type ChainFetchResult = {
  chain: OfferChain;
  ok: boolean;
  offers: OfferItem[];
  error?: string;
  skipped?: boolean;
};
