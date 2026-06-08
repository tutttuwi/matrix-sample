"use client";

import { useTheme } from "@/contexts/ThemeProvider";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="rounded-md border border-ui-border bg-ui-surface px-3 py-1.5 text-sm text-ui-text transition hover:bg-ui-hover"
      aria-label={isDark ? "ライトモードに切り替え" : "ダークモードに切り替え"}
      title={isDark ? "ライトモードに切り替え" : "ダークモードに切り替え"}
    >
      {isDark ? "☀️ ライト" : "🌙 ダーク"}
    </button>
  );
}
