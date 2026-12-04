"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { HomeTabs, type HomeTab } from "@/components/HomeTabs";
import { ListsHome } from "@/components/ListsHome";
import { OffersHome } from "@/components/OffersHome";
import { ThemeToggle } from "@/components/ThemeToggle";

const TAB_KEY = "yasl-home-tab";

function LogoutIcon({ className }: { className?: string }) {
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
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </svg>
  );
}

export function HomeApp({ groupName }: { groupName: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<HomeTab>("lists");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(TAB_KEY);
      if (raw === "lists" || raw === "offers") setTab(raw);
    } catch {
      // ignore
    }
    setReady(true);
  }, []);

  function changeTab(next: HomeTab) {
    setTab(next);
    try {
      sessionStorage.setItem(TAB_KEY, next);
    } catch {
      // ignore
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.refresh();
  }

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col px-5 pb-6 pt-6">
      <div className="sticky top-0 z-30 -mx-5 mb-5 flex items-end justify-between gap-3 border-b border-hairline bg-background/95 px-5 pt-[max(0.25rem,env(safe-area-inset-top,0px))] backdrop-blur-md">
        <HomeTabs tab={ready ? tab : "lists"} onChange={changeTab} />
        <div className="mb-1.5 flex shrink-0 items-center gap-1">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => void logout()}
            className="rounded-lg p-2 text-muted transition hover:bg-surface hover:text-foreground"
            aria-label="Abmelden"
            title="Abmelden"
          >
            <LogoutIcon className="h-5 w-5" />
          </button>
        </div>
      </div>
      {tab === "offers" ? (
        <OffersHome />
      ) : (
        <ListsHome groupName={groupName} embedded />
      )}
    </main>
  );
}
