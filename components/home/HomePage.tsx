"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoginButton } from "@/components/auth/LoginButton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useMatrix } from "@/contexts/MatrixProvider";

export function HomePage() {
  const router = useRouter();
  const { isAuthenticated, isReady, isSyncing } = useMatrix();

  useEffect(() => {
    if (isReady && isAuthenticated) {
      router.replace("/chat");
    }
  }, [isAuthenticated, isReady, router]);

  if (!isReady || isAuthenticated) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-ui-text-secondary">
        {isSyncing ? "セッションを復元しています..." : "読み込み中..."}
      </div>
    );
  }

  return (
    <div className="relative flex flex-1 flex-col items-center justify-center gap-8 px-6">
      <div className="absolute right-6 top-6">
        <ThemeToggle />
      </div>
      <div className="max-w-md text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-ui-text">
          Matrix Chat Sample
        </h1>
        <p className="mt-3 text-sm leading-6 text-ui-text-secondary">
          Next.js と matrix-js-sdk を使ったサンプルチャットです。認証は Synapse
          経由で Keycloak に委譲されます。
        </p>
      </div>
      <LoginButton />
    </div>
  );
}
