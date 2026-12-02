import { NextResponse } from "next/server";
import { withAuth } from "@/lib/with-auth";
import { fetchOffers, type OfferChain } from "@/lib/offers";

const CHAINS = new Set<OfferChain | "all">(["all", "lidl", "kaufland", "penny"]);

export const GET = withAuth(async function GET(request) {
  const url = new URL(request.url);
  const chainRaw = (url.searchParams.get("chain") ?? "all").toLowerCase();
  const chain = CHAINS.has(chainRaw as OfferChain | "all")
    ? (chainRaw as OfferChain | "all")
    : "all";
  const q = url.searchParams.get("q") ?? "";
  const kauflandStoreId = url.searchParams.get("kauflandStoreId");
  const pennyRegion = url.searchParams.get("pennyRegion");

  const data = await fetchOffers({
    chain,
    q,
    kauflandStoreId,
    pennyRegion,
  });

  return NextResponse.json(data, {
    headers: {
      // Client may revalidate; server also caches upstream payloads.
      "Cache-Control": "private, max-age=60",
    },
  });
});
