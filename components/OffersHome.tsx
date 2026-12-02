"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ListPickerSheet, type PickerList } from "@/components/ListPickerSheet";
import { StorePickerSheet } from "@/components/StorePickerSheet";
import type { OfferChain, OfferItem, OfferSourceStatus } from "@/lib/offers/types";
import {
  readLastListId,
  readOffersPrefs,
  saveSelectedStore,
  writeLastListId,
  type SavedStore,
} from "@/lib/offers/prefs";

type FilterChain = "all" | OfferChain;

const CHAIN_FILTERS: { id: FilterChain; label: string }[] = [
  { id: "all", label: "Alle" },
  { id: "lidl", label: "Lidl" },
  { id: "kaufland", label: "Kaufland" },
  { id: "penny", label: "Penny" },
];

const CHAIN_BADGE: Record<
  OfferChain,
  { label: string; className: string }
> = {
  kaufland: {
    label: "Kaufland",
    className: "bg-sky/25 text-foreground",
  },
  lidl: {
    label: "Lidl",
    className: "bg-accent-soft text-foreground",
  },
  penny: {
    label: "Penny",
    className: "bg-surface text-foreground",
  },
};

function formatValidity(from: string | null, to: string | null): string | null {
  if (!from && !to) return null;
  const fmt = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString("de-DE", {
      day: "2-digit",
      month: "2-digit",
    });
  };
  if (from && to) return `${fmt(from)}–${fmt(to)}`;
  if (to) return `bis ${fmt(to)}`;
  return `ab ${fmt(from!)}`;
}

function PlusIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      aria-hidden
    >
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </svg>
  );
}

function PinIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 21s7-4.5 7-11a7 7 0 1 0-14 0c0 6.5 7 11 7 11Z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}

export function OffersHome() {
  const [filter, setFilter] = useState<FilterChain>("all");
  const [query, setQuery] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [kaufland, setKaufland] = useState<SavedStore | null>(null);
  const [penny, setPenny] = useState<SavedStore | null>(null);
  const [prefsReady, setPrefsReady] = useState(false);

  const [offers, setOffers] = useState<OfferItem[] | null>(null);
  const [sources, setSources] = useState<OfferSourceStatus[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [lists, setLists] = useState<PickerList[]>([]);
  const [lastListId, setLastListId] = useState<string | null>(null);

  const [storePicker, setStorePicker] = useState<"kaufland" | "penny" | null>(
    null,
  );
  const [listPicker, setListPicker] = useState<{
    title: string;
  } | null>(null);
  const [addBusy, setAddBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const prefs = readOffersPrefs();
    setKaufland(prefs.kaufland ?? null);
    setPenny(prefs.penny ?? null);
    setLastListId(readLastListId());
    setPrefsReady(true);
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQ(query.trim()), 250);
    return () => window.clearTimeout(t);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/lists", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { lists: PickerList[] };
        if (!cancelled) setLists(data.lists);
      } catch {
        // picker will show empty
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  const loadOffers = useCallback(async () => {
    if (!prefsReady) return;
    setOffers(null);
    setLoadError(null);
    const params = new URLSearchParams();
    if (filter !== "all") params.set("chain", filter);
    if (debouncedQ) params.set("q", debouncedQ);
    if (kaufland?.id) params.set("kauflandStoreId", kaufland.id);
    if (penny?.region) params.set("pennyRegion", penny.region);

    try {
      const res = await fetch(`/api/offers?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("load_failed");
      const data = (await res.json()) as {
        offers: OfferItem[];
        sources: OfferSourceStatus[];
      };
      setOffers(data.offers);
      setSources(data.sources);
    } catch {
      setLoadError("Angebote konnten nicht geladen werden.");
      setOffers([]);
      setSources([]);
    }
  }, [prefsReady, filter, debouncedQ, kaufland?.id, penny?.region]);

  useEffect(() => {
    void loadOffers();
  }, [loadOffers, reloadToken]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const activeStore: SavedStore | null =
    filter === "penny"
      ? penny
      : filter === "kaufland"
        ? kaufland
        : kaufland ?? penny;

  const storeHint = useMemo(() => {
    if (filter === "kaufland" && !kaufland) {
      return "Wähle eine Kaufland-Filiale, um Knüller mit Preisen zu sehen.";
    }
    if (filter === "penny" && !penny) {
      return "Wähle einen Penny-Markt für regionale Angebote.";
    }
    return null;
  }, [filter, kaufland, penny]);

  async function addToList(listId: string, title: string) {
    setAddBusy(true);
    try {
      const res = await fetch(`/api/lists/${listId}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: title }),
      });
      if (!res.ok) throw new Error("add_failed");
      writeLastListId(listId);
      setLastListId(listId);
      setLists((prev) =>
        prev.map((l) =>
          l.id === listId ? { ...l, itemCount: l.itemCount + 1 } : l,
        ),
      );
      setListPicker(null);
      setToast(`„${title}“ hinzugefügt`);
    } catch {
      setToast("Hinzufügen fehlgeschlagen");
    } finally {
      setAddBusy(false);
    }
  }

  function handlePlus(offer: OfferItem) {
    if (lists.length === 0) {
      setToast("Lege zuerst eine Einkaufsliste an.");
      return;
    }
    if (lists.length === 1) {
      void addToList(lists[0].id, offer.title);
      return;
    }
    setListPicker({ title: offer.title });
  }

  return (
    <div>
      <header className="mb-4">
        <h1 className="text-xl font-semibold">Sonderangebote</h1>
        <p className="mt-1 text-sm text-muted">
          Lidl, Kaufland &amp; Penny — inoffizielle Quellen
        </p>
      </header>

      <label className="relative mb-3 block">
        <span className="sr-only">Suche</span>
        <span
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
          aria-hidden
        >
          ⌕
        </span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Suche nach Produkten oder Marken"
          className="w-full rounded-xl border border-hairline bg-panel-strong px-3 py-3 pl-9 text-base outline-none ring-accent focus:ring-2"
        />
      </label>

      <div
        className="mb-4 flex gap-4 overflow-x-auto border-b border-hairline pb-0"
        role="tablist"
        aria-label="Handelskette"
      >
        {CHAIN_FILTERS.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(f.id)}
              className={`shrink-0 border-b-2 pb-2 text-sm font-semibold transition ${
                active
                  ? "border-accent text-foreground"
                  : "border-transparent text-muted"
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {filter !== "lidl" ? (
        <div className="mb-4 space-y-2">
          {(filter === "all" || filter === "kaufland") && (
            <StoreChip
              label={kaufland?.name ?? "Kaufland-Filiale wählen"}
              detail={
                kaufland
                  ? kaufland.address
                  : "Für Preise Filiale festlegen"
              }
              onChange={() => setStorePicker("kaufland")}
            />
          )}
          {(filter === "all" || filter === "penny") && (
            <StoreChip
              label={penny?.name ?? "Penny-Markt wählen"}
              detail={
                penny ? penny.address : "Für regionale Angebote Markt wählen"
              }
              onChange={() => setStorePicker("penny")}
            />
          )}
        </div>
      ) : null}

      {storeHint ? (
        <p className="mb-4 rounded-2xl border border-hairline bg-panel px-4 py-3 text-sm text-muted">
          {storeHint}{" "}
          <button
            type="button"
            className="font-semibold text-accent underline-offset-2 hover:underline"
            onClick={() =>
              setStorePicker(filter === "penny" ? "penny" : "kaufland")
            }
          >
            Filiale wählen
          </button>
        </p>
      ) : null}

      {sources.some((s) => !s.ok && !s.skipped) ? (
        <ul className="mb-3 space-y-1">
          {sources
            .filter((s) => !s.ok && !s.skipped)
            .map((s) => (
              <li key={s.chain} className="text-sm text-danger" role="alert">
                {CHAIN_BADGE[s.chain].label}: {s.error ?? "Fehler"}
              </li>
            ))}
        </ul>
      ) : null}

      {loadError ? (
        <p className="mb-4 text-sm text-danger" role="alert">
          {loadError}{" "}
          <button
            type="button"
            className="underline"
            onClick={() => setReloadToken((n) => n + 1)}
          >
            Erneut
          </button>
        </p>
      ) : null}

      <ul className="flex flex-col gap-2.5 pb-8">
        {offers === null ? (
          <li className="rounded-2xl border border-hairline bg-panel px-4 py-6 text-sm text-muted">
            Laden…
          </li>
        ) : offers.length === 0 ? (
          <li className="rounded-2xl border border-hairline bg-panel px-4 py-6 text-sm text-muted">
            Keine Angebote gefunden.
            {activeStore ? null : filter === "all"
              ? " Filialen für Kaufland/Penny erhöhen die Treffer."
              : null}
          </li>
        ) : (
          offers.map((offer) => {
            const badge = CHAIN_BADGE[offer.chain];
            const validity = formatValidity(offer.validFrom, offer.validTo);
            const meta = [offer.unit, offer.basePrice].filter(Boolean).join(" ");
            return (
              <li
                key={offer.id}
                className="flex items-center gap-3 rounded-2xl border border-hairline bg-panel px-3 py-3"
              >
                <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-surface">
                  {offer.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={offer.imageUrl}
                      alt=""
                      className="h-full w-full object-contain"
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium leading-snug line-clamp-2">
                    {offer.title}
                  </p>
                  <p className="mt-0.5 text-base font-semibold text-accent">
                    {offer.price ?? "Preis n. v."}
                    {meta ? (
                      <span className="ml-1 text-xs font-normal text-muted">
                        {meta}
                      </span>
                    ) : null}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                    {validity ? (
                      <span className="text-[11px] text-muted">{validity}</span>
                    ) : null}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handlePlus(offer)}
                  disabled={addBusy}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent shadow-sm transition hover:brightness-95 disabled:opacity-50"
                  aria-label={`„${offer.title}“ zur Liste hinzufügen`}
                >
                  <PlusIcon className="h-5 w-5" />
                </button>
              </li>
            );
          })
        )}
      </ul>

      <StorePickerSheet
        open={storePicker != null}
        chain={storePicker ?? "kaufland"}
        onClose={() => setStorePicker(null)}
        onSelect={(store) => {
          const saved: SavedStore = {
            id: store.id,
            chain: store.chain,
            name: store.name,
            address: store.address,
            zip: store.zip,
            city: store.city,
            region: store.region,
          };
          saveSelectedStore(saved);
          if (store.chain === "kaufland") setKaufland(saved);
          else setPenny(saved);
          setStorePicker(null);
          setReloadToken((n) => n + 1);
        }}
      />

      <ListPickerSheet
        open={listPicker != null}
        lists={lists}
        preferredListId={lastListId}
        productTitle={listPicker?.title ?? ""}
        busy={addBusy}
        onClose={() => setListPicker(null)}
        onPick={(listId) => {
          if (listPicker) void addToList(listId, listPicker.title);
        }}
      />

      {toast ? (
        <div
          className="fixed inset-x-0 bottom-6 z-40 flex justify-center px-5"
          role="status"
        >
          <p className="rounded-xl border border-hairline bg-panel-strong px-4 py-3 text-sm shadow-lg backdrop-blur-md">
            {toast}
          </p>
        </div>
      ) : null}
    </div>
  );
}

function StoreChip({
  label,
  detail,
  onChange,
}: {
  label: string;
  detail: string;
  onChange: () => void;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-hairline bg-panel px-3 py-3">
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sky/20 text-sky">
        <PinIcon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{label}</p>
        <p className="truncate text-sm text-muted">{detail}</p>
      </div>
      <button
        type="button"
        onClick={onChange}
        className="shrink-0 text-sm font-semibold text-accent"
      >
        Ändern ›
      </button>
    </div>
  );
}
