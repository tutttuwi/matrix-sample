"use client";

import { useMatrix } from "@/contexts/MatrixProvider";
import { MatrixLoginButton } from "@/components/auth/MatrixLoginButton";

type MatrixAuthGateProps = {
  returnTo?: string;
  children: React.ReactNode;
};

export function MatrixAuthGate({ returnTo = "/chat", children }: MatrixAuthGateProps) {
  const { isAuthenticated, isReady, isSyncing } = useMatrix();

  if (!isReady || isSyncing) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
        {isSyncing ? "Matrix セッションを復元しています..." : "読み込み中..."}
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <MatrixLoginButton returnTo={returnTo} />
      </div>
    );
  }

  return <>{children}</>;
}
