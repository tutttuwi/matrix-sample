"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { UserMenu } from "@/components/auth/UserMenu";
import { useMatrix } from "@/contexts/MatrixProvider";

export default function ChatLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { isAuthenticated, isReady, isSyncing } = useMatrix();

  useEffect(() => {
    if (isReady && !isAuthenticated) {
      router.replace("/");
    }
  }, [isAuthenticated, isReady, router]);

  if (!isReady || !isAuthenticated) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-ui-text-secondary">
        {isSyncing ? "同期中..." : "読み込み中..."}
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-ui-border bg-ui-surface px-6 py-4">
        <div>
          <h1 className="text-lg font-semibold text-ui-text">Matrix Chat</h1>
          <p className="text-xs text-ui-text-secondary">
            ルーム一覧から会話を開始できます
          </p>
        </div>
        <UserMenu />
      </header>
      <div className="flex flex-1 overflow-hidden">{children}</div>
    </div>
  );
}
