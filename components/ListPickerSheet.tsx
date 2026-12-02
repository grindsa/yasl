"use client";

/** Cherry Blossoms–derived tones — keep in sync with ListsHome. */
const LIST_TONES = [
  { bar: "#c98e70", bg: "rgba(201, 142, 112, 0.18)" },
  { bar: "#7dbcc5", bg: "rgba(125, 188, 197, 0.22)" },
  { bar: "#5e5e5e", bg: "rgba(94, 94, 94, 0.12)" },
  { bar: "#e0b09a", bg: "rgba(224, 176, 154, 0.28)" },
  { bar: "#9bc9cf", bg: "rgba(155, 201, 207, 0.28)" },
  { bar: "#b07a62", bg: "rgba(176, 122, 98, 0.20)" },
  { bar: "#6aa8b0", bg: "rgba(106, 168, 176, 0.22)" },
  { bar: "#8a8a8a", bg: "rgba(138, 138, 138, 0.14)" },
] as const;

export type PickerList = {
  id: string;
  name: string;
  itemCount: number;
};

export function ListPickerSheet({
  open,
  lists,
  preferredListId,
  productTitle,
  busy,
  onClose,
  onPick,
}: {
  open: boolean;
  lists: PickerList[];
  preferredListId: string | null;
  productTitle: string;
  busy: boolean;
  onClose: () => void;
  onPick: (listId: string) => void;
}) {
  if (!open) return null;

  const ordered = [...lists].sort((a, b) => {
    if (preferredListId && a.id === preferredListId) return -1;
    if (preferredListId && b.id === preferredListId) return 1;
    return a.name.localeCompare(b.name, "de");
  });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <button
        type="button"
        className="absolute inset-0 bg-foreground/30 backdrop-blur-[1px]"
        aria-label="Schließen"
        onClick={onClose}
        disabled={busy}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="list-picker-title"
        className="relative z-10 max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-hairline bg-panel-strong px-5 pb-8 pt-5 shadow-xl"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-hairline" />
        <h2
          id="list-picker-title"
          className="text-xl font-semibold tracking-tight"
        >
          Zu welcher Liste?
        </h2>
        <p className="mt-1 text-sm text-muted line-clamp-2">{productTitle}</p>

        <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-muted">
          Zuletzt / Deine Listen
        </p>
        <ul className="mt-2 flex flex-col gap-2">
          {ordered.map((list, index) => {
            const tone = LIST_TONES[index % LIST_TONES.length];
            const preferred = preferredListId === list.id;
            return (
              <li key={list.id}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onPick(list.id)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-hairline px-4 py-3.5 text-left transition disabled:opacity-60"
                  style={{
                    backgroundColor: preferred ? tone.bg : "var(--panel)",
                    borderLeftWidth: 4,
                    borderLeftColor: tone.bar,
                  }}
                >
                  <span>
                    <span className="block font-medium">{list.name}</span>
                    <span className="text-sm text-muted">
                      {list.itemCount} Artikel
                      {preferred ? " · Zuletzt" : ""}
                    </span>
                  </span>
                  <span className="text-muted" aria-hidden>
                    ›
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
