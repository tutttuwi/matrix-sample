"use client";

import { ThemeToggle } from "@/components/ThemeToggle";
import { useMatrix } from "@/contexts/MatrixProvider";

export function UserMenu() {
  const { displayName, userId, logout } = useMatrix();

  return (
    <div className="flex items-center gap-3">
      <ThemeToggle />
      <div className="text-right">
        <p className="text-sm font-medium text-ui-text">
          {displayName ?? "ユーザー"}
        </p>
        <p className="text-xs text-ui-text-secondary">{userId}</p>
      </div>
      <button
        type="button"
        onClick={logout}
        className="rounded-md border border-ui-border px-3 py-1.5 text-sm text-ui-text transition hover:bg-ui-hover"
      >
        ログアウト
      </button>
    </div>
  );
}
