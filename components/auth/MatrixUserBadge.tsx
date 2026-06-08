"use client";

import { useMatrix } from "@/contexts/MatrixProvider";
import { Button } from "@/components/ui/button";

export function MatrixUserBadge() {
  const { displayName, userId, logout } = useMatrix();

  return (
    <div className="flex items-center gap-3 border-b border-border bg-card px-4 py-2">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">
          {displayName ?? "Matrix ユーザー"}
        </p>
        <p className="truncate text-xs text-muted-foreground">{userId}</p>
      </div>
      <Button variant="outline" size="sm" onClick={logout}>
        Matrix から切断
      </Button>
    </div>
  );
}
