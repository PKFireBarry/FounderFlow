"use client";

import { useEffect, useState } from "react";

export type ViewMode = "grid" | "list";

const STORAGE_KEY = "opportunities-view-mode";

export default function ViewToggle({
  value,
  onChange,
}: {
  value: ViewMode;
  onChange: (v: ViewMode) => void;
}) {
  // Hydrate from localStorage on mount
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY) as ViewMode | null;
    if (stored === "grid" || stored === "list") {
      onChange(stored);
    }
    setHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = (v: ViewMode) => {
    onChange(v);
    localStorage.setItem(STORAGE_KEY, v);
  };

  if (!hydrated) return null;

  const segment = (v: ViewMode, label: string) => (
    <button
      type="button"
      onClick={() => toggle(v)}
      aria-pressed={value === v}
      className="rounded-md px-3 py-1.5 text-xs font-medium transition-colors"
      style={{
        background: value === v ? "linear-gradient(90deg,var(--wisteria),var(--lavender-web))" : "transparent",
        color: value === v ? "#0f1018" : "#9ca3af",
      }}
    >
      {label}
    </button>
  );

  return (
    <div
      className="inline-flex rounded-lg p-0.5"
      style={{ border: "1px solid rgba(255,255,255,.08)", background: "rgba(255,255,255,.03)" }}
    >
      {segment("grid", "Cards")}
      {segment("list", "List")}
    </div>
  );
}
