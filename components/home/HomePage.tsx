"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoginButton } from "@/components/auth/LoginButton";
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
      <div className="flex flex-1 items-center justify-center text-sm text-zinc-500">
        {isSyncing ? "セッションを復元しています..." : "読み込み中..."}
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 px-6">
      <div className="max-w-md text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">
          Matrix Chat Sample
        </h1>
        <p className="mt-3 text-sm leading-6 text-zinc-600">
          Next.js と matrix-js-sdk を使ったサンプルチャットです。認証は Synapse
          経由で Keycloak に委譲されます。
        </p>
      </div>
      <LoginButton />
    </div>
  );
}
