"use client";

export type HomeTab = "lists" | "offers";

export function HomeTabs({
  tab,
  onChange,
}: {
  tab: HomeTab;
  onChange: (tab: HomeTab) => void;
}) {
  return (
    <nav className="flex flex-1 gap-6" aria-label="Hauptbereiche">
      {(
        [
          { id: "lists", label: "Listen" },
          { id: "offers", label: "Angebote" },
        ] as const
      ).map((item) => {
        const active = tab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            className={`-mb-px border-b-2 pb-2.5 text-sm font-semibold transition ${
              active
                ? "border-accent text-foreground"
                : "border-transparent text-muted hover:text-foreground"
            }`}
            aria-current={active ? "page" : undefined}
          >
            {item.label}
          </button>
        );
      })}
    </nav>
  );
}
