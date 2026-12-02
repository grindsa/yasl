import { NextResponse } from "next/server";
import { withAuth } from "@/lib/with-auth";
import { searchStores } from "@/lib/offers";

export const GET = withAuth(async function GET(request) {
  const url = new URL(request.url);
  const chainRaw = (url.searchParams.get("chain") ?? "").toLowerCase();
  const q = url.searchParams.get("q") ?? "";

  if (chainRaw !== "kaufland" && chainRaw !== "penny") {
    return NextResponse.json(
      { error: "chain must be kaufland|penny" },
      { status: 400 },
    );
  }
  if (q.trim().length < 2) {
    return NextResponse.json({ stores: [] });
  }

  try {
    const stores = await searchStores(chainRaw, q);
    return NextResponse.json({ stores });
  } catch (err) {
    return NextResponse.json(
      {
        stores: [],
        error: err instanceof Error ? err.message : "store_search_failed",
      },
      { status: 502 },
    );
  }
});
