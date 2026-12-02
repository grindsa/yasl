/**
 * Offer UI prefs — device-local (localStorage).
 *
 * Decision (v1): Filialwahl und „zuletzt genutzte Liste“ leben im localStorage
 * pro Gerät. Keine serverseitige Gruppen-Persistenz (kein Sync über Geräte),
 * dafür null Aufwand und keine Schema-Änderung. Gruppe-weit speichern ggf. später.
 */

import type { StoreResult } from "./types";

export const OFFERS_PREFS_KEY = "yasl-offers-prefs-v1";
export const LAST_LIST_KEY = "yasl-last-list-id";

export type SavedStore = Pick<
  StoreResult,
  "id" | "chain" | "name" | "address" | "zip" | "city" | "region"
>;

export type OffersPrefs = {
  kaufland?: SavedStore | null;
  penny?: SavedStore | null;
};

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof localStorage !== "undefined";
}

export function readOffersPrefs(): OffersPrefs {
  if (!canUseStorage()) return {};
  try {
    const raw = localStorage.getItem(OFFERS_PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as OffersPrefs;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function writeOffersPrefs(prefs: OffersPrefs): void {
  if (!canUseStorage()) return;
  try {
    localStorage.setItem(OFFERS_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // quota / private mode
  }
}

export function saveSelectedStore(store: SavedStore): void {
  const prefs = readOffersPrefs();
  if (store.chain === "kaufland") prefs.kaufland = store;
  if (store.chain === "penny") prefs.penny = store;
  writeOffersPrefs(prefs);
}

export function readLastListId(): string | null {
  if (!canUseStorage()) return null;
  try {
    return localStorage.getItem(LAST_LIST_KEY);
  } catch {
    return null;
  }
}

export function writeLastListId(listId: string): void {
  if (!canUseStorage()) return;
  try {
    localStorage.setItem(LAST_LIST_KEY, listId);
  } catch {
    // ignore
  }
}
