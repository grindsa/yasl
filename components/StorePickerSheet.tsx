"use client";

import { useEffect, useState } from "react";
import type { StoreResult } from "@/lib/offers/types";

export function StorePickerSheet({
  open,
  chain,
  onClose,
  onSelect,
}: {
  open: boolean;
  chain: "kaufland" | "penny";
  onClose: () => void;
  onSelect: (store: StoreResult) => void;
}) {
  const [query, setQuery] = useState("");
  const [stores, setStores] = useState<StoreResult[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setStores([]);
    setSelectedId(null);
    setError(null);
  }, [open, chain]);

  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    if (q.length < 2) {
      setStores([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      void (async () => {
        try {
          const res = await fetch(
            `/api/offers/stores?chain=${chain}&q=${encodeURIComponent(q)}`,
            { cache: "no-store" },
          );
          if (cancelled) return;
          if (!res.ok) throw new Error("search_failed");
          const data = (await res.json()) as { stores: StoreResult[] };
          if (cancelled) return;
          setStores(data.stores);
          setError(null);
          setSelectedId((cur) =>
            data.stores.some((s) => s.id === cur) ? cur : null,
          );
        } catch {
          if (!cancelled) {
            setError("Filialsuche fehlgeschlagen.");
            setStores([]);
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
    }, 280);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, chain, query]);

  if (!open) return null;

  const selected = stores.find((s) => s.id === selectedId) ?? null;
  const title = chain === "kaufland" ? "Kaufland-Filiale" : "Penny-Markt";

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <button
        type="button"
        className="absolute inset-0 bg-foreground/30 backdrop-blur-[1px]"
        aria-label="Schließen"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="store-picker-title"
        className="relative z-10 flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-hairline bg-panel-strong shadow-xl sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <h2
            id="store-picker-title"
            className="text-xl font-semibold tracking-tight"
          >
            Filiale wählen
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-accent-soft px-3 py-1.5 text-sm font-medium text-foreground"
            aria-label="Schließen"
          >
            ✕
          </button>
        </div>
        <p className="px-5 pt-1 text-sm text-muted">{title}</p>

        <div className="px-5 pt-4">
          <label className="relative block">
            <span className="sr-only">PLZ oder Ort</span>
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
              placeholder="PLZ oder Ort"
              autoFocus
              className="w-full rounded-xl border border-hairline bg-panel px-3 py-3 pl-9 text-base outline-none ring-accent focus:ring-2"
            />
          </label>
        </div>

        <div className="mt-4 min-h-0 flex-1 overflow-y-auto px-5 pb-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
            Ergebnisse
          </p>
          {error ? (
            <p className="text-sm text-danger" role="alert">
              {error}
            </p>
          ) : null}
          {loading ? (
            <p className="text-sm text-muted">Suche…</p>
          ) : stores.length === 0 ? (
            <p className="text-sm text-muted">
              {query.trim().length < 2
                ? "Mindestens 2 Zeichen eingeben."
                : "Keine Filiale gefunden."}
            </p>
          ) : (
            <ul className="flex flex-col gap-1">
              {stores.map((store) => {
                const active = store.id === selectedId;
                return (
                  <li key={`${store.chain}:${store.id}`}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(store.id)}
                      className="flex w-full items-start justify-between gap-3 rounded-xl border border-transparent px-3 py-3 text-left transition"
                      style={{
                        backgroundColor: active
                          ? "color-mix(in oklab, var(--accent) 18%, transparent)"
                          : undefined,
                        borderLeftWidth: active ? 3 : 0,
                        borderLeftColor: active ? "var(--accent)" : undefined,
                      }}
                    >
                      <span>
                        <span className="block font-medium">{store.name}</span>
                        <span className="text-sm text-muted">
                          {store.address}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="border-t border-hairline px-5 py-4">
          <button
            type="button"
            disabled={!selected}
            onClick={() => {
              if (selected) onSelect(selected);
            }}
            className="w-full rounded-xl bg-accent px-4 py-3.5 font-semibold text-on-accent disabled:opacity-50"
          >
            Diese Filiale verwenden
          </button>
        </div>
      </div>
    </div>
  );
}
