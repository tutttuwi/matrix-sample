"use client";

import { useMatrix } from "@/contexts/MatrixProvider";

export function UserMenu() {
  const { displayName, userId, logout } = useMatrix();

  return (
    <div className="flex items-center gap-4">
      <div className="text-right">
        <p className="text-sm font-medium text-zinc-900">
          {displayName ?? "ユーザー"}
        </p>
        <p className="text-xs text-zinc-500">{userId}</p>
      </div>
      <button
        type="button"
        onClick={logout}
        className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm text-zinc-700 transition hover:bg-zinc-100"
      >
        ログアウト
      </button>
    </div>
  );
}
